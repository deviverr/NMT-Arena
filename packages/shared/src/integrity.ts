import { z } from "zod";

// ---------------------------------------------------------------------------
// AI surfaces (domain list adapted from the AI Hunter project).
// Matching is by exact hostname (optionally + path prefix); never page content.
// ---------------------------------------------------------------------------
export const AI_HOST_PATTERNS: ReadonlyArray<{ id: string; host: string; pathPrefix?: string }> = [
  { id: "chatgpt", host: "chatgpt.com" },
  { id: "chatgpt", host: "chat.openai.com" },
  { id: "claude", host: "claude.ai" },
  { id: "gemini", host: "gemini.google.com" },
  { id: "copilot", host: "copilot.com" },
  { id: "copilot", host: "copilot.microsoft.com" },
  { id: "perplexity", host: "perplexity.ai" },
  { id: "grok", host: "grok.com" },
  { id: "meta-ai", host: "meta.ai" },
  { id: "deepseek", host: "chat.deepseek.com" },
  { id: "mistral", host: "chat.mistral.ai" },
  { id: "poe", host: "poe.com" },
  { id: "qwen", host: "chat.qwen.ai" },
  { id: "kimi", host: "kimi.com" },
  { id: "zai", host: "chat.z.ai" },
  { id: "pi", host: "pi.ai" },
  { id: "character-ai", host: "character.ai" },
  { id: "you", host: "you.com" },
  { id: "duck-ai", host: "duck.ai" },
  { id: "lmarena", host: "lmarena.ai" },
  { id: "lmarena", host: "arena.ai" },
  { id: "notebooklm", host: "notebooklm.google.com" },
  { id: "aistudio", host: "aistudio.google.com" },
  { id: "openai-playground", host: "platform.openai.com", pathPrefix: "/playground" },
  { id: "claude-workbench", host: "platform.claude.com", pathPrefix: "/workbench" },
  { id: "m365-copilot", host: "m365.cloud.microsoft", pathPrefix: "/chat" },
  { id: "photomath", host: "photomath.com" },
  { id: "brainly", host: "brainly.com" },
  { id: "brainly", host: "znanija.com" },
  { id: "gauthmath", host: "gauthmath.com" },
  { id: "mathway", host: "mathway.com" },
  { id: "symbolab", host: "symbolab.com" },
  { id: "wolframalpha", host: "wolframalpha.com" }
];

/** Returns the AI service id for a URL, or null. Accepts subdomain "www." variants. */
export function matchAiUrl(rawUrl: string | undefined | null): string | null {
  if (!rawUrl) return null;
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  for (const pattern of AI_HOST_PATTERNS) {
    if (host !== pattern.host) continue;
    if (pattern.pathPrefix && !url.pathname.startsWith(pattern.pathPrefix)) continue;
    return pattern.id;
  }
  return null;
}

/**
 * DOM markers injected into pages by popular "AI sidebar / homework helper"
 * extensions. Content scripts look for these selectors on the test page.
 */
export const AI_EXTENSION_MARKERS: ReadonlyArray<{ id: string; selector: string }> = [
  { id: "sider", selector: "sider-quick-compose-btn, #sider-app-container, [id^='sider-']" },
  { id: "monica", selector: "#monica-content-root, monica-app, [id^='monica-']" },
  { id: "maxai", selector: "#USE_CHAT_GPT_AI_ROOT, use-chat-gpt-ai, [id^='MAXAI']" },
  { id: "merlin", selector: "#merlin-root, merlin-component, [class*='merlin-extension']" },
  { id: "harpa", selector: "harpa-app, #harpa-root" },
  { id: "chatgpt-sidebar", selector: "#chatgpt-sidebar, [id^='chatgptbox']" },
  { id: "glasp", selector: "#glasp-extension-root" },
  { id: "wiseone", selector: "wiseone-root, [id^='wiseone']" },
  { id: "gauth", selector: "[id^='gauth-'], gauth-extension" },
  { id: "brainly-ext", selector: "[id^='brainly-extension']" },
  { id: "copilot-edge", selector: "cib-serp" }
];

// ---------------------------------------------------------------------------
// Signals collected by the extension during an attempt.
// ---------------------------------------------------------------------------
export const integritySignalsSchema = z.object({
  hidden_count: z.number().int().min(0).max(10_000).default(0),
  hidden_ms: z.number().int().min(0).max(24 * 3600_000).default(0),
  blur_count: z.number().int().min(0).max(10_000).default(0),
  blur_ms: z.number().int().min(0).max(24 * 3600_000).default(0),
  paste_count: z.number().int().min(0).max(10_000).default(0),
  copy_count: z.number().int().min(0).max(10_000).default(0),
  answer_events: z
    .array(z.object({ at: z.number().int().nonnegative(), question: z.number().int().nonnegative() }))
    .max(600)
    .default([]),
  /** Only populated when the user granted the optional "tabs" permission (fair-play mode). */
  fair_play: z.boolean().default(false),
  ai_tabs_open: z.array(z.string().max(40)).max(50).default([]),
  ai_tab_switches: z.number().int().min(0).max(10_000).default(0),
  ai_tab_ms: z.number().int().min(0).max(24 * 3600_000).default(0),
  ai_extension_markers: z.array(z.string().max(40)).max(30).default([]),
  multiple_screens: z.boolean().optional(),
  user_agent: z.string().max(400).optional(),
  viewport: z.object({ width: z.number().int().positive(), height: z.number().int().positive() }).optional()
});
export type IntegritySignals = z.infer<typeof integritySignalsSchema>;

export type IntegrityVerdict = {
  /** 0..100, 100 = clean */
  score: number;
  status: "clean" | "reduced" | "voided";
  /** XP multiplier applied to the session (0, 0.5 or 1) */
  multiplier: number;
  /** Whether an "AI suspect" sanction should be issued */
  sanction: boolean;
  /** Needs a human look in the admin review queue */
  review: boolean;
  /** Internal reason codes (never returned to clients verbatim) */
  reasons: string[];
};

export type IntegrityContext = {
  totalQuestions: number;
  /** server-measured duration of the attempt */
  serverSeconds: number;
  /** minimum realistic duration for this test */
  minSeconds: number;
  scorePercent: number;
};

/**
 * Pure scoring function shared by the API (authoritative) and the extension HUD
 * (preview only). Keep thresholds conservative: false positives on kids hurt.
 */
export function scoreIntegrity(signals: IntegritySignals, ctx: IntegrityContext): IntegrityVerdict {
  let score = 100;
  const reasons: string[] = [];
  let hardAi = false;

  if (signals.ai_tab_switches > 0 || signals.ai_tab_ms > 5_000) {
    hardAi = true;
    score -= 60;
    reasons.push("ai_tab_used");
  } else if (signals.ai_tabs_open.length > 0) {
    score -= 15;
    reasons.push("ai_tab_open");
  }

  if (signals.ai_extension_markers.length > 0) {
    score -= 35;
    reasons.push("ai_extension_present");
  }

  const awaySeconds = Math.max(signals.hidden_ms, signals.blur_ms) / 1000;
  const awayRatio = ctx.serverSeconds > 0 ? awaySeconds / ctx.serverSeconds : 0;
  if (awayRatio > 0.4 && awaySeconds > 120) {
    score -= 30;
    reasons.push("long_time_away");
  } else if (awayRatio > 0.15 && awaySeconds > 45) {
    score -= 25;
    reasons.push("time_away");
  }
  const switches = Math.max(signals.hidden_count, signals.blur_count);
  if (switches > Math.max(8, ctx.totalQuestions * 0.5)) {
    score -= 15;
    reasons.push("many_switches");
  }

  if (signals.paste_count > 0) {
    score -= Math.min(20, signals.paste_count * 5);
    reasons.push("paste");
  }
  if (signals.copy_count > 2) {
    score -= Math.min(20, signals.copy_count * 3);
    reasons.push("copy");
  }

  if (ctx.serverSeconds < ctx.minSeconds) {
    score -= 40;
    reasons.push("too_fast");
  }

  const perQuestion = ctx.totalQuestions > 0 ? ctx.serverSeconds / ctx.totalQuestions : 0;
  if (ctx.scorePercent >= 90 && perQuestion < 8) {
    score -= 25;
    reasons.push("perfect_and_fast");
  }

  const answered = new Set(signals.answer_events.map((e) => e.question)).size;
  if (ctx.scorePercent > 0 && answered === 0) {
    score -= 20;
    reasons.push("no_answer_trace");
  } else if (signals.answer_events.length >= 5) {
    const times = [...signals.answer_events].map((e) => e.at).sort((a, b) => a - b);
    const gaps = times.slice(1).map((t, i) => t - (times[i] ?? t));
    const instant = gaps.filter((g) => g < 700).length;
    if (instant / gaps.length > 0.6) {
      score -= 25;
      reasons.push("bot_like_timing");
    }
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  let status: IntegrityVerdict["status"] = "clean";
  let multiplier = 1;
  if (hardAi || score < 50) {
    status = "voided";
    multiplier = 0;
  } else if (score < 80) {
    status = "reduced";
    multiplier = 0.5;
  }

  return {
    score,
    status,
    multiplier,
    sanction: hardAi || score < 40,
    review: status !== "clean" && (hardAi || score < 60 || ctx.scorePercent >= 90),
    reasons
  };
}

/** Sanction length escalates with repeat offences in the last 30 days. */
export function sanctionHours(priorOffences30d: number): number {
  if (priorOffences30d <= 0) return 24;
  if (priorOffences30d === 1) return 72;
  if (priorOffences30d === 2) return 7 * 24;
  return 30 * 24;
}

/** XP deducted when a sanction is issued (on top of voiding the session). */
export function sanctionPenaltyXp(priorOffences30d: number): number {
  return [100, 250, 500, 1000][Math.min(priorOffences30d, 3)] ?? 1000;
}

export const INTEGRITY_MESSAGES_UA: Record<IntegrityVerdict["status"], string> = {
  clean: "Чесна гра — повний XP.",
  reduced: "Під час тесту були відволікання — XP зменшено вдвічі.",
  voided: "Сесію не зараховано: виявлено ознаки використання ШІ або сторонньої допомоги."
};

const TOO_FAST_MESSAGE_UA = "Тест пройдено занадто швидко — XP зменшено вдвічі.";
const DISTRACTIONS = ["long_time_away", "time_away", "many_switches", "paste", "copy"];

/** The text for the pupil: a halved result names speed when nothing else distracted them. */
export function integrityMessage(status: IntegrityVerdict["status"], reasons: readonly string[] = []): string {
  if (status === "reduced" && reasons.includes("too_fast") && !reasons.some((r) => DISTRACTIONS.includes(r))) return TOO_FAST_MESSAGE_UA;
  return INTEGRITY_MESSAGES_UA[status];
}
