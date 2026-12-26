"use client";

import type { CursorDesignId } from "@/lib/collab-presence";

/**
 * Returns the raw SVG markup for a given cursor design + hex color,
 * used both for live collaborator overlays and the user's own native CSS cursor.
 */
export function buildCursorSvgMarkup(
  design: CursorDesignId,
  color: string,
  size = 24
): string {
  const safeColor = /^#[0-9a-fA-F]{3,8}$/.test(color) ? color : "#1A8BFF";
  let inner = "";
  switch (design) {
    case "dart":
      inner = `<path d="M3 2.5L21 9.8L12.8 12.8L9.8 21L3 2.5Z" fill="${safeColor}" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"/>`;
      break;
    case "notched":
      inner = `<path d="M4 3L19.5 11.2L13.4 13.4L16.5 18.8L13.7 20.3L10.6 15L5.2 18.4L4 3Z" fill="${safeColor}" stroke="#FFFFFF" stroke-width="1.7" stroke-linejoin="round"/>`;
      break;
    case "nib":
      inner = `<path d="M3.5 3.5C9.5 4.2 15.8 7.5 20.5 12.2L14 14L12.2 20.5C7.5 15.8 4.2 9.5 3.5 3.5Z" fill="${safeColor}" stroke="#FFFFFF" stroke-width="1.7" stroke-linejoin="round"/><circle cx="9.8" cy="9.8" r="1.7" fill="#FFFFFF"/>`;
      break;
    case "diamond":
      inner = `<path d="M3.5 3.5L15.5 6.8L19.5 19.5L6.8 15.5L3.5 3.5Z" fill="${safeColor}" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"/>`;
      break;
    case "plane":
      inner = `<path d="M3 3L21 9.5L13.5 13L18 17.5L11.5 15.5L9.5 21L3 3Z" fill="${safeColor}" stroke="#FFFFFF" stroke-width="1.6" stroke-linejoin="round"/>`;
      break;
    case "compass":
      inner = `<path d="M3 3L17.5 8.5L12.5 12.5L8.5 17.5L3 3Z" fill="${safeColor}" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"/><path d="M12.5 12.5L20 20" stroke="${safeColor}" stroke-width="2.4" stroke-linecap="round"/>`;
      break;
    case "chevron":
      inner = `<path d="M4 4L20 10.5L13.2 13.2L10.5 20L4 4Z" fill="${safeColor}" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"/><path d="M4 4L13.2 13.2" stroke="#FFFFFF" stroke-width="1.2" stroke-opacity="0.8"/>`;
      break;
    case "classic":
    default:
      inner = `<path d="M4.5 2.5L4.5 19.5L9.2 15.2L12.5 21.5L15.4 20L12.1 13.8L18.5 13.5L4.5 2.5Z" fill="${safeColor}" stroke="#FFFFFF" stroke-width="1.7" stroke-linejoin="round"/>`;
      break;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none">${inner}</svg>`;
}

export function buildCursorCssValue(
  design: CursorDesignId,
  color: string,
  size = 24
): string {
  const svg = buildCursorSvgMarkup(design, color, size);
  const encoded = encodeURIComponent(svg);
  return `url("data:image/svg+xml,${encoded}") 3 3, auto`;
}

/**
 * 8 distinct, unmistakable SVG cursor shapes so every collaborator in a
 * shared Remote Chat session has a unique cursor silhouette + color.
 */
export function CursorShapeSvg({
  design,
  color,
  size = 20,
}: {
  design: CursorDesignId;
  color: string;
  size?: number;
}) {
  switch (design) {
    case "dart":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="drop-shadow-md">
          <path
            d="M3 2.5L21 9.8L12.8 12.8L9.8 21L3 2.5Z"
            fill={color}
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "notched":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="drop-shadow-md">
          <path
            d="M4 3L19.5 11.2L13.4 13.4L16.5 18.8L13.7 20.3L10.6 15L5.2 18.4L4 3Z"
            fill={color}
            stroke="#FFFFFF"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "nib":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="drop-shadow-md">
          <path
            d="M3.5 3.5C9.5 4.2 15.8 7.5 20.5 12.2L14 14L12.2 20.5C7.5 15.8 4.2 9.5 3.5 3.5Z"
            fill={color}
            stroke="#FFFFFF"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <circle cx="9.8" cy="9.8" r="1.7" fill="#FFFFFF" />
        </svg>
      );
    case "diamond":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="drop-shadow-md">
          <path
            d="M3.5 3.5L15.5 6.8L19.5 19.5L6.8 15.5L3.5 3.5Z"
            fill={color}
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "plane":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="drop-shadow-md">
          <path
            d="M3 3L21 9.5L13.5 13L18 17.5L11.5 15.5L9.5 21L3 3Z"
            fill={color}
            stroke="#FFFFFF"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "compass":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="drop-shadow-md">
          <path
            d="M3 3L17.5 8.5L12.5 12.5L8.5 17.5L3 3Z"
            fill={color}
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M12.5 12.5L20 20"
            stroke={color}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      );
    case "chevron":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="drop-shadow-md">
          <path
            d="M4 4L20 10.5L13.2 13.2L10.5 20L4 4Z"
            fill={color}
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M4 4L13.2 13.2" stroke="#FFFFFF" strokeWidth="1.2" strokeOpacity="0.8" />
        </svg>
      );
    case "classic":
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className="drop-shadow-md">
          <path
            d="M4.5 2.5L4.5 19.5L9.2 15.2L12.5 21.5L15.4 20L12.1 13.8L18.5 13.5L4.5 2.5Z"
            fill={color}
            stroke="#FFFFFF"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}
