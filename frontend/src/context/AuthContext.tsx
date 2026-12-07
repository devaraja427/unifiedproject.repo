import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { authApi, tokenStore } from "../services/api";
import type { Role, User } from "../types";

const USER_KEY = "bankguard.user";
const ROLE_RANK: Record<Role, number> = { viewer: 1, analyst: 2, admin: 3 };

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, fullName: string) => Promise<void>;
  logout: () => void;
  hasRole: (minimum: Role) => boolean;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(readStoredUser);
  const [token, setToken] = useState<string | null>(tokenStore.get());
  const [loading, setLoading] = useState(true);

  const persist = useCallback((nextUser: User, nextToken: string) => {
    tokenStore.set(nextToken);
    localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    setUser(nextUser);
    setToken(nextToken);
  }, []);

  const logout = useCallback(() => {
    tokenStore.clear();
    localStorage.removeItem(USER_KEY);
    setUser(null);
    setToken(null);
  }, []);

  const refresh = useCallback(async () => {
    if (!tokenStore.get()) {
      setLoading(false);
      return;
    }
    try {
      const me = await authApi.me();
      localStorage.setItem(USER_KEY, JSON.stringify(me));
      setUser(me);
      setToken(tokenStore.get());
    } catch {
      logout();
    } finally {
      setLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const response = await authApi.login(email, password);
      persist(response.user, response.access_token);
    },
    [persist],
  );

  const register = useCallback(
    async (email: string, password: string, fullName: string) => {
      const response = await authApi.register(email, password, fullName);
      persist(response.user, response.access_token);
    },
    [persist],
  );

  const hasRole = useCallback(
    (minimum: Role) => (user ? ROLE_RANK[user.role] >= ROLE_RANK[minimum] : false),
    [user],
  );

  const value = useMemo(
    () => ({ user, token, loading, login, register, logout, hasRole, refresh }),
    [user, token, loading, login, register, logout, hasRole, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
