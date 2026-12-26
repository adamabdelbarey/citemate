export type PetAnimalId = "cat" | "shiba" | "penguin" | "owl" | "fox";
export type PetState = "walk" | "idle" | "sit" | "sleep" | "happy" | "drag";

export interface PetVariantSpec {
  id: PetAnimalId;
  name: string;
  species: string;
  tagline: string;
  accent: string;
  chirps: string[];
}

export const PET_VARIANTS: PetVariantSpec[] = [
  {
    id: "cat",
    name: "Mochi",
    species: "Tabby Cat",
    tagline: "Purrs on a tiny cloud",
    accent: "#F59E0B",
    chirps: ["Purr~", "Meow!", "Nice quote!", "Cozy vibes~", "You got this!"],
  },
  {
    id: "shiba",
    name: "Boba",
    species: "Shiba Pup",
    tagline: "Bouncy study buddy",
    accent: "#EA580C",
    chirps: ["Woof!", "Such cite!", "Good paper!", "Happy pup!", "Keep going!"],
  },
  {
    id: "penguin",
    name: "Pebble",
    species: "Baby Penguin",
    tagline: "Flaps & glides smoothly",
    accent: "#0EA5E9",
    chirps: ["Noot noot!", "Chill research~", "Waddle!", "Cool data!", "Brr~"],
  },
  {
    id: "owl",
    name: "Pip",
    species: "Scholar Owl",
    tagline: "Loves verified citations",
    accent: "#8B5CF6",
    chirps: ["Hoot hoot!", "Peer-reviewed!", "Wise claim!", "Check p. 4!", "Brilliant!"],
  },
  {
    id: "fox",
    name: "Miso",
    species: "Fennec Fox",
    tagline: "Big ears, sharp focus",
    accent: "#F97316",
    chirps: ["Yip!", "Clever!", "Fluffy tail~", "Found a gem!", "Stay curious!"],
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
