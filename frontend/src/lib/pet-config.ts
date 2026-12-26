export type PetAnimalId = "cat" | "shiba" | "penguin" | "owl" | "fox";

export type PetState =
  | "walk"
  | "idle"
  | "sit"
  | "sleep"
  | "happy"
  | "eat"
  | "play"
  | "drag";

export type PetBedKind = "cushion" | "rug" | "ice" | "perch" | "den";
export type PetParticleStyle = "paw" | "sparkle" | "snow" | "feather" | "leaf";

export interface PetHomeSpot {
  label: string;
  bedKind: PetBedKind;
  /** Normalized 0..1 viewport anchor for the sleep spot */
  anchorX: number;
  anchorY: number;
  /** Preferred wander radius in pixels around home spot */
  wanderRadius: number;
}

export interface PetVariantSpec {
  id: PetAnimalId;
  name: string;
  species: string;
  tagline: string;
  personalityTitle: string;
  personalityDesc: string;
  accent: string;
  particleStyle: PetParticleStyle;
  particleColor: string;
  favoriteFood: { name: string; emoji: string };
  speedRange: [number, number];
  sleepChance: number;
  sitChance: number;
  playChance: number;
  homeSpot: PetHomeSpot;
  chirps: string[];
  eatLines: string[];
  sleepLines: string[];
  playLines: string[];
  wakeLines: string[];
}

export const PET_VARIANTS: PetVariantSpec[] = [
  {
    id: "cat",
    name: "Mochi",
    species: "Tabby Cat",
    tagline: "Cozy cushion napper",
    personalityTitle: "Cozy & Aloof-Sweet",
    personalityDesc: "Loves long cushion naps, leisurely strolls, and gentle chin scratches.",
    accent: "#F59E0B",
    particleStyle: "paw",
    particleColor: "#FDBA74",
    favoriteFood: { name: "Fish Biscuit", emoji: "🐟" },
    speedRange: [34, 62],
    sleepChance: 0.45,
    sitChance: 0.35,
    playChance: 0.08,
    homeSpot: {
      label: "Cozy Cushion",
      bedKind: "cushion",
      anchorX: 0.08,
      anchorY: 0.85,
      wanderRadius: 240,
    },
    chirps: ["Purr~", "Mrrp!", "More chin rubs~", "Cozy vibes~", "You got this!"],
    eatLines: ["Nom nom~ 🐟", "Crunchy fish!", "Purrfect snack!"],
    sleepLines: ["Time for a catnap...", "Cushion calls~", "Zzz... purr..."],
    playLines: ["Pounce!", "Got the sparkle!", "Zoomies!"],
    wakeLines: ["*big stretch* ~", "Mrow? Awake!", "Back to supervising~"],
  },
  {
    id: "shiba",
    name: "Boba",
    species: "Shiba Pup",
    tagline: "Bouncy study buddy",
    personalityTitle: "Energetic & Loyal",
    personalityDesc: "Bouncy trot, frequent zoomies, and always thrilled for treats & pats.",
    accent: "#EA580C",
    particleStyle: "sparkle",
    particleColor: "#FB923C",
    favoriteFood: { name: "Crunchy Bone", emoji: "🦴" },
    speedRange: [60, 112],
    sleepChance: 0.24,
    sitChance: 0.28,
    playChance: 0.28,
    homeSpot: {
      label: "Warm Dog Rug",
      bedKind: "rug",
      anchorX: 0.24,
      anchorY: 0.86,
      wanderRadius: 280,
    },
    chirps: ["Woof!", "Such cite!", "Good paper!", "Best friend!", "Keep going!"],
    eatLines: ["Cronch! 🦴", "Best treat ever!", "More pls?!"],
    sleepLines: ["Heading to my rug~", "Nap time, boss!", "Dreaming of bones..."],
    playLines: ["ZOOMIES!!", "Catch me!", "Bork bork! ✨"],
    wakeLines: ["Ready to go!!", "Woof! Missed you!", "Let's research!"],
  },
  {
    id: "penguin",
    name: "Pebble",
    species: "Baby Penguin",
    tagline: "Chill ice-floe slider",
    personalityTitle: "Playful & Chill",
    personalityDesc: "Waddles with frosty snowflakes and snoozes on a sparkling ice floe.",
    accent: "#0EA5E9",
    particleStyle: "snow",
    particleColor: "#7DD3FC",
    favoriteFood: { name: "Chilly Sardine", emoji: "🐠" },
    speedRange: [44, 82],
    sleepChance: 0.34,
    sitChance: 0.3,
    playChance: 0.2,
    homeSpot: {
      label: "Ice Floe Pad",
      bedKind: "ice",
      anchorX: 0.88,
      anchorY: 0.85,
      wanderRadius: 250,
    },
    chirps: ["Noot noot!", "Chill research~", "Waddle!", "Cool data!", "Brr~"],
    eatLines: ["Yum chilly fish! 🐠", "Noot! Delicious!", "Fresh & frosty!"],
    sleepLines: ["Sliding to my ice pad...", "Chilly nap time~", "Brr... zzz..."],
    playLines: ["Belly slide! ❄️", "Flap flap!", "Snow party!"],
    wakeLines: ["Noot! Refreshed!", "Ready to waddle!", "Stay cool~"],
  },
  {
    id: "owl",
    name: "Pip",
    species: "Scholar Owl",
    tagline: "Wise perch observer",
    personalityTitle: "Wise & Curious",
    personalityDesc: "Glides near the top perch, drops soft feathers, and loves verified cites.",
    accent: "#8B5CF6",
    particleStyle: "feather",
    particleColor: "#C4B5FD",
    favoriteFood: { name: "Berry Acorn", emoji: "🫐" },
    speedRange: [50, 88],
    sleepChance: 0.32,
    sitChance: 0.38,
    playChance: 0.14,
    homeSpot: {
      label: "Branch Perch",
      bedKind: "perch",
      anchorX: 0.88,
      anchorY: 0.15,
      wanderRadius: 260,
    },
    chirps: ["Hoot hoot!", "Peer-reviewed!", "Wise claim!", "Check p. 4!", "Brilliant!"],
    eatLines: ["Delightful berries! 🫐", "Brain food!", "Hoot! Splendid!"],
    sleepLines: ["Returning to my perch...", "Resting my feathers~", "Dreaming of DOIs..."],
    playLines: ["Flutter loop! ✨", "Look at these wings!", "Hoot-hooray!"],
    wakeLines: ["Hoot! Eyes sharp!", "Shall we cite?", "Back on watch!"],
  },
  {
    id: "fox",
    name: "Miso",
    species: "Fennec Fox",
    tagline: "Quick clever explorer",
    personalityTitle: "Clever & Mischievous",
    personalityDesc: "Darts curiously around its leafy den with big ear twitches and sparkles.",
    accent: "#F97316",
    particleStyle: "leaf",
    particleColor: "#FDBA74",
    favoriteFood: { name: "Sweet Melon", emoji: "🍈" },
    speedRange: [66, 122],
    sleepChance: 0.28,
    sitChance: 0.24,
    playChance: 0.28,
    homeSpot: {
      label: "Leafy Den",
      bedKind: "den",
      anchorX: 0.08,
      anchorY: 0.54,
      wanderRadius: 270,
    },
    chirps: ["Yip!", "Clever!", "Fluffy tail~", "Found a gem!", "Stay curious!"],
    eatLines: ["Sweet melon! 🍈", "Yip! Tasty!", "Best snack ever~"],
    sleepLines: ["Curling in my den...", "Tail blanket engaged~", "Cozy leaves..."],
    playLines: ["Boing! ✨", "Too fast for you!", "Yip yip!"],
    wakeLines: ["Ears up! What's new?", "Yip! Adventure time!", "Let's explore!"],
  },
];

export interface PetSettingsState {
  enabled: boolean;
  animal: PetAnimalId;
}

const LS_PET_KEY = "citemate_floating_pet_v1";

export function loadPetSettings(): PetSettingsState {
  if (typeof window === "undefined") {
    return { enabled: false, animal: "owl" };
  }
  try {
    const raw = window.localStorage.getItem(LS_PET_KEY);
    if (!raw) return { enabled: false, animal: "owl" };
    const parsed = JSON.parse(raw);
    const validAnimal = PET_VARIANTS.some((v) => v.id === parsed?.animal)
      ? (parsed.animal as PetAnimalId)
      : "owl";
    return {
      enabled: Boolean(parsed?.enabled),
      animal: validAnimal,
    };
  } catch {
    return { enabled: false, animal: "owl" };
  }
}

export function savePetSettings(next: PetSettingsState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LS_PET_KEY, JSON.stringify(next));
    window.dispatchEvent(
      new CustomEvent<PetSettingsState>("citemate:pet-changed", { detail: next })
    );
  } catch {
    // ignore
  }
}

export function onPetSettingsChanged(
  handler: (next: PetSettingsState) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const onCustom = (ev: Event) => {
    const detail = (ev as CustomEvent<PetSettingsState>)?.detail;
    if (detail) handler(detail);
  };
  const onStorage = (ev: StorageEvent) => {
    if (ev.key === LS_PET_KEY) handler(loadPetSettings());
  };
  window.addEventListener("citemate:pet-changed", onCustom);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener("citemate:pet-changed", onCustom);
    window.removeEventListener("storage", onStorage);
  };
}
