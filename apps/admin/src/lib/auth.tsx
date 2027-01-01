import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { jwtDecode } from "jwt-decode";
import { Navigate, useNavigate } from "react-router-dom";
import {
  apiClient,
  bareApiClient,
  TOKEN_KEY,
  UNAUTHORIZED_EVENT,
} from "./api";

export type Role = "rep" | "manager" | "controller" | "super_admin";

const ROLE_LEVEL: Record<Role, number> = {
  rep: 1,
  manager: 2,
  controller: 3,
  super_admin: 4,
};

interface Admin {
  id: number;
  email: string;
  name: string;
  role: Role;
  organizationId: number;
  avatar?: string | null;
  /** The only events they can change, or nothing for all. */
  eventIds?: number[] | null;
}

interface AuthContextType {
  admin: Admin | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  /** Re-reads the signed-in admin, e.g. after the profile was edited. */
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/** The admin in the stored token, if there is one that hasn't expired. */
const readStoredAdmin = (): Admin | null => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return null;
  try {
    const decoded = jwtDecode<Admin & { exp?: number }>(token);
    if (!decoded.exp || decoded.exp * 1000 > Date.now()) return decoded;
  } catch {
    // Not a token; treated like an expired one.
  }
  localStorage.removeItem(TOKEN_KEY);
  return null;
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<Admin | null>(readStoredAdmin);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setAdmin(null);
    // The next admin must not see data cached for this one.
    queryClient.clear();
    navigate("/login");
  }, [navigate, queryClient]);

  const refresh = useCallback(async () => {
    setAdmin(await apiClient.getMe());
  }, []);

  useEffect(() => {
    window.addEventListener(UNAUTHORIZED_EVENT, logout);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, logout);
  }, [logout]);

  // The token only holds the details from when it was issued.
  const isSignedIn = admin !== null;
  useEffect(() => {
    if (isSignedIn) refresh().catch(() => {});
  }, [isSignedIn, refresh]);

  const login = async (email: string, password: string) => {
    const response = await bareApiClient.auth.login.$post({
      json: { email, password },
    });
    const data = await response.json();
    if (!("token" in data)) throw new Error("Login failed");
    localStorage.setItem(TOKEN_KEY, data.token);
    setAdmin(jwtDecode<Admin>(data.token));
  };

  return (
    <AuthContext.Provider value={{ admin, login, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

/** Whether the signed-in admin has at least the given role. */
export const useRole = (requiredRole: Role = "rep") => {
  const { admin } = useAuth();
  return !!admin && ROLE_LEVEL[admin.role] >= ROLE_LEVEL[requiredRole];
};

/** Whether the signed-in admin is kept to certain events. */
export const useIsLimited = () => !!useAuth().admin?.eventIds;

interface ProtectedProps {
  children: ReactNode;
  requiredRole?: Role;
  /** Not for admins of certain events, as it is about the whole organization. */
  forAllEvents?: boolean;
}

/** Renders the page only for admins with the role, and redirects the others. */
export function ProtectedRoute({ children, requiredRole, forAllEvents }: ProtectedProps) {
  const { admin } = useAuth();
  const isLimited = useIsLimited();
  const isAllowed = useRole(requiredRole) && !(forAllEvents && isLimited);

  if (!admin) return <Navigate to="/login" replace />;
  if (!isAllowed) return <Navigate to="/" replace />;
  return <>{children}</>;
}

/** Renders part of a page only for admins with the role. */
export function ProtectedView({ children, requiredRole, forAllEvents }: ProtectedProps) {
  const isLimited = useIsLimited();
  return useRole(requiredRole) && !(forAllEvents && isLimited) ? <>{children}</> : null;
}
