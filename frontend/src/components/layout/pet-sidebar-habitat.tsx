"use client";

import { useEffect, useState } from "react";
import { Home } from "lucide-react";
import {
  loadPetSettings,
  onPetSettingsChanged,
  PET_VARIANTS,
  type PetAnimalId,
  type PetSettingsState,
  type PetState,
} from "@/lib/pet-config";
import { cn } from "@/lib/utils";

interface PetLiveStatus {
  state: PetState;
  atHome: boolean;
  goingHome: boolean;
}

function HabitatSceneSvg({ animal }: { animal: PetAnimalId }) {
  switch (animal) {
    case "cat":
      return (
        <svg viewBox="0 0 220 96" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full">
          <defs>
            <linearGradient id="catWall" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFF7ED" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#FFEDD5" stopOpacity="0.95" />
            </linearGradient>
          </defs>
          <rect width="220" height="96" fill="url(#catWall)" />
          {/* Cozy window with warm sunset sky */}
          <rect x="142" y="10" width="56" height="36" rx="5" fill="#FDE68A" stroke="#C2410C" strokeWidth="1.8" />
          <path d="M 142 30 Q 170 22 198 30 L 198 46 L 142 46 Z" fill="#FB923C" fillOpacity="0.55" />
          <circle cx="179" cy="21" r="5" fill="#FFFBEB" />
          <line x1="170" y1="10" x2="170" y2="46" stroke="#C2410C" strokeWidth="1.5" />
          <line x1="142" y1="28" x2="198" y2="28" stroke="#C2410C" strokeWidth="1.5" />
          {/* Warm wooden floorboards */}
          <rect x="0" y="64" width="220" height="32" fill="#FDBA74" fillOpacity="0.55" />
          <line x1="0" y1="64" x2="220" y2="64" stroke="#EA580C" strokeOpacity="0.35" strokeWidth="1.2" />
          {/* Plush stitched cat cushion centered */}
          <ellipse cx="110" cy="83" rx="46" ry="9" fill="#7C2D12" fillOpacity="0.16" />
          <ellipse cx="110" cy="76" rx="44" ry="13" fill="#FB923C" stroke="#7C2D12" strokeWidth="1.8" />
          <ellipse cx="110" cy="73" rx="34" ry="8.5" fill="#FFF7ED" stroke="#EA580C" strokeWidth="1.3" strokeDasharray="4 3" />
          {/* Cute yarn ball */}
          <circle cx="34" cy="76" r="8" fill="#F43F5E" stroke="#881337" strokeWidth="1.5" />
          <path d="M 29 73 Q 34 76 39 72 M 28 78 Q 34 80 40 77" stroke="#FDA4AF" strokeWidth="1.2" fill="none" />
          <path d="M 41 80 Q 49 84 55 81" stroke="#F43F5E" strokeWidth="1.5" strokeLinecap="round" fill="none" />
        </svg>
      );

    case "shiba":
      return (
        <svg viewBox="0 0 220 96" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full">
          <defs>
            <linearGradient id="shibaSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FEF3C7" />
              <stop offset="100%" stopColor="#FDE68A" />
            </linearGradient>
          </defs>
          <rect width="220" height="96" fill="url(#shibaSky)" />
          {/* Soft sun & clouds */}
          <circle cx="186" cy="20" r="10" fill="#F59E0B" fillOpacity="0.35" />
          <circle cx="186" cy="20" r="6" fill="#F59E0B" fillOpacity="0.7" />
          {/* Wooden backyard fence */}
          <g fill="#FDBA74" stroke="#9A3412" strokeWidth="1.1" fillOpacity="0.65">
            <rect x="8" y="38" width="14" height="28" rx="2" />
            <rect x="26" y="38" width="14" height="28" rx="2" />
            <rect x="44" y="38" width="14" height="28" rx="2" />
            <rect x="162" y="38" width="14" height="28" rx="2" />
            <rect x="180" y="38" width="14" height="28" rx="2" />
            <rect x="198" y="38" width="14" height="28" rx="2" />
          </g>
          {/* Grassy yard floor */}
          <rect x="0" y="62" width="220" height="34" fill="#86EFAC" fillOpacity="0.65" />
          <path d="M 0 62 Q 55 57 110 62 T 220 62 L 220 96 L 0 96 Z" fill="#4ADE80" fillOpacity="0.35" />
          {/* Warm dog rug */}
          <ellipse cx="110" cy="83" rx="48" ry="8.5" fill="#14532D" fillOpacity="0.18" />
          <ellipse cx="110" cy="77" rx="46" ry="12" fill="#EF4444" stroke="#7F1D1D" strokeWidth="1.8" />
          <ellipse cx="110" cy="76" rx="36" ry="8" fill="#FFFBEB" stroke="#F59E0B" strokeWidth="1.4" />
          {/* Little blue water/food bowl */}
          <path d="M 168 72 L 171 81 L 185 81 L 188 72 Z" fill="#38BDF8" stroke="#0C4A6E" strokeWidth="1.5" strokeLinejoin="round" />
          <ellipse cx="178" cy="72" rx="10" ry="2.8" fill="#7DD3FC" stroke="#0C4A6E" strokeWidth="1.3" />
        </svg>
      );

    case "penguin":
      return (
        <svg viewBox="0 0 220 96" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full">
          <defs>
            <linearGradient id="arcticSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0C4A6E" />
              <stop offset="100%" stopColor="#38BDF8" />
            </linearGradient>
          </defs>
          <rect width="220" height="96" fill="url(#arcticSky)" />
          {/* Aurora shimmer & stars */}
          <path d="M 10 22 Q 70 8 130 24 T 215 16" stroke="#7DD3FC" strokeOpacity="0.4" strokeWidth="6" strokeLinecap="round" fill="none" />
          <circle cx="32" cy="18" r="1.4" fill="#FFFFFF" />
          <circle cx="88" cy="14" r="1.2" fill="#E0F2FE" />
          <circle cx="152" cy="19" r="1.5" fill="#FFFFFF" />
          <circle cx="195" cy="14" r="1.1" fill="#BAE6FD" />
          {/* Mini igloo silhouette on right */}
          <path d="M 162 64 C 162 44 198 44 198 64 Z" fill="#E0F2FE" stroke="#0369A1" strokeWidth="1.5" />
          <path d="M 173 64 C 173 54 187 54 187 64 Z" fill="#0369A1" />
          {/* Icy water + snow bank */}
          <rect x="0" y="63" width="220" height="33" fill="#0284C7" fillOpacity="0.5" />
          {/* Sparkling Ice Floe Pad centered */}
          <path
            d="M 60 76 L 74 66 L 146 65 L 160 75 L 150 86 L 70 86 Z"
            fill="#BAE6FD"
            stroke="#0369A1"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M 68 75 L 78 68 L 142 67.5 L 152 74.5 L 142 81 L 78 81 Z" fill="#F0F9FF" />
          {/* Snowflakes */}
          <text x="26" y="42" fill="#E0F2FE" fontSize="10" opacity="0.85">❄</text>
          <text x="136" y="34" fill="#E0F2FE" fontSize="9" opacity="0.75">❄</text>
        </svg>
      );

    case "fox":
      return (
        <svg viewBox="0 0 220 96" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full">
          <defs>
            <linearGradient id="foxSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#431407" />
              <stop offset="55%" stopColor="#9A3412" />
              <stop offset="100%" stopColor="#EA580C" />
            </linearGradient>
          </defs>
          <rect width="220" height="96" fill="url(#foxSky)" />
          {/* Glowing fireflies */}
          <circle cx="34" cy="24" r="2.2" fill="#FDE047" fillOpacity="0.85" />
          <circle cx="176" cy="22" r="2" fill="#FDE047" fillOpacity="0.75" />
          <circle cx="144" cy="36" r="1.5" fill="#FEF08A" fillOpacity="0.8" />
          {/* Woodland hills */}
          <path d="M 0 64 Q 55 46 115 62 T 220 56 L 220 96 L 0 96 Z" fill="#14532D" fillOpacity="0.85" />
          {/* Cozy leafy den nest centered */}
          <ellipse cx="110" cy="83" rx="46" ry="8.5" fill="#052E16" fillOpacity="0.35" />
          <ellipse cx="110" cy="76" rx="44" ry="12" fill="#4ADE80" stroke="#14532D" strokeWidth="1.8" />
          <ellipse cx="110" cy="74" rx="32" ry="7.8" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.4" />
          {/* Autumn leaves */}
          <ellipse cx="70" cy="76" rx="8" ry="4" transform="rotate(-18 70 76)" fill="#F97316" stroke="#7C2D12" strokeWidth="1.3" />
          <ellipse cx="150" cy="77" rx="8" ry="4" transform="rotate(18 150 77)" fill="#F59E0B" stroke="#7C2D12" strokeWidth="1.3" />
          <ellipse cx="86" cy="83" rx="6.5" ry="3.3" transform="rotate(12 86 83)" fill="#FB923C" stroke="#7C2D12" strokeWidth="1.2" />
        </svg>
      );

    case "owl":
    default:
      return (
        <svg viewBox="0 0 220 96" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full">
          <defs>
            <linearGradient id="owlSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1E1B4B" />
              <stop offset="100%" stopColor="#4C1D95" />
            </linearGradient>
          </defs>
          <rect width="220" height="96" fill="url(#owlSky)" />
          {/* Crescent moon & starry night */}
          <path d="M 184 14 A 9 9 0 1 0 194 26 A 7 7 0 1 1 184 14 Z" fill="#FDE68A" />
          <circle cx="28" cy="18" r="1.4" fill="#FFFFFF" />
          <circle cx="64" cy="26" r="1.2" fill="#DDD6FE" />
          <circle cx="122" cy="16" r="1.6" fill="#FDE68A" />
          <circle cx="154" cy="28" r="1.2" fill="#FFFFFF" />
          {/* Wooden branch perch across habitat */}
          <path d="M 8 76 Q 110 66 212 75" stroke="#78350F" strokeWidth="11" strokeLinecap="round" />
          <path d="M 8 75 Q 110 65 212 74" stroke="#B45309" strokeWidth="5.5" strokeLinecap="round" />
          {/* Sprouting leaves */}
          <ellipse cx="26" cy="67" rx="8" ry="4.5" transform="rotate(-24 26 67)" fill="#22C55E" stroke="#14532D" strokeWidth="1.3" />
          <ellipse cx="192" cy="66" rx="8" ry="4.5" transform="rotate(20 192 66)" fill="#4ADE80" stroke="#14532D" strokeWidth="1.3" />
          {/* Tiny stack of scholarly books */}
          <rect x="152" y="59" width="22" height="9" rx="2" fill="#8B5CF6" stroke="#1E1B4B" strokeWidth="1.3" />
          <rect x="155" y="51" width="17" height="8" rx="2" fill="#F59E0B" stroke="#1E1B4B" strokeWidth="1.3" />
        </svg>
      );
  }
}

export function PetSidebarHabitat({
  slim = false,
  isDesktop = true,
}: {
  slim?: boolean;
  isDesktop?: boolean;
}) {
  const [settings, setSettings] = useState<PetSettingsState>({
    enabled: false,
    animal: "owl",
  });
  const [liveStatus, setLiveStatus] = useState<PetLiveStatus>({
    state: "walk",
    atHome: false,
    goingHome: false,
  });

  useEffect(() => {
    setSettings(loadPetSettings());
    const unsub = onPetSettingsChanged((next) => setSettings(next));
    const onStatus = (ev: Event) => {
      const detail = (ev as CustomEvent<PetLiveStatus>)?.detail;
      if (detail) setLiveStatus(detail);
    };
    window.addEventListener("citemate:pet-status", onStatus);
    return () => {
      unsub();
      window.removeEventListener("citemate:pet-status", onStatus);
    };
  }, []);

  if (!settings.enabled) return null;

  const spec = PET_VARIANTS.find((v) => v.id === settings.animal) || PET_VARIANTS[0];

  const handleCallOrToggle = () => {
    window.dispatchEvent(new CustomEvent("citemate:pet-call-home"));
  };

  if (slim) {
    return (
      <button
        type="button"
        onClick={handleCallOrToggle}
        title={`${spec.name}'s ${spec.homeSpot.label} — click to call ${spec.name} home`}
        className="h-8 w-8 rounded-lg border border-[var(--border-strong)] flex items-center justify-center relative overflow-hidden cursor-pointer hover:scale-105 transition-transform"
        style={{ backgroundColor: `${spec.accent}22` }}
        aria-label={`Call ${spec.name} to ${spec.homeSpot.label}`}
      >
        <Home className="h-3.5 w-3.5" style={{ color: spec.accent }} />
        {liveStatus.atHome && (
          <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-emerald-400" />
        )}
      </button>
    );
  }

  const isDarkScene = spec.id === "penguin" || spec.id === "owl" || spec.id === "fox";

  return (
    <div
      data-pet-habitat={isDesktop ? "true" : undefined}
      onClick={handleCallOrToggle}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleCallOrToggle();
        }
      }}
      title={
        liveStatus.atHome
          ? `${spec.name} is resting in ${spec.homeSpot.label} — click to wake up`
          : `Click to call ${spec.name} home to ${spec.homeSpot.label}`
      }
      className={cn(
        "relative w-full h-[94px] rounded-xl overflow-hidden border transition-all cursor-pointer select-none my-1 group",
        liveStatus.goingHome
          ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/35"
          : "border-[var(--border-strong)] hover:border-[var(--accent)]/60"
      )}
    >
      <HabitatSceneSvg animal={spec.id} />

      {/* Top overlay label & live status badge */}
      <div className="relative z-10 px-2 pt-1.5 flex items-center justify-between gap-1">
        <span
          className={cn(
            "text-[10px] font-semibold px-1.5 py-0.5 rounded-md backdrop-blur-xs truncate max-w-[132px]",
            isDarkScene
              ? "bg-black/35 text-white/95"
              : "bg-white/75 text-slate-800 shadow-2xs"
          )}
        >
          {spec.name}&apos;s {spec.homeSpot.label}
        </span>
        <span
          className={cn(
            "text-[9px] font-mono px-1.5 py-0.5 rounded-full backdrop-blur-xs shrink-0",
            liveStatus.atHome
              ? "bg-emerald-500/85 text-white"
              : liveStatus.goingHome
                ? "bg-[var(--accent)] text-white"
                : isDarkScene
                  ? "bg-black/35 text-white/85"
                  : "bg-white/75 text-slate-700"
          )}
        >
          {liveStatus.atHome
            ? "Sleeping"
            : liveStatus.goingHome
              ? "Coming"
              : "Roaming"}
        </span>
      </div>
    </div>
  );
}
