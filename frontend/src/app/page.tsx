"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUp,
  BarChart3,
  BookOpen,
  Brain,
  Bug,
  Check,
  Copy,
  FileText,
  FolderKanban,
  Globe,
  Heart,
  Highlighter,
  Moon,
  Quote,
  Scale,
  Share2,
  Sparkles,
  Sun,
} from "lucide-react";
import { AmbientParticles } from "@/components/chat/ambient-particles";
import { BrandMark } from "@/components/layout/brand-mark";
import { BugReportModal } from "@/components/layout/bug-report-modal";
import { useAuth, useTheme } from "@/components/providers";

const EXAMPLE_PROMPTS = [
  "Does intermittent fasting improve insulin sensitivity?",
  "Compare solar vs wind battery storage costs since 2022",
  "Find studies on microplastics in human drinking water",
];

const SOURCES_LIST = [
  "OpenAlex",
  "arXiv",
  "Semantic Scholar",
  "PubMed / Europe PMC",
  "MDPI",
  "Crossref",
  "UN Stats",
  "World Bank",
  "Deep Web",
];

export default function LandingPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [prompt, setPrompt] = useState("");
  const [deepResearch, setDeepResearch] = useState(false);
  const [bugReportOpen, setBugReportOpen] = useState(false);

  const launchQuery = (rawPrompt?: string, forceDeep?: boolean) => {
    const clean = (rawPrompt ?? prompt).trim();
    const useDeep = forceDeep ?? deepResearch;
    const params = new URLSearchParams();
    if (clean) params.set("q", clean);
    if (useDeep) params.set("deep", "1");
    const qs = params.toString();
    const target = qs ? `/research/new?${qs}` : "/research/new";
    router.push(user ? target : `/auth?next=${encodeURIComponent(target)}`);
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text-primary)] selection:bg-[#1A8BFF]/25">
      {/* Floating Glass Pill Navbar */}
      <header className="sticky top-0 z-40 px-3 sm:px-6 pt-3 pb-2 pointer-events-none">
        <div className="pointer-events-auto mx-auto max-w-[1160px] h-14 px-4 sm:px-5 rounded-full border border-[var(--border-strong)] bg-[var(--surface)]/85 backdrop-blur-xl shadow-[0_12px_36px_-18px_rgba(0,0,0,0.28)] flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2 shrink-0">
            <BrandMark className="h-7 w-7" />
            <span className="font-bold text-[16px] tracking-tight text-[var(--text-primary)]">
              CiteMate
            </span>
            <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-semibold uppercase tracking-wide">
              Beta
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1 text-[13px] font-medium text-[var(--text-secondary)]">
            <a
              href="#features"
              className="px-3 py-1.5 rounded-full hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors"
            >
              Features
            </a>
            <a
              href="#reader"
              className="px-3 py-1.5 rounded-full hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors"
            >
              Smart Reader
            </a>
            <a
              href="#deep-research"
              className="px-3 py-1.5 rounded-full hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors"
            >
              Deep Research
            </a>
            <a
              href="#how-it-works"
              className="px-3 py-1.5 rounded-full hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors"
            >
              How it works
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="h-8 w-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
              aria-label="Toggle color theme"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" strokeWidth={1.7} />
              ) : (
                <Moon className="h-4 w-4" strokeWidth={1.7} />
              )}
            </button>

            {user ? (
              <Link
                href="/research/new"
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#1A8BFF] hover:bg-[#0D79F2] text-white text-xs sm:text-sm font-medium transition-colors shadow-[0_8px_22px_-6px_rgba(26,139,255,0.6)]"
              >
                Open app
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
              </Link>
            ) : (
              <>
                <Link
                  href="/auth"
                  className="hidden sm:inline-flex items-center h-9 px-3.5 rounded-full text-xs sm:text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors"
                >
                  Sign in
                </Link>
                <Link
                  href="/auth?mode=register"
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#1A8BFF] hover:bg-[#0D79F2] text-white text-xs sm:text-sm font-medium transition-colors shadow-[0_8px_22px_-6px_rgba(26,139,255,0.6)]"
                >
                  Start free
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Stage */}
      <section className="mx-auto max-w-[1320px] px-3 sm:px-6 pt-3 pb-10">
        <div className="citemate-stage relative rounded-[28px] overflow-hidden px-5 sm:px-10 py-16 sm:py-24 flex flex-col items-center text-center">
          <AmbientParticles
            active={false}
            className="absolute inset-0 w-full h-full z-0"
          />

          <div className="relative z-10 w-full max-w-[800px] flex flex-col items-center animate-fade-rise">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full border border-[var(--border-strong)] bg-[var(--surface)]/80 backdrop-blur-md text-xs font-medium text-[var(--text-secondary)] mb-6">
              <Sparkles className="h-3.5 w-3.5 text-[#1A8BFF]" />
              <span>AI research workspace with real PDFs, exact quotes &amp; Deep Research</span>
            </div>

            <h1 className="text-[38px] sm:text-[56px] lg:text-[64px] font-bold tracking-[-0.035em] leading-[1.04] text-[var(--text-primary)]">
              Research faster.
              <br />
              <span className="bg-gradient-to-r from-[#1A8BFF] via-[#4EA3FF] to-[#38BDF8] bg-clip-text text-transparent">
                Cite with real proof.
              </span>
            </h1>

            <p className="mt-5 text-[15px] sm:text-[18px] text-[var(--text-secondary)] max-w-[600px] leading-relaxed">
              Ask a question or paste a claim. CiteMate searches academic databases and the wider web, reads the actual PDFs, highlights exact quotes, and formats your citations automatically.
            </p>

            {/* Interactive Hero Search Box with Deep Research Toggle */}
            <div className="citemate-composer-shell mt-9 w-full rounded-[22px] text-left focus-within:border-[#1A8BFF]/70 focus-within:ring-2 focus-within:ring-[#1A8BFF]/20 transition-all">
              <textarea
                rows={2}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    launchQuery();
                  }
                }}
                placeholder="Ask a research question, brainstorm an idea, or paste a claim to verify..."
                className="w-full bg-transparent px-5 pt-4 pb-2 text-[15px] sm:text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none resize-none leading-relaxed"
              />
              <div className="px-4 pb-3.5 pt-1 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDeepResearch((v) => !v)}
                    aria-pressed={deepResearch}
                    className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-xs font-medium transition-all cursor-pointer ${
                      deepResearch
                        ? "border-[#1A8BFF] bg-[var(--accent-soft)] text-[#1A8BFF] shadow-[0_0_16px_-4px_rgba(26,139,255,0.55)]"
                        : "border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/10"
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5" strokeWidth={1.8} />
                    <span>Deep Research</span>
                  </button>
                  <Link
                    href="/research/new?cmd=reader"
                    className="hidden sm:inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-[var(--border)] text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>Open PDF Reader</span>
                  </Link>
                </div>

                <button
                  type="button"
                  onClick={() => launchQuery()}
                  className="inline-flex items-center gap-2 h-9 px-5 rounded-full bg-[#101827] text-white hover:bg-[#182438] dark:bg-[#1A8BFF] dark:hover:bg-[#0D79F2] text-sm font-medium transition-colors shadow-[0_8px_24px_-6px_rgba(26,139,255,0.55)] cursor-pointer"
                >
                  <span>Start researching</span>
                  <ArrowUp className="h-4 w-4 rotate-45" strokeWidth={2.2} />
                </button>
              </div>
            </div>

            {/* One-Click Example Prompts */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs">
              <span className="text-[var(--text-muted)]">Try:</span>
              {EXAMPLE_PROMPTS.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => launchQuery(ex)}
                  className="citemate-quick-pill px-3 py-1.5 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  {ex}
                </button>
              ))}
            </div>

            {/* Sources Strip */}
            <div className="mt-10 pt-6 border-t border-[var(--border)] w-full flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11.5px] font-mono text-[var(--text-muted)]">
              {SOURCES_LIST.map((src) => (
                <span key={src} className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#1A8BFF]/70" />
                  {src}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Bento Feature Showcase — Shows the REAL Tools Visually */}
      <section id="features" className="mx-auto max-w-[1220px] px-4 sm:px-6 py-16 sm:py-20 space-y-12">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)] text-xs font-medium">
            Built for real research workflows
          </span>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-[var(--text-primary)]">
            Everything you need in one clean workspace
          </h2>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
            No more jumping between 15 browser tabs, messy PDF viewers, and citation generators.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Card 1: Split-Screen Smart PDF Reader (7 cols) */}
          <div
            id="reader"
            className="lg:col-span-7 rounded-3xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 sm:p-7 flex flex-col justify-between gap-6 overflow-hidden"
          >
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1A8BFF]">
                <Highlighter className="h-4 w-4" />
                <span>Smart Split-Screen PDF Reader</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                Read, highlight, and chat with any PDF side-by-side
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Select text on any page to highlight in color, quote directly into chat, or ask the AI to explain a table or figure — then download your highlighted PDF in one click.
              </p>
            </div>

            {/* Live-Style Visual Mockup of the Split-Screen Reader */}
            <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg)] overflow-hidden shadow-lg">
              <div className="h-8 px-3 border-b border-[var(--border)] bg-[var(--surface)] flex items-center justify-between text-[10.5px] font-mono text-[var(--text-muted)]">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500/70" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500/70" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/70" />
                  <span className="ml-2 truncate">Climate_Energy_Storage_2024.pdf</span>
                </div>
                <span className="text-emerald-500">Page 4 / 18 · 100%</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12">
                {/* Left Mini Chat */}
                <div className="sm:col-span-5 p-3.5 border-b sm:border-b-0 sm:border-r border-[var(--border)] space-y-2.5 text-[11px]">
                  <div className="rounded-xl bg-[#101827] dark:bg-[#182438] text-white px-3 py-2 ml-4">
                    Highlight the battery cost drop statistic on page 4
                  </div>
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5 space-y-1.5 text-[var(--text-secondary)]">
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#1A8BFF]">
                      <BrandMark className="h-3.5 w-3.5" /> CiteMate
                    </div>
                    <p className="leading-snug">
                      Highlighted on <strong className="text-[var(--text-primary)]">Page 4</strong> in green and added to your annotations.
                    </p>
                  </div>
                </div>
                {/* Right Mini PDF Page with Floating Selection Bar */}
                <div className="sm:col-span-7 p-4 bg-white dark:bg-[#0f1523] relative space-y-2 text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-[#10141E] text-white px-2.5 py-1 text-[10px] shadow-md mb-1">
                    <Copy className="h-2.5 w-2.5" /> Copy
                    <span className="h-2.5 w-px bg-white/20" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#1A8BFF]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                    <span className="h-2.5 w-px bg-white/20" />
                    <span className="text-[#72B3FF] font-medium">Ask AI</span>
                  </div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100 text-xs">
                    3.2 Utility-Scale Storage Cost Trajectory
                  </p>
                  <p>
                    Across 42 utility deployments analyzed between 2019 and 2024,{" "}
                    <mark className="bg-emerald-400/35 text-inherit rounded px-0.5">
                      lithium-iron-phosphate (LFP) pack costs declined by 47% while cycle life increased by 1.8x
                    </mark>
                    , making 4-hour solar-plus-storage cost-competitive with gas peakers.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Deep Research Mode + Verified Paper Card (5 cols) */}
          <div
            id="deep-research"
            className="lg:col-span-5 rounded-3xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 sm:p-7 flex flex-col justify-between gap-6"
          >
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1A8BFF]">
                <Globe className="h-4 w-4" />
                <span>Deep Research Mode</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                Search the whole web &amp; top scholarly archives
              </h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Flip on Deep Research to go beyond standard databases — scanning arXiv, Semantic Scholar, PubMed, MDPI, OpenAlex, and open web PDFs for exact supporting quotes.
              </p>
            </div>

            {/* Visual Paper Card Preview */}
            <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg)] p-4 space-y-3 shadow-md">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10.5px] font-semibold">
                  <Check className="h-3 w-3" /> Direct Support
                </span>
                <div className="flex items-center gap-1.5 text-[10px] font-mono text-[var(--text-muted)]">
                  <span className="px-1.5 py-0.5 rounded bg-[var(--surface)]">arXiv</span>
                  <span className="px-1.5 py-0.5 rounded bg-[var(--surface)]">Deep Web</span>
                  <span className="h-6 w-6 rounded-full bg-rose-500/15 text-rose-500 inline-flex items-center justify-center">
                    <Heart className="h-3 w-3 fill-rose-500" />
                  </span>
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold text-[var(--text-primary)] leading-snug">
                  Intermittent Fasting &amp; Insulin Sensitivity: A 2024 Meta-Analysis
                </p>
                <p className="text-[10.5px] text-[var(--text-muted)] mt-0.5">
                  Patel et al. · Nature Metabolism · 2024
                </p>
              </div>
              <div className="rounded-r-lg border border-[var(--border)] border-l-[3px] border-l-emerald-500 bg-[var(--surface)] p-2.5 text-[11px] text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[var(--text-muted)] mb-1">
                  <Quote className="h-2.5 w-2.5" /> Page 6 · Verified verbatim quote
                </span>
                <p className="italic">
                  “Time-restricted feeding reduced fasting insulin by 18.4% across 19 randomized trials.”
                </p>
              </div>
              <div className="flex items-center justify-between text-[10.5px] font-mono text-[var(--text-muted)] pt-0.5">
                <span className="text-[var(--accent-ink)]">APA 7 · IEEE · MLA · Harvard</span>
                <span>(Patel et al., 2024)</span>
              </div>
            </div>
          </div>

          {/* Card 3: Context-Aware AI & Jump-to-Message Memory (4 cols) */}
          <div className="lg:col-span-4 rounded-3xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 flex flex-col justify-between gap-5">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1A8BFF]">
                <Brain className="h-4 w-4" />
                <span>Smart Memory &amp; Context</span>
              </div>
              <h3 className="text-lg font-bold text-[var(--text-primary)]">
                Understands you before searching
              </h3>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                Brainstorm freely without triggering random searches. CiteMate remembers your goals, reads your uploaded files, and lets you click any saved memory to jump straight to its message.
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5 space-y-2 text-[11px]">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-[var(--accent-ink)]">
                <span>Saved from this chat (2)</span>
                <span className="text-[var(--text-muted)] normal-case">Click to jump</span>
              </div>
              <div className="rounded-lg border border-[#1A8BFF]/35 bg-[var(--accent-soft)]/60 p-2 text-[var(--text-primary)]">
                Focus on 2021–2025 clinical trials in adults
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2 text-[var(--text-secondary)]">
                Citation style preference: APA 7th edition
              </div>
            </div>
          </div>

          {/* Card 4: Charts & Source Comparison (4 cols) */}
          <div className="lg:col-span-4 rounded-3xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 flex flex-col justify-between gap-5">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1A8BFF]">
                <BarChart3 className="h-4 w-4" />
                <span>Charts &amp; Comparisons</span>
              </div>
              <h3 className="text-lg font-bold text-[var(--text-primary)]">
                Compare papers &amp; plot real numbers
              </h3>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                Generate side-by-side comparison tables, audit study methodology, and build exportable charts directly from verified numbers inside your papers.
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4 space-y-2">
              <div className="flex items-center justify-between text-[10.5px] font-mono text-[var(--text-muted)]">
                <span>Storage Cost ($/kWh)</span>
                <Scale className="h-3.5 w-3.5 text-[#1A8BFF]" />
              </div>
              <div className="h-24 flex items-end gap-2.5 pt-2">
                {[
                  { yr: "2020", h: "88%" },
                  { yr: "2021", h: "74%" },
                  { yr: "2022", h: "62%" },
                  { yr: "2023", h: "51%" },
                  { yr: "2024", h: "42%" },
                ].map((bar) => (
                  <div key={bar.yr} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                    <div
                      style={{ height: bar.h }}
                      className="w-full rounded-t-md bg-gradient-to-t from-[#1A8BFF] to-[#60A5FA]"
                    />
                    <span className="text-[9.5px] font-mono text-[var(--text-muted)]">{bar.yr}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Card 5: Projects, Favourites & Remote Chat (4 cols) */}
          <div className="lg:col-span-4 rounded-3xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 flex flex-col justify-between gap-5">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1A8BFF]">
                <FolderKanban className="h-4 w-4" />
                <span>Projects, Favourites &amp; Sharing</span>
              </div>
              <h3 className="text-lg font-bold text-[var(--text-primary)]">
                Keep every paper &amp; teammate organized
              </h3>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                Group chats and context files by project, heart your favorite researches to pin them, and share live Remote Chats with your team in one tap.
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5 space-y-2 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                  <Heart className="h-3.5 w-3.5 text-rose-500 fill-rose-500" /> Favourite researches
                </span>
                <span className="font-mono text-[10px] text-[var(--text-muted)]">3 pinned</span>
              </div>
              <div className="flex items-center gap-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] px-2.5 py-1.5 text-[var(--text-secondary)]">
                <FileText className="h-3.5 w-3.5 text-[#1A8BFF] shrink-0" />
                <span className="truncate">Thesis_Literature_Review.docx</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-[var(--surface)] border border-[var(--border)] px-2.5 py-1.5 text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5">
                  <Share2 className="h-3 w-3 text-emerald-500" /> Remote Chat active
                </span>
                <span className="text-[10px] text-emerald-500 font-mono">Live</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Simple 3-Step How It Works */}
      <section id="how-it-works" className="border-t border-[var(--border)] py-16 sm:py-20">
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6 space-y-10">
          <div className="text-center max-w-xl mx-auto space-y-2">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[var(--text-primary)]">
              From question to verified citation in 3 steps
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Simple enough for your first lab report, thorough enough for a PhD dissertation.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                num: "01",
                title: "Ask, brainstorm, or upload files",
                desc: "Start a chat in your project, upload your draft or PDFs, and toggle Deep Research whenever you want to search the wider web.",
              },
              {
                num: "02",
                title: "Read real PDFs & verify quotes",
                desc: "CiteMate scans open-access papers line by line and shows you exact page quotes — never made-up references.",
              },
              {
                num: "03",
                title: "Highlight, favorite & cite",
                desc: "Open papers in the split-screen reader, save your highlighted PDF, heart key papers, and copy APA 7, IEEE, MLA, or Harvard citations.",
              },
            ].map((s) => (
              <div
                key={s.num}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-3 hover:border-[var(--border-strong)] transition-colors"
              >
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] font-mono text-xs font-semibold text-[#1A8BFF]">
                  {s.num}
                </span>
                <h3 className="text-base font-semibold text-[var(--text-primary)]">{s.title}</h3>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA Banner */}
      <section className="mx-auto max-w-[1160px] px-4 sm:px-6 pb-20">
        <div className="rounded-3xl border border-[var(--border-strong)] bg-[var(--surface)] p-8 sm:p-12 text-center space-y-5 relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-56 w-[480px] rounded-full bg-[#1A8BFF]/15 blur-3xl"
          />
          <h2 className="relative text-2xl sm:text-4xl font-bold tracking-[-0.03em] text-[var(--text-primary)]">
            Ready to write with real sources?
          </h2>
          <p className="relative text-sm sm:text-base text-[var(--text-secondary)] max-w-lg mx-auto">
            Create your free account, connect your Gemini API key, and start verifying claims in under a minute.
          </p>
          <div className="relative flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link
              href={user ? "/research/new" : "/auth?mode=register"}
              className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-[#1A8BFF] hover:bg-[#0D79F2] text-white text-sm font-medium transition-colors shadow-[0_10px_28px_-6px_rgba(26,139,255,0.65)]"
            >
              <span>{user ? "Open CiteMate Workspace" : "Get started for free"}</span>
              <ArrowRight className="h-4 w-4" strokeWidth={2} />
            </Link>
          </div>
        </div>
      </section>

      {/* Clean Minimal Footer */}
      <footer className="border-t border-[var(--border)] py-8">
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-2.5 flex-wrap justify-center sm:justify-start">
            <BrandMark className="h-5 w-5" />
            <span className="font-medium text-[var(--text-secondary)]">CiteMate</span>
            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-semibold uppercase tracking-wide">
              Beta
            </span>
            <span>· Verified Academic Research Workspace</span>
          </div>
          <div className="flex items-center gap-4 flex-wrap justify-center">
            <button
              type="button"
              onClick={() => setBugReportOpen(true)}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <Bug className="h-3.5 w-3.5 text-amber-500" />
              <span>Beta — Report a bug</span>
            </button>
            <a
              href="https://portfolio-adam-abdelbarey.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 hover:text-[var(--text-primary)] transition-colors"
            >
              <img
                src="/adam.png"
                alt="Adam"
                width={18}
                height={18}
                className="h-[18px] w-[18px] rounded-full object-cover ring-1 ring-[var(--border-strong)]"
              />
              <span className="hover:underline">Made by Adam</span>
            </a>
          </div>
        </div>
      </footer>

      <BugReportModal open={bugReportOpen} onClose={() => setBugReportOpen(false)} />
    </div>
  );
}
