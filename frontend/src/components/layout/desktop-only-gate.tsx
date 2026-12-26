"use client";

const MOBILE_UA_RE =
  /android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini|mobile|tablet|silk|kindle/i;

export function isMobileOrTabletDevice(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const uaData = (navigator as any).userAgentData;
  if (uaData?.mobile === true) return true;
  if (MOBILE_UA_RE.test(ua)) return true;
  if (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) return true;
  if (typeof window.matchMedia === "function" && navigator.maxTouchPoints > 0) {
    const hasCoarse = window.matchMedia("(any-pointer: coarse)").matches;
    const hasFine = window.matchMedia("(any-pointer: fine)").matches;
    const hasHover = window.matchMedia("(any-hover: hover)").matches;
    if (hasCoarse && !hasFine && !hasHover) return true;
  }
  return false;
}

/**
 * Pass-through wrapper: CiteMate is now fully responsive across mobile, tablet,
 * and desktop browsers. Kept as a non-blocking pass-through for compatibility.
 */
export function DesktopOnlyGate({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
