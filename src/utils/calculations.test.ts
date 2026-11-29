import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUSINESS_SUBSCRIPTION_PRICES,
  calculateMaterialPayout,
  calculateSellPayout,
} from '../lib/pricing';
import { calculatePointsRedemption } from '../lib/points';
import {
  formatWesternNumber,
  validateEgyptianPhone,
  validateEmail,
  validateRegisterForm,
  validateRiderForm,
} from './calculations';
import { computeCardFloatTiming, computeStickyTop } from '../lib/cardFloat';

test('calculateSellPayout preserves exact 2.5 kg x 45 EGP rounding with 0.5% commission', () => {
  const result = calculateMaterialPayout('cooking_oil', 2.5, 'kg');
  assert.equal(result.weightKg, 2.5);
  assert.equal(result.grossEgp, 112.5);
  assert.equal(result.cashOnPickupEgp, 112.5);
  assert.equal(result.walletCommissionEgp, 0.56);
  assert.equal(result.walletNetEgp, 111.94);
  assert.equal(result.pointsEarned, 30);
});

test('BUSINESS_SUBSCRIPTION_PRICES reflects Pro 50 EGP and Premium 100 EGP', () => {
  assert.equal(BUSINESS_SUBSCRIPTION_PRICES.pro, 50);
  assert.equal(BUSINESS_SUBSCRIPTION_PRICES.premium, 100);
  assert.equal(BUSINESS_SUBSCRIPTION_PRICES.pay_per_request, null);
});

test('calculateSellPayout computes kg payout with 0.5% wallet commission and 30 points', () => {
  const result = calculateSellPayout(45, 4, 'kg');
  assert.equal(result.weightKg, 4);
  assert.equal(result.grossEgp, 180);
  assert.equal(result.cashOnPickupEgp, 180);
  assert.equal(result.walletCommissionEgp, 0.9);
  assert.equal(result.walletNetEgp, 179.1);
  assert.equal(result.pointsEarned, 30);
});

test('calculateSellPayout supports gram-level selling with zero minimum', () => {
  const result = calculateSellPayout(60, 500, 'g');
  assert.equal(result.weightKg, 0.5);
  assert.equal(result.grossEgp, 30);
  assert.equal(result.walletCommissionEgp, 0.15);
  assert.equal(result.walletNetEgp, 29.85);
  assert.equal(result.pointsEarned, 30);
});

test('calculateSellPayout returns zero points for zero or negative weight', () => {
  const zero = calculateSellPayout(12, 0, 'kg');
  assert.equal(zero.grossEgp, 0);
  assert.equal(zero.pointsEarned, 0);

  const negative = calculateSellPayout(12, -5, 'kg');
  assert.equal(negative.grossEgp, 0);
  assert.equal(negative.pointsEarned, 0);
});

test('calculatePointsRedemption uses 100 points = 5 EGP and 0.5% wallet payout fee', () => {
  const result = calculatePointsRedemption(1000);
  assert.equal(result.points, 1000);
  assert.equal(result.grossEgp, 50);
  assert.equal(result.walletCommissionEgp, 0.25);
  assert.equal(result.walletNetEgp, 49.75);

  const hundred = calculatePointsRedemption(100);
  assert.equal(hundred.grossEgp, 5);
  assert.equal(hundred.walletCommissionEgp, 0.03);
  assert.equal(hundred.walletNetEgp, 4.97);
});

test('formatWesternNumber always outputs Western 0-9 digits', () => {
  assert.equal(formatWesternNumber(1250.5), '1,250.5');
  assert.equal(formatWesternNumber(45), '45');
});

test('validateEgyptianPhone and validateEmail enforce realistic formats', () => {
  assert.equal(validateEgyptianPhone('01012345678'), true);
  assert.equal(validateEgyptianPhone('+201112345678'), true);
  assert.equal(validateEgyptianPhone('01555555555'), true);
  assert.equal(validateEgyptianPhone('12345'), false);
  assert.equal(validateEgyptianPhone('01912345678'), false);

  assert.equal(validateEmail('neighbor@mugawer.eg'), true);
  assert.equal(validateEmail('bad-email'), false);
});

test('validateRegisterForm requires company fields only when collector registers as a company', () => {
  const missingCompany = validateRegisterForm({
    method: 'phone',
    fullName: 'أحمد حسن',
    phone: '01012345678',
    email: '',
    password: 'password123',
    role: 'collector',
    isCompany: true,
    companyName: '',
    commercialReg: '',
    district: 'المعادي',
  });
  assert.deepEqual(missingCompany, ['companyName', 'commercialReg']);

  const validCompany = validateRegisterForm({
    method: 'phone',
    fullName: 'أحمد حسن',
    phone: '01012345678',
    email: '',
    password: 'password123',
    role: 'collector',
    isCompany: true,
    companyName: 'شركة النيل للتدوير',
    commercialReg: 'CR-49201',
    district: 'المعادي',
  });
  assert.deepEqual(validCompany, []);
});

test('validateRiderForm catches missing required fields and passes when complete', () => {
  const emptyErrors = validateRiderForm({
    fullName: '',
    phone: '123',
    governorate: '',
    area: '',
    vehicleType: '',
    acceptedSubscriptionNote: false,
  });
  assert.equal(emptyErrors.length, 6);

  const validErrors = validateRiderForm({
    fullName: 'رجب محمود',
    phone: '01212345678',
    governorate: 'القاهرة',
    area: 'المعادي',
    vehicleType: 'tricycle',
    acceptedSubscriptionNote: true,
  });
  assert.deepEqual(validErrors, []);
});

test('computeCardFloatTiming assigns subtle, desynchronized timings across adjacent cards', () => {
  const c0 = computeCardFloatTiming(':r1:', 0);
  const c1 = computeCardFloatTiming(':r2:', 1);
  const c2 = computeCardFloatTiming(':r3:', 2);

  for (const timing of [c0, c1, c2]) {
    assert.ok(timing.durationSec >= 3.5 && timing.durationSec <= 5.5);
    assert.ok(timing.delaySec < 0);
    assert.ok(timing.amplitudePx >= 4 && timing.amplitudePx <= 6);
  }
  assert.notDeepEqual(c0, c1);
  assert.notDeepEqual(c1, c2);
});

test('computeStickyTop anchors short panels at 0 and tall panels at viewportHeight - panelHeight', () => {
  assert.equal(computeStickyTop(640, 900), 0);
  assert.equal(computeStickyTop(768, 768), 0);
  assert.equal(computeStickyTop(1020, 768), -252);
  assert.equal(computeStickyTop(0, 900), 0);
  assert.equal(computeStickyTop(800, 0), 0);
});

