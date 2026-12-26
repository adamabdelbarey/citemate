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
import { FloatingPetOverlay } from "@/components/layout/floating-pet-overlay";
import { SplashScreen } from "@/components/layout/splash-screen";
import { CustomCursorSync } from "@/components/remote/custom-cursor-sync";
import {
  applyPaletteToDocument,
  BUILTIN_THEME_PRESETS,
  createCustomThemePreset,
  type ColorSchemeMode,
  type ThemePreset,
} from "@/lib/theme-presets";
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

interface CustomThemeRecord {
  id: string;
  name: string;
  accentHex: string;
}

interface ThemeContextValue {
  theme: "light" | "dark";
  colorScheme: ColorSchemeMode;
  setColorScheme: (scheme: ColorSchemeMode) => void;
  toggleTheme: () => void;
  setTheme: (mode: "light" | "dark") => void;
  lightThemeId: string;
  darkThemeId: string;
  setLightThemeId: (id: string) => void;
  setDarkThemeId: (id: string) => void;
  themes: ThemePreset[];
  addCustomTheme: (name: string, accentHex: string) => ThemePreset;
  deleteCustomTheme: (id: string) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const LS_COLOR_SCHEME = "citemate_color_scheme";
const LS_LIGHT_THEME = "citemate_light_theme";
const LS_DARK_THEME = "citemate_dark_theme";
const LS_CUSTOM_THEMES = "citemate_custom_themes";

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

  const [colorScheme, setColorSchemeState] = useState<ColorSchemeMode>("dark");
  const [systemPrefersDark, setSystemPrefersDark] = useState(true);
  const [lightThemeId, setLightThemeIdState] = useState<string>("citemate");
  const [darkThemeId, setDarkThemeIdState] = useState<string>("citemate");
  const [customRecords, setCustomRecords] = useState<CustomThemeRecord[]>([]);

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (mq) {
      setSystemPrefersDark(mq.matches);
      const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
      mq.addEventListener?.("change", onChange);
      return () => mq.removeEventListener?.("change", onChange);
    }
  }, []);

  useEffect(() => {
    try {
      const savedScheme = localStorage.getItem(LS_COLOR_SCHEME);
      const legacyTheme = localStorage.getItem("citemate_theme");
      if (savedScheme === "system" || savedScheme === "light" || savedScheme === "dark") {
        setColorSchemeState(savedScheme);
      } else if (legacyTheme === "light" || legacyTheme === "dark") {
        setColorSchemeState(legacyTheme);
      } else {
        setColorSchemeState("dark");
      }

      const savedLight = localStorage.getItem(LS_LIGHT_THEME);
      if (savedLight) setLightThemeIdState(savedLight);

      const savedDark = localStorage.getItem(LS_DARK_THEME);
      if (savedDark) setDarkThemeIdState(savedDark);

      const savedCustom = localStorage.getItem(LS_CUSTOM_THEMES);
      if (savedCustom) {
        const parsed = JSON.parse(savedCustom);
        if (Array.isArray(parsed)) {
          setCustomRecords(
            parsed.filter(
              (c: any) =>
                c && typeof c.id === "string" && typeof c.name === "string" && typeof c.accentHex === "string"
            )
          );
        }
      }
    } catch {
      // ignore localStorage errors
    }
  }, []);

  const themes = useMemo<ThemePreset[]>(() => {
    const customPresets = customRecords.map((r) =>
      createCustomThemePreset(r.id, r.name, r.accentHex)
    );
    return [...BUILTIN_THEME_PRESETS, ...customPresets];
  }, [customRecords]);

  const theme: "light" | "dark" =
    colorScheme === "system" ? (systemPrefersDark ? "dark" : "light") : colorScheme;

  useEffect(() => {
    const activeId = theme === "dark" ? darkThemeId : lightThemeId;
    const preset = themes.find((t) => t.id === activeId) || BUILTIN_THEME_PRESETS[0];
    const palette = theme === "dark" ? preset.dark : preset.light;
    applyPaletteToDocument(theme, palette);
  }, [theme, lightThemeId, darkThemeId, themes]);

  const setColorScheme = useCallback((scheme: ColorSchemeMode) => {
    setColorSchemeState(scheme);
    try {
      localStorage.setItem(LS_COLOR_SCHEME, scheme);
      if (scheme === "light" || scheme === "dark") {
        localStorage.setItem("citemate_theme", scheme);
      }
    } catch {
      // ignore
    }
  }, []);

  const setTheme = useCallback(
    (mode: "light" | "dark") => {
      setColorScheme(mode);
    },
    [setColorScheme]
  );

  const toggleTheme = useCallback(() => {
    setColorScheme(theme === "dark" ? "light" : "dark");
  }, [theme, setColorScheme]);

  const setLightThemeId = useCallback((id: string) => {
    setLightThemeIdState(id);
    try {
      localStorage.setItem(LS_LIGHT_THEME, id);
    } catch {
      // ignore
    }
  }, []);

  const setDarkThemeId = useCallback((id: string) => {
    setDarkThemeIdState(id);
    try {
      localStorage.setItem(LS_DARK_THEME, id);
    } catch {
      // ignore
    }
  }, []);

  const addCustomTheme = useCallback((name: string, accentHex: string) => {
    const id = `custom_${Date.now().toString(36)}`;
    const record: CustomThemeRecord = {
      id,
      name: name.trim() || "Custom",
      accentHex,
    };
    setCustomRecords((prev) => {
      const next = [...prev, record];
      try {
        localStorage.setItem(LS_CUSTOM_THEMES, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    return createCustomThemePreset(id, record.name, accentHex);
  }, []);

  const deleteCustomTheme = useCallback(
    (id: string) => {
      setCustomRecords((prev) => {
        const next = prev.filter((r) => r.id !== id);
        try {
          localStorage.setItem(LS_CUSTOM_THEMES, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      if (lightThemeId === id) setLightThemeId("citemate");
      if (darkThemeId === id) setDarkThemeId("citemate");
    },
    [lightThemeId, darkThemeId, setLightThemeId, setDarkThemeId]
  );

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
    () => ({
      theme,
      colorScheme,
      setColorScheme,
      toggleTheme,
      setTheme,
      lightThemeId,
      darkThemeId,
      setLightThemeId,
      setDarkThemeId,
      themes,
      addCustomTheme,
      deleteCustomTheme,
    }),
    [
      theme,
      colorScheme,
      setColorScheme,
      toggleTheme,
      setTheme,
      lightThemeId,
      darkThemeId,
      setLightThemeId,
      setDarkThemeId,
      themes,
      addCustomTheme,
      deleteCustomTheme,
    ]
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeContext.Provider value={themeValue}>
        <AuthContext.Provider value={authValue}>
          <SplashScreen />
          <CustomCursorSync />
          <FloatingPetOverlay />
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
