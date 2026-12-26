"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { FloatingPetArt } from "@/components/layout/floating-pet-art";
import {
  loadPetSettings,
  onPetSettingsChanged,
  PET_VARIANTS,
  savePetSettings,
  type PetAnimalId,
  type PetSettingsState,
} from "@/lib/pet-config";
import { cn } from "@/lib/utils";

export function PetSettings() {
  const [state, setState] = useState<PetSettingsState>({
    enabled: false,
    animal: "owl",
  });

  useEffect(() => {
    setState(loadPetSettings());
    return onPetSettingsChanged((next) => setState(next));
  }, []);

  const update = (patch: Partial<PetSettingsState>) => {
    const next: PetSettingsState = { ...state, ...patch };
    setState(next);
    savePetSettings(next);
  };

  const selectAnimal = (animal: PetAnimalId) => {
    update({ animal, enabled: true });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--accent)]" />
            <span>Floating Screen Companion</span>
          </h3>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Enable an animated cartoony animal with its own personality &amp; cozy home spot. Click it to pet, feed, play, or send to sleep!
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={state.enabled}
          onClick={() => update({ enabled: !state.enabled })}
          className={cn(
            "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer",
            state.enabled ? "bg-[var(--accent)]" : "bg-[var(--border-strong)]"
          )}
        >
          <span
            className={cn(
              "inline-block h-4.5 w-4.5 rounded-full bg-white shadow transition-transform",
              state.enabled ? "translate-x-5.5" : "translate-x-1"
            )}
          />
        </button>
      </div>

      {/* Animal Variant Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
        {PET_VARIANTS.map((pet) => {
          const selected = state.enabled && state.animal === pet.id;
          return (
            <button
              key={pet.id}
              type="button"
              onClick={() => selectAnimal(pet.id)}
              className={cn(
                "group rounded-xl border p-2.5 flex flex-col items-center gap-1.5 text-center transition-all cursor-pointer",
                selected
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] ring-2 ring-[var(--accent)]/25"
                  : "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]/60"
              )}
            >
              <div className="h-16 w-20 flex items-center justify-center transition-transform group-hover:-translate-y-1">
                <FloatingPetArt
                  animal={pet.id}
                  state={selected ? "happy" : "walk"}
                  happy={selected}
                  size={52}
                />
              </div>
              <div className="min-w-0 w-full">
                <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                  {pet.name}
                </p>
                <p className="text-[10px] text-[var(--text-muted)] truncate">
                  {pet.personalityTitle}
                </p>
                <p className="text-[9.5px] text-[var(--accent-ink)] truncate mt-0.5">
                  {pet.homeSpot.label} · {pet.favoriteFood.emoji}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
