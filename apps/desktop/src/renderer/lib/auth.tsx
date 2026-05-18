import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import type { PermissionCode } from "@ready-mix/domain";
import { invokeApi } from "./api";
import type { LoginResult, UserSession } from "./types";

interface AuthContextValue {
  token: string | null;
  user: UserSession | null;
  login(username: string, password: string): Promise<void>;
  logout(): void;
  has(permission: PermissionCode): boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }): JSX.Element {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserSession | null>(null);

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      user,
      async login(username: string, password: string) {
        const result = await invokeApi<LoginResult>("auth.login", undefined, { username, password });
        setToken(result.token);
        setUser(result.user);
      },
      logout() {
        setToken(null);
        setUser(null);
      },
      has(permission: PermissionCode) {
        return user?.permissions.includes(permission) ?? false;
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
