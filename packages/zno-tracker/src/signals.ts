import { AI_EXTENSION_MARKERS } from "@nmt-arena/shared";
import type { IntegritySignals } from "@nmt-arena/shared";
import { questionIndexOf } from "./testPage";

/** Signals the page itself can observe (fair-play tab signals are added by the extension background). */
export type ContentSignals = Omit<IntegritySignals, "fair_play" | "ai_tabs_open" | "ai_tab_switches" | "ai_tab_ms">;

export type Distraction = "hidden" | "blur" | "paste" | "copy" | "ai-extension";

const MAX_MS = 24 * 3600_000;
const MAX_EVENTS = 600;

/**
 * Integrity signals observable from the test page itself. Counts and durations only —
 * no keystrokes, no clipboard contents, no page text leaves the browser.
 */
export class SignalTracker {
  private readonly startedAt: number;
  private hiddenCount = 0;
  private hiddenMs = 0;
  private hiddenSince: number | null = null;
  private blurCount = 0;
  private blurMs = 0;
  private blurSince: number | null = null;
  private pasteCount = 0;
  private copyCount = 0;
  private answers: { at: number; question: number }[] = [];
  private markers = new Set<string>();
  private markerTimer: ReturnType<typeof setInterval> | null = null;
  private markerObserver: MutationObserver | null = null;
  private markerScheduled = false;

  constructor(
    private readonly doc: Document,
    private readonly win: Window,
    private readonly onEvent: (kind: Distraction | "answer" | "return", question?: number) => void = () => undefined,
    private readonly now: () => number = () => Date.now()
  ) {
    this.startedAt = now();
  }

  start() {
    this.doc.addEventListener("visibilitychange", this.onVisibility);
    this.win.addEventListener("blur", this.onBlur);
    this.win.addEventListener("focus", this.onFocus);
    this.doc.addEventListener("paste", this.onPaste, true);
    this.doc.addEventListener("copy", this.onCopy, true);
    this.doc.addEventListener("change", this.onChange, true);
    if (this.doc.visibilityState === "hidden") this.hiddenSince = this.now();
    this.scanMarkers();
    this.markerTimer = setInterval(() => this.scanMarkers(), 5000);
    // Sidebar extensions attach near the top of the tree; watching only direct children stays cheap.
    this.markerObserver = new MutationObserver(() => this.scheduleScan());
    this.markerObserver.observe(this.doc.documentElement, { childList: true });
    if (this.doc.body) this.markerObserver.observe(this.doc.body, { childList: true });
  }

  stop() {
    this.doc.removeEventListener("visibilitychange", this.onVisibility);
    this.win.removeEventListener("blur", this.onBlur);
    this.win.removeEventListener("focus", this.onFocus);
    this.doc.removeEventListener("paste", this.onPaste, true);
    this.doc.removeEventListener("copy", this.onCopy, true);
    this.doc.removeEventListener("change", this.onChange, true);
    if (this.markerTimer) clearInterval(this.markerTimer);
    this.markerObserver?.disconnect();
  }

  get elapsedMs() {
    return Math.max(0, this.now() - this.startedAt);
  }

  get distracted() {
    return this.hiddenCount + this.blurCount + this.pasteCount > 0 || this.markers.size > 0;
  }

  snapshot(): ContentSignals {
    const now = this.now();
    const hiddenMs = this.hiddenMs + (this.hiddenSince !== null ? now - this.hiddenSince : 0);
    const blurMs = this.blurMs + (this.blurSince !== null ? now - this.blurSince : 0);
    const screenExt = (this.win.screen as Screen & { isExtended?: boolean }).isExtended;
    const width = Math.round(this.win.innerWidth);
    const height = Math.round(this.win.innerHeight);
    return {
      hidden_count: Math.min(10_000, this.hiddenCount),
      hidden_ms: Math.min(MAX_MS, Math.round(hiddenMs)),
      blur_count: Math.min(10_000, this.blurCount),
      blur_ms: Math.min(MAX_MS, Math.round(blurMs)),
      paste_count: Math.min(10_000, this.pasteCount),
      copy_count: Math.min(10_000, this.copyCount),
      answer_events: this.answers.slice(0, MAX_EVENTS),
      ai_extension_markers: [...this.markers].slice(0, 30),
      ...(typeof screenExt === "boolean" ? { multiple_screens: screenExt } : {}),
      user_agent: this.win.navigator.userAgent.slice(0, 400),
      ...(width > 0 && height > 0 ? { viewport: { width, height } } : {})
    };
  }

  private readonly onVisibility = () => {
    const now = this.now();
    if (this.doc.visibilityState === "hidden") {
      if (this.hiddenSince === null) {
        this.hiddenSince = now;
        this.hiddenCount += 1;
        this.onEvent("hidden");
      }
    } else if (this.hiddenSince !== null) {
      this.hiddenMs += now - this.hiddenSince;
      this.hiddenSince = null;
      this.onEvent("return");
    }
  };

  private readonly onBlur = () => {
    if (this.blurSince !== null) return;
    // Focus moving into an iframe on the same page (e.g. an embedded video) is not leaving the test.
    const active = this.doc.activeElement;
    if (active && active.tagName === "IFRAME" && this.doc.visibilityState === "visible") return;
    this.blurSince = this.now();
    this.blurCount += 1;
    this.onEvent("blur");
  };

  private readonly onFocus = () => {
    if (this.blurSince === null) return;
    this.blurMs += this.now() - this.blurSince;
    this.blurSince = null;
    this.onEvent("return");
  };

  private readonly onPaste = () => {
    this.pasteCount += 1;
    this.onEvent("paste");
  };

  private readonly onCopy = () => {
    this.copyCount += 1;
    this.onEvent("copy");
  };

  private readonly onChange = (event: Event) => {
    const question = questionIndexOf(event.target);
    if (question === null) return;
    if (this.answers.length === 0) this.restartAway();
    if (this.answers.length < MAX_EVENTS) this.answers.push({ at: Math.round(this.elapsedMs), question });
    this.onEvent("answer", question);
  };

  /** The test begins with the first answer (or with a later attempt): time in the background before it doesn't count. */
  restartAway() {
    const now = this.now();
    this.hiddenMs = this.blurMs = 0;
    // Still away right now: that span counts from this moment.
    this.hiddenCount = this.hiddenSince === null ? 0 : 1;
    this.blurCount = this.blurSince === null ? 0 : 1;
    if (this.hiddenSince !== null) this.hiddenSince = now;
    if (this.blurSince !== null) this.blurSince = now;
  }

  private scheduleScan() {
    if (this.markerScheduled) return;
    this.markerScheduled = true;
    setTimeout(() => {
      this.markerScheduled = false;
      this.scanMarkers();
    }, 250);
  }

  scanMarkers() {
    const before = this.markers.size;
    for (const marker of AI_EXTENSION_MARKERS) {
      if (this.markers.has(marker.id)) continue;
      try {
        if (this.doc.querySelector(marker.selector)) this.markers.add(marker.id);
      } catch {
        /* invalid selector in this engine — ignore */
      }
    }
    if (this.markers.size > before) this.onEvent("ai-extension");
  }
}
