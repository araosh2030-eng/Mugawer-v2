import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { citizenApi, setInMemoryToken, type CitizenUser } from './api';
import { useApp } from '../context/AppContext';

interface CitizenAuthContextValue {
  user: CitizenUser | null;
  walletBalancePiasters: number;
  pointsBalance: number;
  unreadChatsCount: number;
  loading: boolean;
  refreshAuth: () => Promise<void>;
  setSessionFromAuth: (data: {
    token?: string;
    user: CitizenUser;
    walletBalancePiasters: number;
    pointsBalance: number;
    unreadChatsCount?: number;
  }) => void;
  updateUserLocal: (user: CitizenUser) => void;
  setBalances: (next: { walletBalancePiasters?: number; pointsBalance?: number }) => void;
  setUnreadChatsCount: (count: number) => void;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
}

const CitizenAuthContext = createContext<CitizenAuthContextValue | null>(null);

export function CitizenAuthProvider({ children }: { children: React.ReactNode }) {
  const { setLang } = useApp();
  const [user, setUser] = useState<CitizenUser | null>(null);
  const [walletBalancePiasters, setWalletBalancePiasters] = useState(0);
  const [pointsBalance, setPointsBalance] = useState(0);
  const [unreadChatsCount, setUnreadChatsCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await citizenApi.me();
      if (res.authenticated && res.user) {
        setUser(res.user);
        setWalletBalancePiasters(res.walletBalancePiasters ?? 0);
        setPointsBalance(res.pointsBalance ?? 0);
        setUnreadChatsCount(res.unreadChatsCount ?? 0);
      } else {
        setUser(null);
        setWalletBalancePiasters(0);
        setPointsBalance(0);
        setUnreadChatsCount(0);
      }
    } catch {
      setUser(null);
      setUnreadChatsCount(0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  const setSessionFromAuth = useCallback(
    (data: {
      token?: string;
      user: CitizenUser;
      walletBalancePiasters: number;
      pointsBalance: number;
      unreadChatsCount?: number;
    }) => {
      if (data.token) {
        setInMemoryToken(data.token);
      }
      setUser(data.user);
      setWalletBalancePiasters(data.walletBalancePiasters);
      setPointsBalance(data.pointsBalance);
      setUnreadChatsCount(data.unreadChatsCount ?? 0);
      if (data.user.language === 'en' || data.user.language === 'ar') {
        setLang(data.user.language);
      }
      setLoading(false);
    },
    [setLang]
  );

  const updateUserLocal = useCallback((nextUser: CitizenUser) => {
    setUser(nextUser);
  }, []);

  const setBalances = useCallback(
    (next: { walletBalancePiasters?: number; pointsBalance?: number }) => {
      if (typeof next.walletBalancePiasters === 'number') {
        setWalletBalancePiasters(next.walletBalancePiasters);
      }
      if (typeof next.pointsBalance === 'number') setPointsBalance(next.pointsBalance);
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await citizenApi.logout();
    } catch {
      // Clear local state regardless
    }
    setInMemoryToken(null);
    setUser(null);
    setWalletBalancePiasters(0);
    setPointsBalance(0);
    setUnreadChatsCount(0);
  }, []);

  const deleteAccount = useCallback(async () => {
    await citizenApi.deleteAccount();
    setInMemoryToken(null);
    setUser(null);
    setWalletBalancePiasters(0);
    setPointsBalance(0);
    setUnreadChatsCount(0);
  }, []);

  const value = useMemo<CitizenAuthContextValue>(
    () => ({
      user,
      walletBalancePiasters,
      pointsBalance,
      unreadChatsCount,
      loading,
      refreshAuth,
      setSessionFromAuth,
      updateUserLocal,
      setBalances,
      setUnreadChatsCount,
      logout,
      deleteAccount,
    }),
    [
      user,
      walletBalancePiasters,
      pointsBalance,
      unreadChatsCount,
      loading,
      refreshAuth,
      setSessionFromAuth,
      updateUserLocal,
      setBalances,
      logout,
      deleteAccount,
    ]
  );

  return <CitizenAuthContext.Provider value={value}>{children}</CitizenAuthContext.Provider>;
}

export function useCitizenAuth(): CitizenAuthContextValue {
  const ctx = useContext(CitizenAuthContext);
  if (!ctx) {
    throw new Error('useCitizenAuth must be used inside CitizenAuthProvider');
  }
  return ctx;
}
