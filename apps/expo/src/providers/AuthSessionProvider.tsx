import type { Session } from "@supabase/supabase-js";
import type React from "react";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState } from "react-native";
import { focusManager } from "@tanstack/react-query";

import { reconcileQuestGeofenceIdentity } from "~/background/quest-geofence-task";
import { reconcileQuestPresenceIdentity } from "~/background/quest-presence-task";
import { queryClient } from "~/utils/api";
import { cacheAuthSession, supabase } from "~/utils/auth";

interface AuthSessionContextValue {
  isLoading: boolean;
  isInitialized: boolean;
  restoreFailed: boolean;
  retryRestore: () => void;
  session: Session | null;
}

const AuthSessionContext = createContext<AuthSessionContextValue | null>(null);

export function AuthSessionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isInitialized, setIsInitialized] = useState(false);
  const [cacheUserId, setCacheUserId] = useState<string | null>(null);
  const [restoreFailed, setRestoreFailed] = useState(false);
  const retryRef = useRef<() => void>(() => undefined);
  const authRevisionRef = useRef(0);
  const sessionIdentityRef = useRef<string | null>(null);

  const userId = session?.user.id ?? null;
  useEffect(() => {
    if (cacheUserId === userId) return;
    let cancelled = false;
    // The root navigator first unmounts the old identity's screens. Only then
    // remove their cached data, so admin and tab redirects cannot compete.
    void queryClient.cancelQueries().then(() => {
      if (cancelled) return;
      queryClient.removeQueries();
      setCacheUserId(userId);
      setIsInitialized(true);
    });
    return () => {
      cancelled = true;
    };
  }, [cacheUserId, userId]);

  useEffect(() => {
    let isMounted = true;
    let restoreInFlight: Promise<void> | null = null;

    const applySession = (nextSession: Session | null) => {
      if (!isMounted) return;
      setRestoreFailed(false);
      sessionIdentityRef.current = nextSession?.user.id ?? null;
      void Promise.all([
        reconcileQuestPresenceIdentity(nextSession?.user.id ?? null),
        reconcileQuestGeofenceIdentity(nextSession?.user.id ?? null),
      ]).catch((error: unknown) =>
        console.warn(
          "Could not clear previous account's quest monitoring:",
          error,
        ),
      );
      cacheAuthSession(nextSession);
      void supabase.realtime.setAuth(nextSession?.access_token ?? null);
      setSession(nextSession);
    };

    const restoreSession = (initial: boolean) => {
      if (restoreInFlight) return restoreInFlight;
      const revision = authRevisionRef.current;

      restoreInFlight = supabase.auth
        .getSession()
        .then(({ data, error }) => {
          if (error) throw error;
          if (revision === authRevisionRef.current) applySession(data.session);
        })
        .catch((error: unknown) => {
          // A transient refresh/storage failure must not discard the in-memory
          // session. Supabase will retry auto-refresh while the app is active.
          if (
            isMounted &&
            !sessionIdentityRef.current &&
            revision === authRevisionRef.current
          )
            setRestoreFailed(true);
          console.warn("Unable to refresh the saved session:", error);
        })
        .finally(() => {
          restoreInFlight = null;
          if (initial && isMounted) {
            setIsLoading(false);
            if (sessionIdentityRef.current === null) setIsInitialized(true);
          }
        });

      return restoreInFlight;
    };

    const activate = async (initial: boolean) => {
      void supabase.auth.startAutoRefresh();
      await restoreSession(initial);
      if (isMounted && AppState.currentState === "active") {
        focusManager.setFocused(true);
      }
    };

    retryRef.current = () => void restoreSession(false);
    const handleAppState = (state: string) => {
      if (state === "active") {
        focusManager.setFocused(false);
        void activate(false);
      } else {
        focusManager.setFocused(false);
        void supabase.auth.stopAutoRefresh();
      }
    };

    const {
      data: { subscription: authSubscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!isMounted) return;
      // A null initial event can accompany a failed token refresh. Let the
      // explicit restore determine whether to show recovery or sign-in.
      if (event === "INITIAL_SESSION" && !nextSession) return;
      authRevisionRef.current += 1;

      if (event === "INITIAL_SESSION") {
        applySession(nextSession);
        return;
      }

      if (event === "SIGNED_OUT") {
        applySession(null);
      } else if (nextSession) {
        applySession(nextSession);
      }

      setIsLoading(false);
    });

    const appStateSubscription = AppState.addEventListener(
      "change",
      handleAppState,
    );

    if (AppState.currentState === "active") {
      focusManager.setFocused(false);
      void activate(true);
    } else {
      focusManager.setFocused(false);
      void supabase.auth.stopAutoRefresh();
      void restoreSession(true);
    }

    return () => {
      isMounted = false;
      appStateSubscription.remove();
      authSubscription.unsubscribe();
      void supabase.auth.stopAutoRefresh();
      focusManager.setFocused(undefined);
    };
  }, []);

  useEffect(() => {
    if (!restoreFailed || session) return;
    const timer = setInterval(() => {
      if (AppState.currentState === "active") retryRef.current();
    }, 15000);
    return () => clearInterval(timer);
  }, [restoreFailed, session]);

  const value = useMemo(
    () => ({
      isLoading: isLoading || cacheUserId !== userId,
      isInitialized: isInitialized && !isLoading,
      restoreFailed,
      retryRestore: () => retryRef.current(),
      session,
    }),
    [cacheUserId, isInitialized, isLoading, session, userId, restoreFailed],
  );

  return (
    <AuthSessionContext.Provider value={value}>
      {children}
    </AuthSessionContext.Provider>
  );
}

export function useAuthSession(): AuthSessionContextValue {
  const context = useContext(AuthSessionContext);
  if (!context) {
    throw new Error("useAuthSession must be used within AuthSessionProvider");
  }
  return context;
}
