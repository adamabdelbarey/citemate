export const SITE_NAME = "CiteMate";
export const SITE_TAGLINE = "Academic Evidence Verification & Citation Platform";
export const SITE_DESCRIPTION =
  "Verify scientific claims against real peer-reviewed literature from OpenAlex, MDPI, UN Stats, World Bank, Crossref, and Europe PMC. Read full PDFs, extract exact page quotes, highlight evidence, inspect research quality, and export accurate APA 7, IEEE, MLA, Chicago, and Harvard citations.";

export function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (prod) return `https://${prod.replace(/\/+$/, "")}`;
  const preview = process.env.VERCEL_URL?.trim();
  if (preview) return `https://${preview.replace(/\/+$/, "")}`;
  return "https://citemate-adam.vercel.app";
}

export const SITE_KEYWORDS = [
  "CiteMate",
  "academic evidence verification",
  "scientific claim verification",
  "APA 7 citation generator",
  "AI research assistant",
  "PDF highlighter for research",
  "peer-reviewed literature search",
  "OpenAlex search",
  "MDPI open access",
  "UN Stats research tool",
  "World Bank statistics citations",
  "claim to evidence mapping",
  "research quality inspector",
  "source credibility comparison",
  "verified academic quotes",
  "IEEE MLA Chicago Harvard references",
];
