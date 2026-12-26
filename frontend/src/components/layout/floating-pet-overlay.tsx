"use client";

import { useEffect, useRef, useState } from "react";
import { FloatingPetArt } from "@/components/layout/floating-pet-art";
import {
  loadPetSettings,
  onPetSettingsChanged,
  PET_VARIANTS,
  type PetSettingsState,
  type PetState,
} from "@/lib/pet-config";

export function FloatingPetOverlay() {
  const [settings, setSettings] = useState<PetSettingsState>({
    enabled: false,
    animal: "owl",
  });
  const [petState, setPetState] = useState<PetState>("walk");
  const [blinking, setBlinking] = useState(false);
  const [chirp, setChirp] = useState<string | null>(null);
  const [facingLeft, setFacingLeft] = useState(false);
  const [hearts, setHearts] = useState<Array<{ id: number; dx: number }>>([]);
  const [dragging, setDragging] = useState(false);

  const petBoxRef = useRef<HTMLDivElement | null>(null);
  const posRef = useRef({ x: 180, y: 180 });
  const targetRef = useRef({ x: 320, y: 240 });
  const pauseUntilRef = useRef(0);
  const stateRef = useRef<PetState>("walk");
  const dragOffsetRef = useRef<{ dx: number; dy: number } | null>(null);
  const dragMovedRef = useRef(false);
  const happyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setStateSynced = (next: PetState) => {
    if (stateRef.current !== next) {
      stateRef.current = next;
      setPetState(next);
    }
  };

  useEffect(() => {
    setSettings(loadPetSettings());
    return onPetSettingsChanged((next) => setSettings(next));
  }, []);

  // Natural blinking loop (paused while sleeping or happy)
  useEffect(() => {
    if (!settings.enabled) return;
    let blinkTimeout: ReturnType<typeof setTimeout> | null = null;
    const scheduleBlink = () => {
      const wait = 2400 + Math.random() * 3400;
      blinkTimeout = setTimeout(() => {
        if (stateRef.current !== "sleep" && stateRef.current !== "happy") {
          setBlinking(true);
          setTimeout(() => {
            setBlinking(false);
            scheduleBlink();
          }, 150);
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

  // Smooth GPU-accelerated roaming & state machine loop
  useEffect(() => {
    if (!settings.enabled || typeof window === "undefined") return;

    const pad = 48;
    const pickWaypoint = () => {
      const w = Math.max(240, window.innerWidth - 130);
      const h = Math.max(240, window.innerHeight - 130);
      return {
        x: pad + Math.random() * Math.max(40, w - pad),
        y: pad + Math.random() * Math.max(40, h - pad),
      };
    };

    posRef.current = {
      x: Math.max(pad, window.innerWidth - 160),
      y: Math.max(pad, window.innerHeight - 160),
    };
    targetRef.current = pickWaypoint();
    setFacingLeft(targetRef.current.x < posRef.current.x);
    setStateSynced("walk");

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const el = petBoxRef.current;
      if (el && !dragOffsetRef.current) {
        const curState = stateRef.current;

        if (curState === "happy") {
          // Stay in place while happily hopping
        } else if (now >= pauseUntilRef.current) {
          const dx = targetRef.current.x - posRef.current.x;
          const dy = targetRef.current.y - posRef.current.y;
          const dist = Math.hypot(dx, dy);

          if (dist < 14) {
            // Arrived at waypoint: pick a resting state (idle, sit, or sleep)
            const roll = Math.random();
            if (roll < 0.35) {
              setStateSynced("idle");
              pauseUntilRef.current = now + 1800 + Math.random() * 1800;
            } else if (roll < 0.72) {
              setStateSynced("sit");
              pauseUntilRef.current = now + 3200 + Math.random() * 2600;
            } else {
              setStateSynced("sleep");
              pauseUntilRef.current = now + 4800 + Math.random() * 3400;
            }
            targetRef.current = pickWaypoint();
          } else {
            setStateSynced("walk");
            const speed = Math.min(96, Math.max(44, dist * 0.48));
            const stepDist = Math.min(dist, speed * dt);
            posRef.current.x += (dx / dist) * stepDist;
            posRef.current.y += (dy / dist) * stepDist;
            // Canonical sprite faces RIGHT (+X), so flip with scaleX(-1) ONLY when moving LEFT (dx < 0)
            if (Math.abs(dx) > 4) {
              setFacingLeft(dx < 0);
            }
          }
        }

        // Gentle floating motion while walking; calmer while sitting/sleeping
        const isResting = stateRef.current === "sit" || stateRef.current === "sleep";
        const bobY = isResting ? 0 : Math.sin(now * 0.0036) * 4.5;
        const tilt =
          stateRef.current === "walk" ? Math.sin(now * 0.004) * 2.4 : 0;
        el.style.transform = `translate3d(${posRef.current.x.toFixed(1)}px, ${(posRef.current.y + bobY).toFixed(1)}px, 0) rotate(${tilt.toFixed(2)}deg)`;
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [settings.enabled]);

  if (!settings.enabled) return null;

  const spec = PET_VARIANTS.find((v) => v.id === settings.animal) || PET_VARIANTS[0];
  const isHappy = petState === "happy";
  const isSleeping = petState === "sleep";

  const triggerPetting = () => {
    setStateSynced("happy");
    const line = spec.chirps[Math.floor(Math.random() * spec.chirps.length)];
    setChirp(line);
    const idBase = Date.now();
    setHearts((prev) => [
      ...prev.slice(-4),
      { id: idBase, dx: -12 + Math.random() * 24 },
      { id: idBase + 1, dx: -18 + Math.random() * 36 },
    ]);
    if (happyTimerRef.current) clearTimeout(happyTimerRef.current);
    happyTimerRef.current = setTimeout(() => {
      setChirp(null);
      pauseUntilRef.current = performance.now() + 500;
      setStateSynced("idle");
    }, 1900);
    setTimeout(() => {
      setHearts((prev) => prev.filter((h) => h.id !== idBase && h.id !== idBase + 1));
    }, 1100);
  };

  return (
    <div
      aria-hidden="false"
      className="fixed inset-0 z-[85] pointer-events-none overflow-hidden select-none"
    >
      <div
        ref={petBoxRef}
        onPointerDown={(e) => {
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
            if (Math.hypot(moveDx, ny - posRef.current.y) > 2) {
              dragMovedRef.current = true;
              setStateSynced("drag");
            }
            if (Math.abs(moveDx) > 1.5) {
              setFacingLeft(moveDx < 0);
            }
            posRef.current = { x: nx, y: ny };
            petBoxRef.current.style.transform = `translate3d(${nx}px, ${ny}px, 0) scale(1.06)`;
          };
          const onUp = () => {
            dragOffsetRef.current = null;
            setDragging(false);
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            if (!dragMovedRef.current) {
              triggerPetting();
            } else {
              pauseUntilRef.current = performance.now() + 1100;
              setStateSynced("idle");
            }
          };
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
        }}
        title={`${spec.name} (${spec.species}) — click to pet or drag anywhere!`}
        className={`pointer-events-auto absolute top-0 left-0 will-change-transform ${
          dragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        {/* Cute speech bubble when petted (kept un-flipped for readability) */}
        {chirp && (
          <div className="absolute -top-8 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-[var(--surface)] border border-[var(--border-strong)] shadow-lg text-[10.5px] font-semibold text-[var(--text-primary)] whitespace-nowrap animate-fade-rise">
            {chirp}
          </div>
        )}

        {/* Floating Zzz bubbles when sleeping (kept un-flipped) */}
        {isSleeping && !chirp && (
          <div
            className="pointer-events-none absolute -top-3 text-[var(--accent-ink)] font-bold select-none"
            style={{ left: facingLeft ? "14%" : "76%" }}
          >
            <span className="cm-pet-zzz-1 absolute text-[10px]">z</span>
            <span className="cm-pet-zzz-2 absolute text-[12px] left-2 -top-1">Z</span>
            <span className="cm-pet-zzz-3 absolute text-[9px] left-4 -top-2">z</span>
          </div>
        )}

        {/* Floating hearts when petted */}
        {hearts.map((h) => (
          <span
            key={h.id}
            style={{ left: `calc(50% + ${h.dx}px)` }}
            className="cm-pet-heart absolute -top-3 text-rose-500 text-xs font-bold pointer-events-none"
          >
            ♥
          </span>
        ))}

        {/* Animal body with smooth directional flip (scaleX(-1) = facing left) & happy hop */}
        <div
          className={`transition-transform duration-300 ${isHappy ? "cm-pet-hop" : ""}`}
          style={{ transform: facingLeft ? "scaleX(-1)" : "scaleX(1)" }}
        >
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
  );
}
