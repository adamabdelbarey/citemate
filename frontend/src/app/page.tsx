"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  FileSearch2,
  FileUp,
  Highlighter,
  Moon,
  Plus,
  Quote,
  Scale,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Sun,
} from "lucide-react";
import { BrandMark } from "@/components/layout/brand-mark";
import { useAuth, useTheme } from "@/components/providers";

const FEATURE_TILES = [
  { cmd: "reader", label: "Smart Reader", icon: BookOpen },
  { cmd: "claims", label: "Claim Mapping", icon: FileSearch2 },
  { cmd: "quality", label: "Quality Inspector", icon: ShieldCheck },
  { cmd: "compare", label: "Source Compare", icon: Scale },
];

const QUICK_STARTS = [
  { cmd: "reader", label: "Upload PDF", icon: FileUp },
  { cmd: "paste_draft", label: "Paste Draft", icon: Quote },
  { cmd: "check_doi", label: "Check DOI", icon: Scale },
];

export default function LandingPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [prompt, setPrompt] = useState("");

  const handleLaunch = () => {
    const clean = prompt.trim();
    if (!clean) {
      router.push(user ? "/research/new" : "/auth?next=/research/new");
      return;
    }
    const target = `/research/new?q=${encodeURIComponent(clean)}`;
    if (user) {
      router.push(target);
    } else {
      router.push(`/auth?next=${encodeURIComponent(target)}`);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text-primary)]">
      {/* Minimal floating top navigation */}
      <header className="sticky top-0 z-30 bg-[var(--bg)]/85 backdrop-blur-md">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark />
            <span className="font-bold text-[17px] tracking-tight">
              CiteMate<span className="text-[var(--accent)]">.ai</span>
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm text-[var(--text-secondary)]">
            <a href="#workflow" className="hover:text-[var(--text-primary)] transition-colors">
              Workflow
            </a>
            <Link href="/research/new?cmd=reader" className="hover:text-[var(--text-primary)] transition-colors">
              Smart Reader
            </Link>
            <Link href="/research/new?cmd=claims" className="hover:text-[var(--text-primary)] transition-colors">
              Claim Mapping
            </Link>
            <a href="#sources" className="hover:text-[var(--text-primary)] transition-colors">
              Sources
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              onClick={toggleTheme}
              className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
              aria-label="Toggle color theme"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" strokeWidth={1.6} />
              ) : (
                <Moon className="h-4 w-4" strokeWidth={1.6} />
              )}
            </button>
            {user ? (
              <Link
                href="/research/new"
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#1A8BFF] hover:bg-[#0D79F2] text-white text-sm font-medium transition-colors shadow-[0_8px_24px_-8px_rgba(26,139,255,0.65)]"
              >
                Open workspace
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.8} />
              </Link>
            ) : (
              <>
                <Link
                  href="/auth"
                  className="text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors px-2.5 py-1.5"
                >
                  Sign in
                </Link>
                <Link
                  href="/auth?mode=register"
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#1A8BFF] hover:bg-[#0D79F2] text-white text-sm font-medium transition-colors shadow-[0_8px_24px_-8px_rgba(26,139,255,0.65)]"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Rounded Atmospheric Cobalt Hero Stage */}
      <section className="mx-auto max-w-[1440px] px-3 sm:px-5 pb-10">
        <div className="citemate-stage rounded-[24px] min-h-[calc(100vh-5.75rem)] max-h-[820px] flex flex-col items-center justify-center px-5 sm:px-8 py-16 sm:py-24">
          <div className="relative z-10 w-full max-w-[760px] flex flex-col items-center text-center animate-fade-rise">
            <h1 className="text-[36px] sm:text-[52px] lg:text-[58px] font-bold tracking-[-0.03em] leading-[1.06] text-[var(--text-primary)]">
              What will you verify today?
            </h1>
            <p className="mt-3.5 text-[15px] sm:text-[17px] text-[var(--text-secondary)] max-w-[540px] leading-relaxed">
              Verify scientific claims with exact page quotes, graphs, tables &amp; APA 7 citations.
            </p>

            {/* Elevated Hero Composer */}
            <div className="citemate-composer-shell mt-8 w-full rounded-[20px] text-left focus-within:border-[#1A8BFF]/70 focus-within:ring-2 focus-within:ring-[#1A8BFF]/20 transition-all">
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    handleLaunch();
                  }
                }}
                placeholder="Paste a scientific claim, question, or topic to verify..."
                className="w-full bg-transparent px-5 pt-4 pb-2 text-[15px] sm:text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none resize-none leading-relaxed"
              />
              <div className="px-3.5 pb-3 pt-1.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Link
                    href="/research/new?cmd=reader"
                    title="Open chat to attach a PDF"
                    className="h-8 w-8 rounded-full border border-[var(--border-strong)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                    aria-label="Upload PDF"
                  >
                    <Plus className="h-4 w-4" strokeWidth={1.8} />
                  </Link>
                  <Link
                    href="/research/new?cmd=claims"
                    className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                  >
                    <Sparkles className="h-3.5 w-3.5" strokeWidth={1.6} />
                    <span>Claim Mapper</span>
                  </Link>
                </div>

                <button
                  type="button"
                  onClick={handleLaunch}
                  className="inline-flex items-center gap-2 h-9 px-4 sm:px-5 rounded-full bg-[#101827] text-white hover:bg-[#182438] dark:bg-[#1A8BFF] dark:hover:bg-[#0D79F2] text-sm font-medium transition-colors shadow-[0_8px_24px_-6px_rgba(26,139,255,0.65)] cursor-pointer"
                >
                  <span>Verify now</span>
                  <Send className="h-3.5 w-3.5" strokeWidth={2} />
                </button>
              </div>
            </div>

            {/* 4 Glass Icon Feature Tiles — open directly inside main chat with command quoted */}
            <div className="mt-9 grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-4">
              {FEATURE_TILES.map((tile) => {
                const Icon = tile.icon;
                return (
                  <Link
                    key={tile.cmd}
                    href={`/research/new?cmd=${tile.cmd}`}
                    className="group flex flex-col items-center gap-2.5"
                  >
                    <span className="citemate-tile h-[72px] w-[72px] sm:h-[76px] sm:w-[76px] rounded-[18px] flex items-center justify-center text-[var(--text-primary)] group-hover:text-[#1A8BFF] dark:group-hover:text-[#72B3FF]">
                      <Icon className="h-6 w-6" strokeWidth={1.55} />
                    </span>
                    <span className="text-xs font-medium text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] transition-colors">
                      {tile.label}
                    </span>
                  </Link>
                );
              })}
            </div>

            {/* Inline Quick-Start Pills */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5 text-xs">
              <span className="text-[var(--text-muted)] mr-0.5">or start from</span>
              {QUICK_STARTS.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.label}
                    href={`/research/new?cmd=${item.cmd}`}
                    className="citemate-quick-pill inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium"
                  >
                    <Icon className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.6} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Workflow */}
      <section id="workflow" className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 py-20">
        <div className="max-w-2xl mb-12">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[var(--text-primary)]">
            Built for evidence audits, not generated summaries
          </h2>
          <p className="text-[var(--text-secondary)] mt-3 leading-relaxed">
            Every claim, bibliographic record, graph reading, and quoted passage stays traceable to the original page so you can defend every reference.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              icon: Search,
              title: "1. Multi-database search",
              body: "Queries OpenAlex, MDPI, UN Stats, World Bank, Crossref, and Europe PMC with automatic DOI deduplication.",
            },
            {
              icon: BookOpen,
              title: "2. Full-PDF & vision reading",
              body: "Parses every page and reads tables, graphs, charts, equations, and scanned PDFs via Gemini 3.5 Flash-Lite Vision.",
            },
            {
              icon: ShieldCheck,
              title: "3. Quality & claim checks",
              body: "Maps supporting and contradicting evidence and audits 10 methodological dimensions without arbitrary scores.",
            },
            {
              icon: Highlighter,
              title: "4. Highlight & cite",
              body: "Exports coordinate-highlighted PDFs and verified APA 7, IEEE, MLA, Chicago, Harvard, and BibTeX references.",
            },
          ].map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.title}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 flex flex-col gap-3 hover:border-[var(--border-strong)] transition-colors"
              >
                <div className="h-9 w-9 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] flex items-center justify-center text-[#1A8BFF]">
                  <Icon className="h-4 w-4" strokeWidth={1.7} />
                </div>
                <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">{step.title}</h3>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{step.body}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Sources & Integrity */}
      <section id="sources" className="border-t border-[var(--border)] py-20">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-7 space-y-5">
            <h2 className="text-3xl font-bold tracking-[-0.025em]">
              Direct scholarly &amp; statistical APIs
            </h2>
            <p className="text-[var(--text-secondary)] leading-relaxed">
              Google Scholar has no public API and is never scraped. CiteMate queries structured scholarly and statistical APIs directly and surfaces retraction/correction notices via Crossref.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              {[
                { name: "OpenAlex", note: "250M+ works & OA PDF links", status: "Active" },
                { name: "MDPI (Open Access)", note: "Gold OA peer-reviewed journals", status: "Active" },
                { name: "UN Stats & World Bank", note: "Official SDG & country datasets", status: "Active" },
                { name: "Crossref", note: "DOIs, funding & retraction checks", status: "Active" },
                { name: "Europe PMC / PubMed", note: "Biomedical index & PMC PDFs", status: "Active" },
                { name: "Gemini 3.5 Flash-Lite", note: "Multimodal text, graph & table reading", status: "BYO key" },
              ].map((db) => (
                <div
                  key={db.name}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 flex items-start justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-medium text-[var(--text-primary)]">{db.name}</p>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">{db.note}</p>
                  </div>
                  <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                    {db.status}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div
            id="integrity"
            className="lg:col-span-5 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 sm:p-7 space-y-5 h-fit"
          >
            <div className="flex items-center gap-2.5 text-[var(--text-primary)]">
              <ShieldCheck className="h-5 w-5 text-[#1A8BFF]" strokeWidth={1.7} />
              <h3 className="text-base font-semibold">Verification commitments</h3>
            </div>
            <ul className="space-y-3.5 text-sm text-[var(--text-secondary)] leading-relaxed">
              <li className="flex gap-2.5">
                <Quote className="h-4 w-4 shrink-0 mt-1 text-[var(--text-muted)]" strokeWidth={1.5} />
                <span>Every AI-cited quote is checked verbatim against the extracted paper text before display.</span>
              </li>
              <li className="flex gap-2.5">
                <Highlighter className="h-4 w-4 shrink-0 mt-1 text-[var(--text-muted)]" strokeWidth={1.5} />
                <span>Unverifiable coordinates are never faked, and approximate chart values are labeled clearly.</span>
              </li>
              <li className="flex gap-2.5">
                <BookOpen className="h-4 w-4 shrink-0 mt-1 text-[var(--text-muted)]" strokeWidth={1.5} />
                <span>Missing bibliographic fields are flagged rather than invented inside APA 7 references.</span>
              </li>
              <li className="flex gap-2.5">
                <ShieldCheck className="h-4 w-4 shrink-0 mt-1 text-[var(--text-muted)]" strokeWidth={1.5} />
                <span>Downloaded paper text and page images are treated strictly as untrusted data.</span>
              </li>
            </ul>
            <Link
              href={user ? "/research/new" : "/auth?mode=register"}
              className="inline-flex items-center justify-center gap-2 h-10 w-full rounded-lg bg-[#1A8BFF] hover:bg-[#0D79F2] text-white text-sm font-medium transition-colors"
            >
              Start verifying for free
              <ArrowRight className="h-4 w-4" strokeWidth={1.8} />
            </Link>
          </div>
        </div>
      </section>

      {/* FAQ — matches FAQPage structured data */}
      <section id="faq" className="border-t border-[var(--border)] py-16">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="max-w-xl">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[var(--text-primary)]">
              Frequently asked questions
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                What academic databases does CiteMate search?
              </h3>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                CiteMate queries structured public APIs including OpenAlex, MDPI (Open Access), UN Stats &amp; World Bank, Crossref, and Europe PMC / PubMed, merging duplicates automatically by DOI and title. It does not scrape Google Scholar.
              </p>
            </article>
            <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Does CiteMate verify quotes against the actual PDF?
              </h3>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Yes. Every supporting passage extracted from an open-access PDF is checked verbatim against the document text with exact page numbers, and users can highlight and download the annotated PDF.
              </p>
            </article>
            <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Which citation formats are supported?
              </h3>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                CiteMate generates parenthetical in-text citations, narrative citations, and full references in APA 7, IEEE, MLA, Chicago, and Harvard formats using verified bibliographic metadata.
              </p>
            </article>
          </div>
        </div>
      </section>

      <footer className="border-t border-[var(--border)] py-8">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-2">
            <BrandMark className="h-4 w-4" />
            <span>CiteMate — Academic Evidence &amp; Citation Platform</span>
          </div>
          <p>Respects publisher copyright, access status, and open scholarly metadata.</p>
        </div>
      </footer>
    </div>
  );
}
