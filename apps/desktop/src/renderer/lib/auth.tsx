import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { PermissionCode } from "@ready-mix/domain";
import { invokeApi } from "./api";
import type { LoginResult, UserSession } from "./types";

interface AuthContextValue {
  token: string | null;
  user: UserSession | null;
  isAdmin: boolean;
  login(username: string, password: string): Promise<void>;
  createAdmin(username: string, displayName: string, password: string): Promise<void>;
  logout(): void;
  has(permission: PermissionCode): boolean;
  updateUser(user: UserSession): void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }): JSX.Element {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserSession | null>(null);

  useEffect(() => {
    if (!token) return;
    const refresh = async (): Promise<void> => {
      try {
        setUser(await invokeApi<UserSession>("auth.me", token));
      } catch {
        // A temporary LAN interruption must not destroy the visible session.
        // The next poll or window focus retries against the authoritative server.
      }
    };
    const onFocus = (): void => { void refresh(); };
    const interval = window.setInterval(() => void refresh(), 30_000);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [token]);

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      user,
      isAdmin: user?.roleName === "Admin",
      async login(username: string, password: string) {
        const result = await invokeApi<LoginResult, { username: string; password: string }>(
          "auth.login",
          undefined,
          { username, password }
        );
        setToken(result.token);
        setUser(result.user);
      },
      async createAdmin(username: string, displayName: string, password: string) {
        const result = await invokeApi<LoginResult, { username: string; displayName?: string; password: string }>(
          "auth.createInitialAdmin",
          undefined,
          { username, displayName, password }
        );
        setToken(result.token);
        setUser(result.user);
      },
      logout() {
        setToken(null);
        setUser(null);
      },
      has(permission: PermissionCode) {
        return user?.permissions.includes(permission) ?? false;
      },
      updateUser(updatedUser: UserSession) {
        setUser(updatedUser);
      }
    }),
    [token, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("AuthProvider is missing.");
  }
  return context;
}
