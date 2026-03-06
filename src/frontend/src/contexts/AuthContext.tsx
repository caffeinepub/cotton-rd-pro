import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { AppUser } from "../backend.d.ts";
import { useActor } from "../hooks/useActor";

const USER_STORAGE_KEY = "cotton_user";

interface AuthContextValue {
  currentUser: AppUser | null;
  isInitializing: boolean;
  login: (userId: bigint, pin: string) => Promise<boolean>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function serializeUser(user: AppUser): string {
  return JSON.stringify({
    id: user.id.toString(),
    name: user.name,
    pin: user.pin,
    createdAt: user.createdAt.toString(),
    isAdmin: user.isAdmin,
  });
}

function deserializeUser(raw: string): AppUser | null {
  try {
    const parsed = JSON.parse(raw);
    return {
      id: BigInt(parsed.id),
      name: parsed.name,
      pin: parsed.pin,
      createdAt: BigInt(parsed.createdAt),
      isAdmin: parsed.isAdmin,
    };
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { actor, isFetching } = useActor();
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);

  // Restore session from localStorage on mount, then re-validate with backend
  useEffect(() => {
    if (isFetching) return;

    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) {
      setIsInitializing(false);
      return;
    }

    const stored = deserializeUser(raw);
    if (!stored) {
      localStorage.removeItem(USER_STORAGE_KEY);
      setIsInitializing(false);
      return;
    }

    if (!actor) {
      // No backend yet — trust localStorage
      setCurrentUser(stored);
      setIsInitializing(false);
      return;
    }

    // Re-validate that user still exists
    actor
      .getUserById(stored.id)
      .then((user) => {
        if (user) {
          setCurrentUser(user);
          localStorage.setItem(USER_STORAGE_KEY, serializeUser(user));
        } else {
          localStorage.removeItem(USER_STORAGE_KEY);
          setCurrentUser(null);
        }
      })
      .catch(() => {
        // On network error, trust the stored user
        setCurrentUser(stored);
      })
      .finally(() => {
        setIsInitializing(false);
      });
  }, [actor, isFetching]);

  const login = useCallback(
    async (userId: bigint, pin: string): Promise<boolean> => {
      if (!actor) return false;
      try {
        const valid = await actor.validatePin(userId, pin);
        if (!valid) return false;
        const user = await actor.getUserById(userId);
        if (!user) return false;
        setCurrentUser(user);
        localStorage.setItem(USER_STORAGE_KEY, serializeUser(user));
        return true;
      } catch {
        return false;
      }
    },
    [actor],
  );

  const logout = useCallback(() => {
    setCurrentUser(null);
    localStorage.removeItem(USER_STORAGE_KEY);
  }, []);

  return (
    <AuthContext.Provider
      value={{ currentUser, isInitializing, login, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
