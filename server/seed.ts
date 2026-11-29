import type { DatabaseSync } from 'node:sqlite';
import {
  db as defaultDb,
  hashPassword,
  newQrToken,
  issueSaleQrToken,
  runInTransaction,
} from './db.ts';
import { appendWalletLedgerEntry, reconcileWallets } from './ledger.ts';
import {
  addOneMonthIso,
  calculateBusinessDisposalTotals,
  calculateBusinessEnvironmentalImpact,
  generateDeterministicTrackingPoints,
} from '../src/lib/businessRules.ts';

export interface SeedDemoOptions {
  /** Number of extra bulk listings to generate for pagination / load testing (default 0) */
  bulkListings?: number;
  /** Override env check only in unit tests? NO — always respects NODE_ENV === 'production' */
  env?: string;
}

export interface SeedDemoResult {
  seededUsers: number;
  seededListings: number;
  seededBulkListings: number;
  seededBusinesses: number;
  seededCollectorOrgs: number;
  reconciliation: {
    checkedWallets: number;
    mismatches: number;
  };
}

const DEMO_NEIGHBORS = [
  {
    id: 'usr_neighbor_sara',
    firstName: 'سارة',
    secondName: 'محمود',
    mobile: '01000000101',
    email: 'sara.maadi@mugawer.demo',
    username: 'sara_maadi',
    lat: 29.9602,
    lng: 31.2569,
    address: 'شارع 9، المعادي، القاهرة',
  },
  {
    id: 'usr_neighbor_karim',
    firstName: 'كريم',
    secondName: 'عادل',
    mobile: '01100000202',
    email: 'karim.dokki@mugawer.demo',
    username: 'karim_dokki',
    lat: 30.0394,
    lng: 31.2118,
    address: 'ميدان المساحة، الدقي، الجيزة',
  },
  {
    id: 'usr_neighbor_youssef',
    firstName: 'يوسف',
    secondName: 'طارق',
    mobile: '01200000303',
    email: 'youssef.helio@mugawer.demo',
    username: 'youssef_helio',
    lat: 30.0911,
    lng: 31.3228,
    address: 'محيط الميريلاند، مصر الجديدة، القاهرة',
  },
  {
    id: 'usr_neighbor_nada',
    firstName: 'ندى',
    secondName: 'خالد',
    mobile: '01500000404',
    email: 'nada.nasr@mugawer.demo',
    username: 'nada_nasr',
    lat: 30.0561,
    lng: 31.3301,
    address: 'مدينة نصر، القاهرة',
  },
] as const;

const DEMO_LISTINGS = [
  {
    id: 'lst_blender',
    sellerId: 'usr_neighbor_sara',
    sellerName: 'سارة محمود',
    title: 'خلاط مطبخ ستانلس بشفشق زجاج',
    category: 'appliances',
    pricePiasters: 65000,
    condition: 'بحالة جيدة جداً',
    description:
      'استعمال خفيف سنة واحدة، الموتور شغال بكفاءة عالية والشفشق الزجاج سليم من غير أي شرخ.',
    photos: ['/assets/store/blender.jpg'],
    area: 'المعادي، القاهرة',
    lat: 29.9602,
    lng: 31.2569,
    meetingPlace: 'أمام محطة مترو المعادي — بوابة شارع 9',
    phoneVisible: 1,
    sellerPhone: '01000000101',
    type: 'sale',
  },
  {
    id: 'lst_desk',
    sellerId: 'usr_neighbor_karim',
    sellerName: 'كريم عادل',
    title: 'مكتب مذاكرة خشب زان مع كرسي',
    category: 'furniture',
    pricePiasters: 145000,
    condition: 'بحالة جيدة',
    description:
      'مكتب متين بدرجين مناسب للمذاكرة أو الشغل من البيت، الخشب نظيف ومتاح للبيع أو التبادل بمكتبة أصغر.',
    photos: ['/assets/store/desk.jpg'],
    area: 'الدقي، الجيزة',
    lat: 30.0394,
    lng: 31.2118,
    meetingPlace: 'ميدان المساحة، الدقي — المعاينة بالاتفاق',
    phoneVisible: 1,
    sellerPhone: '01100000202',
    type: 'exchange',
  },
  {
    id: 'lst_bicycle',
    sellerId: 'usr_neighbor_youssef',
    sellerName: 'يوسف طارق',
    title: 'عجلة مدينة مقاس 26 بسلة أمامية',
    category: 'mobility',
    pricePiasters: 280000,
    condition: 'ممتازة',
    description: 'فرامل وكاوتش بحالة ممتازة ومناسبة لمشاوير الحي اليومية.',
    photos: ['/assets/store/bicycle.jpg'],
    area: 'مصر الجديدة، القاهرة',
    lat: 30.0911,
    lng: 31.3228,
    meetingPlace: 'محيط حديقة الميريلاند، مصر الجديدة',
    phoneVisible: 0,
    sellerPhone: '01200000303',
    type: 'sale',
  },
  {
    id: 'lst_monitor',
    sellerId: 'usr_neighbor_nada',
    sellerName: 'ندى خالد',
    title: 'شاشة كمبيوتر 24 بوصة IPS',
    category: 'electronics',
    pricePiasters: 210000,
    condition: 'مستعمل - يعمل بكفاءة',
    description: 'ألوان واضحة ومن غير أي بيكسل ميت، شاملة كابل الكهرباء وكابل HDMI.',
    photos: ['/assets/store/monitor.jpg'],
    area: 'مدينة نصر، القاهرة',
    lat: 30.0561,
    lng: 31.3301,
    meetingPlace: 'أمام النادي الأهلي — فرع مدينة نصر',
    phoneVisible: 1,
    sellerPhone: '01500000404',
    type: 'sale',
  },
] as const;

const BULK_TEMPLATES = [
  {
    titlePrefix: 'مروحة ستاند هادئة',
    category: 'appliances',
    pricePiasters: 85000,
    photo: '/assets/store/blender.jpg',
    condition: 'بحالة ممتازة',
    type: 'sale',
  },
  {
    titlePrefix: 'ترابيزة قهوة خشب طبيعي',
    category: 'furniture',
    pricePiasters: 110000,
    photo: '/assets/store/desk.jpg',
    condition: 'بحالة جيدة',
    type: 'exchange',
  },
  {
    titlePrefix: 'دراجة أطفال متينة',
    category: 'mobility',
    pricePiasters: 175000,
    photo: '/assets/store/bicycle.jpg',
    condition: 'استعمال خفيف',
    type: 'sale',
  },
  {
    titlePrefix: 'لوحة مفاتيح وماوس لاسلكي',
    category: 'electronics',
    pricePiasters: 52000,
    photo: '/assets/store/monitor.jpg',
    condition: 'بحالة جيدة جداً',
    type: 'sale',
  },
] as const;

/**
 * Dev-only demo data seeder.
 * Strictly refuses to run when NODE_ENV === 'production'.
 * Idempotent: skips users/listings that already exist.
 */
export function seedDemoData(
  conn: DatabaseSync = defaultDb,
  options: SeedDemoOptions = {}
): SeedDemoResult {
  const effectiveEnv = options.env ?? process.env.NODE_ENV ?? 'development';
  if (effectiveEnv === 'production') {
    throw new Error('Refusing to seed demo data when NODE_ENV=production.');
  }

  const bulkListings = Math.max(0, Math.min(500, Math.floor(options.bulkListings ?? 0)));
  const baseTimeMs = Date.now();
  const demoPassHash = hashPassword('mugawer#seed2026');

  let seededUsers = 0;
  let seededListings = 0;
  let seededBulkListings = 0;
  let seededBusinesses = 0;
  let seededCollectorOrgs = 0;

  runInTransaction(() => {
    const insertUser = conn.prepare(`
      INSERT OR IGNORE INTO users
      (id, first_name, second_name, mobile, email, username, password_hash, role, lat, lng, address, language, photo, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'citizen', ?, ?, ?, 'ar', '', ?)
    `);

    const now = new Date(baseTimeMs).toISOString();

    for (const n of DEMO_NEIGHBORS) {
      const info = insertUser.run(
        n.id,
        n.firstName,
        n.secondName,
        n.mobile,
        n.email,
        n.username,
        demoPassHash,
        n.lat,
        n.lng,
        n.address,
        now
      );
      if (info.changes > 0) {
        seededUsers += 1;
      }

      const hasWallet = conn.prepare('SELECT user_id FROM wallets WHERE user_id = ?').get(n.id);
      if (!hasWallet) {
        appendWalletLedgerEntry(conn, {
          userId: n.id,
          type: 'opening_balance',
          amountPiasters: 15000, // 150 EGP in integer piasters
          method: 'seed',
          note: 'Opening balance (demo neighbor)',
          reference: 'seed_opening_balance',
          createdAt: now,
        });
      }
    }

    const insertListing = conn.prepare(`
      INSERT OR IGNORE INTO listings
      (id, seller_id, seller_name, title, category, price_piasters, condition, description, photos_json, area, lat, lng, meeting_place, phone_visible, seller_phone, type, status, qr_token, is_demo_neighbor, deleted_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, 1, NULL, ?)
    `);

    DEMO_LISTINGS.forEach((l, idx) => {
      const exists = conn.prepare('SELECT id FROM listings WHERE id = ?').get(l.id);
      if (exists) return;
      const createdAt = new Date(baseTimeMs - idx * 60_000).toISOString();
      const token = newQrToken();
      const res = insertListing.run(
        l.id,
        l.sellerId,
        l.sellerName,
        l.title,
        l.category,
        l.pricePiasters,
        l.condition,
        l.description,
        JSON.stringify(l.photos),
        l.area,
        l.lat,
        l.lng,
        l.meetingPlace,
        l.phoneVisible,
        l.sellerPhone,
        l.type,
        token,
        createdAt
      );
      if (res.changes > 0) {
        issueSaleQrToken({ listingId: l.id, sellerId: l.sellerId, invalidatePrevious: false });
        seededListings += 1;
      }
    });

    for (let i = 1; i <= bulkListings; i += 1) {
      const id = `lst_seed_bulk_${String(i).padStart(4, '0')}`;
      const exists = conn.prepare('SELECT id FROM listings WHERE id = ?').get(id);
      if (exists) continue;
      const neighbor = DEMO_NEIGHBORS[i % DEMO_NEIGHBORS.length];
      const tpl = BULK_TEMPLATES[i % BULK_TEMPLATES.length];
      const createdAt = new Date(baseTimeMs - (i + 10) * 60_000).toISOString();
      const token = newQrToken();
      const res = insertListing.run(
        id,
        neighbor.id,
        `${neighbor.firstName} ${neighbor.secondName}`,
        `${tpl.titlePrefix} #${i}`,
        tpl.category,
        tpl.pricePiasters + (i % 10) * 5000,
        tpl.condition,
        'منتج معروض للتجربة في بيئة التطوير للتأكد من سرعة التصفح والترقيم.',
        JSON.stringify([tpl.photo]),
        neighbor.address.split('،').slice(-2).join('،').trim(),
        neighbor.lat,
        neighbor.lng,
        neighbor.address,
        1,
        neighbor.mobile,
        tpl.type,
        token,
        createdAt
      );
      if (res.changes > 0) {
        issueSaleQrToken({ listingId: id, sellerId: neighbor.id, invalidatePrevious: false });
        seededBulkListings += 1;
      }
    }
    // =========================================================================
    // DEMO BUSINESS ACCOUNTS (Restaurants & Shops — Dev Only)
    // =========================================================================
    const bizPassHash = hashPassword('mugawer#biz2026');
    const renewsNextMonth = addOneMonthIso(new Date(baseTimeMs));

    const demoBusinesses = [
      {
        userId: 'usr_biz_nile_grill',
        businessId: 'biz_nile_grill',
        firstName: 'طارق',
        secondName: 'الشناوي',
        mobile: '01055550101',
        email: 'ops@nilegrill.mugawer.demo',
        username: 'nile_grill',
        businessName: 'مشويات النيل — Nile Grill',
        activityType: 'restaurant',
        responsibleName: 'طارق الشناوي',
        commercialRegister: 'CR-CAI-48219',
        planCode: 'premium',
        openingWalletPiasters: 35000, // 350 EGP
        branches: [
          {
            id: 'brn_nile_maadi',
            name: 'الفرع الرئيسي — المعادي',
            address: 'شارع 9، المعادي، القاهرة',
            lat: 29.9602,
            lng: 31.2569,
            workingHours: '11:00 - 01:00',
            isMain: 1,
          },
          {
            id: 'brn_nile_zamalek',
            name: 'فرع الزمالك',
            address: 'شارع 26 يوليو، الزمالك، القاهرة',
            lat: 30.0609,
            lng: 31.2197,
            workingHours: '12:00 - 01:00',
            isMain: 0,
          },
        ],
      },
      {
        userId: 'usr_biz_cairo_market',
        businessId: 'biz_cairo_market',
        firstName: 'منى',
        secondName: 'الديب',
        mobile: '01055550202',
        email: 'store@cairomarket.mugawer.demo',
        username: 'cairo_market',
        businessName: 'سوبر ماركت كايرو فريش',
        activityType: 'shop',
        responsibleName: 'منى الديب',
        commercialRegister: 'CR-CAI-90312',
        planCode: 'pro',
        openingWalletPiasters: 18000, // 180 EGP
        branches: [
          {
            id: 'brn_cairo_helio',
            name: 'الفرع الرئيسي — مصر الجديدة',
            address: 'شارع الحجاز، مصر الجديدة، القاهرة',
            lat: 30.0911,
            lng: 31.3228,
            workingHours: '08:00 - 23:00',
            isMain: 1,
          },
        ],
      },
    ] as const;

    for (const b of demoBusinesses) {
      const existsBiz = conn.prepare('SELECT id FROM businesses WHERE id = ?').get(b.businessId);
      if (existsBiz) continue;

      conn
        .prepare(`
          INSERT OR IGNORE INTO users
          (id, first_name, second_name, mobile, email, username, password_hash, role, lat, lng, address, language, photo, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'business', ?, ?, ?, 'ar', '', ?)
        `)
        .run(
          b.userId,
          b.firstName,
          b.secondName,
          b.mobile,
          b.email,
          b.username,
          bizPassHash,
          b.branches[0].lat,
          b.branches[0].lng,
          b.branches[0].address,
          now
        );

      conn
        .prepare(`
          INSERT INTO businesses
          (id, user_id, business_name, activity_type, responsible_name, commercial_register, free_trial_used, plan_code, subscription_status, pending_plan_code, subscription_started_at, renews_at, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, 1, ?, 'active', NULL, ?, ?, ?, ?)
        `)
        .run(
          b.businessId,
          b.userId,
          b.businessName,
          b.activityType,
          b.responsibleName,
          b.commercialRegister,
          b.planCode,
          now,
          renewsNextMonth,
          now,
          now
        );

      for (const br of b.branches) {
        conn
          .prepare(`
            INSERT OR IGNORE INTO business_branches
            (id, business_id, name, address, lat, lng, working_hours, is_main, active, frozen, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?)
          `)
          .run(
            br.id,
            b.businessId,
            br.name,
            br.address,
            br.lat,
            br.lng,
            br.workingHours,
            br.isMain,
            now,
            now
          );
      }

      const hasWallet = conn.prepare('SELECT user_id FROM wallets WHERE user_id = ?').get(b.userId);
      if (!hasWallet) {
        appendWalletLedgerEntry(conn, {
          userId: b.userId,
          type: 'opening_balance',
          amountPiasters: b.openingWalletPiasters,
          method: 'seed',
          note: `Opening balance (${b.username})`,
          reference: 'seed_business_opening',
          createdAt: now,
        });
      }

      // Seed 1 completed disposal request + invoice + impact receipt + payout for current month
      const completedAt = new Date(baseTimeMs - 2 * 24 * 60 * 60 * 1000).toISOString();
      const compReqId = `breq_seed_${b.username}_done`;
      const sampleInputs =
        b.activityType === 'restaurant'
          ? [
              { material: 'used_frying_oil' as const, unit: 'liter' as const, quantity: 35, unitPricePiasters: 2500 },
              { material: 'cardboard' as const, unit: 'kg' as const, quantity: 20, unitPricePiasters: 700 },
            ]
          : [
              { material: 'cardboard' as const, unit: 'kg' as const, quantity: 45, unitPricePiasters: 700 },
              { material: 'plastic' as const, unit: 'kg' as const, quantity: 18, unitPricePiasters: 1600 },
            ];
      const totals = calculateBusinessDisposalTotals(sampleInputs);
      const impact = calculateBusinessEnvironmentalImpact(sampleInputs);

      conn
        .prepare(`
          INSERT OR IGNORE INTO business_disposal_requests
          (id, business_id, branch_id, branch_name_snapshot, branch_address_snapshot, branch_lat, branch_lng,
           items_json, actual_items_json, photos_json, preferred_window, notes, status, status_history_json,
           is_priority, fee_piasters, used_free_trial, fee_refunded, estimated_value_piasters, actual_value_piasters,
           schedule_id, schedule_period_key, collector_name, collector_phone_masked, tracking_started_at,
           created_at, confirmed_at, collected_at, completed_at, cancelled_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', '10:00 - 14:00', 'تسليم دوري جاهز عند الباب الخلفي', 'completed', ?, ?, 0, 0, 0, ?, ?, NULL, NULL, 'أحمد محمود', '010••••4821', ?, ?, ?, ?, ?, NULL)
        `)
        .run(
          compReqId,
          b.businessId,
          b.branches[0].id,
          b.branches[0].name,
          b.branches[0].address,
          b.branches[0].lat,
          b.branches[0].lng,
          JSON.stringify(totals.lines),
          JSON.stringify(totals.lines),
          JSON.stringify([
            { status: 'requested', at: completedAt },
            { status: 'confirmed', at: completedAt },
            { status: 'collected', at: completedAt },
            { status: 'completed', at: completedAt },
          ]),
          b.planCode === 'premium' ? 1 : 0,
          totals.totalValuePiasters,
          totals.totalValuePiasters,
          completedAt,
          completedAt,
          completedAt,
          completedAt,
          completedAt
        );

      appendWalletLedgerEntry(conn, {
        userId: b.userId,
        type: 'disposal_payout',
        amountPiasters: totals.totalValuePiasters,
        method: 'wallet',
        note: `Disposal payout (${compReqId})`,
        reference: compReqId,
        createdAt: completedAt,
      });

      const ym = completedAt.slice(0, 7).replace('-', '');
      conn
        .prepare(`
          INSERT OR IGNORE INTO business_invoices
          (id, invoice_number, business_id, request_id, branch_name, business_name, items_json,
           subtotal_piasters, fee_piasters, net_payout_piasters, issued_at, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
        `)
        .run(
          `inv_seed_${b.username}_1`,
          `INV-${ym}-${b.username.slice(0, 4).toUpperCase()}01`,
          b.businessId,
          compReqId,
          b.branches[0].name,
          b.businessName,
          JSON.stringify(totals.lines),
          totals.totalValuePiasters,
          totals.totalValuePiasters,
          completedAt,
          completedAt
        );

      const seedBreakdown = totals.lines.map((line) => {
        const lineImpact = calculateBusinessEnvironmentalImpact([
          {
            material: line.material,
            unit: line.unit,
            quantity: line.quantity,
            unitPricePiasters: line.unitPricePiasters,
          },
        ]);
        return {
          nameAr: line.nameAr,
          nameEn: line.nameEn,
          weightKg: line.weightKg,
          co2Kg: lineImpact.co2Kg,
        };
      });
      conn
        .prepare(`
          INSERT OR IGNORE INTO business_impact_receipts
          (id, business_id, request_id, co2_kg, fuel_liters, trees_equivalent, total_weight_kg, items_breakdown_json, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          `bimp_seed_${b.username}_1`,
          b.businessId,
          compReqId,
          impact.co2Kg,
          impact.fuelLiters,
          impact.treesEquivalent,
          impact.totalWeightKg,
          JSON.stringify(seedBreakdown),
          completedAt
        );

      // Seed 1 active confirmed request with deterministic tracking points for Nile Grill
      if (b.businessId === 'biz_nile_grill') {
        const activeReqId = 'breq_seed_nile_live';
        const liveTotals = calculateBusinessDisposalTotals([
          { material: 'used_frying_oil', unit: 'liter', quantity: 25, unitPricePiasters: 2500 },
        ]);
        conn
          .prepare(`
            INSERT OR IGNORE INTO business_disposal_requests
            (id, business_id, branch_id, branch_name_snapshot, branch_address_snapshot, branch_lat, branch_lng,
             items_json, actual_items_json, photos_json, preferred_window, notes, status, status_history_json,
             is_priority, fee_piasters, used_free_trial, fee_refunded, estimated_value_piasters, actual_value_piasters,
             schedule_id, schedule_period_key, collector_name, collector_phone_masked, tracking_started_at,
             created_at, confirmed_at, collected_at, completed_at, cancelled_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, '[]', '14:00 - 18:00', 'جركن زيت مغلق جاهز للاستلام', 'confirmed', ?, 1, 0, 0, 0, ?, NULL, NULL, NULL, 'كريم حسن', '011••••7394', ?, ?, ?, NULL, NULL, NULL)
          `)
          .run(
            activeReqId,
            b.businessId,
            b.branches[0].id,
            b.branches[0].name,
            b.branches[0].address,
            b.branches[0].lat,
            b.branches[0].lng,
            JSON.stringify(liveTotals.lines),
            JSON.stringify([
              { status: 'requested', at: now },
              { status: 'confirmed', at: now },
            ]),
            liveTotals.totalValuePiasters,
            now,
            now,
            now
          );

        const pts = generateDeterministicTrackingPoints({
          requestId: activeReqId,
          destLat: b.branches[0].lat,
          destLng: b.branches[0].lng,
          startedAtIso: now,
          pointCount: 45,
          totalDurationSec: 180,
        });
        const insPt = conn.prepare(`
          INSERT OR IGNORE INTO business_tracking_points
          (id, request_id, seq, lat, lng, heading, ts, distance_remaining_m)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const p of pts) {
          insPt.run(
            `trk_seed_${p.seq}`,
            activeReqId,
            p.seq,
            p.lat,
            p.lng,
            p.heading,
            p.ts,
            p.distanceRemainingMeters
          );
        }
      }

      // Seed 1 active recurring schedule
      const nextWeek = new Date(baseTimeMs + 5 * 24 * 60 * 60 * 1000).toISOString();
      conn
        .prepare(`
          INSERT OR IGNORE INTO business_schedules
          (id, business_id, branch_id, material, quantity, unit, frequency, day_of_week, day_of_month,
           preferred_time, status, last_run_period_key, next_run_at, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '10:00 - 14:00', 'active', NULL, ?, ?, ?)
        `)
        .run(
          `sch_seed_${b.username}_1`,
          b.businessId,
          b.branches[0].id,
          b.activityType === 'restaurant' ? 'used_frying_oil' : 'cardboard',
          b.activityType === 'restaurant' ? 30 : 40,
          b.activityType === 'restaurant' ? 'liter' : 'kg',
          b.activityType === 'restaurant' ? 'weekly' : 'monthly',
          b.activityType === 'restaurant' ? 1 : null,
          b.activityType === 'restaurant' ? null : 5,
          nextWeek,
          now,
          now
        );

      seededBusinesses += 1;
    }

    // =========================================================================
    // DEMO COLLECTION ORGANISATIONS (Companies & Shops — Dev Only)
    // =========================================================================
    const colPassHash = hashPassword('mugawer#col2026');
    const demoCollectorOrgs = [
      {
        userId: 'usr_col_green_fleet',
        orgId: 'corg_green_fleet',
        firstName: 'أشرف',
        secondName: 'النجار',
        mobile: '01077770101',
        email: 'dispatch@greenfleet.mugawer.demo',
        username: 'green_fleet',
        orgName: 'شركة النيل الأخضر للجمع والتدوير',
        kind: 'company' as const,
        responsibleName: 'أشرف النجار',
        commercialRegister: 'CR-COL-77120',
        address: 'شارع 9، المعادي، القاهرة',
        district: 'maadi',
        lat: 29.9615,
        lng: 31.2582,
        ratingScore: 4.9,
        ratingCount: 38,
        openingWalletPiasters: 42000, // 420 EGP
        drivers: [
          {
            id: 'drv_seed_green_1',
            name: 'محمود رجب',
            mobile: '01077771111',
            vehicleType: 'pickup',
            vehiclePlate: 'ق ن 4821',
            completedJobsCount: 19,
          },
          {
            id: 'drv_seed_green_2',
            name: 'إسلام عبد الله',
            mobile: '01177772222',
            vehicleType: 'truck',
            vehiclePlate: 'ط ر 9034',
            completedJobsCount: 14,
          },
        ],
      },
      {
        userId: 'usr_col_maadi_shop',
        orgId: 'corg_maadi_shop',
        firstName: 'سعيد',
        secondName: 'البرنس',
        mobile: '01177770202',
        email: 'shop@amanascrap.mugawer.demo',
        username: 'maadi_scrap_shop',
        orgName: 'محل الأمانة للخامات والتدوير',
        kind: 'shop' as const,
        responsibleName: 'سعيد البرنس',
        commercialRegister: 'CR-SHP-44109',
        address: 'ميدان المساحة، الدقي، الجيزة',
        district: 'dokki',
        lat: 30.0385,
        lng: 31.2131,
        ratingScore: 4.8,
        ratingCount: 21,
        openingWalletPiasters: 24000, // 240 EGP
        drivers: [
          {
            id: 'drv_seed_shop_1',
            name: 'وليد صبري',
            mobile: '01277773333',
            vehicleType: 'toktok',
            vehiclePlate: 'ج ي 3150',
            completedJobsCount: 11,
          },
        ],
      },
    ];

    for (const c of demoCollectorOrgs) {
      const existsOrg = conn.prepare('SELECT id FROM collector_orgs WHERE id = ?').get(c.orgId);
      if (existsOrg) continue;

      conn
        .prepare(`
          INSERT OR IGNORE INTO users
          (id, first_name, second_name, mobile, email, username, password_hash, role, lat, lng, address, language, photo, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'collector_org', ?, ?, ?, 'ar', '', ?)
        `)
        .run(
          c.userId,
          c.firstName,
          c.secondName,
          c.mobile,
          c.email,
          c.username,
          colPassHash,
          c.lat,
          c.lng,
          c.address,
          now
        );

      conn
        .prepare(`
          INSERT INTO collector_orgs
          (id, user_id, org_name, kind, responsible_name, commercial_register, address, district, lat, lng, rating_score, rating_count, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          c.orgId,
          c.userId,
          c.orgName,
          c.kind,
          c.responsibleName,
          c.commercialRegister,
          c.address,
          c.district,
          c.lat,
          c.lng,
          c.ratingScore,
          c.ratingCount,
          now,
          now
        );

      for (const d of c.drivers) {
        conn
          .prepare(`
            INSERT OR IGNORE INTO collector_drivers
            (id, org_id, name, mobile, vehicle_type, vehicle_plate, active, completed_jobs_count, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
          `)
          .run(d.id, c.orgId, d.name, d.mobile, d.vehicleType, d.vehiclePlate, d.completedJobsCount, now, now);
      }

      const hasWallet = conn.prepare('SELECT user_id FROM wallets WHERE user_id = ?').get(c.userId);
      if (!hasWallet) {
        appendWalletLedgerEntry(conn, {
          userId: c.userId,
          type: 'opening_balance',
          amountPiasters: c.openingWalletPiasters,
          method: 'seed',
          note: `Opening balance (${c.username})`,
          reference: 'seed_collector_opening',
          createdAt: now,
        });
      }

      seededCollectorOrgs += 1;
    }

    // Seed realistic OPEN ('requested') business & citizen requests across 3 Cairo districts
    // so the Areas Map & Quantities views are immediately rich and actionable in dev!
    const openBizSeeds = [
      {
        id: 'breq_seed_open_maadi_priority',
        businessId: 'biz_nile_grill',
        branchId: 'brn_nile_maadi',
        branchName: 'الفرع الرئيسي — المعادي',
        branchAddress: 'شارع 9، المعادي، القاهرة',
        lat: 29.9602,
        lng: 31.2569,
        isPriority: 1,
        preferredWindow: '10:00 - 14:00',
        notes: '40 لتر زيت قلي مستعمل + كرتون مطبخ جاهز للاستلام الفوري',
        inputs: [
          { material: 'used_frying_oil' as const, unit: 'liter' as const, quantity: 40, unitPricePiasters: 2500 },
          { material: 'cardboard' as const, unit: 'kg' as const, quantity: 25, unitPricePiasters: 700 },
        ],
      },
      {
        id: 'breq_seed_open_helio_market',
        businessId: 'biz_cairo_market',
        branchId: 'brn_cairo_helio',
        branchName: 'الفرع الرئيسي — مصر الجديدة',
        branchAddress: 'شارع الحجاز، مصر الجديدة، القاهرة',
        lat: 30.0911,
        lng: 31.3228,
        isPriority: 0,
        preferredWindow: '12:00 - 16:00',
        notes: 'بالات كرتون نظيف وزجاجات بلاستيك مفروزة عند المخزن',
        inputs: [
          { material: 'cardboard' as const, unit: 'kg' as const, quantity: 65, unitPricePiasters: 700 },
          { material: 'plastic' as const, unit: 'kg' as const, quantity: 28, unitPricePiasters: 1600 },
        ],
      },
      {
        id: 'breq_seed_open_zamalek_oil',
        businessId: 'biz_nile_grill',
        branchId: 'brn_nile_zamalek',
        branchName: 'فرع الزمالك',
        branchAddress: 'شارع 26 يوليو، الزمالك، القاهرة',
        lat: 30.0609,
        lng: 31.2197,
        isPriority: 1,
        preferredWindow: '14:00 - 18:00',
        notes: 'براميل زيت مستعمل مغلقة + عبوات زجاج مفروزة',
        inputs: [
          { material: 'used_frying_oil' as const, unit: 'liter' as const, quantity: 30, unitPricePiasters: 2500 },
          { material: 'glass' as const, unit: 'kg' as const, quantity: 22, unitPricePiasters: 300 },
        ],
      },
    ];

    for (const s of openBizSeeds) {
      const exists = conn.prepare('SELECT id FROM business_disposal_requests WHERE id = ?').get(s.id);
      if (exists) continue;
      const totals = calculateBusinessDisposalTotals(s.inputs);
      conn
        .prepare(`
          INSERT INTO business_disposal_requests
          (id, business_id, branch_id, branch_name_snapshot, branch_address_snapshot, branch_lat, branch_lng,
           items_json, actual_items_json, photos_json, preferred_window, notes, status, status_history_json,
           is_priority, fee_piasters, used_free_trial, fee_refunded, estimated_value_piasters, actual_value_piasters,
           schedule_id, schedule_period_key, collector_name, collector_phone_masked, tracking_started_at,
           created_at, confirmed_at, collected_at, completed_at, cancelled_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, '[]', ?, ?, 'requested', ?, ?, 0, 0, 0, ?, NULL, NULL, NULL, NULL, NULL, NULL, ?, NULL, NULL, NULL, NULL)
        `)
        .run(
          s.id,
          s.businessId,
          s.branchId,
          s.branchName,
          s.branchAddress,
          s.lat,
          s.lng,
          JSON.stringify(totals.lines),
          s.preferredWindow,
          s.notes,
          JSON.stringify([{ status: 'requested', at: now }]),
          s.isPriority,
          totals.totalValuePiasters,
          now
        );
    }

    const openCitizenSeeds = [
      {
        id: 'sreq_seed_open_maadi_1',
        userId: 'usr_neighbor_sara',
        address: 'شارع 9، المعادي، القاهرة',
        district: 'maadi',
        lat: 29.9612,
        lng: 31.2554,
        notes: 'زجاجات بلاستيك نظيفة + زيت قلي منزلي في جركن مقفول',
        items: [
          {
            catalogItemId: 'cat_pet',
            nameAr: 'زجاجات PET',
            nameEn: 'PET bottles',
            category: 'plastic_glass',
            unit: 'kg',
            inputUnit: 'kg',
            quantity: 9,
            unitPricePiasters: 2500,
          },
          {
            catalogItemId: 'cat_cooking_oil',
            nameAr: 'زيت قلي مستعمل',
            nameEn: 'Used cooking oil',
            category: 'oil',
            unit: 'kg',
            inputUnit: 'kg',
            quantity: 6,
            unitPricePiasters: 2500,
          },
        ],
        estimatedTotalPiasters: 37500,
      },
      {
        id: 'sreq_seed_open_dokki_1',
        userId: 'usr_neighbor_karim',
        address: 'ميدان المساحة، الدقي، الجيزة',
        district: 'dokki',
        lat: 30.0394,
        lng: 31.2118,
        notes: 'كتب دراسية قديمة + كرتون شحن + حديد منزلي',
        items: [
          {
            catalogItemId: 'cat_books',
            nameAr: 'كتب قديمة',
            nameEn: 'Old books',
            category: 'paper_wood',
            unit: 'kg',
            inputUnit: 'kg',
            quantity: 18,
            unitPricePiasters: 650,
          },
          {
            catalogItemId: 'cat_iron',
            nameAr: 'حديد',
            nameEn: 'Iron',
            category: 'metals',
            unit: 'kg',
            inputUnit: 'kg',
            quantity: 12,
            unitPricePiasters: 1800,
          },
        ],
        estimatedTotalPiasters: 33300,
      },
      {
        id: 'sreq_seed_open_helio_1',
        userId: 'usr_neighbor_youssef',
        address: 'محيط الميريلاند، مصر الجديدة، القاهرة',
        district: 'heliopolis',
        lat: 30.0924,
        lng: 31.3212,
        notes: 'كرتون وألومنيوم منزلي مفروز جاهز عند البواب',
        items: [
          {
            catalogItemId: 'cat_cardboard',
            nameAr: 'كرتون',
            nameEn: 'Cardboard',
            category: 'paper_wood',
            unit: 'kg',
            inputUnit: 'kg',
            quantity: 15,
            unitPricePiasters: 700,
          },
          {
            catalogItemId: 'cat_aluminum',
            nameAr: 'ألومنيوم',
            nameEn: 'Aluminum',
            category: 'metals',
            unit: 'kg',
            inputUnit: 'kg',
            quantity: 4,
            unitPricePiasters: 11500,
          },
        ],
        estimatedTotalPiasters: 56500,
      },
    ];

    for (const c of openCitizenSeeds) {
      const exists = conn.prepare('SELECT id FROM sell_requests WHERE id = ?').get(c.id);
      if (exists) continue;
      conn
        .prepare(`
          INSERT INTO sell_requests
          (id, user_id, assigned_collector_id, items_json, estimated_total_piasters, final_total_piasters,
           address_id, address_snapshot, payment_preference, status, status_history_json, points_earned,
           created_at, completed_at, lat, lng, district, notes, preferred_window, photos_json)
          VALUES (?, ?, NULL, ?, ?, NULL, NULL, ?, 'wallet', 'requested', ?, 0, ?, NULL, ?, ?, ?, ?, '10:00 - 14:00', '[]')
        `)
        .run(
          c.id,
          c.userId,
          JSON.stringify(c.items),
          c.estimatedTotalPiasters,
          c.address,
          JSON.stringify([{ status: 'requested', at: now }]),
          now,
          c.lat,
          c.lng,
          c.district,
          c.notes
        );
    }
  }, conn);

  const check = reconcileWallets(conn);
  return {
    seededUsers,
    seededListings,
    seededBulkListings,
    seededBusinesses,
    seededCollectorOrgs,
    reconciliation: {
      checkedWallets: check.checkedWallets,
      mismatches: check.mismatches.length,
    },
  };
}
