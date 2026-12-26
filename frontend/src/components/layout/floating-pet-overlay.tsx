"use client";

import { useEffect, useRef, useState } from "react";
import { FloatingPetArt } from "@/components/layout/floating-pet-art";
import {
  loadPetSettings,
  onPetSettingsChanged,
  PET_VARIANTS,
  type PetSettingsState,
} from "@/lib/pet-config";

export function FloatingPetOverlay() {
  const [settings, setSettings] = useState<PetSettingsState>({
    enabled: false,
    animal: "owl",
  });
  const [blinking, setBlinking] = useState(false);
  const [happy, setHappy] = useState(false);
  const [chirp, setChirp] = useState<string | null>(null);
  const [facingLeft, setFacingLeft] = useState(false);
  const [hearts, setHearts] = useState<Array<{ id: number; dx: number }>>([]);
  const [dragging, setDragging] = useState(false);

  const petBoxRef = useRef<HTMLDivElement | null>(null);
  const posRef = useRef({ x: 180, y: 180 });
  const targetRef = useRef({ x: 320, y: 240 });
  const pauseUntilRef = useRef(0);
  const dragOffsetRef = useRef<{ dx: number; dy: number } | null>(null);
  const dragMovedRef = useRef(false);
  const happyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setSettings(loadPetSettings());
    return onPetSettingsChanged((next) => setSettings(next));
  }, []);

  // Natural blinking loop
  useEffect(() => {
    if (!settings.enabled) return;
    let blinkTimeout: ReturnType<typeof setTimeout> | null = null;
    const scheduleBlink = () => {
      const wait = 2400 + Math.random() * 3400;
      blinkTimeout = setTimeout(() => {
        setBlinking(true);
        setTimeout(() => {
          setBlinking(false);
          scheduleBlink();
        }, 150);
      }, wait);
    };
    scheduleBlink();
    return () => {
      if (blinkTimeout) clearTimeout(blinkTimeout);
    };
  }, [settings.enabled]);

  // Smooth GPU-accelerated floating & roaming loop
  useEffect(() => {
    if (!settings.enabled || typeof window === "undefined") return;

    const pad = 46;
    const pickWaypoint = () => {
      const w = Math.max(240, window.innerWidth - 110);
      const h = Math.max(240, window.innerHeight - 120);
      // Prefer roaming gently around the outer areas & corners so it feels lively without getting in the way
      return {
        x: pad + Math.random() * Math.max(40, w - pad),
        y: pad + Math.random() * Math.max(40, h - pad),
      };
    };

    posRef.current = {
      x: Math.max(pad, window.innerWidth - 140),
      y: Math.max(pad, window.innerHeight - 160),
    };
    targetRef.current = pickWaypoint();

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const el = petBoxRef.current;
      if (el && !dragOffsetRef.current) {
        if (now >= pauseUntilRef.current) {
          const dx = targetRef.current.x - posRef.current.x;
          const dy = targetRef.current.y - posRef.current.y;
          const dist = Math.hypot(dx, dy);

          if (dist < 14) {
            pauseUntilRef.current = now + 1500 + Math.random() * 2400;
            targetRef.current = pickWaypoint();
          } else {
            const speed = Math.min(92, Math.max(38, dist * 0.45));
            const stepDist = Math.min(dist, speed * dt);
            posRef.current.x += (dx / dist) * stepDist;
            posRef.current.y += (dy / dist) * stepDist;
            if (Math.abs(dx) > 6) {
              setFacingLeft(dx < 0);
            }
          }
        }

        // Gentle sine-wave floating bob
        const bobY = Math.sin(now * 0.0032) * 7;
        const tilt = Math.sin(now * 0.0024) * 3.5;
        el.style.transform = `translate3d(${posRef.current.x.toFixed(1)}px, ${(posRef.current.y + bobY).toFixed(1)}px, 0) rotate(${tilt.toFixed(2)}deg)`;
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [settings.enabled]);

  if (!settings.enabled) return null;

  const spec = PET_VARIANTS.find((v) => v.id === settings.animal) || PET_VARIANTS[0];

  const triggerPetting = () => {
    setHappy(true);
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
      setHappy(false);
      setChirp(null);
    }, 1800);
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
            dragMovedRef.current = true;
            const nx = Math.max(12, Math.min(window.innerWidth - 76, ev.clientX - dragOffsetRef.current.dx));
            const ny = Math.max(12, Math.min(window.innerHeight - 76, ev.clientY - dragOffsetRef.current.dy));
            setFacingLeft(nx < posRef.current.x);
            posRef.current = { x: nx, y: ny };
            petBoxRef.current.style.transform = `translate3d(${nx}px, ${ny}px, 0) scale(1.08)`;
          };
          const onUp = () => {
            dragOffsetRef.current = null;
            setDragging(false);
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            if (!dragMovedRef.current) {
              triggerPetting();
            } else {
              pauseUntilRef.current = performance.now() + 900;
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
        {/* Cute speech bubble when petted */}
        {chirp && (
          <div className="absolute -top-8 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-[var(--surface)] border border-[var(--border-strong)] shadow-lg text-[10.5px] font-semibold text-[var(--text-primary)] whitespace-nowrap animate-fade-rise">
            {chirp}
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

        {/* Animal body with smooth directional flip & happy hop */}
        <div
          className={`transition-transform duration-300 ${happy ? "cm-pet-hop" : ""}`}
          style={{ transform: facingLeft ? "scaleX(-1)" : "scaleX(1)" }}
        >
          <FloatingPetArt
            animal={settings.animal}
            blinking={blinking}
            happy={happy}
            size={64}
          />
        </div>
      </div>
    </div>
  );
}
