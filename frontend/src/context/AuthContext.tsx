'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  AuthenticatedUserSummary,
  MeResponse,
  Permission,
  StaffProfile,
} from '@travelview/shared';
import { ApiClientError, fetchMe } from '@/lib/api';
import { clearAuthToken, getAuthToken } from '@/lib/auth-token';

interface AuthContextValue {
  user: AuthenticatedUserSummary | null;
  staffProfile: StaffProfile | null;
  permissions: Permission[];
  defaultDashboard: string;
  loading: boolean;
  authError: string | null;
  refreshMe: (explicitToken?: string) => Promise<MeResponse | null>;
  applyMeState: (me: MeResponse) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthenticatedUserSummary | null>(null);
  const [staffProfile, setStaffProfile] = useState<StaffProfile | null>(null);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [defaultDashboard, setDefaultDashboard] = useState<string>('/');
  const [loading, setLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const resetState = useCallback(() => {
    setUser(null);
    setStaffProfile(null);
    setPermissions([]);
    setDefaultDashboard('/');
  }, []);

  const refreshMe = useCallback(
    async (explicitToken?: string): Promise<MeResponse | null> => {
      setAuthError(null);
      try {
        const token = explicitToken ?? getAuthToken();

        if (!token) {
          resetState();
          return null;
        }

        const me = await fetchMe(token);
        setUser(me.user);
        setStaffProfile(me.staffProfile);
        setPermissions(me.permissions);
        setDefaultDashboard(me.defaultDashboard);
        return me;
      } catch (err) {
        resetState();
        if (err instanceof ApiClientError && err.code === 'STAFF_DEACTIVATED') {
          setAuthError(err.message);
          clearAuthToken();
        } else if (err instanceof ApiClientError && err.status === 401) {
          clearAuthToken();
        }
        return null;
      }
    },
    [resetState]
  );

  useEffect(() => {
    let active = true;

    const bootstrap = async () => {
      setLoading(true);
      await refreshMe();
      if (active) setLoading(false);
    };

    bootstrap();

    return () => {
      active = false;
    };
  }, [refreshMe]);

  const applyMeState = useCallback((me: MeResponse) => {
    setUser(me.user);
    setStaffProfile(me.staffProfile);
    setPermissions(me.permissions);
    setDefaultDashboard(me.defaultDashboard);
  }, []);

  const signOut = useCallback(async () => {
    clearAuthToken();
    resetState();
  }, [resetState]);

  return (
    <AuthContext.Provider
      value={{
        user,
        staffProfile,
        permissions,
        defaultDashboard,
        loading,
        authError,
        refreshMe,
        applyMeState,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
