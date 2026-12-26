"use client";

import type { PetAnimalId, PetBedKind, PetState } from "@/lib/pet-config";

/**
 * Cozy dedicated home / sleep spot SVG anchored in each animal's personal territory.
 */
export function PetHomeSpotArt({
  bedKind,
  occupied = false,
  highlight = false,
}: {
  bedKind: PetBedKind;
  occupied?: boolean;
  highlight?: boolean;
}) {
  const glowClass = highlight
    ? "drop-shadow-[0_0_12px_rgba(var(--accent-rgb),0.55)]"
    : occupied
      ? "drop-shadow-md"
      : "opacity-80 drop-shadow-sm";

  switch (bedKind) {
    case "cushion":
      return (
        <svg width="96" height="44" viewBox="0 0 96 44" fill="none" className={glowClass}>
          <ellipse cx="48" cy="34" rx="42" ry="8" fill="#0F172A" fillOpacity="0.16" />
          <ellipse cx="48" cy="26" rx="40" ry="13" fill="#FDBA74" stroke="#7C2D12" strokeWidth="2" />
          <ellipse cx="48" cy="23" rx="31" ry="8.5" fill="#FFF7ED" stroke="#EA580C" strokeWidth="1.4" strokeDasharray="4 3" />
          <circle cx="48" cy="23" r="3" fill="#FB923C" fillOpacity="0.6" />
        </svg>
      );
    case "rug":
      return (
        <svg width="102" height="44" viewBox="0 0 102 44" fill="none" className={glowClass}>
          <ellipse cx="51" cy="34" rx="45" ry="8" fill="#0F172A" fillOpacity="0.14" />
          <ellipse cx="51" cy="27" rx="43" ry="12" fill="#EF4444" stroke="#7F1D1D" strokeWidth="2" />
          <ellipse cx="51" cy="26" rx="34" ry="8" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1.6" />
          {/* Little snack bowl on side */}
          <path d="M 80 28 L 83 36 L 94 36 L 97 28 Z" fill="#38BDF8" stroke="#0C4A6E" strokeWidth="1.6" strokeLinejoin="round" />
          <ellipse cx="88.5" cy="28" rx="8.5" ry="2.5" fill="#7DD3FC" stroke="#0C4A6E" strokeWidth="1.4" />
        </svg>
      );
    case "ice":
      return (
        <svg width="100" height="44" viewBox="0 0 100 44" fill="none" className={glowClass}>
          <ellipse cx="50" cy="35" rx="43" ry="7.5" fill="#0284C7" fillOpacity="0.2" />
          <path
            d="M 10 26 L 22 17 L 78 16 L 90 25 L 82 35 L 18 35 Z"
            fill="#BAE6FD"
            stroke="#0369A1"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M 16 25 L 25 19 L 75 18.5 L 84 24.5 L 74 30 L 26 30 Z" fill="#F0F9FF" />
          <path d="M 28 24 L 34 24 M 31 21 L 31 27" stroke="#38BDF8" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M 70 23 L 75 23 M 72.5 20.5 L 72.5 25.5" stroke="#38BDF8" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case "perch":
      return (
        <svg width="104" height="46" viewBox="0 0 104 46" fill="none" className={glowClass}>
          {/* Wooden branch perch */}
          <path
            d="M 8 30 Q 48 24 96 29"
            stroke="#78350F"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <path
            d="M 8 29 Q 48 23 96 28"
            stroke="#B45309"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          {/* Little sprouting leaves */}
          <ellipse cx="16" cy="22" rx="7" ry="4" transform="rotate(-25 16 22)" fill="#22C55E" stroke="#14532D" strokeWidth="1.5" />
          <ellipse cx="89" cy="22" rx="7" ry="4" transform="rotate(20 89 22)" fill="#4ADE80" stroke="#14532D" strokeWidth="1.5" />
          {/* Tiny scholarly book resting on branch */}
          <rect x="70" y="16" width="15" height="9" rx="2" fill="#8B5CF6" stroke="#241442" strokeWidth="1.5" />
          <line x1="72" y1="20.5" x2="83" y2="20.5" stroke="#EDE9FE" strokeWidth="1.3" />
        </svg>
      );
    case "den":
    default:
      return (
        <svg width="100" height="44" viewBox="0 0 100 44" fill="none" className={glowClass}>
          <ellipse cx="50" cy="35" rx="43" ry="7.5" fill="#0F172A" fillOpacity="0.16" />
          <ellipse cx="50" cy="28" rx="40" ry="11.5" fill="#86EFAC" stroke="#166534" strokeWidth="2" />
          <ellipse cx="50" cy="26" rx="29" ry="7.5" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.5" />
          {/* Cozy autumn leaves around den */}
          <ellipse cx="18" cy="26" rx="7" ry="3.8" transform="rotate(-20 18 26)" fill="#F97316" stroke="#7C2D12" strokeWidth="1.4" />
          <ellipse cx="82" cy="27" rx="7" ry="3.8" transform="rotate(18 82 27)" fill="#F59E0B" stroke="#7C2D12" strokeWidth="1.4" />
          <ellipse cx="28" cy="33" rx="6" ry="3.2" transform="rotate(12 28 33)" fill="#FB923C" stroke="#7C2D12" strokeWidth="1.4" />
        </svg>
      );
  }
}

/**
 * Hand-crafted detailed cartoony full-body side-profile SVG animal companions.
 *
 * Canonical orientation: EVERY sprite faces RIGHT (+X direction):
 * - Head, eyes, snout/beak on the RIGHT
 * - Full torso in the CENTER
 * - Tail / hindquarters on the LEFT
 *
 * Flipping with scaleX(-1) when moving LEFT ensures movement & sprite direction always match.
 * Supports distinct behavioral states: "walk" | "idle" | "sit" | "sleep" | "happy" | "drag".
 */
export function FloatingPetArt({
  animal,
  state = "idle",
  blinking = false,
  happy = false,
  size = 68,
}: {
  animal: PetAnimalId;
  state?: PetState;
  blinking?: boolean;
  happy?: boolean;
  size?: number;
}) {
  const effectiveState: PetState = happy ? "happy" : state;
  const isWalking = effectiveState === "walk";
  const isSitting = effectiveState === "sit";
  const isSleeping = effectiveState === "sleep";
  const isHappy = effectiveState === "happy" || effectiveState === "play" || effectiveState === "eat";
  const isPlaying = effectiveState === "play";
  const isEating = effectiveState === "eat";
  const isDragging = effectiveState === "drag";

  const width = Math.round(size * 1.27);
  const height = size;

  const tailClass =
    isHappy || isPlaying
      ? "cm-pet-tail-fast"
      : isSleeping || isSitting
        ? "cm-pet-tail-slow"
        : "cm-pet-tail";

  const bodyAnimClass = isPlaying
    ? "cm-pet-play-bounce"
    : isEating
      ? "cm-pet-eat-bob"
      : isWalking
        ? "cm-pet-walk-bounce"
        : isDragging
          ? ""
          : "cm-pet-breathe";

  const legClassA =
    isWalking || isPlaying
      ? "cm-pet-leg-a"
      : isDragging
        ? "cm-pet-leg-dangle"
        : "";
  const legClassB =
    isWalking || isPlaying
      ? "cm-pet-leg-b"
      : isDragging
        ? "cm-pet-leg-dangle"
        : "";

  const renderSideEye = (cx: number, cy: number, r = 3.5, ink = "#1E1B2E") => {
    if (isHappy) {
      return (
        <path
          d={`M ${cx - 3.6} ${cy + 1.2} Q ${cx} ${cy - 4.2} ${cx + 3.6} ${cy + 1.2}`}
          stroke={ink}
          strokeWidth="2.4"
          strokeLinecap="round"
          fill="none"
        />
      );
    }
    if (isSleeping) {
      return (
        <path
          d={`M ${cx - 3.6} ${cy - 0.5} Q ${cx} ${cy + 3.4} ${cx + 3.6} ${cy - 0.5}`}
          stroke={ink}
          strokeWidth="2.2"
          strokeLinecap="round"
          fill="none"
        />
      );
    }
    if (blinking) {
      return (
        <line
          x1={cx - 3.4}
          y1={cy}
          x2={cx + 3.4}
          y2={cy}
          stroke={ink}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      );
    }
    if (isDragging) {
      return (
        <g>
          <circle cx={cx} cy={cy} r={r + 1} fill="#FFFFFF" stroke={ink} strokeWidth="1.6" />
          <circle cx={cx + 0.6} cy={cy} r={r * 0.58} fill={ink} />
          <circle cx={cx - 0.6} cy={cy - 1.1} r={r * 0.28} fill="#FFFFFF" />
        </g>
      );
    }
    return (
      <g>
        <circle cx={cx} cy={cy} r={r} fill={ink} />
        <circle cx={cx + 1.1} cy={cy - 1.2} r={r * 0.4} fill="#FFFFFF" />
        <circle cx={cx - 1} cy={cy + 1.1} r={r * 0.18} fill="#FFFFFF" fillOpacity="0.8" />
      </g>
    );
  };

  const renderShadow = (cx = 56, rx = 30) =>
    !isDragging ? (
      <ellipse
        cx={cx}
        cy="82"
        rx={isWalking ? rx - 3 : isSleeping ? rx + 3 : rx}
        ry="4.2"
        fill="#0F172A"
        fillOpacity="0.14"
      />
    ) : null;

  switch (animal) {
    case "cat": {
      const ink = "#3B2214";
      return (
        <svg
          width={width}
          height={height}
          viewBox="0 0 112 88"
          fill="none"
          className="drop-shadow-md overflow-visible"
        >
          {renderShadow(56, 30)}
          <g className={bodyAnimClass}>
            {/* Fluffy curved S-tail on LEFT */}
            <g className={tailClass}>
              <path
                d={
                  isSleeping
                    ? "M 30 68 C 16 74 12 62 24 58"
                    : "M 32 54 C 16 52 10 34 19 25 C 24 20 29 25 25 32"
                }
                stroke="#FDBA74"
                strokeWidth="9"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d={
                  isSleeping
                    ? "M 30 68 C 16 74 12 62 24 58"
                    : "M 32 54 C 16 52 10 34 19 25 C 24 20 29 25 25 32"
                }
                stroke={ink}
                strokeWidth="2.1"
                strokeLinecap="round"
                fill="none"
              />
              {/* Tail tabby stripes */}
              {!isSleeping && (
                <g stroke="#EA580C" strokeWidth="2.2" strokeLinecap="round">
                  <path d="M 16 44 L 22 42" />
                  <path d="M 15 35 L 21 36" />
                </g>
              )}
            </g>

            {/* Far-side legs (darker shade for depth) */}
            {!isSleeping && !isSitting && (
              <>
                <g className={legClassB}>
                  <rect x="33" y="59" width="9" height="19" rx="4.5" fill="#F59E0B" stroke={ink} strokeWidth="2" />
                  <ellipse cx="38.5" cy="77" rx="5.5" ry="3.2" fill="#FFF7ED" stroke={ink} strokeWidth="1.8" />
                </g>
                <g className={legClassA}>
                  <rect x="64" y="59" width="9" height="19" rx="4.5" fill="#F59E0B" stroke={ink} strokeWidth="2" />
                  <ellipse cx="69.5" cy="77" rx="5.5" ry="3.2" fill="#FFF7ED" stroke={ink} strokeWidth="1.8" />
                </g>
              </>
            )}

            {/* Full side-profile torso */}
            {isSleeping ? (
              <g>
                <ellipse cx="52" cy="64" rx="26" ry="15" fill="#FED7AA" stroke={ink} strokeWidth="2.2" />
                <path d="M 35 55 Q 52 50 67 56" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="3" strokeLinecap="round" />
                <path d="M 42 50 L 44 57 M 50 49 L 51 57 M 58 50 L 58 57" stroke="#EA580C" strokeWidth="2.5" strokeLinecap="round" />
              </g>
            ) : isSitting ? (
              <g>
                <path
                  d="M 31 64 C 28 48 40 38 56 41 C 69 43 75 56 72 72 C 70 78 36 78 31 64 Z"
                  fill="#FED7AA"
                  stroke={ink}
                  strokeWidth="2.2"
                />
                {/* Cream chest & belly */}
                <path d="M 55 46 C 65 49 69 60 66 72 C 58 75 50 74 47 68 C 46 58 49 50 55 46 Z" fill="#FFF7ED" />
                {/* Back tabby stripes */}
                <path d="M 37 46 L 44 50 M 34 54 L 42 56 M 34 62 L 41 62" stroke="#EA580C" strokeWidth="2.5" strokeLinecap="round" />
                {/* Folded hind haunch */}
                <path d="M 34 64 C 36 58 48 58 51 67 C 52 74 43 77 35 76 C 31 75 31 68 34 64 Z" fill="#FDBA74" stroke={ink} strokeWidth="2" />
                <ellipse cx="48" cy="76" rx="6" ry="3.2" fill="#FFF7ED" stroke={ink} strokeWidth="1.8" />
                {/* Neat front paw */}
                <rect x="61" y="59" width="8.5" height="17" rx="4.2" fill="#FED7AA" stroke={ink} strokeWidth="2" />
                <ellipse cx="66.5" cy="76.5" rx="5.5" ry="3.2" fill="#FFF7ED" stroke={ink} strokeWidth="1.8" />
              </g>
            ) : (
              <g>
                {/* Standing/walking body */}
                <rect x="28" y="42" width="47" height="26" rx="13" fill="#FED7AA" stroke={ink} strokeWidth="2.2" />
                {/* Soft top highlight */}
                <path d="M 38 46 Q 52 44 65 46" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="2.8" strokeLinecap="round" />
                {/* Cream underbelly */}
                <path d="M 37 64 Q 52 70 67 63 Q 61 68 48 68 Q 40 68 37 64 Z" fill="#FFF7ED" />
                {/* Back tabby stripes */}
                <path d="M 41 43 L 43 51 M 49 42 L 50 51 M 57 43 L 57 50" stroke="#EA580C" strokeWidth="2.6" strokeLinecap="round" />
                {/* Near-side legs */}
                <g className={legClassA}>
                  <rect x="37" y="60" width="9.5" height="19" rx="4.5" fill="#FED7AA" stroke={ink} strokeWidth="2" />
                  <ellipse cx="43" cy="78" rx="5.8" ry="3.3" fill="#FFF7ED" stroke={ink} strokeWidth="1.8" />
                </g>
                <g className={legClassB}>
                  <rect x="59" y="60" width="9.5" height="19" rx="4.5" fill="#FED7AA" stroke={ink} strokeWidth="2" />
                  <ellipse cx="65" cy="78" rx="5.8" ry="3.3" fill="#FFF7ED" stroke={ink} strokeWidth="1.8" />
                </g>
              </g>
            )}

            {/* Cute collar + golden bell */}
            <path
              d={isSleeping ? "M 67 59 Q 74 63 80 61" : "M 63 45 Q 72 51 79 47"}
              stroke="#0EA5E9"
              strokeWidth="4.2"
              strokeLinecap="round"
            />
            <circle
              cx={isSleeping ? 78 : 76}
              cy={isSleeping ? 63.5 : 51}
              r="3.2"
              fill="#FACC15"
              stroke={ink}
              strokeWidth="1.5"
            />

            {/* Head group (on RIGHT, facing RIGHT) */}
            <g transform={isSleeping ? "translate(4, 15)" : isSitting ? "translate(-3, -6)" : "translate(0, 0)"}>
              {/* Back ear */}
              <g className="cm-pet-ears">
                <path d="M 80 25 L 86 11 L 91 25 Z" fill="#FDBA74" stroke={ink} strokeWidth="2.1" strokeLinejoin="round" />
              </g>
              {/* Head shape */}
              <ellipse cx="81" cy="36" rx="17" ry="15" fill="#FFEDD5" stroke={ink} strokeWidth="2.2" />
              {/* Cream muzzle cheek */}
              <ellipse cx="88" cy="42" rx="9" ry="6.5" fill="#FFFBEB" />
              {/* Forehead tabby stripes */}
              <path d="M 79 22 L 80 28 M 84 22 L 84 27" stroke="#EA580C" strokeWidth="2.2" strokeLinecap="round" />
              {/* Near ear (layered in front) */}
              <g className="cm-pet-ears">
                <path d="M 67 27 L 70 11 L 81 23 Z" fill="#FED7AA" stroke={ink} strokeWidth="2.1" strokeLinejoin="round" />
                <path d="M 70.5 24 L 72 15.5 L 78 22.5 Z" fill="#FDA4AF" />
              </g>
              {/* Rosy cheek */}
              <ellipse cx="83" cy="42" rx="4.2" ry="2.4" fill="#FB7185" fillOpacity={isHappy ? "0.7" : "0.42"} />
              {/* Expressive side eye */}
              {renderSideEye(87, 35, 3.4, ink)}
              {/* Cute pink nose & smile */}
              <polygon points="95.5,38 99.5,38.5 97,41" fill="#FB7185" />
              <path
                d={isHappy ? "M 92 43 Q 95.5 46.5 98 42.5" : "M 92.5 42.5 Q 95 44.5 97 42"}
                stroke={ink}
                strokeWidth="1.8"
                strokeLinecap="round"
                fill="none"
              />
              {/* Delicate whiskers */}
              <g stroke={ink} strokeWidth="1.2" strokeOpacity="0.55" strokeLinecap="round">
                <line x1="94" y1="40" x2="105" y2="38.5" />
                <line x1="94" y1="42.5" x2="105" y2="43.5" />
                <line x1="74" y1="41" x2="65" y2="40" />
                <line x1="74" y1="43.5" x2="65" y2="44.5" />
              </g>
            </g>

            {/* Tucked paws when sleeping */}
            {isSleeping && (
              <ellipse cx="82" cy="76" rx="7" ry="3.6" fill="#FFF7ED" stroke={ink} strokeWidth="1.9" />
            )}
          </g>
        </svg>
      );
    }

    case "shiba": {
      const ink = "#3B2010";
      return (
        <svg
          width={width}
          height={height}
          viewBox="0 0 112 88"
          fill="none"
          className="drop-shadow-md overflow-visible"
        >
          {renderShadow(56, 31)}
          <g className={bodyAnimClass}>
            {/* Curled fluffy Shiba donut tail on LEFT */}
            <g className={tailClass}>
              <path
                d={
                  isSleeping
                    ? "M 30 66 C 14 68 14 52 26 53"
                    : "M 30 48 C 14 44 13 24 27 25 C 35 26 35 36 27 37"
                }
                stroke="#EA580C"
                strokeWidth="9.5"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d={
                  isSleeping
                    ? "M 22 61 C 18 59 19 54 24 54"
                    : "M 21 31 C 22 26 27 25 30 28"
                }
                stroke="#FFFBEB"
                strokeWidth="4.5"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d={
                  isSleeping
                    ? "M 30 66 C 14 68 14 52 26 53"
                    : "M 30 48 C 14 44 13 24 27 25 C 35 26 35 36 27 37"
                }
                stroke={ink}
                strokeWidth="2.1"
                strokeLinecap="round"
                fill="none"
              />
            </g>

            {/* Far legs */}
            {!isSleeping && !isSitting && (
              <>
                <g className={legClassB}>
                  <rect x="33" y="58" width="9.5" height="20" rx="4.5" fill="#D97706" stroke={ink} strokeWidth="2" />
                  <ellipse cx="39" cy="77.5" rx="5.5" ry="3.2" fill="#FFFBEB" stroke={ink} strokeWidth="1.8" />
                </g>
                <g className={legClassA}>
                  <rect x="64" y="58" width="9.5" height="20" rx="4.5" fill="#D97706" stroke={ink} strokeWidth="2" />
                  <ellipse cx="70" cy="77.5" rx="5.5" ry="3.2" fill="#FFFBEB" stroke={ink} strokeWidth="1.8" />
                </g>
              </>
            )}

            {/* Full body */}
            {isSleeping ? (
              <g>
                <ellipse cx="52" cy="64" rx="27" ry="15" fill="#F59E0B" stroke={ink} strokeWidth="2.2" />
                <path d="M 34 68 Q 52 77 72 68 Q 54 71 34 68 Z" fill="#FFFBEB" />
                <path d="M 38 55 Q 52 51 66 56" stroke="#FEF3C7" strokeOpacity="0.45" strokeWidth="3" strokeLinecap="round" />
              </g>
            ) : isSitting ? (
              <g>
                <path
                  d="M 30 63 C 28 45 41 37 57 40 C 71 43 76 57 73 73 C 70 78 35 78 30 63 Z"
                  fill="#F59E0B"
                  stroke={ink}
                  strokeWidth="2.2"
                />
                <path d="M 55 44 C 66 47 71 59 68 73 C 58 76 50 74 47 68 C 46 57 49 48 55 44 Z" fill="#FFFBEB" />
                <path d="M 33 63 C 36 56 49 57 52 67 C 53 74 44 77 35 76 C 31 75 31 68 33 63 Z" fill="#F59E0B" stroke={ink} strokeWidth="2" />
                <ellipse cx="49" cy="76.5" rx="6" ry="3.2" fill="#FFFBEB" stroke={ink} strokeWidth="1.8" />
                <rect x="61" y="58" width="9" height="18" rx="4.2" fill="#FFFBEB" stroke={ink} strokeWidth="2" />
                <ellipse cx="67" cy="76.5" rx="5.8" ry="3.2" fill="#FFFBEB" stroke={ink} strokeWidth="1.8" />
              </g>
            ) : (
              <g>
                <rect x="27" y="40" width="49" height="27" rx="13.5" fill="#F59E0B" stroke={ink} strokeWidth="2.2" />
                <path d="M 36 45 Q 52 42 66 45" stroke="#FEF3C7" strokeOpacity="0.45" strokeWidth="3" strokeLinecap="round" />
                {/* Cream Shiba chest & belly */}
                <path d="M 35 61 Q 53 69 73 59 C 74 64 68 68 54 68 C 42 68 36 65 35 61 Z" fill="#FFFBEB" />
                {/* Near legs */}
                <g className={legClassA}>
                  <rect x="37" y="59" width="9.5" height="20" rx="4.5" fill="#F59E0B" stroke={ink} strokeWidth="2" />
                  <ellipse cx="43" cy="78" rx="5.8" ry="3.3" fill="#FFFBEB" stroke={ink} strokeWidth="1.8" />
                </g>
                <g className={legClassB}>
                  <rect x="59" y="59" width="9.5" height="20" rx="4.5" fill="#FFFBEB" stroke={ink} strokeWidth="2" />
                  <ellipse cx="65" cy="78" rx="5.8" ry="3.3" fill="#FFFBEB" stroke={ink} strokeWidth="1.8" />
                </g>
              </g>
            )}

            {/* Signature red bandana with trailing knot on nape */}
            <g transform={isSleeping ? "translate(4, 15)" : isSitting ? "translate(-2, -4)" : "translate(0, 0)"}>
              <path d="M 62 43 L 54 47 L 59 51 Z" fill="#DC2626" stroke={ink} strokeWidth="1.6" strokeLinejoin="round" />
              <path d="M 63 44 Q 73 51 82 47 L 77 58 Z" fill="#EF4444" stroke={ink} strokeWidth="1.9" strokeLinejoin="round" />
              <circle cx="75" cy="52" r="2" fill="#FDE047" />
            </g>

            {/* Head group (on RIGHT, facing RIGHT) */}
            <g transform={isSleeping ? "translate(4, 15)" : isSitting ? "translate(-3, -6)" : "translate(0, 0)"}>
              {/* Back ear */}
              <g className="cm-pet-ears">
                <path d="M 80 24 L 87 10 L 92 25 Z" fill="#EA580C" stroke={ink} strokeWidth="2.1" strokeLinejoin="round" />
              </g>
              {/* Head + protruding snout */}
              <path
                d="M 65 35 C 65 24 75 19 85 22 C 93 24 97 30 98 34 L 104 37 C 106 38 106 42 102 44 L 94 46 C 88 50 75 50 69 45 C 66 42 65 39 65 35 Z"
                fill="#F59E0B"
                stroke={ink}
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              {/* Cream urajiro mask & muzzle */}
              <path
                d="M 74 44 C 78 39 87 37 97 37 L 103 38 C 105 39 104 42 101 44 L 93 46 C 86 49 78 48 74 44 Z"
                fill="#FFFBEB"
              />
              {/* Cute Shiba cream eyebrow dot */}
              <ellipse cx="86" cy="28" rx="3" ry="1.8" fill="#FFFBEB" />
              {/* Near ear */}
              <g className="cm-pet-ears">
                <path d="M 67 27 L 71 11 L 82 23 Z" fill="#F59E0B" stroke={ink} strokeWidth="2.1" strokeLinejoin="round" />
                <path d="M 70.5 24 L 72.5 15.5 L 78.5 22.5 Z" fill="#FEF3C7" />
              </g>
              {/* Rosy cheek */}
              <ellipse cx="83" cy="41.5" rx="4" ry="2.2" fill="#FB7185" fillOpacity={isHappy ? "0.7" : "0.4"} />
              {/* Eye */}
              {renderSideEye(87.5, 34, 3.3, ink)}
              {/* Glossy black dog nose */}
              <ellipse cx="103" cy="38.5" rx="3.1" ry="2.3" fill={ink} />
              <circle cx="102.2" cy="37.8" r="0.9" fill="#FFFFFF" fillOpacity="0.7" />
              {/* Smile + happy tongue */}
              <path d="M 93 43 Q 97.5 46 101 42.5" stroke={ink} strokeWidth="1.8" strokeLinecap="round" fill="none" />
              {(isHappy || isWalking) && (
                <path d="M 96 44 Q 98 50 100.5 44.5 Z" fill="#FB7185" stroke={ink} strokeWidth="1.3" />
              )}
            </g>

            {isSleeping && (
              <ellipse cx="82" cy="76" rx="7" ry="3.6" fill="#FFFBEB" stroke={ink} strokeWidth="1.9" />
            )}
          </g>
        </svg>
      );
    }

    case "penguin": {
      const ink = "#0F172A";
      const wingClass =
        isHappy || isDragging
          ? "cm-pet-wing-side-fast"
          : isWalking
            ? "cm-pet-wing-side"
            : "";
      return (
        <svg
          width={width}
          height={height}
          viewBox="0 0 112 88"
          fill="none"
          className="drop-shadow-md overflow-visible"
        >
          {renderShadow(56, 26)}
          <g className={bodyAnimClass}>
            {isSleeping ? (
              /* Cozy belly-slide / loafing sleeping penguin */
              <g>
                <ellipse cx="56" cy="64" rx="28" ry="15" fill="#1E3A5F" stroke={ink} strokeWidth="2.2" />
                <path d="M 38 69 Q 58 78 80 68 Q 62 72 38 69 Z" fill="#F8FAFC" />
                {/* Resting flipper */}
                <ellipse cx="52" cy="66" rx="13" ry="5.5" transform="rotate(-8 52 66)" fill="#334155" stroke={ink} strokeWidth="2" />
                {/* Cute stubby tail */}
                <path d="M 29 64 L 21 61 L 27 69 Z" fill="#1E3A5F" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
                {/* Head tucked forward */}
                <circle cx="80" cy="57" r="13.5" fill="#1E3A5F" stroke={ink} strokeWidth="2.2" />
                <path d="M 75 51 C 83 48 92 53 92 61 C 90 67 82 70 75 67 C 72 62 72 55 75 51 Z" fill="#F8FAFC" />
                {renderSideEye(83, 56, 3.2, ink)}
                <ellipse cx="79" cy="61.5" rx="3.5" ry="2" fill="#FDA4AF" fillOpacity="0.6" />
                <path d="M 92 57 L 101 59.5 L 92 62.5 Z" fill="#FB923C" stroke={ink} strokeWidth="1.8" strokeLinejoin="round" />
              </g>
            ) : (
              <g>
                {/* Far orange foot */}
                <g className={isSitting ? "" : legClassB}>
                  <ellipse cx="52" cy="76.5" rx="8" ry="3.8" fill="#EA580C" stroke={ink} strokeWidth="2" />
                </g>

                {/* Cute stubby tail on LEFT */}
                <path d="M 35 64 L 24 62 L 32 70 Z" fill="#1E3A5F" stroke={ink} strokeWidth="2.1" strokeLinejoin="round" />

                {/* Plump full-body side-profile penguin */}
                <path
                  d="M 41 25 C 48 16 65 16 73 25 C 82 35 83 57 76 69 C 69 78 44 78 37 69 C 31 60 33 36 41 25 Z"
                  fill="#1E3A5F"
                  stroke={ink}
                  strokeWidth="2.3"
                />
                {/* Glossy highlight on back & crown */}
                <path d="M 43 32 Q 39 46 42 58" stroke="#64748B" strokeOpacity="0.55" strokeWidth="3.2" strokeLinecap="round" />
                {/* Cute head feather tuft */}
                <path d="M 55 18 Q 57 10 62 15 M 59 18 Q 63 11 66 17" stroke="#1E3A5F" strokeWidth="3" strokeLinecap="round" />

                {/* Snow-white belly & face patch on RIGHT side */}
                <path
                  d="M 57 24 C 67 22 76 30 78 42 C 80 56 76 68 66 74 C 55 76 49 69 50 56 C 51 44 51 30 57 24 Z"
                  fill="#F8FAFC"
                />

                {/* Cozy striped sky-blue scarf with trailing ends on LEFT */}
                <path d="M 38 42 L 22 46 L 25 53 L 40 48 Z" fill="#38BDF8" stroke={ink} strokeWidth="1.8" strokeLinejoin="round" />
                <line x1="29" y1="45" x2="31" y2="51" stroke="#E0F2FE" strokeWidth="2.2" />
                <path d="M 38 43 Q 58 49 78 43" stroke="#38BDF8" strokeWidth="6.5" strokeLinecap="round" />
                <path d="M 38 43 Q 58 49 78 43" stroke={ink} strokeWidth="1.6" strokeLinecap="round" fill="none" />

                {/* Side flipper wing (flaps smoothly!) */}
                <g className={wingClass}>
                  <path
                    d="M 54 46 C 46 49 41 61 46 67 C 51 71 60 63 60 52 C 60 48 58 45 54 46 Z"
                    fill="#1E3A5F"
                    stroke={ink}
                    strokeWidth="2.1"
                  />
                  <path d="M 48 55 Q 47 61 50 64" stroke="#64748B" strokeOpacity="0.5" strokeWidth="2" strokeLinecap="round" />
                </g>

                {/* Near orange webbed foot */}
                <g className={isSitting ? "" : legClassA}>
                  <ellipse cx="64" cy="77.5" rx="8.5" ry="4" fill="#FB923C" stroke={ink} strokeWidth="2" />
                </g>

                {/* Rosy cheek */}
                <ellipse cx="63" cy="36.5" rx="4.2" ry="2.4" fill="#FDA4AF" fillOpacity={isHappy ? "0.8" : "0.55"} />

                {/* Expressive side eye */}
                {renderSideEye(68, 31, 3.5, ink)}

                {/* Bright orange beak pointing RIGHT */}
                {isHappy ? (
                  <g>
                    <path d="M 76 31 L 88 31.5 L 77 36 Z" fill="#FB923C" stroke={ink} strokeWidth="1.8" strokeLinejoin="round" />
                    <path d="M 77 36 L 86 39 L 76 39 Z" fill="#F97316" stroke={ink} strokeWidth="1.7" strokeLinejoin="round" />
                  </g>
                ) : (
                  <path d="M 76 31.5 L 88 35 L 76 38.5 Z" fill="#FB923C" stroke={ink} strokeWidth="1.9" strokeLinejoin="round" />
                )}
              </g>
            )}
          </g>
        </svg>
      );
    }

    case "fox": {
      const ink = "#3B1A0A";
      return (
        <svg
          width={width}
          height={height}
          viewBox="0 0 112 88"
          fill="none"
          className="drop-shadow-md overflow-visible"
        >
          {renderShadow(54, 32)}
          <g className={bodyAnimClass}>
            {/* Big plush cream-tipped bushy fox tail on LEFT */}
            <g className={tailClass}>
              <path
                d={
                  isSleeping
                    ? "M 32 66 C 12 72 8 56 22 52 C 30 50 36 58 32 66 Z"
                    : "M 34 54 C 14 57 4 40 12 29 C 19 20 34 29 36 45 Z"
                }
                fill="#F97316"
                stroke={ink}
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              {/* Jagged cream tail tip */}
              <path
                d={
                  isSleeping
                    ? "M 13 62 C 11 56 17 52 22 52 L 19 57 L 23 60 L 18 64 Z"
                    : "M 12 29 C 16 23 23 24 27 29 L 21 31 L 23 36 L 16 35 L 14 40 C 9 36 9 32 12 29 Z"
                }
                fill="#FFF7ED"
              />
            </g>

            {/* Far dark-sock legs */}
            {!isSleeping && !isSitting && (
              <>
                <g className={legClassB}>
                  <rect x="34" y="59" width="8.5" height="19" rx="4" fill="#EA580C" stroke={ink} strokeWidth="2" />
                  <rect x="34" y="69" width="8.5" height="9.5" rx="3.5" fill="#431407" />
                </g>
                <g className={legClassA}>
                  <rect x="64" y="59" width="8.5" height="19" rx="4" fill="#EA580C" stroke={ink} strokeWidth="2" />
                  <rect x="64" y="69" width="8.5" height="9.5" rx="3.5" fill="#431407" />
                </g>
              </>
            )}

            {/* Full body */}
            {isSleeping ? (
              <g>
                <ellipse cx="54" cy="64" rx="26" ry="14.5" fill="#F97316" stroke={ink} strokeWidth="2.2" />
                <path d="M 38 69 Q 54 76 72 68 Q 56 71 38 69 Z" fill="#FFF7ED" />
                <path d="M 40 55 Q 54 51 67 56" stroke="#FED7AA" strokeOpacity="0.45" strokeWidth="3" strokeLinecap="round" />
              </g>
            ) : isSitting ? (
              <g>
                <path
                  d="M 31 64 C 29 46 41 38 56 41 C 69 43 75 56 72 72 C 70 78 36 78 31 64 Z"
                  fill="#F97316"
                  stroke={ink}
                  strokeWidth="2.2"
                />
                {/* Fluffy cream chest ruff */}
                <path d="M 55 44 C 66 47 71 58 68 71 C 59 74 51 72 49 64 C 48 55 50 48 55 44 Z" fill="#FFF7ED" />
                <path d="M 34 63 C 37 56 49 58 51 67 C 52 74 43 77 35 76 C 31 75 31 68 34 63 Z" fill="#F97316" stroke={ink} strokeWidth="2" />
                <ellipse cx="48" cy="76.5" rx="5.8" ry="3.1" fill="#431407" stroke={ink} strokeWidth="1.6" />
                <rect x="61" y="58" width="8.5" height="18" rx="4" fill="#F97316" stroke={ink} strokeWidth="2" />
                <rect x="61" y="68" width="8.5" height="9" rx="3.5" fill="#431407" />
              </g>
            ) : (
              <g>
                <rect x="29" y="42" width="46" height="25" rx="12.5" fill="#F97316" stroke={ink} strokeWidth="2.2" />
                <path d="M 38 46 Q 52 44 65 46" stroke="#FED7AA" strokeOpacity="0.45" strokeWidth="2.8" strokeLinecap="round" />
                {/* Cream chest & belly */}
                <path d="M 38 62 Q 55 68 74 56 C 75 63 69 67 55 67 C 44 67 39 65 38 62 Z" fill="#FFF7ED" />
                {/* Near dark-sock legs */}
                <g className={legClassA}>
                  <rect x="38" y="60" width="8.5" height="19" rx="4" fill="#F97316" stroke={ink} strokeWidth="2" />
                  <rect x="38" y="70" width="8.5" height="9.5" rx="3.5" fill="#431407" />
                </g>
                <g className={legClassB}>
                  <rect x="59" y="60" width="8.5" height="19" rx="4" fill="#F97316" stroke={ink} strokeWidth="2" />
                  <rect x="59" y="70" width="8.5" height="9.5" rx="3.5" fill="#431407" />
                </g>
              </g>
            )}

            {/* Head group (on RIGHT, facing RIGHT) */}
            <g transform={isSleeping ? "translate(4, 15)" : isSitting ? "translate(-3, -6)" : "translate(0, 0)"}>
              {/* Back huge Fennec ear */}
              <g className="cm-pet-ears">
                <path d="M 79 25 L 91 5 L 94 26 Z" fill="#EA580C" stroke={ink} strokeWidth="2.1" strokeLinejoin="round" />
              </g>
              {/* Sleek fox head + pointed snout */}
              <path
                d="M 65 36 C 65 25 75 20 85 23 C 92 25 96 31 98 35 L 106 38.5 C 108 39.5 107 43 103 44.5 L 92 47 C 84 50 72 49 67 44 C 65 42 65 39 65 36 Z"
                fill="#F97316"
                stroke={ink}
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              {/* Cream cheek & lower jaw */}
              <path
                d="M 71 42 C 77 38 87 38 97 39 L 105 40 C 106 41 105 43 102 44.5 L 91 47 C 83 49 74 48 71 42 Z"
                fill="#FFF7ED"
              />
              {/* Near huge Fennec ear with warm inner fluff */}
              <g className="cm-pet-ears">
                <path d="M 66 28 L 62 5 L 82 23 Z" fill="#FB923C" stroke={ink} strokeWidth="2.1" strokeLinejoin="round" />
                <path d="M 69 25 L 66.5 11.5 L 78.5 22.5 Z" fill="#FDE68A" />
              </g>
              {/* Rosy cheek */}
              <ellipse cx="83" cy="42" rx="4" ry="2.2" fill="#FB7185" fillOpacity={isHappy ? "0.7" : "0.4"} />
              {/* Expressive side eye */}
              {renderSideEye(87.5, 34.5, 3.3, ink)}
              {/* Glossy black snout nose */}
              <ellipse cx="105.5" cy="39.5" rx="2.9" ry="2.1" fill={ink} />
              {/* Cute smile */}
              <path d="M 94 43.5 Q 98 46 101.5 43" stroke={ink} strokeWidth="1.7" strokeLinecap="round" fill="none" />
            </g>

            {isSleeping && (
              <ellipse cx="82" cy="76" rx="6.5" ry="3.3" fill="#431407" stroke={ink} strokeWidth="1.7" />
            )}
          </g>
        </svg>
      );
    }

    case "owl":
    default: {
      const ink = "#241442";
      const wingClass =
        isHappy || isDragging
          ? "cm-pet-wing-side-fast"
          : isWalking
            ? "cm-pet-wing-side"
            : "";
      return (
        <svg
          width={width}
          height={height}
          viewBox="0 0 112 88"
          fill="none"
          className="drop-shadow-md overflow-visible"
        >
          {renderShadow(56, 26)}
          <g className={bodyAnimClass}>
            {/* Layered owl tail feathers on LEFT */}
            <g className={tailClass}>
              <path d="M 38 61 L 20 66 L 26 72 L 42 68 Z" fill="#6D28D9" stroke={ink} strokeWidth="2.1" strokeLinejoin="round" />
              <line x1="25" y1="68" x2="36" y2="65" stroke="#A78BFA" strokeWidth="1.8" strokeLinecap="round" />
            </g>

            {/* Little perched golden talons */}
            {!isSleeping && (
              <g stroke="#F59E0B" strokeWidth="2.6" strokeLinecap="round">
                <g className={isSitting ? "" : legClassB}>
                  <path d="M 52 72 L 49 78 M 52 72 L 53 79 M 52 72 L 57 78" />
                </g>
                <g className={isSitting ? "" : legClassA}>
                  <path d="M 64 72 L 61 78 M 64 72 L 65 79 M 64 72 L 69 78" />
                </g>
              </g>
            )}

            {/* Plump side-profile scholar owl body */}
            <path
              d={
                isSleeping
                  ? "M 36 44 C 42 32 68 30 78 40 C 86 49 85 66 76 74 C 66 80 42 80 35 72 C 29 65 30 53 36 44 Z"
                  : "M 40 24 C 48 15 68 15 76 25 C 84 35 84 58 75 69 C 67 76 44 76 37 68 C 30 59 32 34 40 24 Z"
              }
              fill="#8B5CF6"
              stroke={ink}
              strokeWidth="2.3"
            />

            {/* Ear tufts */}
            <g className="cm-pet-ears" transform={isSleeping ? "translate(2, 16)" : "translate(0, 0)"}>
              <path d="M 52 21 L 46 10 L 60 17 Z" fill="#7C3AED" stroke={ink} strokeWidth="2.1" strokeLinejoin="round" />
              <path d="M 68 20 L 75 10 L 75 22 Z" fill="#7C3AED" stroke={ink} strokeWidth="2.1" strokeLinejoin="round" />
            </g>

            {/* Cream scalloped breast plumage on RIGHT side */}
            <path
              d={
                isSleeping
                  ? "M 58 46 C 69 45 79 52 80 62 C 80 71 72 76 62 76 C 53 75 50 67 52 57 C 53 51 55 47 58 46 Z"
                  : "M 57 38 C 68 37 78 45 79 56 C 79 66 72 73 62 73 C 53 72 49 64 51 53 C 52 46 54 40 57 38 Z"
              }
              fill="#F5F3FF"
            />
            {/* Feather scallop details */}
            <g
              stroke="#C4B5FD"
              strokeWidth="1.8"
              strokeLinecap="round"
              fill="none"
              transform={isSleeping ? "translate(2, 9)" : "translate(0, 0)"}
            >
              <path d="M 59 52 Q 62.5 55.5 66 52 M 67 52 Q 70.5 55.5 74 52" />
              <path d="M 57 59 Q 60.5 62.5 64 59 M 65 59 Q 68.5 62.5 72 59" />
              <path d="M 60 66 Q 64 69.5 68 66" />
            </g>

            {/* Layered side wing with individual primary feather tips */}
            <g className={wingClass} transform={isSleeping ? "translate(0, 12)" : "translate(0, 0)"}>
              <path
                d="M 54 40 C 42 42 34 56 39 66 C 45 72 58 66 60 52 C 61 45 58 40 54 40 Z"
                fill="#7C3AED"
                stroke={ink}
                strokeWidth="2.1"
              />
              <path
                d="M 42 54 Q 47 56 51 53 M 41 60 Q 47 62 52 59"
                stroke="#C4B5FD"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
            </g>

            {/* Facial disc + scholarly golden glasses */}
            <g transform={isSleeping ? "translate(3, 15)" : "translate(0, 0)"}>
              <circle cx="69" cy="31" r="10.5" fill="#FFFFFF" stroke={ink} strokeWidth="2" />
              <circle cx="69" cy="31" r="10.5" stroke="#F59E0B" strokeWidth="1.8" fill="none" />
              <line x1="58.5" y1="31" x2="49" y2="30" stroke="#F59E0B" strokeWidth="2.1" strokeLinecap="round" />
              {/* Rosy cheek */}
              <ellipse cx="63" cy="38.5" rx="3.8" ry="2.1" fill="#FB7185" fillOpacity={isHappy ? "0.75" : "0.45"} />
              {/* Expressive side eye */}
              {renderSideEye(70, 31, 3.8, "#1E1233")}
              {/* Golden beak pointing RIGHT */}
              <path d="M 79 31.5 L 88 35 L 79 38.5 Z" fill="#F59E0B" stroke={ink} strokeWidth="1.8" strokeLinejoin="round" />
            </g>
          </g>
        </svg>
      );
    }
  }
}
