import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { BusinessPlanCode, BusinessPlanConfig } from '../config/businessPlans';
import {
  businessApi,
  getFriendlyApiError,
  type BusinessBranch,
  type BusinessMaterialPrice,
  type BusinessProfile,
} from './api';
import { useApp } from '../context/AppContext';
import { useCitizenAuth } from '../citizen/CitizenAuthContext';

interface BusinessContextValue {
  loading: boolean;
  error: string | null;
  business: BusinessProfile | null;
  planConfig: BusinessPlanConfig | null;
  plans: Record<BusinessPlanCode, BusinessPlanConfig> | null;
  branches: BusinessBranch[];
  materials: BusinessMaterialPrice[];
  walletBalancePiasters: number;
  isDevMode: boolean;
  refreshBusiness: () => Promise<void>;
  setWalletBalancePiasters: (val: number) => void;
}

const BusinessContext = createContext<BusinessContextValue | null>(null);

export function BusinessProvider({ children }: { children: React.ReactNode }) {
  const { lang } = useApp();
  const { user, setBalances } = useCitizenAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [business, setBusiness] = useState<BusinessProfile | null>(null);
  const [planConfig, setPlanConfig] = useState<BusinessPlanConfig | null>(null);
  const [plans, setPlans] = useState<Record<BusinessPlanCode, BusinessPlanConfig> | null>(null);
  const [branches, setBranches] = useState<BusinessBranch[]>([]);
  const [materials, setMaterials] = useState<BusinessMaterialPrice[]>([]);
  const [walletBalancePiasters, setWalletBalanceState] = useState(0);
  const [isDevMode, setIsDevMode] = useState(false);

  const setWalletBalancePiasters = useCallback(
    (val: number) => {
      setWalletBalanceState(val);
      setBalances({ walletBalancePiasters: val });
    },
    [setBalances]
  );

  const refreshBusiness = useCallback(async () => {
    if (!user || user.role !== 'business') {
      setBusiness(null);
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const data = await businessApi.me();
      setBusiness(data.business);
      setPlanConfig(data.planConfig);
      setPlans(data.plans);
      setBranches(data.branches);
      setMaterials(data.materials);
      setWalletBalanceState(data.walletBalancePiasters);
      setIsDevMode(data.isDevMode);
      setBalances({ walletBalancePiasters: data.walletBalancePiasters });
    } catch (err) {
      setError(getFriendlyApiError(err, lang));
    } finally {
      setLoading(false);
    }
  }, [lang, setBalances, user]);

  useEffect(() => {
    void refreshBusiness();
  }, [refreshBusiness]);

  return (
    <BusinessContext.Provider
      value={{
        loading,
        error,
        business,
        planConfig,
        plans,
        branches,
        materials,
        walletBalancePiasters,
        isDevMode,
        refreshBusiness,
        setWalletBalancePiasters,
      }}
    >
      {children}
    </BusinessContext.Provider>
  );
}

export function useBusiness() {
  const ctx = useContext(BusinessContext);
  if (!ctx) throw new Error('useBusiness must be used inside BusinessProvider');
  return ctx;
}
