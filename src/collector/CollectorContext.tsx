import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useCitizenAuth } from '../citizen/CitizenAuthContext';
import {
  collectorApi,
  type CollectorDashboardResponse,
  type CollectorDriver,
  type CollectorOrgProfile,
} from './api';

interface CollectorContextValue {
  org: CollectorOrgProfile | null;
  walletBalancePiasters: number;
  dashboard: CollectorDashboardResponse | null;
  activeDrivers: CollectorDriver[];
  loading: boolean;
  error: string | null;
  refreshAll: () => Promise<void>;
  setWalletBalancePiasters: (balance: number) => void;
  setOrg: (org: CollectorOrgProfile) => void;
}

const CollectorContext = createContext<CollectorContextValue | null>(null);

export function CollectorProvider({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useCitizenAuth();
  const [org, setOrg] = useState<CollectorOrgProfile | null>(null);
  const [walletBalancePiasters, setWalletBalancePiasters] = useState(0);
  const [dashboard, setDashboard] = useState<CollectorDashboardResponse | null>(null);
  const [activeDrivers, setActiveDrivers] = useState<CollectorDriver[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isCollectorRole = user?.role === 'collector_org';

  const refreshAll = useCallback(async () => {
    if (!isCollectorRole) {
      setOrg(null);
      setDashboard(null);
      setActiveDrivers([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [dashRes, driversRes] = await Promise.all([
        collectorApi.dashboard(),
        collectorApi.listDrivers({ activeOnly: true, limit: 50 }),
      ]);
      setOrg(dashRes.org);
      setWalletBalancePiasters(dashRes.walletBalancePiasters);
      setDashboard(dashRes);
      setActiveDrivers(driversRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load collector workspace');
    } finally {
      setLoading(false);
    }
  }, [isCollectorRole]);

  useEffect(() => {
    if (authLoading) return;
    void refreshAll();
  }, [authLoading, isCollectorRole, refreshAll]);

  return (
    <CollectorContext.Provider
      value={{
        org,
        walletBalancePiasters,
        dashboard,
        activeDrivers,
        loading: authLoading || loading,
        error,
        refreshAll,
        setWalletBalancePiasters,
        setOrg,
      }}
    >
      {children}
    </CollectorContext.Provider>
  );
}

export function useCollector() {
  const ctx = useContext(CollectorContext);
  if (!ctx) {
    throw new Error('useCollector must be used within CollectorProvider');
  }
  return ctx;
}
