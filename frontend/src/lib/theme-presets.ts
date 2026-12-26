export type ColorSchemeMode = "system" | "light" | "dark";

export interface ModePalette {
  bg: string;
  surface: string;
  surfaceSubtle: string;
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentHover: string;
  accentInk: string;
  accentSoft: string;
  accentRgb: string;
  stageBg: string;
  stageGlow1: string;
  stageGlow2: string;
  stageGlow3: string;
  dotColorA: string;
  dotColorB: string;
  orbGradient: string;
}

export interface ThemePreset {
  id: string;
  name: string;
  isCustom?: boolean;
  light: ModePalette;
  dark: ModePalette;
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [82, 121, 245];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function rgbToHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("")}`;
}

export function createCustomThemePreset(id: string, name: string, accentHex: string): ThemePreset {
  const rgb = hexToRgbTuple(accentHex);
  const [r, g, b] = rgb;
  const darker = rgbToHex(mixRgb(rgb, [10, 14, 24], 0.24));
  const lighter = rgbToHex(mixRgb(rgb, [255, 255, 255], 0.32));
  const lightTint = rgbToHex(mixRgb(rgb, [248, 250, 252], 0.92));
  const darkTint = rgbToHex(mixRgb(rgb, [9, 12, 18], 0.93));
  const darkSurface = rgbToHex(mixRgb(rgb, [16, 20, 30], 0.91));
  const darkSubtle = rgbToHex(mixRgb(rgb, [24, 30, 44], 0.87));
  const secRgb = mixRgb(rgb, [56, 189, 248], 0.35);

  return {
    id,
    name: name.trim() || "Custom",
    isCustom: true,
    light: {
      bg: "#f6f7fb",
      surface: "#ffffff",
      surfaceSubtle: "#eef1f6",
      border: "rgba(16, 24, 39, 0.09)",
      borderStrong: "rgba(16, 24, 39, 0.16)",
      textPrimary: "#101827",
      textSecondary: "#3b475a",
      textMuted: "#738096",
      accent: accentHex,
      accentHover: darker,
      accentInk: darker,
      accentSoft: `rgba(${r}, ${g}, ${b}, 0.12)`,
      accentRgb: `${r}, ${g}, ${b}`,
      stageBg: lightTint,
      stageGlow1: `rgba(${r}, ${g}, ${b}, 0.24)`,
      stageGlow2: `rgba(${secRgb[0]}, ${secRgb[1]}, ${secRgb[2]}, 0.18)`,
      stageGlow3: `rgba(${r}, ${g}, ${b}, 0.15)`,
      dotColorA: `rgba(${r}, ${g}, ${b}, 0.34)`,
      dotColorB: `rgba(${secRgb[0]}, ${secRgb[1]}, ${secRgb[2]}, 0.28)`,
      orbGradient: `radial-gradient(circle at 32% 30%, #ffffff 0%, ${lighter} 48%, ${accentHex} 100%)`,
    },
    dark: {
      bg: darkTint,
      surface: darkSurface,
      surfaceSubtle: darkSubtle,
      border: "rgba(148, 163, 184, 0.14)",
      borderStrong: "rgba(148, 163, 184, 0.24)",
      textPrimary: "#f1f5f9",
      textSecondary: "#cbd5e1",
      textMuted: "#8b9bb4",
      accent: accentHex,
      accentHover: lighter,
      accentInk: lighter,
      accentSoft: `rgba(${r}, ${g}, ${b}, 0.18)`,
      accentRgb: `${r}, ${g}, ${b}`,
      stageBg: darkSurface,
      stageGlow1: `rgba(${r}, ${g}, ${b}, 0.22)`,
      stageGlow2: `rgba(${secRgb[0]}, ${secRgb[1]}, ${secRgb[2]}, 0.14)`,
      stageGlow3: `rgba(${r}, ${g}, ${b}, 0.14)`,
      dotColorA: `rgba(${r}, ${g}, ${b}, 0.44)`,
      dotColorB: `rgba(${secRgb[0]}, ${secRgb[1]}, ${secRgb[2]}, 0.34)`,
      orbGradient: `radial-gradient(circle at 30% 28%, ${accentHex} 0%, ${darker} 56%, #0b0f18 100%)`,
    },
  };
}

export const BUILTIN_THEME_PRESETS: ThemePreset[] = [
  {
    id: "citemate",
    name: "CiteMate",
    light: {
      bg: "#f5f7fa",
      surface: "#ffffff",
      surfaceSubtle: "#eef2f6",
      border: "rgba(16, 24, 39, 0.09)",
      borderStrong: "rgba(16, 24, 39, 0.16)",
      textPrimary: "#101827",
      textSecondary: "#3b475a",
      textMuted: "#738096",
      accent: "#1a8bff",
      accentHover: "#0d79f2",
      accentInk: "#2563eb",
      accentSoft: "rgba(26, 139, 255, 0.11)",
      accentRgb: "26, 139, 255",
      stageBg: "#eef4fc",
      stageGlow1: "rgba(37, 99, 235, 0.24)",
      stageGlow2: "rgba(14, 148, 200, 0.18)",
      stageGlow3: "rgba(82, 121, 245, 0.16)",
      dotColorA: "rgba(26, 102, 230, 0.34)",
      dotColorB: "rgba(14, 148, 200, 0.28)",
      orbGradient: "radial-gradient(circle at 30% 28%, #ffffff 0%, #dce8ff 52%, #6384f8 100%)",
    },
    dark: {
      bg: "#090c12",
      surface: "#111622",
      surfaceSubtle: "#182032",
      border: "rgba(148, 163, 184, 0.13)",
      borderStrong: "rgba(148, 163, 184, 0.24)",
      textPrimary: "#f1f5f9",
      textSecondary: "#cbd5e1",
      textMuted: "#8b9bb4",
      accent: "#3b82f6",
      accentHover: "#2563eb",
      accentInk: "#60a5fa",
      accentSoft: "rgba(59, 130, 246, 0.16)",
      accentRgb: "59, 130, 246",
      stageBg: "#0b101b",
      stageGlow1: "rgba(59, 130, 246, 0.20)",
      stageGlow2: "rgba(14, 165, 233, 0.12)",
      stageGlow3: "rgba(99, 102, 241, 0.12)",
      dotColorA: "rgba(96, 165, 250, 0.44)",
      dotColorB: "rgba(56, 189, 248, 0.34)",
      orbGradient: "radial-gradient(circle at 32% 28%, #344468 0%, #151c2e 55%, #090c12 100%)",
    },
  },
  {
    id: "ocean",
    name: "Ocean",
    light: {
      bg: "#f2f8fa",
      surface: "#ffffff",
      surfaceSubtle: "#e6f2f5",
      border: "rgba(12, 54, 72, 0.09)",
      borderStrong: "rgba(12, 54, 72, 0.16)",
      textPrimary: "#0c2230",
      textSecondary: "#304e5e",
      textMuted: "#607f90",
      accent: "#0891b2",
      accentHover: "#0e7490",
      accentInk: "#0e7490",
      accentSoft: "rgba(8, 145, 178, 0.12)",
      accentRgb: "8, 145, 178",
      stageBg: "#eaf6f9",
      stageGlow1: "rgba(6, 182, 212, 0.24)",
      stageGlow2: "rgba(14, 116, 144, 0.18)",
      stageGlow3: "rgba(56, 189, 248, 0.16)",
      dotColorA: "rgba(8, 145, 178, 0.34)",
      dotColorB: "rgba(14, 165, 233, 0.26)",
      orbGradient: "radial-gradient(circle at 30% 28%, #f2fbff 0%, #7dd3fc 52%, #0e7490 100%)",
    },
    dark: {
      bg: "#071117",
      surface: "#0d1b24",
      surfaceSubtle: "#142733",
      border: "rgba(125, 211, 252, 0.13)",
      borderStrong: "rgba(125, 211, 252, 0.24)",
      textPrimary: "#eef8fc",
      textSecondary: "#bfd8e4",
      textMuted: "#7fa0b2",
      accent: "#06b6d4",
      accentHover: "#22d3ee",
      accentInk: "#38bdf8",
      accentSoft: "rgba(6, 182, 212, 0.18)",
      accentRgb: "6, 182, 212",
      stageBg: "#0a1720",
      stageGlow1: "rgba(6, 182, 212, 0.22)",
      stageGlow2: "rgba(20, 184, 166, 0.14)",
      stageGlow3: "rgba(56, 189, 248, 0.13)",
      dotColorA: "rgba(34, 211, 238, 0.42)",
      dotColorB: "rgba(45, 212, 191, 0.32)",
      orbGradient: "radial-gradient(circle at 32% 28%, #2a788d 0%, #103242 58%, #071117 100%)",
    },
  },
  {
    id: "rose",
    name: "Rose",
    light: {
      bg: "#fdf5f8",
      surface: "#ffffff",
      surfaceSubtle: "#f9eaf0",
      border: "rgba(131, 24, 67, 0.09)",
      borderStrong: "rgba(131, 24, 67, 0.16)",
      textPrimary: "#23101a",
      textSecondary: "#583547",
      textMuted: "#8c6679",
      accent: "#e11d74",
      accentHover: "#be185d",
      accentInk: "#be185d",
      accentSoft: "rgba(225, 29, 116, 0.11)",
      accentRgb: "225, 29, 116",
      stageBg: "#fdf0f6",
      stageGlow1: "rgba(236, 72, 153, 0.22)",
      stageGlow2: "rgba(244, 63, 94, 0.16)",
      stageGlow3: "rgba(192, 132, 252, 0.15)",
      dotColorA: "rgba(225, 29, 116, 0.32)",
      dotColorB: "rgba(244, 114, 182, 0.26)",
      orbGradient: "radial-gradient(circle at 32% 28%, #fff1f7 0%, #f9a8d4 48%, #db2777 100%)",
    },
    dark: {
      bg: "#120910",
      surface: "#1c1019",
      surfaceSubtle: "#291725",
      border: "rgba(244, 114, 182, 0.14)",
      borderStrong: "rgba(244, 114, 182, 0.24)",
      textPrimary: "#fdf2f8",
      textSecondary: "#e5c2d4",
      textMuted: "#a98296",
      accent: "#ec4899",
      accentHover: "#f472b6",
      accentInk: "#f472b6",
      accentSoft: "rgba(236, 72, 153, 0.18)",
      accentRgb: "236, 72, 153",
      stageBg: "#170c15",
      stageGlow1: "rgba(236, 72, 153, 0.22)",
      stageGlow2: "rgba(190, 24, 93, 0.16)",
      stageGlow3: "rgba(168, 85, 247, 0.12)",
      dotColorA: "rgba(244, 114, 182, 0.42)",
      dotColorB: "rgba(251, 113, 133, 0.32)",
      orbGradient: "radial-gradient(circle at 30% 28%, #9d174d 0%, #4c0d29 56%, #140811 100%)",
    },
  },
  {
    id: "grove",
    name: "Grove",
    light: {
      bg: "#f4f8f5",
      surface: "#ffffff",
      surfaceSubtle: "#e8f2eb",
      border: "rgba(16, 56, 36, 0.09)",
      borderStrong: "rgba(16, 56, 36, 0.16)",
      textPrimary: "#0e2217",
      textSecondary: "#335241",
      textMuted: "#63806f",
      accent: "#10b981",
      accentHover: "#059669",
      accentInk: "#047857",
      accentSoft: "rgba(16, 185, 129, 0.12)",
      accentRgb: "16, 185, 129",
      stageBg: "#edf7f1",
      stageGlow1: "rgba(16, 185, 129, 0.22)",
      stageGlow2: "rgba(20, 184, 166, 0.16)",
      stageGlow3: "rgba(132, 204, 22, 0.12)",
      dotColorA: "rgba(16, 185, 129, 0.32)",
      dotColorB: "rgba(20, 184, 166, 0.26)",
      orbGradient: "radial-gradient(circle at 30% 30%, #f5f5e6 0%, #6ee7b7 52%, #059669 100%)",
    },
    dark: {
      bg: "#08120e",
      surface: "#0f1e17",
      surfaceSubtle: "#172c22",
      border: "rgba(110, 231, 183, 0.13)",
      borderStrong: "rgba(110, 231, 183, 0.23)",
      textPrimary: "#ecfdf5",
      textSecondary: "#c2dfd1",
      textMuted: "#7da391",
      accent: "#10b981",
      accentHover: "#34d399",
      accentInk: "#34d399",
      accentSoft: "rgba(16, 185, 129, 0.18)",
      accentRgb: "16, 185, 129",
      stageBg: "#0c1913",
      stageGlow1: "rgba(16, 185, 129, 0.22)",
      stageGlow2: "rgba(20, 184, 166, 0.14)",
      stageGlow3: "rgba(163, 230, 53, 0.10)",
      dotColorA: "rgba(52, 211, 153, 0.40)",
      dotColorB: "rgba(45, 212, 191, 0.30)",
      orbGradient: "radial-gradient(circle at 30% 28%, #34a87d 0%, #1b4332 56%, #08120e 100%)",
    },
  },
  {
    id: "ember",
    name: "Ember",
    light: {
      bg: "#fbf7f4",
      surface: "#ffffff",
      surfaceSubtle: "#f5ece6",
      border: "rgba(88, 38, 16, 0.09)",
      borderStrong: "rgba(88, 38, 16, 0.16)",
      textPrimary: "#24140d",
      textSecondary: "#593e30",
      textMuted: "#8b6d5e",
      accent: "#ea580c",
      accentHover: "#c2410c",
      accentInk: "#c2410c",
      accentSoft: "rgba(234, 88, 12, 0.11)",
      accentRgb: "234, 88, 12",
      stageBg: "#fdf3ec",
      stageGlow1: "rgba(249, 115, 22, 0.22)",
      stageGlow2: "rgba(245, 158, 11, 0.16)",
      stageGlow3: "rgba(239, 68, 68, 0.12)",
      dotColorA: "rgba(234, 88, 12, 0.32)",
      dotColorB: "rgba(245, 158, 11, 0.26)",
      orbGradient: "radial-gradient(circle at 30% 28%, #fff4eb 0%, #fdba74 48%, #c2410c 100%)",
    },
    dark: {
      bg: "#120c09",
      surface: "#1d140f",
      surfaceSubtle: "#2a1d16",
      border: "rgba(251, 146, 60, 0.14)",
      borderStrong: "rgba(251, 146, 60, 0.24)",
      textPrimary: "#fff7ed",
      textSecondary: "#e2cbc0",
      textMuted: "#a6897b",
      accent: "#f97316",
      accentHover: "#fb923c",
      accentInk: "#fb923c",
      accentSoft: "rgba(249, 115, 22, 0.18)",
      accentRgb: "249, 115, 22",
      stageBg: "#17100c",
      stageGlow1: "rgba(249, 115, 22, 0.22)",
      stageGlow2: "rgba(245, 158, 11, 0.14)",
      stageGlow3: "rgba(239, 68, 68, 0.11)",
      dotColorA: "rgba(251, 146, 60, 0.40)",
      dotColorB: "rgba(251, 191, 36, 0.30)",
      orbGradient: "radial-gradient(circle at 30% 28%, #b46535 0%, #522814 58%, #140c08 100%)",
    },
  },
  {
    id: "iris",
    name: "Iris",
    light: {
      bg: "#f7f5fc",
      surface: "#ffffff",
      surfaceSubtle: "#efeaf9",
      border: "rgba(59, 28, 120, 0.09)",
      borderStrong: "rgba(59, 28, 120, 0.16)",
      textPrimary: "#18102b",
      textSecondary: "#453766",
      textMuted: "#766799",
      accent: "#7c3aed",
      accentHover: "#6d28d9",
      accentInk: "#6d28d9",
      accentSoft: "rgba(124, 58, 237, 0.11)",
      accentRgb: "124, 58, 237",
      stageBg: "#f3effd",
      stageGlow1: "rgba(139, 92, 246, 0.23)",
      stageGlow2: "rgba(192, 132, 252, 0.17)",
      stageGlow3: "rgba(99, 102, 241, 0.15)",
      dotColorA: "rgba(124, 58, 237, 0.32)",
      dotColorB: "rgba(167, 139, 250, 0.28)",
      orbGradient: "radial-gradient(circle at 30% 28%, #faf5ff 0%, #c4b5fd 50%, #7c3aed 100%)",
    },
    dark: {
      bg: "#0d0a16",
      surface: "#161124",
      surfaceSubtle: "#211936",
      border: "rgba(196, 181, 253, 0.14)",
      borderStrong: "rgba(196, 181, 253, 0.24)",
      textPrimary: "#f5f3ff",
      textSecondary: "#d4cceb",
      textMuted: "#9589b8",
      accent: "#8b5cf6",
      accentHover: "#a78bfa",
      accentInk: "#a78bfa",
      accentSoft: "rgba(139, 92, 246, 0.18)",
      accentRgb: "139, 92, 246",
      stageBg: "#120e1e",
      stageGlow1: "rgba(139, 92, 246, 0.23)",
      stageGlow2: "rgba(168, 85, 247, 0.14)",
      stageGlow3: "rgba(99, 102, 241, 0.14)",
      dotColorA: "rgba(167, 139, 250, 0.42)",
      dotColorB: "rgba(192, 132, 252, 0.32)",
      orbGradient: "radial-gradient(circle at 30% 28%, #7c58c4 0%, #312059 58%, #0d0a16 100%)",
    },
  },
];

export const CUSTOM_ACCENT_SWATCHES = [
  "#1a8bff",
  "#0891b2",
  "#10b981",
  "#84cc16",
  "#eab308",
  "#f97316",
  "#ef4444",
  "#ec4899",
  "#8b5cf6",
  "#6366f1",
];

export function applyPaletteToDocument(
  resolvedMode: "light" | "dark",
  palette: ModePalette
): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle("dark", resolvedMode === "dark");
  root.style.setProperty("--bg", palette.bg);
  root.style.setProperty("--surface", palette.surface);
  root.style.setProperty("--surface-subtle", palette.surfaceSubtle);
  root.style.setProperty("--border", palette.border);
  root.style.setProperty("--border-strong", palette.borderStrong);
  root.style.setProperty("--text-primary", palette.textPrimary);
  root.style.setProperty("--text-secondary", palette.textSecondary);
  root.style.setProperty("--text-muted", palette.textMuted);
  root.style.setProperty("--accent", palette.accent);
  root.style.setProperty("--accent-hover", palette.accentHover);
  root.style.setProperty("--accent-ink", palette.accentInk);
  root.style.setProperty("--accent-soft", palette.accentSoft);
  root.style.setProperty("--accent-rgb", palette.accentRgb);
  root.style.setProperty("--stage-bg", palette.stageBg);
  root.style.setProperty("--stage-glow-1", palette.stageGlow1);
  root.style.setProperty("--stage-glow-2", palette.stageGlow2);
  root.style.setProperty("--stage-glow-3", palette.stageGlow3);
  root.style.setProperty("--dot-color-a", palette.dotColorA);
  root.style.setProperty("--dot-color-b", palette.dotColorB);
}
