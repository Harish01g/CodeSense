import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { authApi, configureApiClient, githubApi } from "../services/api";

const STORAGE_KEY = "codesense_auth";
const AuthContext = createContext(null);

function loadStoredSession() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed.token !== "string" ||
      !parsed.user ||
      typeof parsed.expiresAt !== "number"
    ) {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    if (Date.now() >= parsed.expiresAt) {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => loadStoredSession());
  const [sessionNotice, setSessionNotice] = useState(null);
  const [githubConnection, setGithubConnection] = useState({
    loading: false,
    connected: false,
    account: null,
  });

  const tokenRef = useRef(session?.token || null);
  tokenRef.current = session?.token || null;

  const persistSession = useCallback((authPayload) => {
    const expiresInSeconds =
      typeof authPayload.expiresIn === "number" ? authPayload.expiresIn : 3600;
    const nextSession = {
      user: authPayload.user,
      token: authPayload.token,
      expiresAt: Date.now() + expiresInSeconds * 1000,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextSession));
    tokenRef.current = nextSession.token;
    setSession(nextSession);
    setSessionNotice(null);
    return nextSession;
  }, []);

  const logout = useCallback((notice = null) => {
    window.localStorage.removeItem(STORAGE_KEY);
    tokenRef.current = null;
    setSession(null);
    setGithubConnection({ loading: false, connected: false, account: null });
    setSessionNotice(notice);
  }, []);

  useLayoutEffect(() => {
    configureApiClient({
      getToken: () => {
        if (!session) return null;
        if (Date.now() >= session.expiresAt) {
          return null;
        }
        return tokenRef.current;
      },
      onUnauthorized: () => {
        logout("Your session expired or is no longer valid. Please sign in again.");
      },
    });
  }, [logout, session]);

  useEffect(() => {
    if (!session) return undefined;
    const remainingMs = session.expiresAt - Date.now();
    if (remainingMs <= 0) {
      logout("Your session expired. Please sign in again.");
      return undefined;
    }
    const timer = window.setTimeout(() => {
      logout("Your 1-hour session expired. Please sign in again.");
    }, remainingMs);
    return () => window.clearTimeout(timer);
  }, [logout, session]);

  const refreshGithubConnection = useCallback(async (signal) => {
    if (!tokenRef.current) return null;
    setGithubConnection((prev) => ({ ...prev, loading: true }));
    try {
      const data = await githubApi.getConnection(signal);
      setGithubConnection({
        loading: false,
        connected: Boolean(data?.connected),
        account: data?.account ?? null,
      });
      return data;
    } catch (error) {
      if (error?.name !== "AbortError") {
        setGithubConnection((prev) => ({ ...prev, loading: false }));
      }
      return null;
    }
  }, []);

  useEffect(() => {
    if (!session) return undefined;
    const controller = new AbortController();
    refreshGithubConnection(controller.signal);
    return () => controller.abort();
  }, [refreshGithubConnection, session]);

  const login = useCallback(
    async ({ email, password }) => {
      const data = await authApi.login({ email, password });
      return persistSession(data);
    },
    [persistSession]
  );

  const register = useCallback(
    async ({ email, password }) => {
      const data = await authApi.register({ email, password });
      return persistSession(data);
    },
    [persistSession]
  );

  const updateUser = useCallback((user) => {
    if (!session) return;
    const nextSession = { ...session, user: { ...session.user, ...user } };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextSession));
    setSession(nextSession);
  }, [session]);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  const value = useMemo(
    () => ({
      user: session?.user ?? null,
      token: session?.token ?? null,
      isAuthenticated: Boolean(session?.token && Date.now() < session.expiresAt),
      sessionNotice,
      clearSessionNotice,
      login,
      register,
      logout,
      updateUser,
      githubConnection,
      setGithubConnection,
      refreshGithubConnection,
    }),
    [
      clearSessionNotice,
      githubConnection,
      login,
      logout,
      refreshGithubConnection,
      register,
      session,
      sessionNotice,
      updateUser,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an AuthProvider.");
  }
  return ctx;
}
