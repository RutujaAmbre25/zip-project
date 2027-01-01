import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  AuthBundle,
  AuthUser,
  RegisterInput,
  TenantMembershipDto,
  TenantProfileDto,
  authApi,
} from '../api/auth';
import { ApiError, setStoredToken, setUnauthorizedHandler } from '../api/client';
import { NavTab } from '../types/atelier';

interface AuthContextValue {
  loading: boolean;
  isAuthenticated: boolean;
  user: AuthUser | null;
  membership: TenantMembershipDto | null;
  tenant: TenantProfileDto | null;
  permissions: string[];
  allowedTabs: NavTab[];
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  hasPermission: (permission: string) => boolean;
  canAccessTab: (tab: NavTab) => boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  acceptInvitation: (input: { token: string; password: string; fullName?: string }) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  applyTenantUpdate: (tenant: TenantProfileDto) => void;
  applyUserUpdate: (user: AuthUser) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [membership, setMembership] = useState<TenantMembershipDto | null>(null);
  const [tenant, setTenant] = useState<TenantProfileDto | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [allowedTabs, setAllowedTabs] = useState<NavTab[]>([]);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const clearAuthState = useCallback((notice?: string) => {
    setStoredToken(null);
    setUser(null);
    setMembership(null);
    setTenant(null);
    setPermissions([]);
    setAllowedTabs([]);
    if (notice) setSessionNotice(notice);
  }, []);

  const applyBundle = useCallback((bundle: AuthBundle) => {
    if (bundle.token) {
      setStoredToken(bundle.token);
    }
    setUser(bundle.user);
    setMembership(bundle.membership);
    setTenant(bundle.tenant);
    setPermissions(bundle.permissions);
    setAllowedTabs(bundle.allowedTabs);
    setSessionNotice(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearAuthState('Your session has expired. Please sign in again.');
    });
    return () => setUnauthorizedHandler(null);
  }, [clearAuthState]);

  const refreshMe = useCallback(async () => {
    const bundle = await authApi.getMe();
    applyBundle(bundle);
  }, [applyBundle]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const bundle = await authApi.getMe();
        if (active) applyBundle(bundle);
      } catch (err) {
        if (active) {
          if (err instanceof ApiError && err.status === 0) {
            clearAuthState(err.message);
          } else {
            clearAuthState();
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [applyBundle, clearAuthState]);

  const login = useCallback(
    async (email: string, password: string) => {
      const bundle = await authApi.login(email, password);
      applyBundle(bundle);
    },
    [applyBundle]
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const bundle = await authApi.register(input);
      applyBundle(bundle);
    },
    [applyBundle]
  );

  const acceptInvitation = useCallback(
    async (input: { token: string; password: string; fullName?: string }) => {
      const bundle = await authApi.acceptInvitation(input);
      applyBundle(bundle);
    },
    [applyBundle]
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear local session even if server session already expired
    } finally {
      clearAuthState('You have been signed out.');
    }
  }, [clearAuthState]);

  const hasPermission = useCallback(
    (permission: string) => permissions.includes(permission),
    [permissions]
  );

  const canAccessTab = useCallback(
    (tab: NavTab) => allowedTabs.includes(tab),
    [allowedTabs]
  );

  const applyTenantUpdate = useCallback((updated: TenantProfileDto) => {
    setTenant(updated);
  }, []);

  const applyUserUpdate = useCallback((updated: AuthUser) => {
    setUser(updated);
    setMembership((prev) => (prev ? { ...prev, name: updated.fullName } : prev));
  }, []);

  return (
    <AuthContext.Provider
      value={{
        loading,
        isAuthenticated: Boolean(user && membership && tenant),
        user,
        membership,
        tenant,
        permissions,
        allowedTabs,
        sessionNotice,
        clearSessionNotice: () => setSessionNotice(null),
        hasPermission,
        canAccessTab,
        login,
        register,
        acceptInvitation,
        logout,
        refreshMe,
        applyTenantUpdate,
        applyUserUpdate,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
