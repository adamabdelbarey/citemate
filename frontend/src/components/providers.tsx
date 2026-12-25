"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from "firebase/auth";
import { auth, googleProvider } from "@/lib/firebase";
import { SplashScreen } from "@/components/layout/splash-screen";
import {
  ensureGeneralProject,
  ensureUserProfile,
  type UserProfileDoc,
} from "@/lib/firestore-db";

interface AuthContextValue {
  user: UserProfileDoc | null;
  firebaseUser: FirebaseUser | null;
  loading: boolean;
  signInWithGoogle: () => Promise<UserProfileDoc>;
  loginWithEmail: (email: string, password: string) => Promise<UserProfileDoc>;
  registerWithEmail: (payload: {
    email: string;
    fullName: string;
    password: string;
  }) => Promise<UserProfileDoc>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface ThemeContextValue {
  theme: "light" | "dark";
  toggleTheme: () => void;
  setTheme: (mode: "light" | "dark") => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 20_000,
            retry: 1,
          },
        },
      })
  );

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<UserProfileDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [theme, setThemeState] = useState<"light" | "dark">("dark");

  useEffect(() => {
    const saved = localStorage.getItem("citemate_theme");
    const initial: "light" | "dark" =
      saved === "light" || saved === "dark" ? saved : "dark";
    setThemeState(initial);
    document.documentElement.classList.toggle("dark", initial === "dark");
  }, []);

  const setTheme = useCallback((mode: "light" | "dark") => {
    setThemeState(mode);
    localStorage.setItem("citemate_theme", mode);
    document.documentElement.classList.toggle("dark", mode === "dark");
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [theme, setTheme]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setUser(null);
        setLoading(false);
        return;
      }
      try {
        const profile = await ensureUserProfile({
          uid: fbUser.uid,
          displayName: fbUser.displayName,
          email: fbUser.email,
          photoURL: fbUser.photoURL,
        });
        setUser(profile);
        ensureGeneralProject(fbUser.uid).catch((e) =>
          console.warn("ensureGeneralProject skipped:", e)
        );
      } catch (err) {
        console.error("Failed loading Firebase user profile:", err);
        setUser({
          uid: fbUser.uid,
          displayName: fbUser.displayName || fbUser.email?.split("@")[0] || "Researcher",
          email: fbUser.email || "",
          photoURL: fbUser.photoURL || null,
          hasInstitutionalAccess: false,
          defaultCitationStyle: "apa7",
          preferredTheme: "system",
          memoryEnabled: true,
          hasGeminiKey: false,
          geminiOnboardingDone: false,
        });
      } finally {
        setLoading(false);
      }
    });
    return () => unsub();
  }, []);

  const refreshUser = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) {
      setUser(null);
      return;
    }
    const profile = await ensureUserProfile({
      uid: current.uid,
      displayName: current.displayName,
      email: current.email,
      photoURL: current.photoURL,
    });
    setUser(profile);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    const profile = await ensureUserProfile({
      uid: cred.user.uid,
      displayName: cred.user.displayName,
      email: cred.user.email,
      photoURL: cred.user.photoURL,
    });
    await ensureGeneralProject(cred.user.uid).catch(() => undefined);
    setFirebaseUser(cred.user);
    setUser(profile);
    return profile;
  }, []);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    const profile = await ensureUserProfile({
      uid: cred.user.uid,
      displayName: cred.user.displayName,
      email: cred.user.email,
      photoURL: cred.user.photoURL,
    });
    await ensureGeneralProject(cred.user.uid).catch(() => undefined);
    setFirebaseUser(cred.user);
    setUser(profile);
    return profile;
  }, []);

  const registerWithEmail = useCallback(
    async (payload: { email: string; fullName: string; password: string }) => {
      const cred = await createUserWithEmailAndPassword(auth, payload.email.trim(), payload.password);
      await updateProfile(cred.user, { displayName: payload.fullName.trim() });
      const profile = await ensureUserProfile({
        uid: cred.user.uid,
        displayName: payload.fullName.trim(),
        email: cred.user.email,
        photoURL: null,
      });
      await ensureGeneralProject(cred.user.uid).catch(() => undefined);
      setFirebaseUser(cred.user);
      setUser(profile);
      return profile;
    },
    []
  );

  const logout = useCallback(async () => {
    await signOut(auth);
    setFirebaseUser(null);
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  const authValue = useMemo(
    () => ({
      user,
      firebaseUser,
      loading,
      signInWithGoogle,
      loginWithEmail,
      registerWithEmail,
      logout,
      refreshUser,
    }),
    [user, firebaseUser, loading, signInWithGoogle, loginWithEmail, registerWithEmail, logout, refreshUser]
  );

  const themeValue = useMemo(
    () => ({ theme, toggleTheme, setTheme }),
    [theme, toggleTheme, setTheme]
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeContext.Provider value={themeValue}>
        <AuthContext.Provider value={authValue}>
          <SplashScreen />
          {children}
        </AuthContext.Provider>
      </ThemeContext.Provider>
    </QueryClientProvider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside Providers");
  return ctx;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside Providers");
  return ctx;
}
