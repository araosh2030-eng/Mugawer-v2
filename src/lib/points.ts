// Unused for now, reserved for the future payment flow.

import { WALLET_COMMISSION_RATE, roundMoney } from './pricing';

export const POINTS_PER_REQUEST = 30; // 30 points earned per sell request
export const POINTS_PER_EGP_BLOCK = 100; // 100 points = 5 EGP
export const EGP_PER_POINTS_BLOCK = 5;

export interface PointsRedemptionResult {
  points: number;
  grossEgp: number;
  walletCommissionEgp: number;
  walletNetEgp: number;
}

/**
 * Converts loyalty points to EGP (100 points = 5 EGP) and calculates
 * the 0.5% wallet payout fee when redeemed to cash in wallet.
 */
export function calculatePointsRedemption(rawPoints: number): PointsRedemptionResult {
  const points = Number.isFinite(rawPoints) && rawPoints > 0 ? Math.floor(rawPoints) : 0;
  const grossEgp = roundMoney((points / POINTS_PER_EGP_BLOCK) * EGP_PER_POINTS_BLOCK);
  const walletCommissionEgp = roundMoney(grossEgp * WALLET_COMMISSION_RATE);
  const walletNetEgp = roundMoney(Math.max(0, grossEgp - walletCommissionEgp));

  return {
    points,
    grossEgp,
    walletCommissionEgp,
    walletNetEgp,
  };
}
