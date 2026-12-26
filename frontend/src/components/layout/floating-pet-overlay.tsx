"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Compass,
  Cookie,
  Heart,
  Moon,
  PawPrint,
  Sparkles,
  Sun,
} from "lucide-react";
import { FloatingPetArt } from "@/components/layout/floating-pet-art";
import {
  loadPetSettings,
  onPetSettingsChanged,
  PET_VARIANTS,
  type PetParticleStyle,
  type PetSettingsState,
  type PetState,
  type PetVariantSpec,
} from "@/lib/pet-config";

interface PetParticle {
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  rot: number;
  durMs: number;
  glyph: string;
  color: string;
  sizePx: number;
}

const STATE_LABELS: Record<PetState, string> = {
  walk: "Wandering",
  idle: "Chilling",
  sit: "Sitting",
  sleep: "Sleeping",
  happy: "Happy",
  eat: "Eating",
  play: "Playing",
  drag: "Being carried",
};

function pickLine(arr: string[]): string {
  return arr[Math.floor(Math.random() * arr.length)] || "";
}

function getTrailGlyph(style: PetParticleStyle): string {
  switch (style) {
    case "snow":
      return "❄";
    case "feather":
      return "✦";
    case "leaf":
      return "🍃";
    case "sparkle":
      return "✦";
    case "paw":
    default:
      return "•";
  }
}

function computeHomeCoords(spec: PetVariantSpec): { x: number; y: number } {
  if (typeof window === "undefined") return { x: 120, y: 120 };
  // Unified Pet Habitat in the sidebar (between Report a bug and Settings)
  const habitatEl = document.querySelector<HTMLElement>('[data-pet-habitat="true"]');
  if (habitatEl) {
    const rect = habitatEl.getBoundingClientRect();
    if (rect.width > 40 && rect.height > 40) {
      return {
        x: Math.round(rect.left + rect.width / 2 - 43),
        y: Math.round(rect.bottom - 72),
      };
    }
  }
  // Fallback if sidebar is collapsed or on mobile
  const padX = 24;
  const padY = 24;
  const maxW = Math.max(200, window.innerWidth - 116);
  const maxH = Math.max(200, window.innerHeight - 104);
  return {
    x: Math.max(padX, Math.min(maxW, Math.round(window.innerWidth * spec.homeSpot.anchorX))),
    y: Math.max(padY, Math.min(maxH, Math.round(window.innerHeight * spec.homeSpot.anchorY))),
  };
}

export function FloatingPetOverlay() {
  const [settings, setSettings] = useState<PetSettingsState>({
    enabled: false,
    animal: "owl",
  });
  const [petState, setPetState] = useState<PetState>("walk");
  const [blinking, setBlinking] = useState(false);
  const [chirp, setChirp] = useState<string | null>(null);
  const [facingLeft, setFacingLeft] = useState(false);
  const [particles, setParticles] = useState<PetParticle[]>([]);
  const [dragging, setDragging] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [goingHomeToSleep, setGoingHomeToSleep] = useState(false);

  const petBoxRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const posRef = useRef({ x: 180, y: 180 });
  const targetRef = useRef({ x: 320, y: 240 });
  const pauseUntilRef = useRef(0);
  const stateRef = useRef<PetState>("walk");
  const goingHomeRef = useRef(false);
  const facingLeftRef = useRef(false);
  const dragOffsetRef = useRef<{ dx: number; dy: number } | null>(null);
  const dragMovedRef = useRef(false);
  const actionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chirpTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const particleIdRef = useRef(1);
  const lastTrailMsRef = useRef(0);
  const lastDreamMsRef = useRef(0);

  const spec = PET_VARIANTS.find((v) => v.id === settings.animal) || PET_VARIANTS[0];
  const specRef = useRef(spec);
  specRef.current = spec;

  const setStateSynced = useCallback((next: PetState) => {
    if (stateRef.current !== next) {
      stateRef.current = next;
      setPetState(next);
    }
  }, []);

  const setFacingSynced = useCallback((left: boolean) => {
    if (facingLeftRef.current !== left) {
      facingLeftRef.current = left;
      setFacingLeft(left);
    }
  }, []);

  const setGoingHomeSynced = useCallback((val: boolean) => {
    goingHomeRef.current = val;
    setGoingHomeToSleep(val);
  }, []);

  const showChirp = useCallback((line: string, durationMs = 2200) => {
    setChirp(line);
    if (chirpTimerRef.current) clearTimeout(chirpTimerRef.current);
    chirpTimerRef.current = setTimeout(() => {
      setChirp(null);
    }, durationMs);
  }, []);

  const spawnParticles = useCallback(
    (
      items: Array<{
        x: number;
        y: number;
        dx: number;
        dy: number;
        rot?: number;
        durMs?: number;
        glyph: string;
        color: string;
        sizePx?: number;
      }>
    ) => {
      const created: PetParticle[] = items.map((it) => ({
        id: particleIdRef.current++,
        x: it.x,
        y: it.y,
        dx: it.dx,
        dy: it.dy,
        rot: it.rot ?? (-18 + Math.random() * 36),
        durMs: it.durMs ?? 1050,
        glyph: it.glyph,
        color: it.color,
        sizePx: it.sizePx ?? 12,
      }));
      const ids = new Set(created.map((c) => c.id));
      const maxDur = Math.max(...created.map((c) => c.durMs), 900);
      setParticles((prev) => [...prev.slice(-16), ...created]);
      setTimeout(() => {
        setParticles((prev) => prev.filter((p) => !ids.has(p.id)));
      }, maxDur + 80);
    },
    []
  );

  useEffect(() => {
    setSettings(loadPetSettings());
    return onPetSettingsChanged((next) => setSettings(next));
  }, []);

  // Broadcast live pet status to the unified sidebar habitat card
  useEffect(() => {
    if (!settings.enabled || typeof window === "undefined") return;
    window.dispatchEvent(
      new CustomEvent("citemate:pet-status", {
        detail: {
          state: petState,
          atHome: petState === "sleep",
          goingHome: goingHomeToSleep,
        },
      })
    );
  }, [settings.enabled, petState, goingHomeToSleep]);

  // Close command menu on outside click or Escape
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        petBoxRef.current &&
        !petBoxRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  // Natural blinking loop (paused while sleeping/happy/eating)
  useEffect(() => {
    if (!settings.enabled) return;
    let blinkTimeout: ReturnType<typeof setTimeout> | null = null;
    const scheduleBlink = () => {
      const wait = 2200 + Math.random() * 3400;
      blinkTimeout = setTimeout(() => {
        if (
          stateRef.current !== "sleep" &&
          stateRef.current !== "happy" &&
          stateRef.current !== "eat"
        ) {
          setBlinking(true);
          setTimeout(() => {
            setBlinking(false);
            scheduleBlink();
          }, 145);
        } else {
          scheduleBlink();
        }
      }, wait);
    };
    scheduleBlink();
    return () => {
      if (blinkTimeout) clearTimeout(blinkTimeout);
    };
  }, [settings.enabled]);

  const pickTerritoryWaypoint = useCallback((s: PetVariantSpec) => {
    const pad = 36;
    const maxW = Math.max(200, window.innerWidth - 116);
    const maxH = Math.max(200, window.innerHeight - 104);
    const home = computeHomeCoords(s);

    // 75% of the time wander around its own home territory; 25% explore wider
    if (Math.random() < 0.75) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 36 + Math.random() * s.homeSpot.wanderRadius;
      return {
        x: Math.max(pad, Math.min(maxW, home.x + Math.cos(angle) * dist)),
        y: Math.max(pad, Math.min(maxH, home.y + Math.sin(angle) * dist * 0.7)),
      };
    }
    return {
      x: pad + Math.random() * Math.max(40, maxW - pad),
      y: pad + Math.random() * Math.max(40, maxH - pad),
    };
  }, []);

  // Allow clicking the unified sidebar habitat to call the pet home / wake it up
  useEffect(() => {
    if (!settings.enabled || typeof window === "undefined") return;
    const onCallHome = () => {
      if (actionTimerRef.current) {
        clearTimeout(actionTimerRef.current);
        actionTimerRef.current = null;
      }
      const curSpec = specRef.current;
      if (stateRef.current === "sleep" || goingHomeRef.current) {
        setGoingHomeSynced(false);
        setStateSynced("happy");
        showChirp(pickLine(curSpec.wakeLines), 2100);
        actionTimerRef.current = setTimeout(() => {
          targetRef.current = pickTerritoryWaypoint(curSpec);
          pauseUntilRef.current = 0;
          setStateSynced("walk");
        }, 1100);
      } else {
        const h = computeHomeCoords(curSpec);
        targetRef.current = { x: h.x, y: h.y };
        setGoingHomeSynced(true);
        setStateSynced("walk");
        pauseUntilRef.current = 0;
        showChirp(pickLine(curSpec.sleepLines), 2300);
      }
    };
    window.addEventListener("citemate:pet-call-home", onCallHome);
    return () => window.removeEventListener("citemate:pet-call-home", onCallHome);
  }, [settings.enabled, pickTerritoryWaypoint, setGoingHomeSynced, setStateSynced, showChirp]);

  // Main GPU-accelerated movement, personality & particle loop
  useEffect(() => {
    if (!settings.enabled || typeof window === "undefined") return;

    const home = computeHomeCoords(spec);
    posRef.current = { x: home.x, y: home.y };
    targetRef.current = pickTerritoryWaypoint(spec);
    setFacingSynced(targetRef.current.x < posRef.current.x);
    setGoingHomeSynced(false);
    setStateSynced("walk");

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const curSpec = specRef.current;

      const el = petBoxRef.current;
      if (el && !dragOffsetRef.current) {
        const curState = stateRef.current;

        if (curState === "happy" || curState === "eat" || curState === "play") {
          // Managed by timed action
        } else if (goingHomeRef.current || now >= pauseUntilRef.current) {
          const dx = targetRef.current.x - posRef.current.x;
          const dy = targetRef.current.y - posRef.current.y;
          const dist = Math.hypot(dx, dy);

          if (dist < 12) {
            if (goingHomeRef.current) {
              // Arrived at dedicated sleep spot! Curl up & sleep
              posRef.current.x = targetRef.current.x;
              posRef.current.y = targetRef.current.y;
              setGoingHomeSynced(false);
              setStateSynced("sleep");
              pauseUntilRef.current = now + 7500 + Math.random() * 6500;
            } else {
              // Personality-driven state choice on waypoint arrival
              const roll = Math.random();
              if (roll < curSpec.sleepChance) {
                // Walk home to its own sleep spot first!
                const h = computeHomeCoords(curSpec);
                targetRef.current = { x: h.x, y: h.y };
                setGoingHomeSynced(true);
                setStateSynced("walk");
              } else if (roll < curSpec.sleepChance + curSpec.sitChance) {
                setStateSynced("sit");
                pauseUntilRef.current = now + 3000 + Math.random() * 2800;
                targetRef.current = pickTerritoryWaypoint(curSpec);
              } else if (
                roll <
                curSpec.sleepChance + curSpec.sitChance + curSpec.playChance
              ) {
                setStateSynced("play");
                spawnParticles([
                  {
                    x: posRef.current.x + 42,
                    y: posRef.current.y + 10,
                    dx: -18,
                    dy: -28,
                    glyph: "★",
                    color: curSpec.accent,
                    sizePx: 12,
                  },
                  {
                    x: posRef.current.x + 42,
                    y: posRef.current.y + 10,
                    dx: 20,
                    dy: -24,
                    glyph: "✦",
                    color: curSpec.particleColor,
                    sizePx: 11,
                  },
                ]);
                if (actionTimerRef.current) clearTimeout(actionTimerRef.current);
                actionTimerRef.current = setTimeout(() => {
                  if (stateRef.current === "play") {
                    setStateSynced("walk");
                    targetRef.current = pickTerritoryWaypoint(specRef.current);
                  }
                }, 1600);
              } else {
                setStateSynced("idle");
                pauseUntilRef.current = now + 1800 + Math.random() * 1800;
                targetRef.current = pickTerritoryWaypoint(curSpec);
              }
            }
          } else {
            setStateSynced("walk");
            const [minSpd, maxSpd] = curSpec.speedRange;
            const speed = Math.min(maxSpd, Math.max(minSpd, dist * 0.48));
            const stepDist = Math.min(dist, speed * dt);
            posRef.current.x += (dx / dist) * stepDist;
            posRef.current.y += (dy / dist) * stepDist;
            if (Math.abs(dx) > 3) {
              setFacingSynced(dx < 0);
            }

            // Species walking trail particles
            if (now - lastTrailMsRef.current > 440) {
              lastTrailMsRef.current = now;
              const trailX = posRef.current.x + (facingLeftRef.current ? 66 : 16);
              const trailY = posRef.current.y + 52 + (-4 + Math.random() * 8);
              spawnParticles([
                {
                  x: trailX,
                  y: trailY,
                  dx: facingLeftRef.current ? 16 : -16,
                  dy: -10 - Math.random() * 10,
                  durMs: 850,
                  glyph: getTrailGlyph(curSpec.particleStyle),
                  color: curSpec.particleColor,
                  sizePx: curSpec.particleStyle === "paw" ? 11 : 10,
                },
              ]);
            }
          }
        }

        // Gentle twinkling dream stars while sleeping
        if (stateRef.current === "sleep" && now - lastDreamMsRef.current > 2100) {
          lastDreamMsRef.current = now;
          spawnParticles([
            {
              x: posRef.current.x + (facingLeftRef.current ? 18 : 66),
              y: posRef.current.y + 8,
              dx: -8 + Math.random() * 16,
              dy: -24,
              durMs: 1600,
              glyph: "✧",
              color: curSpec.accent,
              sizePx: 11,
            },
          ]);
        }

        const isResting = stateRef.current === "sit" || stateRef.current === "sleep";
        const bobY = isResting ? 0 : Math.sin(now * 0.0038) * 3.5;
        el.style.transform = `translate3d(${posRef.current.x.toFixed(1)}px, ${(posRef.current.y + bobY).toFixed(1)}px, 0)`;
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      if (actionTimerRef.current) clearTimeout(actionTimerRef.current);
    };
  }, [
    settings.enabled,
    spec,
    pickTerritoryWaypoint,
    setFacingSynced,
    setGoingHomeSynced,
    setStateSynced,
    spawnParticles,
  ]);

  if (!settings.enabled) return null;

  const clearActionTimer = () => {
    if (actionTimerRef.current) {
      clearTimeout(actionTimerRef.current);
      actionTimerRef.current = null;
    }
  };

  // === User Instructions ===
  const cmdPet = () => {
    clearActionTimer();
    setGoingHomeSynced(false);
    setStateSynced("happy");
    showChirp(pickLine(spec.chirps), 2100);
    const cx = posRef.current.x + 42;
    const cy = posRef.current.y + 8;
    spawnParticles([
      { x: cx - 10, y: cy, dx: -16, dy: -32, glyph: "♥", color: "#F43F5E", sizePx: 13 },
      { x: cx + 10, y: cy - 4, dx: 18, dy: -36, glyph: "♥", color: "#FB7185", sizePx: 11 },
      { x: cx, y: cy + 2, dx: 4, dy: -30, glyph: "✦", color: spec.accent, sizePx: 12 },
    ]);
    actionTimerRef.current = setTimeout(() => {
      pauseUntilRef.current = performance.now() + 900;
      setStateSynced("idle");
    }, 1850);
  };

  const cmdFeed = () => {
    clearActionTimer();
    setGoingHomeSynced(false);
    setStateSynced("eat");
    showChirp(pickLine(spec.eatLines), 2400);
    const mx = posRef.current.x + (facingLeftRef.current ? 10 : 76);
    const my = posRef.current.y + 34;
    spawnParticles([
      { x: mx, y: my, dx: 0, dy: -22, durMs: 1350, glyph: spec.favoriteFood.emoji, color: spec.accent, sizePx: 16 },
      { x: mx - 6, y: my + 6, dx: -16, dy: -16, durMs: 900, glyph: "•", color: "#F59E0B", sizePx: 12 },
      { x: mx + 6, y: my + 4, dx: 16, dy: -18, durMs: 950, glyph: "✦", color: spec.accent, sizePx: 11 },
      { x: posRef.current.x + 42, y: posRef.current.y + 6, dx: 6, dy: -32, durMs: 1200, glyph: "♥", color: "#F43F5E", sizePx: 12 },
    ]);
    actionTimerRef.current = setTimeout(() => {
      pauseUntilRef.current = performance.now() + 1200;
      setStateSynced("happy");
      actionTimerRef.current = setTimeout(() => {
        setStateSynced("idle");
      }, 950);
    }, 2200);
    setMenuOpen(false);
  };

  const cmdSleepOrWake = () => {
    clearActionTimer();
    if (stateRef.current === "sleep" || goingHomeRef.current) {
      setGoingHomeSynced(false);
      setStateSynced("happy");
      showChirp(pickLine(spec.wakeLines), 2100);
      spawnParticles([
        { x: posRef.current.x + 42, y: posRef.current.y + 8, dx: -12, dy: -26, glyph: "☀", color: "#F59E0B", sizePx: 13 },
        { x: posRef.current.x + 48, y: posRef.current.y + 10, dx: 14, dy: -24, glyph: "✦", color: spec.accent, sizePx: 11 },
      ]);
      actionTimerRef.current = setTimeout(() => {
        targetRef.current = pickTerritoryWaypoint(spec);
        pauseUntilRef.current = 0;
        setStateSynced("walk");
      }, 1200);
    } else {
      const h = computeHomeCoords(spec);
      targetRef.current = { x: h.x, y: h.y };
      setGoingHomeSynced(true);
      setStateSynced("walk");
      pauseUntilRef.current = 0;
      showChirp(pickLine(spec.sleepLines), 2400);
    }
    setMenuOpen(false);
  };

  const cmdSit = () => {
    clearActionTimer();
    setGoingHomeSynced(false);
    setStateSynced("sit");
    pauseUntilRef.current = performance.now() + 9000;
    showChirp("Sitting nicely~", 1800);
    setMenuOpen(false);
  };

  const cmdPlay = () => {
    clearActionTimer();
    setGoingHomeSynced(false);
    setStateSynced("play");
    showChirp(pickLine(spec.playLines), 2200);
    const cx = posRef.current.x + 42;
    const cy = posRef.current.y + 12;
    spawnParticles([
      { x: cx - 14, y: cy, dx: -24, dy: -32, glyph: "★", color: spec.accent, sizePx: 13 },
      { x: cx + 14, y: cy, dx: 24, dy: -32, glyph: "★", color: "#F59E0B", sizePx: 13 },
      { x: cx, y: cy - 6, dx: 0, dy: -38, glyph: "✦", color: spec.particleColor, sizePx: 14 },
    ]);
    actionTimerRef.current = setTimeout(() => {
      targetRef.current = pickTerritoryWaypoint(spec);
      pauseUntilRef.current = 0;
      setStateSynced("walk");
    }, 2400);
    setMenuOpen(false);
  };

  const cmdWander = () => {
    clearActionTimer();
    setGoingHomeSynced(false);
    targetRef.current = pickTerritoryWaypoint(spec);
    pauseUntilRef.current = 0;
    setStateSynced("walk");
    showChirp("Time to explore!", 1600);
    setMenuOpen(false);
  };

  const isHappy = petState === "happy";
  const isSleeping = petState === "sleep";

  // Position the command menu cleanly inside viewport bounds
  const menuBelow = posRef.current.y < 140;
  const menuHorizClass =
    posRef.current.x < 130
      ? "left-0"
      : typeof window !== "undefined" && posRef.current.x > window.innerWidth - 210
        ? "right-0"
        : "left-1/2 -translate-x-1/2";

  return (
    <div
      aria-hidden="false"
      className="fixed inset-0 z-[85] pointer-events-none overflow-hidden select-none"
    >
      {/* Species & Action Particles Layer */}
      {particles.map((p) => (
        <span
          key={p.id}
          className="cm-pet-particle pointer-events-none absolute top-0 left-0 font-bold leading-none"
          style={
            {
              left: `${p.x}px`,
              top: `${p.y}px`,
              color: p.color,
              fontSize: `${p.sizePx}px`,
              "--cm-px": `${p.dx}px`,
              "--cm-py": `${p.dy}px`,
              "--cm-pr": `${p.rot}deg`,
              "--cm-pdur": `${p.durMs}ms`,
            } as React.CSSProperties
          }
        >
          {p.glyph}
        </span>
      ))}

      {/* Main Pet Container */}
      <div
        ref={petBoxRef}
        onPointerDown={(e) => {
          // Ignore clicks originating inside the command menu
          if (menuRef.current && menuRef.current.contains(e.target as Node)) return;
          e.stopPropagation();
          dragMovedRef.current = false;
          setDragging(true);
          dragOffsetRef.current = {
            dx: e.clientX - posRef.current.x,
            dy: e.clientY - posRef.current.y,
          };
          const onMove = (ev: PointerEvent) => {
            if (!dragOffsetRef.current || !petBoxRef.current) return;
            const nx = Math.max(12, Math.min(window.innerWidth - 96, ev.clientX - dragOffsetRef.current.dx));
            const ny = Math.max(12, Math.min(window.innerHeight - 82, ev.clientY - dragOffsetRef.current.dy));
            const moveDx = nx - posRef.current.x;
            if (Math.hypot(moveDx, ny - posRef.current.y) > 3) {
              dragMovedRef.current = true;
              setMenuOpen(false);
              setGoingHomeSynced(false);
              setStateSynced("drag");
            }
            if (Math.abs(moveDx) > 1.5) {
              setFacingSynced(moveDx < 0);
            }
            posRef.current = { x: nx, y: ny };
            petBoxRef.current.style.transform = `translate3d(${nx}px, ${ny}px, 0) scale(1.05)`;
          };
          const onUp = () => {
            dragOffsetRef.current = null;
            setDragging(false);
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            if (!dragMovedRef.current) {
              setMenuOpen((prev) => !prev);
              cmdPet();
            } else {
              pauseUntilRef.current = performance.now() + 1100;
              setStateSynced("idle");
            }
          };
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
        }}
        title={`${spec.name} (${spec.personalityTitle}) — click for commands or drag anywhere!`}
        className={`pointer-events-auto absolute top-0 left-0 will-change-transform ${
          dragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        {/* Speech bubble (kept un-flipped for readability) */}
        {chirp && !menuOpen && (
          <div className="absolute -top-8 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-[var(--surface)] border border-[var(--border-strong)] shadow-lg text-[10.5px] font-semibold text-[var(--text-primary)] whitespace-nowrap animate-fade-rise">
            {chirp}
          </div>
        )}

        {/* Interactive Pet Instructions Dock */}
        {menuOpen && (
          <div
            ref={menuRef}
            onPointerDown={(e) => e.stopPropagation()}
            className={`absolute z-50 w-[238px] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)]/95 backdrop-blur-md shadow-2xl p-2 animate-fade-rise ${menuHorizClass} ${
              menuBelow ? "top-full mt-2" : "bottom-full mb-2.5"
            }`}
          >
            <div className="flex items-center justify-between gap-1.5 px-1.5 pb-1.5 mb-1.5 border-b border-[var(--border)]">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[var(--text-primary)] truncate">
                  {spec.name} ·{" "}
                  <span className="font-normal text-[var(--text-muted)]">
                    {spec.personalityTitle}
                  </span>
                </p>
              </div>
              <span className="shrink-0 text-[9.5px] font-mono px-1.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)]">
                {goingHomeToSleep ? "Heading to bed" : STATE_LABELS[petState]}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1 text-[10.5px] font-medium">
              <button
                type="button"
                onClick={cmdPet}
                className="flex items-center justify-center gap-1 h-7 rounded-lg bg-[var(--bg)] hover:bg-[var(--accent-soft)] text-[var(--text-primary)] border border-[var(--border)] cursor-pointer transition-colors"
              >
                <Heart className="h-3 w-3 text-rose-500" />
                <span>Pet</span>
              </button>
              <button
                type="button"
                onClick={cmdFeed}
                title={`Feed ${spec.favoriteFood.name}`}
                className="flex items-center justify-center gap-1 h-7 rounded-lg bg-[var(--bg)] hover:bg-[var(--accent-soft)] text-[var(--text-primary)] border border-[var(--border)] cursor-pointer transition-colors"
              >
                <Cookie className="h-3 w-3 text-amber-500" />
                <span>Feed</span>
              </button>
              <button
                type="button"
                onClick={cmdSleepOrWake}
                title={
                  isSleeping || goingHomeToSleep
                    ? "Wake up"
                    : `Go sleep at ${spec.homeSpot.label}`
                }
                className="flex items-center justify-center gap-1 h-7 rounded-lg bg-[var(--bg)] hover:bg-[var(--accent-soft)] text-[var(--text-primary)] border border-[var(--border)] cursor-pointer transition-colors"
              >
                {isSleeping || goingHomeToSleep ? (
                  <>
                    <Sun className="h-3 w-3 text-amber-500" />
                    <span>Wake</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-3 w-3 text-indigo-400" />
                    <span>Sleep</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={cmdSit}
                className="flex items-center justify-center gap-1 h-7 rounded-lg bg-[var(--bg)] hover:bg-[var(--accent-soft)] text-[var(--text-primary)] border border-[var(--border)] cursor-pointer transition-colors"
              >
                <PawPrint className="h-3 w-3 text-emerald-500" />
                <span>Sit</span>
              </button>
              <button
                type="button"
                onClick={cmdPlay}
                className="flex items-center justify-center gap-1 h-7 rounded-lg bg-[var(--bg)] hover:bg-[var(--accent-soft)] text-[var(--text-primary)] border border-[var(--border)] cursor-pointer transition-colors"
              >
                <Sparkles className="h-3 w-3 text-[var(--accent)]" />
                <span>Play</span>
              </button>
              <button
                type="button"
                onClick={cmdWander}
                className="flex items-center justify-center gap-1 h-7 rounded-lg bg-[var(--bg)] hover:bg-[var(--accent-soft)] text-[var(--text-primary)] border border-[var(--border)] cursor-pointer transition-colors"
              >
                <Compass className="h-3 w-3 text-sky-500" />
                <span>Roam</span>
              </button>
            </div>
          </div>
        )}

        {/* Floating Zzz bubbles when sleeping (kept un-flipped) */}
        {isSleeping && !chirp && !menuOpen && (
          <div
            className="pointer-events-none absolute -top-3 text-[var(--accent-ink)] font-bold select-none"
            style={{ left: facingLeft ? "14%" : "76%" }}
          >
            <span className="cm-pet-zzz-1 absolute text-[10px]">z</span>
            <span className="cm-pet-zzz-2 absolute text-[12px] left-2 -top-1">Z</span>
            <span className="cm-pet-zzz-3 absolute text-[9px] left-4 -top-2">z</span>
          </div>
        )}

        {/* Instant axis flip wrapper (NO transition — prevents paper-like 2D spin!) */}
        <div style={{ transform: facingLeft ? "scaleX(-1)" : "scaleX(1)" }}>
          <div className={isHappy ? "cm-pet-hop" : ""}>
            <FloatingPetArt
              animal={settings.animal}
              state={petState}
              blinking={blinking}
              happy={isHappy}
              size={68}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
