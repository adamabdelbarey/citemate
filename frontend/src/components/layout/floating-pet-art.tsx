"use client";

import type { PetAnimalId } from "@/lib/pet-config";

/**
 * Hand-crafted cartoony SVG animal companions with expressive eyes,
 * rosy cheeks, bold clean outlines, and animated parts (wings, ears, tails).
 */
export function FloatingPetArt({
  animal,
  blinking = false,
  happy = false,
  size = 66,
}: {
  animal: PetAnimalId;
  blinking?: boolean;
  happy?: boolean;
  size?: number;
}) {
  const renderEyes = (
    lx: number,
    rx: number,
    y: number,
    r = 3.4,
    ink = "#1E1B2E"
  ) => {
    if (happy) {
      return (
        <g stroke={ink} strokeWidth="2.3" strokeLinecap="round" fill="none">
          <path d={`M ${lx - 3.5} ${y + 1} Q ${lx} ${y - 3.8} ${lx + 3.5} ${y + 1}`} />
          <path d={`M ${rx - 3.5} ${y + 1} Q ${rx} ${y - 3.8} ${rx + 3.5} ${y + 1}`} />
        </g>
      );
    }
    if (blinking) {
      return (
        <g stroke={ink} strokeWidth="2.2" strokeLinecap="round" fill="none">
          <line x1={lx - 3.5} y1={y} x2={lx + 3.5} y2={y} />
          <line x1={rx - 3.5} y1={y} x2={rx + 3.5} y2={y} />
        </g>
      );
    }
    return (
      <g>
        <circle cx={lx} cy={y} r={r} fill={ink} />
        <circle cx={rx} cy={y} r={r} fill={ink} />
        <circle cx={lx - 1.1} cy={y - 1.2} r={r * 0.38} fill="#FFFFFF" />
        <circle cx={rx - 1.1} cy={y - 1.2} r={r * 0.38} fill="#FFFFFF" />
      </g>
    );
  };

  switch (animal) {
    case "cat":
      return (
        <svg width={size} height={size} viewBox="0 0 80 80" fill="none" className="drop-shadow-md overflow-visible">
          {/* Little floating cloud cushion */}
          <g className="cm-pet-cloud">
            <ellipse cx="40" cy="67" rx="22" ry="7.5" fill="#FFFFFF" fillOpacity="0.95" stroke="#CBD5E1" strokeWidth="1.6" />
            <circle cx="26" cy="65" r="6" fill="#FFFFFF" />
            <circle cx="54" cy="65" r="6" fill="#FFFFFF" />
            <circle cx="40" cy="63" r="7" fill="#FFFFFF" />
          </g>
          {/* Wagging curled tail */}
          <path
            d="M56 54 C68 52 72 38 64 33"
            stroke="#FDBA74"
            strokeWidth="7"
            strokeLinecap="round"
            className="cm-pet-tail"
          />
          <path
            d="M56 54 C68 52 72 38 64 33"
            stroke="#3B2518"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
            className="cm-pet-tail"
          />
          {/* Ears */}
          <g className="cm-pet-ears">
            <path d="M22 30 L18 13 L33 22 Z" fill="#FED7AA" stroke="#3B2518" strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M22.5 26 L20.5 17.5 L29 22.5 Z" fill="#FDA4AF" />
            <path d="M58 30 L62 13 L47 22 Z" fill="#FED7AA" stroke="#3B2518" strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M57.5 26 L59.5 17.5 L51 22.5 Z" fill="#FDA4AF" />
          </g>
          {/* Chubby body/head */}
          <ellipse cx="40" cy="43" rx="22" ry="20" fill="#FFEDD5" stroke="#3B2518" strokeWidth="2.3" />
          {/* Cute tabby stripes on forehead */}
          <path d="M36 25 L36 30 M40 24 L40 31 M44 25 L44 30" stroke="#EA580C" strokeWidth="2.2" strokeLinecap="round" />
          {/* Rosy cheeks */}
          <ellipse cx="26" cy="46" rx="4.2" ry="2.4" fill="#FB7185" fillOpacity={happy ? "0.65" : "0.42"} />
          <ellipse cx="54" cy="46" rx="4.2" ry="2.4" fill="#FB7185" fillOpacity={happy ? "0.65" : "0.42"} />
          {/* Eyes */}
          {renderEyes(31.5, 48.5, 41, 3.4, "#2B1A12")}
          {/* Nose & ":3" cat mouth */}
          <polygon points="38,44.5 42,44.5 40,47" fill="#FB7185" />
          <path d="M35.5 48.5 Q38 51.5 40 48.5 Q42 51.5 44.5 48.5" stroke="#3B2518" strokeWidth="1.9" strokeLinecap="round" fill="none" />
          {/* Tiny paws resting on cloud */}
          <ellipse cx="31" cy="60" rx="4.5" ry="3" fill="#FED7AA" stroke="#3B2518" strokeWidth="1.8" />
          <ellipse cx="49" cy="60" rx="4.5" ry="3" fill="#FED7AA" stroke="#3B2518" strokeWidth="1.8" />
        </svg>
      );

    case "shiba":
      return (
        <svg width={size} height={size} viewBox="0 0 80 80" fill="none" className="drop-shadow-md overflow-visible">
          {/* Curly wagging tail */}
          <path
            d="M57 54 C69 50 71 38 62 36 C56 35 56 43 61 44"
            stroke="#EA580C"
            strokeWidth="6.5"
            strokeLinecap="round"
            className="cm-pet-tail"
          />
          {/* Perky Shiba ears */}
          <g className="cm-pet-ears">
            <path d="M21 31 L19 13 L34 22 Z" fill="#F59E0B" stroke="#3B2314" strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M23 26.5 L21.5 18 L29.5 23 Z" fill="#FEF3C7" />
            <path d="M59 31 L61 13 L46 22 Z" fill="#F59E0B" stroke="#3B2314" strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M57 26.5 L58.5 18 L50.5 23 Z" fill="#FEF3C7" />
          </g>
          {/* Round fluffy head & body */}
          <ellipse cx="40" cy="44" rx="22.5" ry="20.5" fill="#F59E0B" stroke="#3B2314" strokeWidth="2.3" />
          {/* Cream Shiba mask & belly */}
          <path d="M20 46 C22 38 30 37 40 42 C50 37 58 38 60 46 C60 57 51 64 40 64 C29 64 20 57 20 46 Z" fill="#FFFBEB" />
          {/* Cute Shiba eyebrows */}
          <ellipse cx="31.5" cy="34.5" rx="3" ry="1.8" fill="#FFFBEB" />
          <ellipse cx="48.5" cy="34.5" rx="3" ry="1.8" fill="#FFFBEB" />
          {/* Cheeks */}
          <ellipse cx="25.5" cy="46.5" rx="4" ry="2.2" fill="#FB7185" fillOpacity={happy ? "0.65" : "0.38"} />
          <ellipse cx="54.5" cy="46.5" rx="4" ry="2.2" fill="#FB7185" fillOpacity={happy ? "0.65" : "0.38"} />
          {/* Eyes */}
          {renderEyes(31.5, 48.5, 41.5, 3.3, "#27180E")}
          {/* Nose & happy tongue */}
          <ellipse cx="40" cy="45.5" rx="3.2" ry="2.2" fill="#27180E" />
          <path d="M35.5 49 Q40 53 44.5 49" stroke="#3B2314" strokeWidth="1.9" strokeLinecap="round" fill="none" />
          <path d="M38 50.5 Q40 56 42 50.5 Z" fill="#FB7185" stroke="#3B2314" strokeWidth="1.3" />
          {/* Red bandana collar */}
          <path d="M24 58 Q40 64 56 58 L40 69 Z" fill="#EF4444" stroke="#3B2314" strokeWidth="1.9" strokeLinejoin="round" />
          <circle cx="40" cy="63" r="2.2" fill="#FDE047" />
        </svg>
      );

    case "penguin":
      return (
        <svg width={size} height={size} viewBox="0 0 80 80" fill="none" className="drop-shadow-md overflow-visible">
          {/* Flapping flippers */}
          <ellipse cx="17" cy="46" rx="7" ry="12" transform="rotate(24 17 46)" fill="#1E3A5F" stroke="#0F172A" strokeWidth="2.2" className="cm-pet-wing-l" />
          <ellipse cx="63" cy="46" rx="7" ry="12" transform="rotate(-24 63 46)" fill="#1E3A5F" stroke="#0F172A" strokeWidth="2.2" className="cm-pet-wing-r" />
          {/* Round navy/sky penguin body */}
          <ellipse cx="40" cy="42" rx="21.5" ry="23" fill="#1E3A5F" stroke="#0F172A" strokeWidth="2.3" />
          {/* White belly & heart face */}
          <path d="M25 38 C25 29 34 27 40 33 C46 27 55 29 55 38 C56 54 49 63 40 63 C31 63 24 54 25 38 Z" fill="#F8FAFC" />
          {/* Cute tuft */}
          <path d="M38 19 Q40 12 43 18" stroke="#1E3A5F" strokeWidth="3.2" strokeLinecap="round" />
          {/* Cheeks */}
          <ellipse cx="28" cy="43" rx="3.8" ry="2.2" fill="#FDA4AF" fillOpacity={happy ? "0.75" : "0.5"} />
          <ellipse cx="52" cy="43" rx="3.8" ry="2.2" fill="#FDA4AF" fillOpacity={happy ? "0.75" : "0.5"} />
          {/* Eyes */}
          {renderEyes(32, 48, 38.5, 3.3, "#0F172A")}
          {/* Little orange beak */}
          <path d="M36 42.5 Q40 40 44 42.5 Q40 47.5 36 42.5 Z" fill="#FB923C" stroke="#0F172A" strokeWidth="1.7" strokeLinejoin="round" />
          {/* Cozy sky scarf */}
          <path d="M23 52 Q40 57.5 57 52" stroke="#38BDF8" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M47 54 L51 64" stroke="#38BDF8" strokeWidth="5" strokeLinecap="round" />
          {/* Little orange feet */}
          <ellipse cx="32" cy="65.5" rx="5.5" ry="3" fill="#FB923C" stroke="#0F172A" strokeWidth="1.8" />
          <ellipse cx="48" cy="65.5" rx="5.5" ry="3" fill="#FB923C" stroke="#0F172A" strokeWidth="1.8" />
        </svg>
      );

    case "fox":
      return (
        <svg width={size} height={size} viewBox="0 0 80 80" fill="none" className="drop-shadow-md overflow-visible">
          {/* Fluffy swaying fox tail */}
          <g className="cm-pet-tail">
            <path d="M54 55 C70 55 75 40 66 32 C61 28 55 34 57 42" fill="#F97316" stroke="#3B1D0E" strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M66 32 C69 35 70 40 65 42 C62 39 62 35 66 32 Z" fill="#FFF7ED" />
          </g>
          {/* Big Fennec/Red Fox ears */}
          <g className="cm-pet-ears">
            <path d="M23 32 L11 10 L35 22 Z" fill="#FB923C" stroke="#3B1D0E" strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M23 28 L16 15.5 L31 23 Z" fill="#FDE68A" />
            <path d="M57 32 L69 10 L45 22 Z" fill="#FB923C" stroke="#3B1D0E" strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M57 28 L64 15.5 L49 23 Z" fill="#FDE68A" />
          </g>
          {/* Head & body */}
          <ellipse cx="40" cy="44" rx="22" ry="19.5" fill="#F97316" stroke="#3B1D0E" strokeWidth="2.3" />
          {/* Cream fox cheeks & muzzle */}
          <path d="M19 46 Q30 39 40 48 Q50 39 61 46 C59 57 50 63 40 63 C30 63 21 57 19 46 Z" fill="#FFF7ED" />
          {/* Rosy cheeks */}
          <ellipse cx="26" cy="48" rx="4" ry="2.2" fill="#FB7185" fillOpacity={happy ? "0.65" : "0.4"} />
          <ellipse cx="54" cy="48" rx="4" ry="2.2" fill="#FB7185" fillOpacity={happy ? "0.65" : "0.4"} />
          {/* Eyes */}
          {renderEyes(31.5, 48.5, 42, 3.3, "#2A150B")}
          {/* Nose & cute smile */}
          <ellipse cx="40" cy="46.5" rx="3" ry="2.1" fill="#2A150B" />
          <path d="M36 50.5 Q40 53.5 44 50.5" stroke="#3B1D0E" strokeWidth="1.9" strokeLinecap="round" fill="none" />
          {/* Tiny paws */}
          <ellipse cx="32" cy="62" rx="4" ry="2.6" fill="#3B1D0E" />
          <ellipse cx="48" cy="62" rx="4" ry="2.6" fill="#3B1D0E" />
        </svg>
      );

    case "owl":
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 80 80" fill="none" className="drop-shadow-md overflow-visible">
          {/* Flapping owl wings */}
          <ellipse cx="17" cy="45" rx="7.5" ry="13" transform="rotate(20 17 45)" fill="#7C3AED" stroke="#241442" strokeWidth="2.2" className="cm-pet-wing-l" />
          <ellipse cx="63" cy="45" rx="7.5" ry="13" transform="rotate(-20 63 45)" fill="#7C3AED" stroke="#241442" strokeWidth="2.2" className="cm-pet-wing-r" />
          {/* Ear tufts */}
          <g className="cm-pet-ears">
            <path d="M23 26 L18 14 L32 21 Z" fill="#7C3AED" stroke="#241442" strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M57 26 L62 14 L48 21 Z" fill="#7C3AED" stroke="#241442" strokeWidth="2.2" strokeLinejoin="round" />
          </g>
          {/* Plump lavender/violet scholar owl body */}
          <ellipse cx="40" cy="43" rx="22" ry="22" fill="#8B5CF6" stroke="#241442" strokeWidth="2.3" />
          {/* Cream belly with feather scallops */}
          <ellipse cx="40" cy="52" rx="14" ry="11.5" fill="#F5F3FF" />
          <path d="M33 52 Q36 55 39 52 M41 52 Q44 55 47 52 M36 57 Q40 60 44 57" stroke="#C4B5FD" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          {/* Big bright facial discs */}
          <circle cx="31.5" cy="37" r="9" fill="#FFFFFF" stroke="#241442" strokeWidth="1.9" />
          <circle cx="48.5" cy="37" r="9" fill="#FFFFFF" stroke="#241442" strokeWidth="1.9" />
          {/* Tiny scholarly glasses bridge */}
          <line x1="39.5" y1="37" x2="40.5" y2="37" stroke="#F59E0B" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="31.5" cy="37" r="9" stroke="#F59E0B" strokeWidth="1.6" fill="none" />
          <circle cx="48.5" cy="37" r="9" stroke="#F59E0B" strokeWidth="1.6" fill="none" />
          {/* Eyes */}
          {renderEyes(31.5, 48.5, 37, 3.6, "#1E1233")}
          {/* Rosy cheeks */}
          <ellipse cx="23.5" cy="44" rx="3.4" ry="2" fill="#FB7185" fillOpacity={happy ? "0.7" : "0.45"} />
          <ellipse cx="56.5" cy="44" rx="3.4" ry="2" fill="#FB7185" fillOpacity={happy ? "0.7" : "0.45"} />
          {/* Golden beak */}
          <polygon points="37,41.5 43,41.5 40,46.5" fill="#F59E0B" stroke="#241442" strokeWidth="1.6" strokeLinejoin="round" />
          {/* Little talons */}
          <path d="M32 64 L30 68 M34 64 L34 68 M36 64 L38 68" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M44 64 L42 68 M46 64 L46 68 M48 64 L50 68" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
  }
}
