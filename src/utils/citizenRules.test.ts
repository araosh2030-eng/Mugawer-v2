import test from 'node:test';
import assert from 'node:assert/strict';
import {
  POINTS_DISCOUNT_MULTIPLIER,
  calculateEnvironmentalImpact,
  calculatePointsConversion,
  calculatePointsConversionPiasters,
  calculateQrDealSettlement,
  calculateQrDealSettlementPiasters,
  calculateSellRequestTotals,
  calculateSellRequestTotalsPiasters,
  calculateWithdrawal,
  calculateWithdrawalPiasters,
  isSafePhotoSrc,
  isValidEgyptianMobile,
  isValidUsername,
  validateStrongPassword,
} from '../lib/citizenRules';

test('validateStrongPassword enforces 8+ chars and symbol without requiring mixed case', () => {
  assert.equal(validateStrongPassword('short!').valid, false);
  assert.equal(validateStrongPassword('longpassword123').valid, false);
  assert.equal(validateStrongPassword('alllower!').valid, true);
  assert.equal(validateStrongPassword('1234567@').valid, true);
  assert.equal(validateStrongPassword('cairo2026#home').strength, 'strong');
});

test('isValidEgyptianMobile and isValidUsername enforce exact formats', () => {
  assert.equal(isValidEgyptianMobile('01012345678'), true);
  assert.equal(isValidEgyptianMobile('+201112345678'), true);
  assert.equal(isValidEgyptianMobile('01598765432'), true);
  assert.equal(isValidEgyptianMobile('01912345678'), false);
  assert.equal(isValidEgyptianMobile('0101234'), false);

  assert.equal(isValidUsername('ahmed_maadi'), true);
  assert.equal(isValidUsername('ab'), false);
  assert.equal(isValidUsername('bad user!'), false);
});

test('calculatePointsConversion uses 100 pts = 5 EGP cash and configurable 1.4x store discount multiplier', () => {
  assert.equal(POINTS_DISCOUNT_MULTIPLIER, 1.4);
  const res = calculatePointsConversion(2000);
  assert.equal(res.cashEgp, 100);
  assert.equal(res.discountEgp, 140);
  assert.equal(res.extraValueEgp, 40);

  const custom = calculatePointsConversion(2000, 1.5);
  assert.equal(custom.discountEgp, 150);
});

test('calculateWithdrawal applies 0.5% commission on withdrawals only (exact integer piasters, Round Half Up)', () => {
  const res = calculateWithdrawal(200);
  assert.equal(res.commission, 1);
  assert.equal(res.netAmount, 199);

  // 112.50 EGP = 11250 piasters -> 0.5% = 56.25 piasters -> Round Half Up = 56 piasters (0.56 EGP)
  const odd = calculateWithdrawal(112.5);
  assert.equal(odd.commission, 0.56);
  assert.equal(odd.netAmount, 111.94);

  // Exact half-piaster boundary: 101 EGP = 10100 piasters -> 0.5% = 50.5 piasters -> Round Half Up = 51 piasters
  const halfBoundary = calculateWithdrawalPiasters(10100);
  assert.equal(halfBoundary.grossPiasters, 10100);
  assert.equal(halfBoundary.commissionPiasters, 51);
  assert.equal(halfBoundary.netPiasters, 10049);
});

test('calculateSellRequestTotals and calculateEnvironmentalImpact handle kg, g, and pieces in integer piasters', () => {
  const items = [
    {
      catalogItemId: 'oil',
      nameAr: 'زيت قلي مستعمل',
      nameEn: 'Used cooking oil',
      category: 'oil' as const,
      unit: 'kg' as const,
      inputUnit: 'kg' as const,
      quantity: 2,
      unitPricePiasters: 4500,
    },
    {
      catalogItemId: 'copper',
      nameAr: 'نحاس',
      nameEn: 'Copper',
      category: 'metals' as const,
      unit: 'kg' as const,
      inputUnit: 'g' as const,
      quantity: 500,
      unitPricePiasters: 28000,
    },
    {
      catalogItemId: 'appliance',
      nameAr: 'أجهزة منزلية',
      nameEn: 'Home appliance',
      category: 'electronics' as const,
      unit: 'piece' as const,
      inputUnit: 'piece' as const,
      quantity: 1,
      unitPricePiasters: 12000,
    },
  ];

  const totalsPiasters = calculateSellRequestTotalsPiasters(items);
  assert.equal(totalsPiasters.estimatedTotalPiasters, 35000); // 9000 + 14000 + 12000
  assert.equal(totalsPiasters.totalWeightKg, 8.5); // 2 + 0.5 + 6
  assert.equal(totalsPiasters.totalPieces, 1);

  const totals = calculateSellRequestTotals(items);
  assert.equal(totals.estimatedTotal, 350);

  const impact = calculateEnvironmentalImpact(items);
  assert.ok(impact.co2Kg > 40);
  assert.ok(impact.fuelLiters > 10);
  assert.ok(impact.treesEquivalent > 0.5);
});

test('calculateQrDealSettlement and integer piasters settlement credit seller wallet and award 40 pts to both sides', () => {
  const walletPiasters = calculateQrDealSettlementPiasters(65000, 'wallet', 14000);
  assert.equal(walletPiasters.discountAppliedPiasters, 14000);
  assert.equal(walletPiasters.buyerWalletDebitPiasters, 51000);
  assert.equal(walletPiasters.buyerCashDuePiasters, 0);
  assert.equal(walletPiasters.sellerWalletCreditPiasters, 65000);

  const walletWithVoucher = calculateQrDealSettlement(650, 'wallet', 140);
  assert.equal(walletWithVoucher.discountApplied, 140);
  assert.equal(walletWithVoucher.buyerWalletDebit, 510);
  assert.equal(walletWithVoucher.buyerCashDue, 0);
  assert.equal(walletWithVoucher.sellerWalletCredit, 650);
  assert.equal(walletWithVoucher.buyerPointsEarned, 40);
  assert.equal(walletWithVoucher.sellerPointsEarned, 40);

  const cashWithVoucher = calculateQrDealSettlement(650, 'cash', 140);
  assert.equal(cashWithVoucher.discountApplied, 140);
  assert.equal(cashWithVoucher.buyerCashDue, 510);
  assert.equal(cashWithVoucher.buyerWalletDebit, 0);
  assert.equal(cashWithVoucher.sellerWalletCredit, 140);
  assert.equal(cashWithVoucher.buyerPointsEarned, 40);
  assert.equal(cashWithVoucher.sellerPointsEarned, 40);

  const pts = calculatePointsConversionPiasters(2000);
  assert.equal(pts.cashPiasters, 10000);
  assert.equal(pts.discountPiasters, 14000);
  assert.equal(pts.extraValuePiasters, 4000);
});

test('isSafePhotoSrc rejects javascript and html payloads while allowing local assets and image data URIs', () => {
  assert.equal(isSafePhotoSrc('/src/assets/images/store_kitchen_blender_1795709698945.jpg'), true);
  assert.equal(isSafePhotoSrc('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isSafePhotoSrc('javascript:alert(1)'), false);
  assert.equal(isSafePhotoSrc('data:text/html;base64,PHNjcmlwdD4='), false);
  assert.equal(isSafePhotoSrc('/assets/../etc/passwd'), false);
});

test('checkServiceArea allows exact 10 active Egyptian governorates and blocks outside Egypt or inactive governorates like Qena', async () => {
  const {
    ACTIVE_EGYPT_GOVERNORATES,
    SERVICE_AREA_UNAVAILABLE_MESSAGE,
    checkServiceArea,
    isWithinEgyptBounds,
  } = await import('../config/serviceAreas');

  assert.equal(ACTIVE_EGYPT_GOVERNORATES.length, 10);
  assert.equal(SERVICE_AREA_UNAVAILABLE_MESSAGE.ar, 'الخدمة غير متوفرة في هذا الموقع حالياً');
  assert.equal(
    SERVICE_AREA_UNAVAILABLE_MESSAGE.en,
    'The service is not available in this location yet.'
  );

  // All 10 active governorates pass in both AR and EN
  for (const gov of ACTIVE_EGYPT_GOVERNORATES) {
    assert.equal(
      checkServiceArea({ countryCode: 'eg', governorate: gov.nameEn }).allowed,
      true,
      `Expected ${gov.nameEn} to be allowed`
    );
    assert.equal(
      checkServiceArea({ countryCode: 'eg', governorate: gov.nameAr }).allowed,
      true,
      `Expected ${gov.nameAr} to be allowed`
    );
  }

  // Inactive Egyptian governorates (e.g. Qena, Aswan, Luxor) are blocked
  const qenaEn = checkServiceArea({ countryCode: 'eg', governorate: 'Qena Governorate' });
  assert.equal(qenaEn.allowed, false);
  assert.equal(qenaEn.reason, 'inactive_governorate');

  const qenaAr = checkServiceArea({ rawAddressText: 'شارع المحطة، قنا، مصر' });
  assert.equal(qenaAr.allowed, false);
  assert.equal(qenaAr.reason, 'inactive_governorate');

  const aswan = checkServiceArea({ countryCode: 'eg', governorate: 'Aswan' });
  assert.equal(aswan.allowed, false);

  // Outside Egypt is blocked
  const london = checkServiceArea({ countryCode: 'gb', governorate: 'Greater London' });
  assert.equal(london.allowed, false);
  assert.equal(london.reason, 'outside_egypt');

  assert.equal(isWithinEgyptBounds(30.0444, 31.2357), true); // Cairo
  assert.equal(isWithinEgyptBounds(51.5074, -0.1278), false); // London
});

test('RECYCLABLES_CATALOG defines 20 items with realistic EGP prices, image URLs, and lastUpdated date', async () => {
  const { RECYCLABLES_CATALOG, CATALOG_LAST_UPDATED } = await import('../config/recyclablesCatalog');
  const { POINTS_PER_INVITE, INVITE_GOAL_COUNT } = await import('../lib/citizenRules');

  assert.equal(POINTS_PER_INVITE, 10);
  assert.equal(INVITE_GOAL_COUNT, 10);
  assert.match(CATALOG_LAST_UPDATED, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(RECYCLABLES_CATALOG.length, 20);

  for (const item of RECYCLABLES_CATALOG) {
    assert.ok(item.price > 0, `Price must be positive for ${item.id}`);
    assert.match(item.imageUrl, /^https:\/\//, `Image URL must be HTTPS for ${item.id}`);
    assert.ok(item.pricingNote.length > 5, `Pricing note required for ${item.id}`);
  }
});

