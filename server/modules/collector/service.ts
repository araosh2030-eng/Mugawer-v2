/**
 * Core domain & transactional services for the Collection Organisations module (`/api/v1/collector/*`).
 *
 * All money operations use integer piasters via `appendWalletLedgerEntry` inside
 * atomic SQLite `BEGIN IMMEDIATE` transactions (or `runIdempotentTransaction`).
 */

import type { DatabaseSync } from 'node:sqlite';
import { BUSINESS_MATERIALS, type BusinessMaterialKey } from '../../../src/config/businessPlans.ts';
import type { CollectorOrgKind } from '../../../src/config/collectorConfig.ts';
import { buildUtf8BomCsv } from '../../../src/lib/businessRules.ts';
import { calculateWithdrawalPiasters, type WithdrawMethod } from '../../../src/lib/citizenRules.ts';
import {
  buildManualRoundRoute,
  buildOnDemandRoute,
  extractDistrictFromAddress,
  findDistrictByKeyOrName,
  type ManualRoundStop,
} from '../../../src/lib/collectorRules.ts';
import { formatEgp } from '../../../src/lib/money.ts';
import { hashPassword, newId, runInTransaction, verifyPassword } from '../../db.ts';
import { appendWalletLedgerEntry, getWalletBalancePiasters } from '../../ledger.ts';
import { runIdempotentTransaction } from '../../middleware/idempotency.ts';
import {
  maskPhoneNumber,
  transitionBusinessDisposalInTx,
  transitionCitizenSellRequestInTx,
  type CollectorOrgActor,
} from '../collectionTransition.ts';
import type { ValidatedDisposalItemInput } from '../business/validation.ts';
import {
  fetchAllOpenRequests,
  getActiveRoundForOrg,
  getCollectorOrgById,
  getCollectorReportData,
  getDriverByIdForOrg,
  getRoundByIdForOrg,
  getUnifiedRequestForOrg,
  listOpenAreas,
  type CollectorDriverDTO,
  type CollectorOrgProfileDTO,
  type CollectorRoundDTO,
} from './queries.ts';
import type { ValidatedCollectorRegistration, ValidatedDriverInput } from './validation.ts';

function serviceError(
  statusCode: number,
  messageAr: string,
  messageEn: string,
  code: string
): Error & { statusCode: number; code: string } {
  return Object.assign(new Error(`${messageAr} | ${messageEn}`), { statusCode, code });
}

function buildOrgActor(
  conn: DatabaseSync,
  org: CollectorOrgProfileDTO,
  driverId?: string | null
): CollectorOrgActor {
  const uRow = conn
    .prepare('SELECT mobile FROM users WHERE id = ?')
    .get(org.userId) as { mobile?: string } | undefined;
  return {
    orgId: org.id,
    userId: org.userId,
    orgName: org.orgName,
    orgKind: org.kind,
    phoneMasked: maskPhoneNumber(String(uRow?.mobile ?? '')),
    driverId: driverId ?? null,
  };
}

/**
 * Registers a new collection organisation (`role = 'collector_org'`, `kind: 'company' | 'shop'`)
 * + zero-balance wallet in ONE atomic transaction.
 */
export function registerCollectorOrg(
  conn: DatabaseSync,
  input: ValidatedCollectorRegistration,
  createSessionFn: (userId: string) => string
): {
  token: string;
  userRow: Record<string, unknown>;
  org: CollectorOrgProfileDTO;
  walletBalancePiasters: number;
} {
  return runInTransaction(() => {
    if (conn.prepare('SELECT id FROM users WHERE mobile = ?').get(input.mobile)) {
      throw serviceError(
        409,
        'رقم الموبايل مسجل بالفعل في مُجاور.',
        'Mobile number is already registered.',
        'MOBILE_TAKEN'
      );
    }
    if (conn.prepare('SELECT id FROM users WHERE LOWER(username) = ?').get(input.username)) {
      throw serviceError(
        409,
        'اسم المستخدم محجوز بالفعل.',
        'Username is already taken.',
        'USERNAME_TAKEN'
      );
    }
    if (
      input.email &&
      conn.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(input.email)
    ) {
      throw serviceError(
        409,
        'البريد الإلكتروني مسجل بالفعل.',
        'Email is already registered.',
        'EMAIL_TAKEN'
      );
    }

    const now = new Date().toISOString();
    const userId = newId('usr');
    const orgId = newId('corg');
    const nameParts = input.responsibleName.split(/\s+/).filter(Boolean);
    const firstName = nameParts[0] ?? input.orgName;
    const secondName = nameParts.slice(1).join(' ') || input.orgName;
    const districtMeta = extractDistrictFromAddress(input.address, input.lat, input.lng);
    const resolvedLat = input.lat ?? districtMeta.lat;
    const resolvedLng = input.lng ?? districtMeta.lng;

    conn
      .prepare(`
        INSERT INTO users
        (id, first_name, second_name, mobile, email, username, password_hash, role, lat, lng, address, language, photo, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'collector_org', ?, ?, ?, ?, '', ?)
      `)
      .run(
        userId,
        firstName,
        secondName,
        input.mobile,
        input.email,
        input.username,
        hashPassword(input.password),
        resolvedLat,
        resolvedLng,
        input.address,
        input.language,
        now
      );

    conn
      .prepare(`
        INSERT INTO collector_orgs
        (id, user_id, org_name, kind, responsible_name, commercial_register, address, district, lat, lng, rating_score, rating_count, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 5.0, 0, ?, ?)
      `)
      .run(
        orgId,
        userId,
        input.orgName,
        input.kind,
        input.responsibleName,
        input.commercialRegister,
        input.address,
        districtMeta.key,
        resolvedLat,
        resolvedLng,
        now,
        now
      );

    conn
      .prepare('INSERT INTO wallets (user_id, balance_piasters, updated_at) VALUES (?, 0, ?)')
      .run(userId, now);

    const token = createSessionFn(userId);
    const userRow = conn.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<
      string,
      unknown
    >;
    const org = getCollectorOrgById(conn, orgId)!;

    return {
      token,
      userRow,
      org,
      walletBalancePiasters: 0,
    };
  }, conn);
}

/**
 * Atomically accepts a single open request (business OR citizen) with race protection
 * (`WHERE status = 'requested' AND collector_org_id IS NULL`) and Idempotency-Key.
 * Also returns the straight-line on-demand route to this request's location.
 */
export function acceptCollectionRequest(
  conn: DatabaseSync,
  params: {
    org: CollectorOrgProfileDTO;
    requestId: string;
    driverId?: string | null;
    idempotencyKey: string;
    requestBody: unknown;
  }
) {
  return runIdempotentTransaction(
    conn,
    {
      key: params.idempotencyKey,
      userId: params.org.userId,
      route: `POST /api/v1/collector/requests/${params.requestId}/accept`,
      requestBody: params.requestBody,
    },
    () => {
      let validDriverId: string | null = null;
      if (params.driverId) {
        const driver = getDriverByIdForOrg(conn, params.org.id, params.driverId);
        if (!driver || !driver.active) {
          throw serviceError(
            404,
            'السائق غير موجود أو غير نشط.',
            'Driver not found or inactive.',
            'DRIVER_NOT_FOUND'
          );
        }
        validDriverId = driver.id;
      }

      const actor = buildOrgActor(conn, params.org, validDriverId);

      // Check business_disposal_requests first
      const bizRow = conn
        .prepare('SELECT id, business_id, status, collector_org_id FROM business_disposal_requests WHERE id = ?')
        .get(params.requestId) as
        | { id: string; business_id: string; status: string; collector_org_id: string | null }
        | undefined;

      if (bizRow) {
        if (bizRow.status !== 'requested' || bizRow.collector_org_id !== null) {
          throw serviceError(
            409,
            'تم قبول هذا الطلب بالفعل بواسطة جهة جمع أخرى.',
            'This request has already been accepted by another organisation.',
            'ALREADY_TAKEN'
          );
        }

        transitionBusinessDisposalInTx(conn, {
          businessId: String(bizRow.business_id),
          requestId: String(bizRow.id),
          targetStatus: 'confirmed',
          collectorOrg: actor,
          idempotencyKey: params.idempotencyKey,
        });
      } else {
        const citRow = conn
          .prepare('SELECT id, status, collector_org_id FROM sell_requests WHERE id = ?')
          .get(params.requestId) as
          | { id: string; status: string; collector_org_id: string | null }
          | undefined;

        if (!citRow) {
          throw serviceError(404, 'الطلب غير موجود.', 'Request not found.', 'NOT_FOUND');
        }
        if (citRow.status !== 'requested' || citRow.collector_org_id !== null) {
          throw serviceError(
            409,
            'تم قبول هذا الطلب بالفعل بواسطة جهة جمع أخرى.',
            'This request has already been accepted by another organisation.',
            'ALREADY_TAKEN'
          );
        }

        transitionCitizenSellRequestInTx(conn, {
          requestId: String(citRow.id),
          targetStatus: 'confirmed',
          collectorOrg: actor,
          idempotencyKey: params.idempotencyKey,
        });
      }

      const orgCoords = { lat: params.org.lat ?? 30.0444, lng: params.org.lng ?? 31.2357 };
      const updated = getUnifiedRequestForOrg(conn, params.org.id, params.requestId, orgCoords)!;
      const route = buildOnDemandRoute(
        { lat: orgCoords.lat, lng: orgCoords.lng, label: params.org.orgName },
        { lat: updated.lat, lng: updated.lng, label: updated.sellerName }
      );

      return {
        status: 200,
        body: {
          request: updated,
          route,
        },
      };
    }
  );
}

/**
 * Atomically pulls ALL open requests in a chosen area (district) in ONE transaction.
 * Reports exact accepted list + any skipped items + on-demand route to the area centroid.
 */
export function pullWholeArea(
  conn: DatabaseSync,
  params: {
    org: CollectorOrgProfileDTO;
    districtParam: string;
    driverId?: string | null;
    idempotencyKey: string;
    requestBody: unknown;
  }
) {
  return runIdempotentTransaction(
    conn,
    {
      key: params.idempotencyKey,
      userId: params.org.userId,
      route: `POST /api/v1/collector/areas/${params.districtParam}/pull`,
      requestBody: params.requestBody,
    },
    () => {
      const district = findDistrictByKeyOrName(params.districtParam);
      if (!district) {
        throw serviceError(404, 'المنطقة غير موجودة.', 'District not found.', 'DISTRICT_NOT_FOUND');
      }

      let validDriverId: string | null = null;
      if (params.driverId) {
        const driver = getDriverByIdForOrg(conn, params.org.id, params.driverId);
        if (!driver || !driver.active) {
          throw serviceError(404, 'السائق غير موجود أو غير نشط.', 'Driver not found or inactive.', 'DRIVER_NOT_FOUND');
        }
        validDriverId = driver.id;
      }

      const actor = buildOrgActor(conn, params.org, validDriverId);
      const orgCoords = { lat: params.org.lat ?? 30.0444, lng: params.org.lng ?? 31.2357 };
      const candidates = fetchAllOpenRequests(conn, orgCoords, { district: district.key });

      const acceptedIds: string[] = [];
      const skippedIds: string[] = [];

      for (const req of candidates) {
        try {
          if (req.source === 'business') {
            const bizRow = conn
              .prepare('SELECT business_id FROM business_disposal_requests WHERE id = ?')
              .get(req.id) as { business_id: string } | undefined;
            if (!bizRow) {
              skippedIds.push(req.id);
              continue;
            }
            transitionBusinessDisposalInTx(conn, {
              businessId: String(bizRow.business_id),
              requestId: req.id,
              targetStatus: 'confirmed',
              collectorOrg: actor,
              idempotencyKey: params.idempotencyKey,
            });
            acceptedIds.push(req.id);
          } else {
            transitionCitizenSellRequestInTx(conn, {
              requestId: req.id,
              targetStatus: 'confirmed',
              collectorOrg: actor,
              idempotencyKey: params.idempotencyKey,
            });
            acceptedIds.push(req.id);
          }
        } catch {
          skippedIds.push(req.id);
        }
      }

      const route = buildOnDemandRoute(
        { lat: orgCoords.lat, lng: orgCoords.lng, label: params.org.orgName },
        { lat: district.lat, lng: district.lng, label: district.nameAr }
      );

      return {
        status: 200,
        body: {
          district: {
            key: district.key,
            nameAr: district.nameAr,
            nameEn: district.nameEn,
            lat: district.lat,
            lng: district.lng,
          },
          acceptedCount: acceptedIds.length,
          skippedCount: skippedIds.length,
          acceptedIds,
          skippedIds,
          route,
        },
      };
    }
  );
}

/**
 * Assigns an active driver & vehicle (owned by this org) to a job owned by this org.
 */
export function assignDriverToJob(
  conn: DatabaseSync,
  params: {
    org: CollectorOrgProfileDTO;
    requestId: string;
    driverId: string | null;
    idempotencyKey: string;
    requestBody: unknown;
  }
) {
  return runIdempotentTransaction(
    conn,
    {
      key: params.idempotencyKey,
      userId: params.org.userId,
      route: `POST /api/v1/collector/requests/${params.requestId}/assign-driver`,
      requestBody: params.requestBody,
    },
    () => {
      if (params.driverId) {
        const driver = getDriverByIdForOrg(conn, params.org.id, params.driverId);
        if (!driver) {
          throw serviceError(404, 'السائق غير موجود.', 'Driver not found.', 'DRIVER_NOT_FOUND');
        }
        if (!driver.active) {
          throw serviceError(
            400,
            'هذا السائق غير نشط حالياً.',
            'This driver is currently inactive.',
            'DRIVER_INACTIVE'
          );
        }
      }

      const bizUpdate = conn
        .prepare(
          'UPDATE business_disposal_requests SET assigned_driver_id = ? WHERE id = ? AND collector_org_id = ?'
        )
        .run(params.driverId, params.requestId, params.org.id);

      if (bizUpdate.changes === 0) {
        const citUpdate = conn
          .prepare(
            'UPDATE sell_requests SET assigned_driver_id = ? WHERE id = ? AND collector_org_id = ?'
          )
          .run(params.driverId, params.requestId, params.org.id);

        if (citUpdate.changes === 0) {
          throw serviceError(404, 'المهمة غير موجودة.', 'Job not found.', 'NOT_FOUND');
        }
      }

      const updated = getUnifiedRequestForOrg(conn, params.org.id, params.requestId, {
        lat: params.org.lat,
        lng: params.org.lng,
      })!;

      return {
        status: 200,
        body: { request: updated },
      };
    }
  );
}

/**
 * Marks a job `collected` or `completed` with confirmed actual weight/items.
 * Calls the shared `collectionTransition.ts` engine so seller payout, invoice, impact receipt,
 * and collector `collection_earning` ledger row happen atomically & idempotently.
 */
export function confirmJobPickupOrComplete(
  conn: DatabaseSync,
  params: {
    org: CollectorOrgProfileDTO;
    requestId: string;
    targetStatus: 'collected' | 'completed';
    actualQuantities: Array<{ key: string; quantity: number; unit?: 'kg' | 'liter' | 'piece' }>;
    idempotencyKey: string;
    requestBody: unknown;
  }
) {
  return runIdempotentTransaction(
    conn,
    {
      key: params.idempotencyKey,
      userId: params.org.userId,
      route: `POST /api/v1/collector/requests/${params.requestId}/${params.targetStatus === 'collected' ? 'collect' : 'complete'}`,
      requestBody: params.requestBody,
    },
    () => {
      const actor = buildOrgActor(conn, params.org);

      const bizRow = conn
        .prepare('SELECT id, business_id, collector_org_id FROM business_disposal_requests WHERE id = ?')
        .get(params.requestId) as
        | { id: string; business_id: string; collector_org_id: string | null }
        | undefined;

      if (bizRow) {
        if (bizRow.collector_org_id !== params.org.id) {
          throw serviceError(404, 'المهمة غير موجودة.', 'Job not found.', 'NOT_FOUND');
        }

        let actualItems: ValidatedDisposalItemInput[] | undefined;
        if (params.actualQuantities.length > 0) {
          const resolveBusinessMaterialKey = (rawKey: string): BusinessMaterialKey | null => {
            if (rawKey in BUSINESS_MATERIALS) {
              return rawKey as BusinessMaterialKey;
            }
            const byCatalog = Object.values(BUSINESS_MATERIALS).find(
              (m) => m.catalogItemId === rawKey
            );
            if (byCatalog) return byCatalog.key;
            if (rawKey === 'oil') return 'used_frying_oil';
            if (rawKey === 'paper') return 'packaging';
            if (rawKey === 'wood') return 'other';
            return null;
          };

          actualItems = params.actualQuantities.map((entry) => {
            const matKey = resolveBusinessMaterialKey(entry.key);
            const meta = matKey ? BUSINESS_MATERIALS[matKey] : undefined;
            if (!matKey || !meta) {
              throw serviceError(
                400,
                `صنف غير معروف للطلب التجاري: ${entry.key}`,
                `Unknown business disposal material: ${entry.key}`,
                'INVALID_MATERIAL'
              );
            }
            const unit =
              entry.unit && meta.allowedUnits.includes(entry.unit as 'kg' | 'liter')
                ? (entry.unit as 'kg' | 'liter')
                : meta.defaultUnit;
            return {
              material: matKey,
              unit,
              quantity: entry.quantity,
            };
          });
        }

        const res = transitionBusinessDisposalInTx(conn, {
          businessId: String(bizRow.business_id),
          requestId: String(bizRow.id),
          targetStatus: params.targetStatus,
          actualItems,
          collectorOrg: actor,
          idempotencyKey: params.idempotencyKey,
        });

        const updated = getUnifiedRequestForOrg(conn, params.org.id, params.requestId, {
          lat: params.org.lat,
          lng: params.org.lng,
        })!;

        return {
          status: 200,
          body: {
            request: updated,
            alreadyCompleted: res.alreadyCompleted,
            walletBalancePiasters: getWalletBalancePiasters(conn, params.org.userId),
            invoiceNumber: res.invoice?.invoiceNumber ?? null,
          },
        };
      }

      const citRow = conn
        .prepare('SELECT id, collector_org_id FROM sell_requests WHERE id = ?')
        .get(params.requestId) as { id: string; collector_org_id: string | null } | undefined;

      if (!citRow || citRow.collector_org_id !== params.org.id) {
        throw serviceError(404, 'المهمة غير موجودة.', 'Job not found.', 'NOT_FOUND');
      }

      const overrideMap: Record<string, number> = {};
      for (const entry of params.actualQuantities) {
        overrideMap[entry.key] = entry.quantity;
      }

      const res = transitionCitizenSellRequestInTx(conn, {
        requestId: String(citRow.id),
        targetStatus: params.targetStatus,
        collectorOrg: actor,
        actualQuantitiesByCatalogId:
          Object.keys(overrideMap).length > 0 ? overrideMap : undefined,
        idempotencyKey: params.idempotencyKey,
      });

      const updated = getUnifiedRequestForOrg(conn, params.org.id, params.requestId, {
        lat: params.org.lat,
        lng: params.org.lng,
      })!;

      return {
        status: 200,
        body: {
          request: updated,
          alreadyCompleted: res.alreadyCompleted,
          walletBalancePiasters: res.collectorWalletBalancePiasters,
          invoiceNumber: null,
        },
      };
    }
  );
}

/**
 * Computes a straight-line ON-DEMAND route ONLY when an explicit destination (`district` or `requestId`)
 * is provided. Refuses requests with no destination (no pre-built daily route).
 */
export function computeOnDemandCollectorRoute(
  conn: DatabaseSync,
  org: CollectorOrgProfileDTO,
  params: { district?: string; requestId?: string }
) {
  const origin = {
    lat: org.lat ?? 30.0444,
    lng: org.lng ?? 31.2357,
    label: org.orgName,
  };

  if (params.requestId) {
    const req = getUnifiedRequestForOrg(conn, org.id, params.requestId, origin);
    if (!req) {
      throw serviceError(404, 'الطلب غير موجود.', 'Request not found.', 'NOT_FOUND');
    }
    return {
      targetType: 'request' as const,
      targetId: req.id,
      route: buildOnDemandRoute(origin, {
        lat: req.lat,
        lng: req.lng,
        label: req.sellerName,
      }),
    };
  }

  if (params.district) {
    const district = findDistrictByKeyOrName(params.district);
    if (!district) {
      throw serviceError(404, 'المنطقة غير موجودة.', 'District not found.', 'DISTRICT_NOT_FOUND');
    }
    const areas = listOpenAreas(conn, origin);
    const match = areas.find((a) => a.districtKey === district.key);
    return {
      targetType: 'area' as const,
      targetId: district.key,
      route: buildOnDemandRoute(origin, {
        lat: match?.lat ?? district.lat,
        lng: match?.lng ?? district.lng,
        label: district.nameAr,
      }),
    };
  }

  throw serviceError(
    400,
    'اختر منطقة أو طلباً محدداً لحساب المسار المباشر.',
    'Specify a chosen district or requestId to compute an on-demand route.',
    'TARGET_REQUIRED'
  );
}

// =========================================================================
// FLEET (DRIVERS & VEHICLES)
// =========================================================================

export function createDriver(
  conn: DatabaseSync,
  orgId: string,
  input: ValidatedDriverInput
): CollectorDriverDTO {
  return runInTransaction(() => {
    const id = newId('drv');
    const now = new Date().toISOString();
    conn
      .prepare(`
        INSERT INTO collector_drivers
        (id, org_id, name, mobile, vehicle_type, vehicle_plate, active, completed_jobs_count, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?, ?)
      `)
      .run(id, orgId, input.name, input.mobile, input.vehicleType, input.vehiclePlate, now, now);
    return getDriverByIdForOrg(conn, orgId, id)!;
  }, conn);
}

export function updateDriver(
  conn: DatabaseSync,
  orgId: string,
  driverId: string,
  patch: Partial<ValidatedDriverInput> & { active?: boolean }
): CollectorDriverDTO {
  return runInTransaction(() => {
    const existing = getDriverByIdForOrg(conn, orgId, driverId);
    if (!existing) {
      throw serviceError(404, 'السائق غير موجود.', 'Driver not found.', 'NOT_FOUND');
    }
    const now = new Date().toISOString();
    conn
      .prepare(`
        UPDATE collector_drivers
        SET name = ?, mobile = ?, vehicle_type = ?, vehicle_plate = ?, active = ?, updated_at = ?
        WHERE id = ? AND org_id = ?
      `)
      .run(
        patch.name ?? existing.name,
        patch.mobile ?? existing.mobile,
        patch.vehicleType ?? existing.vehicleType,
        patch.vehiclePlate !== undefined ? patch.vehiclePlate : existing.vehiclePlate,
        patch.active !== undefined ? (patch.active ? 1 : 0) : existing.active ? 1 : 0,
        now,
        driverId,
        orgId
      );
    return getDriverByIdForOrg(conn, orgId, driverId)!;
  }, conn);
}

// =========================================================================
// OPTIONAL MANUAL ROUND DISPATCH TOOL
// =========================================================================

export function startOrUpdateRound(
  conn: DatabaseSync,
  params: {
    org: CollectorOrgProfileDTO;
    roundId?: string;
    title?: string;
    stops: ManualRoundStop[];
    status?: 'active' | 'completed' | 'cancelled';
    idempotencyKey: string;
    requestBody: unknown;
  }
) {
  return runIdempotentTransaction(
    conn,
    {
      key: params.idempotencyKey,
      userId: params.org.userId,
      route: params.roundId
        ? `PATCH /api/v1/collector/rounds/${params.roundId}`
        : 'POST /api/v1/collector/rounds',
      requestBody: params.requestBody,
    },
    () => {
      const now = new Date().toISOString();
      let round: CollectorRoundDTO;

      if (params.roundId) {
        const existing = getRoundByIdForOrg(conn, params.org.id, params.roundId);
        if (!existing) {
          throw serviceError(404, 'الجولة غير موجودة.', 'Round not found.', 'NOT_FOUND');
        }
        const nextStatus = params.status ?? existing.status;
        const nextTitle = (params.title ?? existing.title).slice(0, 100);
        conn
          .prepare(`
            UPDATE collector_rounds
            SET title = ?, status = ?, stops_json = ?, updated_at = ?
            WHERE id = ? AND org_id = ?
          `)
          .run(nextTitle, nextStatus, JSON.stringify(params.stops), now, existing.id, params.org.id);
        round = getRoundByIdForOrg(conn, params.org.id, existing.id)!;
      } else {
        // Close any previous active round cleanly before starting a new manual round
        const prev = getActiveRoundForOrg(conn, params.org.id);
        if (prev) {
          conn
            .prepare("UPDATE collector_rounds SET status = 'completed', updated_at = ? WHERE id = ?")
            .run(now, prev.id);
        }
        const id = newId('rnd');
        const title = (params.title ?? '').trim().slice(0, 100) || `جولة ${now.slice(0, 10)}`;
        conn
          .prepare(`
            INSERT INTO collector_rounds (id, org_id, title, status, stops_json, created_at, updated_at)
            VALUES (?, ?, ?, 'active', ?, ?, ?)
          `)
          .run(id, params.org.id, title, JSON.stringify(params.stops), now, now);
        round = getRoundByIdForOrg(conn, params.org.id, id)!;
      }

      const route = buildManualRoundRoute(
        { lat: params.org.lat ?? 30.0444, lng: params.org.lng ?? 31.2357 },
        round.stops
      );

      return {
        status: params.roundId ? 200 : 201,
        body: { round, route },
      };
    }
  );
}

// =========================================================================
// WALLET (WITHDRAWAL 0.5% COMMISSION + SIMULATED TOP-UP)
// =========================================================================

export function withdrawCollectorWallet(
  conn: DatabaseSync,
  params: {
    userId: string;
    amountPiasters: number;
    method: WithdrawMethod;
    idempotencyKey: string;
    requestBody: unknown;
  }
) {
  return runIdempotentTransaction(
    conn,
    {
      key: params.idempotencyKey,
      userId: params.userId,
      route: 'POST /api/v1/collector/wallet/withdraw',
      requestBody: params.requestBody,
    },
    () => {
      const calc = calculateWithdrawalPiasters(params.amountPiasters);
      const entry = appendWalletLedgerEntry(conn, {
        userId: params.userId,
        type: 'withdrawal',
        amountPiasters: -calc.grossPiasters,
        commissionPiasters: calc.commissionPiasters,
        netAmountPiasters: -calc.netPiasters,
        method: params.method,
        status: 'completed',
        note: `Withdraw via ${params.method}`,
        reference: `col_wd_${Date.now()}`,
        idempotencyKey: params.idempotencyKey,
      });

      return {
        status: 201,
        body: {
          transaction: {
            id: entry.id,
            type: 'withdrawal',
            amountPiasters: entry.amountPiasters,
            commissionPiasters: entry.commissionPiasters,
            netAmountPiasters: entry.netAmountPiasters,
            balanceAfterPiasters: entry.balanceAfterPiasters,
            method: params.method,
            createdAt: entry.createdAt,
          },
          withdrawal: {
            id: entry.id,
            grossPiasters: calc.grossPiasters,
            commissionPiasters: calc.commissionPiasters,
            netPiasters: calc.netPiasters,
            method: params.method,
            createdAt: entry.createdAt,
          },
          withdrawalPreview: calc,
          walletBalancePiasters: entry.balanceAfterPiasters,
          balancePiasters: entry.balanceAfterPiasters,
        },
      };
    }
  );
}

export function topupCollectorWallet(
  conn: DatabaseSync,
  params: {
    userId: string;
    amountPiasters: number;
    method: string;
    idempotencyKey: string;
    requestBody: unknown;
  }
) {
  return runIdempotentTransaction(
    conn,
    {
      key: params.idempotencyKey,
      userId: params.userId,
      route: 'POST /api/v1/collector/wallet/topup',
      requestBody: params.requestBody,
    },
    () => {
      const entry = appendWalletLedgerEntry(conn, {
        userId: params.userId,
        type: 'topup',
        amountPiasters: params.amountPiasters,
        commissionPiasters: 0,
        netAmountPiasters: params.amountPiasters,
        method: params.method,
        status: 'completed',
        note: `Wallet top-up (${params.method})`,
        reference: `col_topup_${Date.now()}`,
        idempotencyKey: params.idempotencyKey,
      });

      return {
        status: 201,
        body: {
          transaction: {
            id: entry.id,
            type: 'topup',
            amountPiasters: entry.amountPiasters,
            balanceAfterPiasters: entry.balanceAfterPiasters,
            method: params.method,
            createdAt: entry.createdAt,
          },
          creditedPiasters: params.amountPiasters,
          transactionId: entry.id,
          walletBalancePiasters: entry.balanceAfterPiasters,
          balancePiasters: entry.balanceAfterPiasters,
        },
      };
    }
  );
}

// =========================================================================
// REPORTS (UTF-8 BOM CSV)
// =========================================================================

export function buildCollectorReportCsv(
  conn: DatabaseSync,
  org: CollectorOrgProfileDTO,
  month: string,
  lang: 'ar' | 'en'
): string {
  const report = getCollectorReportData(conn, org, month);
  const headers =
    lang === 'en'
      ? [
          'Date',
          'Request ID',
          'Source',
          'District',
          'Seller',
          'Driver',
          'Material',
          'Quantity',
          'Unit',
          'Weight (kg)',
          'Earnings (EGP)',
        ]
      : [
          'التاريخ',
          'رقم الطلب',
          'المصدر',
          'المنطقة',
          'العميل',
          'السائق',
          'الخامة',
          'الكمية',
          'الوحدة',
          'الوزن (كجم)',
          'المكسب (ج.م)',
        ];

  const rows = report.rows.map((r) => [
    r.date,
    r.requestId,
    r.source === 'business'
      ? lang === 'en'
        ? 'Restaurant / Shop'
        : 'مطعم / محل'
      : lang === 'en'
        ? 'Citizen'
        : 'مواطن',
    lang === 'en' ? r.districtEn : r.districtAr,
    r.sellerName,
    r.driverName,
    lang === 'en' ? r.materialEn : r.materialAr,
    r.quantity,
    r.unit,
    r.weightKg,
    formatEgp(r.earningsPiasters),
  ]);

  return buildUtf8BomCsv(headers, rows);
}

// =========================================================================
// ACCOUNT PROFILE, PASSWORD & ONE-TAP ACCOUNT DELETION (WITH LEDGER ANONYMIZATION)
// =========================================================================

export function updateCollectorOrgProfile(
  conn: DatabaseSync,
  org: CollectorOrgProfileDTO,
  patch: {
    orgName?: string;
    kind?: CollectorOrgKind;
    responsibleName?: string;
    commercialRegister?: string | null;
    address?: string;
    lat?: number | null;
    lng?: number | null;
    language?: 'ar' | 'en';
  }
): CollectorOrgProfileDTO {
  return runInTransaction(() => {
    const now = new Date().toISOString();
    const nextAddress = patch.address !== undefined ? patch.address.trim() : org.address;
    const nextLat = patch.lat !== undefined ? patch.lat : org.lat;
    const nextLng = patch.lng !== undefined ? patch.lng : org.lng;
    const districtMeta = extractDistrictFromAddress(nextAddress, nextLat, nextLng);

    conn
      .prepare(`
        UPDATE collector_orgs
        SET org_name = ?, kind = ?, responsible_name = ?, commercial_register = ?,
            address = ?, district = ?, lat = ?, lng = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        patch.orgName?.trim() || org.orgName,
        patch.kind ?? org.kind,
        patch.responsibleName?.trim() || org.responsibleName,
        patch.commercialRegister !== undefined ? patch.commercialRegister : org.commercialRegister,
        nextAddress,
        districtMeta.key,
        nextLat ?? districtMeta.lat,
        nextLng ?? districtMeta.lng,
        now,
        org.id
      );

    if (patch.language || patch.address !== undefined || patch.lat !== undefined || patch.lng !== undefined) {
      conn
        .prepare('UPDATE users SET address = ?, lat = ?, lng = ?, language = COALESCE(?, language) WHERE id = ?')
        .run(
          nextAddress,
          nextLat ?? districtMeta.lat,
          nextLng ?? districtMeta.lng,
          patch.language ?? null,
          org.userId
        );
    }

    return getCollectorOrgById(conn, org.id)!;
  }, conn);
}

export function changeCollectorPassword(
  conn: DatabaseSync,
  userId: string,
  currentPassword: string,
  newPassword: string,
  keepSessionTokenHash?: string
): void {
  const row = conn
    .prepare('SELECT password_hash FROM users WHERE id = ?')
    .get(userId) as { password_hash: string } | undefined;
  if (!row || !verifyPassword(currentPassword, String(row.password_hash))) {
    throw serviceError(
      401,
      'كلمة المرور الحالية غير صحيحة.',
      'Current password is incorrect.',
      'INVALID_PASSWORD'
    );
  }
  runInTransaction(() => {
    conn
      .prepare('UPDATE users SET password_hash = ? WHERE id = ?')
      .run(hashPassword(newPassword), userId);
    if (keepSessionTokenHash) {
      conn
        .prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?')
        .run(userId, keepSessionTokenHash);
    } else {
      conn.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
    }
  }, conn);
}

export function deleteCollectorAccount(
  conn: DatabaseSync,
  org: CollectorOrgProfileDTO
): void {
  runInTransaction(() => {
    const anonId = `anon_${org.userId.slice(-8)}_${Date.now().toString(36)}`;
    // Preserve immutable financial ledger rows while scrubbing PII user_id
    conn
      .prepare('UPDATE wallet_transactions SET user_id = ? WHERE user_id = ?')
      .run(anonId, org.userId);
    // Detach organisation name from historical requests safely
    conn
      .prepare(
        "UPDATE business_disposal_requests SET collector_org_id = NULL, assigned_driver_id = NULL WHERE collector_org_id = ?"
      )
      .run(org.id);
    conn
      .prepare(
        "UPDATE sell_requests SET collector_org_id = NULL, assigned_driver_id = NULL WHERE collector_org_id = ?"
      )
      .run(org.id);
    conn.prepare('DELETE FROM sessions WHERE user_id = ?').run(org.userId);
    conn.prepare('DELETE FROM users WHERE id = ?').run(org.userId);
  }, conn);
}
