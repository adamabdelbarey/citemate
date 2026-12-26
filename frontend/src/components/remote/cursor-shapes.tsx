"use client";

import type { CursorDesignId } from "@/lib/collab-presence";

export type CursorVisualState =
  | "default"
  | "pointer"
  | "text"
  | "grab"
  | "grabbing"
  | "not-allowed"
  | "col-resize"
  | "wait";

function baseCursorInnerMarkup(design: CursorDesignId, color: string): string {
  switch (design) {
    case "dart":
      return `<path d="M3 2.5L21 9.8L12.8 12.8L9.8 21L3 2.5Z" fill="${color}" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"/>`;
    case "notched":
      return `<path d="M4 3L19.5 11.2L13.4 13.4L16.5 18.8L13.7 20.3L10.6 15L5.2 18.4L4 3Z" fill="${color}" stroke="#FFFFFF" stroke-width="1.7" stroke-linejoin="round"/>`;
    case "nib":
      return `<path d="M3.5 3.5C9.5 4.2 15.8 7.5 20.5 12.2L14 14L12.2 20.5C7.5 15.8 4.2 9.5 3.5 3.5Z" fill="${color}" stroke="#FFFFFF" stroke-width="1.7" stroke-linejoin="round"/><circle cx="9.8" cy="9.8" r="1.7" fill="#FFFFFF"/>`;
    case "diamond":
      return `<path d="M3.5 3.5L15.5 6.8L19.5 19.5L6.8 15.5L3.5 3.5Z" fill="${color}" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"/>`;
    case "plane":
      return `<path d="M3 3L21 9.5L13.5 13L18 17.5L11.5 15.5L9.5 21L3 3Z" fill="${color}" stroke="#FFFFFF" stroke-width="1.6" stroke-linejoin="round"/>`;
    case "compass":
      return `<path d="M3 3L17.5 8.5L12.5 12.5L8.5 17.5L3 3Z" fill="${color}" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"/><path d="M12.5 12.5L20 20" stroke="${color}" stroke-width="2.4" stroke-linecap="round"/>`;
    case "chevron":
      return `<path d="M4 4L20 10.5L13.2 13.2L10.5 20L4 4Z" fill="${color}" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"/><path d="M4 4L13.2 13.2" stroke="#FFFFFF" stroke-width="1.2" stroke-opacity="0.8"/>`;
    case "classic":
    default:
      return `<path d="M4.5 2.5L4.5 19.5L9.2 15.2L12.5 21.5L15.4 20L12.1 13.8L18.5 13.5L4.5 2.5Z" fill="${color}" stroke="#FFFFFF" stroke-width="1.7" stroke-linejoin="round"/>`;
  }
}

/**
 * Builds crisp state-aware SVG markup for any of the 8 cursor shapes + custom color + size.
 * - `default`: the chosen silhouette
 * - `pointer`: classic pointing-hand cursor with extended index finger in the chosen cursor color
 * - `text`: custom theme-colored I-beam with white halo
 * - `grab`: custom open-hand grab icon in the chosen cursor color
 * - `grabbing`: custom closed-fist gripping icon in the chosen cursor color
 * - `not-allowed`: chosen silhouette + red prohibition badge
 * - `col-resize`: custom double-headed horizontal resize arrow in the chosen cursor color
 * - `wait`: chosen silhouette + crisp progress ring badge
 */
export function buildCursorSvgMarkup(
  design: CursorDesignId,
  color: string,
  size = 24,
  state: CursorVisualState = "default"
): string {
  const safeColor = /^#[0-9a-fA-F]{3,8}$/.test(color) ? color : "#1A8BFF";
  const base = baseCursorInnerMarkup(design, safeColor);

  let content = base;
  let viewBox = "0 0 24 24";

  switch (state) {
    case "pointer":
      content = `
        <path d="M8.5 2.5C9.5 2.5 10.3 3.3 10.3 4.3V10.2C10.9 9.7 12.1 9.8 12.6 10.5C13.3 10 14.5 10.2 15 11C15.8 10.6 17 11.1 17 12.2V15.4C17 18.8 14.6 21.5 11.1 21.5C8.3 21.5 6.4 19.9 5.3 17.5L3.4 13.7C2.9 12.7 3.7 11.6 4.8 11.9C5.5 12.1 6.2 12.7 6.7 13.3V4.3C6.7 3.3 7.5 2.5 8.5 2.5Z" fill="${safeColor}" stroke="#FFFFFF" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M10.3 10.5V13.1M12.6 10.8V13.3M14.9 11.3V13.6" stroke="#FFFFFF" stroke-width="1.15" stroke-opacity="0.78" stroke-linecap="round"/>
      `;
      break;

    case "text":
      content = `
        <path d="M8.5 4H15.5M12 4V20M8.5 20H15.5" stroke="#FFFFFF" stroke-width="4.4" stroke-linecap="round"/>
        <path d="M8.5 4H15.5M12 4V20M8.5 20H15.5" stroke="${safeColor}" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="12" cy="12" r="1.4" fill="#FFFFFF"/>
      `;
      break;

    case "grab":
      content = `
        <path d="M8.5 11.5V6.5C8.5 5.6 9.9 5.6 9.9 6.5V10.5M10 10.5V5.2C10 4.3 11.5 4.3 11.5 5.2V10.5M11.6 10.5V5.6C11.6 4.7 13.1 4.7 13.1 5.6V10.5M13.2 10.8V7.2C13.2 6.3 14.7 6.3 14.7 7.2V13.8C14.7 17.2 12.6 19.5 9.8 19.5C7.4 19.5 5.7 17.8 5.2 15.2L4.4 12.2C4.1 11.1 5.5 10.4 6.3 11.2L8.5 13.2" fill="${safeColor}" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
      `;
      break;

    case "grabbing":
      content = `
        <path d="M6.5 10.5C6.5 9.4 7.7 9 8.5 9.6C8.8 8.7 10.1 8.5 10.8 9.2C11.3 8.5 12.7 8.6 13.2 9.4C13.9 9 15.1 9.5 15.1 10.7V14.2C15.1 17.3 13 19.5 10.2 19.5C7.6 19.5 5.8 17.7 5.6 14.9L5.4 12.2C5.4 11.2 6 10.6 6.5 10.5Z" fill="${safeColor}" stroke="#FFFFFF" stroke-width="1.7" stroke-linejoin="round"/>
      `;
      break;

    case "not-allowed":
      viewBox = "0 0 28 28";
      content = `
        <g transform="scale(0.88)">${base}</g>
        <circle cx="20.5" cy="20.5" r="5.6" fill="#EF4444" stroke="#FFFFFF" stroke-width="1.7"/>
        <line x1="17.2" y1="17.2" x2="23.8" y2="23.8" stroke="#FFFFFF" stroke-width="1.9" stroke-linecap="round"/>
      `;
      break;

    case "col-resize":
      content = `
        <path d="M12 4V20" stroke="#FFFFFF" stroke-width="3.6" stroke-linecap="round"/>
        <path d="M12 4V20" stroke="${safeColor}" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M2.5 12L7.5 8V16L2.5 12ZM21.5 12L16.5 8V16L21.5 12Z" fill="${safeColor}" stroke="#FFFFFF" stroke-width="1.5" stroke-linejoin="round"/>
      `;
      break;

    case "wait":
      viewBox = "0 0 28 28";
      content = `
        <g transform="scale(0.88)">${base}</g>
        <circle cx="20.5" cy="20.5" r="5.4" fill="#FFFFFF" stroke="${safeColor}" stroke-width="1.8"/>
        <path d="M20.5 17.3V20.5L22.8 21.8" stroke="${safeColor}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
      `;
      break;

    case "default":
    default:
      content = base;
      break;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${viewBox}" fill="none">${content}</svg>`;
}

export function buildCursorCssValue(
  design: CursorDesignId,
  color: string,
  size = 24,
  state: CursorVisualState = "default"
): string {
  const clamped = Math.max(16, Math.min(44, Math.round(size)));
  const svg = buildCursorSvgMarkup(design, color, clamped, state);
  const encoded = encodeURIComponent(svg);

  const isCentered =
    state === "text" ||
    state === "grab" ||
    state === "grabbing" ||
    state === "col-resize";

  const hotX =
    state === "pointer"
      ? Math.round(clamped * 0.35)
      : isCentered
        ? Math.round(clamped / 2)
        : Math.max(2, Math.round(clamped * 0.14));
  const hotY =
    state === "pointer"
      ? Math.max(2, Math.round(clamped * 0.11))
      : isCentered
        ? Math.round(clamped / 2)
        : Math.max(2, Math.round(clamped * 0.14));

  const fallback =
    state === "pointer"
      ? "pointer"
      : state === "text"
        ? "text"
        : state === "grab"
          ? "grab"
          : state === "grabbing"
            ? "grabbing"
            : state === "not-allowed"
              ? "not-allowed"
              : state === "col-resize"
                ? "col-resize"
                : state === "wait"
                  ? "wait"
                  : "auto";

  return `url("data:image/svg+xml,${encoded}") ${hotX} ${hotY}, ${fallback}`;
}

/**
 * 8 distinct, unmistakable SVG cursor shapes so every collaborator in a
 * shared Remote Chat session has a unique cursor silhouette + color.
 */
export function CursorShapeSvg({
  design,
  color,
  size = 20,
  state = "default",
}: {
  design: CursorDesignId;
  color: string;
  size?: number;
  state?: CursorVisualState;
}) {
  const svg = buildCursorSvgMarkup(design, color, size, state);
  return (
    <span
      className="inline-flex items-center justify-center drop-shadow-md shrink-0"
      style={{ width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
