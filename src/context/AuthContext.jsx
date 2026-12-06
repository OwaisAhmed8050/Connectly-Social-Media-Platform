import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { supabase } from "../services/supabase.js";
import { ensureProfileName } from "../services/profileService.js";

const AuthContext = createContext(null);

/**
 * supabase-js already stores the session in localStorage.
 * Reading it synchronously lets the very first render know who the user
 * is, so no loading screen is needed for returning users.
 * The auth listener below still confirms / corrects it right after.
 */
function readCachedUser() {
  try {
    if (typeof window === "undefined") return null;

    // Coming back from an OAuth / magic-link redirect: let supabase handle it.
    const { hash, search } = window.location;
    if (hash.includes("access_token") || search.includes("code=")) {
      return null;
    }

    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);

      if (key && key.startsWith("sb-") && key.endsWith("-auth-token")) {
        const parsed = JSON.parse(window.localStorage.getItem(key));
        const cachedUser =
          parsed?.user ?? parsed?.currentSession?.user ?? null;

        if (cachedUser) return cachedUser;
      }
    }
  } catch {
    // ignore: fall back to the normal async check
  }

  return null;
}

export function AuthProvider({ children }) {
  // Returning user -> known instantly, loading starts as false.
  const [user, setUser] = useState(readCachedUser);
  const [loading, setLoading] = useState(() => readCachedUser() === null);

  useEffect(() => {
    let mounted = true;

    // Keep the SAME user object when nothing really changed.
    // Supabase emits SIGNED_IN / TOKEN_REFRESHED again on tab focus and
    // token refresh; swapping the object would re-run every effect in the
    // app that depends on `user` and make pages reload their data.
    const applyUser = (event, nextUser) => {
      setUser((prev) =>
        event === "USER_UPDATED" || prev?.id !== nextUser?.id
          ? nextUser
          : prev
      );
      setLoading(false);
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (mounted) applyUser(event, session?.user ?? null);
    });

    // Fallback for supabase-js versions that don't emit INITIAL_SESSION.
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (error) console.error("Session error:", error.message);
        if (mounted) applyUser("INITIAL_SESSION", data?.session?.user ?? null);
      })
      .catch((error) => {
        console.error("Authentication error:", error);
        if (mounted) {
          setUser(null);
          setLoading(false);
        }
      });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user) return;

    let active = true;

    ensureProfileName(user).catch((error) => {
      if (active) {
        console.error("Profile initialization error:", error.message);
      }
    });

    return () => {
      active = false;
    };
  }, [user]);

  const value = useMemo(() => ({ user, loading }), [user, loading]);

  return (
    <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (context === null) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}