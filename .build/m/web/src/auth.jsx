import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setUnauthorizedHandler } from './api.js';

const AuthCtx = createContext(null);

export function useAuth() {
  return useContext(AuthCtx);
}

export function AuthProvider({ children }) {
  const [me, setMe] = useState(null);
  const [initialized, setInitialized] = useState(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      const [meData, status] = await Promise.all([
        api.me().catch(() => null),
        api.setupStatus().catch(() => ({ initialized: true })),
      ]);
      setMe(meData ? { user: meData.user, stats: meData.stats } : null);
      setInitialized(Boolean(status?.initialized));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => setMe(null));
    reload();
  }, [reload]);

  const login = useCallback(async (username, password) => {
    const data = await api.login(username, password);
    setMe({ user: data.user, stats: { pending: 0, working: 0, done: 0 } });
    await reload();
    return data.user;
  }, [reload]);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      /* ignore */
    }
    setMe(null);
  }, []);

  return (
    <AuthCtx.Provider
      value={{ user: me?.user || null, stats: me?.stats || null, loading, initialized, login, logout, reload }}
    >
      {children}
    </AuthCtx.Provider>
  );
}
