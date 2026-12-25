import { badges } from "@nmt-arena/shared";
import { browser } from "wxt/browser";
import logoUrl from "../assets/hud-logo.png?inline";
import type { SubmitResult } from "../lib/messages";

const badgeLabel = (slug: string) => {
  const badge = badges.find((b) => b.slug === slug);
  return badge ? `${badge.emoji} ${badge.nameUa}` : slug;
};

export type HudState = "idle" | "active" | "sending" | "unsent" | "finished" | "unsupported";

const STATE_LABEL: Record<HudState, string> = {
  idle: "Очікування тесту...",
  active: "Тест триває",
  sending: "Надсилаю результат…",
  unsent: "Результат ще не надіслано",
  finished: "Тест завершено",
  unsupported: "Цей тест поки не зараховується"
};

const COLLAPSE_KEY = "nmt_arena_hud_collapsed";
const POSITION_KEY = "nmt_arena_hud_position";

const CSS = `
:host { all: initial; }
* { box-sizing: border-box; }
.wrap { position: fixed; top: 18px; right: 18px; z-index: 2147483646; max-width: calc(100vw - 16px); font: 13px/1.35 Nunito, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #062e18; touch-action: none; animation: hud-in .22s ease-out; }
.fab { all: unset; display: none; width: 56px; height: 56px; box-sizing: border-box; border: 1px solid #a8d5b5; border-radius: 999px; background: #fff; cursor: grab; box-shadow: 0 16px 40px rgba(6,46,24,.28); position: relative; place-items: center; }
.fab:active, .bar:active { cursor: grabbing; }
.fab img { width: 44px; height: 44px; object-fit: contain; pointer-events: none; }
.fab .badge { position: absolute; bottom: -6px; left: 50%; transform: translateX(-50%); background: #f59e0b; color: #fff; font-size: 11px; font-weight: 900; padding: 1px 6px; border-radius: 999px; white-space: nowrap; }
.fab .badge[hidden] { display: none; }
.panel { width: min(260px, calc(100vw - 16px)); border-radius: 24px; background: #f6faf7; color: #062e18; box-shadow: 0 16px 40px rgba(6,46,24,.18); border: 1px solid #a8d5b5; overflow: hidden; }
.bar { cursor: move; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 14px; background: #1b8a4c; color: #fff; font-weight: 900; }
.brand { display: inline-flex; min-width: 0; align-items: center; gap: 7px; }
.brand img { width: 26px; height: 26px; flex: 0 0 auto; object-fit: contain; pointer-events: none; }
.brandText { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.beta { flex: 0 0 auto; border-radius: 999px; background: #f59e0b; color: #1f1400; padding: 1px 6px; font-size: 10px; font-weight: 900; }
button.min { all: unset; width: 32px; height: 32px; text-align: center; line-height: 32px; border-radius: 999px; background: rgba(255,255,255,.2); color: #fff; font-size: 18px; cursor: pointer; }
.body { padding: 14px; display: grid; gap: 10px; }
.status { border-radius: 14px; background: #d4edda; color: #0f6033; padding: 8px 12px; font-weight: 800; text-align: center; }
.status[data-state="active"], .status[data-state="sending"], .status[data-state="unsent"] { background: #fde68a; color: #7c5807; }
.status[data-state="finished"] { background: #1b8a4c; color: #fff; }
.status[data-state="unsupported"] { background: #fee2e2; color: #7f1d1d; }
.stat { display: flex; align-items: center; justify-content: space-between; gap: 8px; background: #fff; border-radius: 18px; padding: 10px 12px; font-weight: 800; }
.timer { font-variant-numeric: tabular-nums; }
.pill { display: inline-flex; align-items: center; gap: 6px; }
.dot { width: 9px; height: 9px; border-radius: 50%; background: #22c55e; }
.integrity.warn .dot { background: #f59e0b; }
.integrity.bad .dot { background: #ef4444; }
.slot { display: grid; gap: 8px; }
.slot:empty { display: none; }
.note { background: #fff7e6; border: 1px solid #f5c26b; color: #7a4a00; border-radius: 14px; padding: 8px 10px; font-weight: 700; }
.msg { background: #fff; border-radius: 14px; padding: 9px 11px; font-weight: 700; }
.btn { all: unset; cursor: pointer; display: block; text-align: center; background: #1b8a4c; color: #fff; border-radius: 14px; padding: 8px 10px; font-weight: 900; }
.btn:focus-visible, button.min:focus-visible, .fab:focus-visible { outline: 3px solid #f59e0b; outline-offset: 2px; }
.toast { border-radius: 18px; background: #f59e0b; color: #fff; padding: 10px; text-align: center; font-weight: 900; animation: pop .6s ease; }
.toast.clean { background: #1b8a4c; }
.toast.reduced { background: #b45309; }
.toast.voided { background: #b91c1c; }
.toast small { display: block; font-weight: 700; margin-top: 4px; opacity: .95; }
.wrap.collapsed .panel { display: none; }
.wrap.collapsed .fab { display: grid; }
@keyframes pop { 0% { transform: scale(.9); opacity: 0; } 100% { transform: scale(1); opacity: 1; } }
@keyframes hud-in { 0% { transform: translateY(-8px); opacity: 0; } 100% { transform: translateY(0); opacity: 1; } }
@media (prefers-color-scheme: dark) {
  .wrap:not([data-theme="light"]) .panel { background: #101914; color: #ecfdf3; border-color: #1f6f43; box-shadow: 0 18px 46px rgba(0,0,0,.38); }
  .wrap:not([data-theme="light"]) .fab { background: #101914; border-color: #1f6f43; box-shadow: 0 18px 46px rgba(0,0,0,.38); }
  .wrap:not([data-theme="light"]) .bar { background: #157a3f; }
  .wrap:not([data-theme="light"]) .stat, .wrap:not([data-theme="light"]) .msg { background: #14201a; color: #ecfdf3; }
  .wrap:not([data-theme="light"]) .status[data-state="idle"] { background: #173823; color: #bbf7d0; }
  .wrap:not([data-theme="light"]) button.min { background: rgba(255,255,255,.14); }
}
.wrap[data-theme="dark"] .panel { background: #101914; color: #ecfdf3; border-color: #1f6f43; box-shadow: 0 18px 46px rgba(0,0,0,.38); }
.wrap[data-theme="dark"] .fab { background: #101914; border-color: #1f6f43; box-shadow: 0 18px 46px rgba(0,0,0,.38); }
.wrap[data-theme="dark"] .bar { background: #157a3f; }
.wrap[data-theme="dark"] .stat, .wrap[data-theme="dark"] .msg { background: #14201a; color: #ecfdf3; }
.wrap[data-theme="dark"] .status[data-state="idle"] { background: #173823; color: #bbf7d0; }
.wrap[data-theme="dark"] button.min { background: rgba(255,255,255,.14); }
@media (prefers-reduced-motion: reduce) { .wrap, .toast { animation: none; } }
`;

/** Floating, draggable HUD inside a closed Shadow DOM so the page can't read or restyle it. */
export class ArenaHUD {
  private host: HTMLElement | null = null;
  private root: ShadowRoot | null = null;
  private wrap: HTMLElement | null = null;
  private startedAt: number | null = null;
  private frozenSeconds: number | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private noteTimer: ReturnType<typeof setTimeout> | null = null;
  private justDragged = false;
  private readonly cleanups: Array<() => void> = [];

  constructor(
    private readonly onLogin: () => void,
    private readonly doc: Document = document,
    private readonly win: Window = window
  ) {}

  mount() {
    if (this.host) return;
    const doc = this.doc;
    const host = doc.createElement("nmt-arena-hud");
    const root = host.attachShadow({ mode: "closed" });
    const style = doc.createElement("style");
    style.textContent = CSS;

    const wrap = this.el("div", "wrap");
    const fab = this.el("button", "fab");
    fab.type = "button";
    fab.title = "Розгорнути НМТ Арену";
    fab.append(this.logo(), Object.assign(this.el("span", "badge"), { hidden: true }));

    const panel = this.el("section", "panel");
    panel.setAttribute("aria-label", "НМТ Арена");
    panel.setAttribute("role", "complementary");
    const bar = this.el("div", "bar");
    const brand = this.el("span", "brand");
    brand.append(this.logo(), this.el("span", "brandText", "НМТ Арена"), this.el("span", "beta", "Бета"));
    const min = this.el("button", "min", "–");
    min.type = "button";
    min.title = "Згорнути до іконки";
    bar.append(brand, min);

    const body = this.el("div", "body");
    const status = this.el("div", "status", STATE_LABEL.idle);
    status.dataset.state = "idle";
    status.setAttribute("aria-live", "polite");
    const integrity = this.el("div", "stat integrity");
    const pill = this.el("span", "pill");
    pill.append(this.el("span", "dot"), this.el("span", "label", "Чесна гра"));
    integrity.append(pill);
    body.append(
      status,
      this.stat("Час", "timer", "-"),
      integrity,
      this.stat("Стрік", "streak", "0"),
      this.stat("XP", "xp", "0"),
      this.stat("Гривеньки ₴", "coins", "0"),
      this.el("div", "slot")
    );
    panel.append(bar, body);
    wrap.append(fab, panel);
    root.append(style, wrap);
    (doc.body ?? doc.documentElement).append(host);
    this.host = host;
    this.root = root;
    this.wrap = wrap;

    // Theme (popup setting shared through extension storage).
    const applyTheme = (value: unknown) => {
      if (value === "dark" || value === "light") wrap.dataset.theme = value;
      else delete wrap.dataset.theme;
    };
    browser.storage.local.get("theme").then((v) => applyTheme((v as { theme?: unknown }).theme)).catch(() => undefined);
    const onStorage = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      if (area === "local" && "theme" in changes) applyTheme(changes.theme?.newValue);
    };
    browser.storage.onChanged.addListener(onStorage);
    this.cleanups.push(() => browser.storage.onChanged.removeListener(onStorage));

    // Collapse / expand (per tab, like the beta).
    if (this.session("get", COLLAPSE_KEY) === "1") wrap.classList.add("collapsed");
    min.addEventListener("pointerdown", (e) => e.stopPropagation());
    min.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      wrap.classList.add("collapsed");
      this.session("set", COLLAPSE_KEY, "1");
      this.win.requestAnimationFrame(() => this.clampIntoView());
    });
    fab.addEventListener("click", () => {
      if (this.justDragged) {
        this.justDragged = false;
        return;
      }
      wrap.classList.remove("collapsed");
      this.session("set", COLLAPSE_KEY, "0");
      this.win.requestAnimationFrame(() => this.clampIntoView());
    });
    this.restorePosition();
    this.makeDraggable([bar, fab]);
    this.clampIntoView();

    this.tickTimer = setInterval(() => this.tick(), 1000);
    this.tick();
  }

  destroy() {
    if (this.tickTimer) clearInterval(this.tickTimer);
    if (this.noteTimer) clearTimeout(this.noteTimer);
    for (const fn of this.cleanups.splice(0)) fn();
    this.host?.remove();
    this.host = this.root = this.wrap = null;
  }

  setState(state: HudState) {
    const status = this.q(".status");
    if (!status) return;
    status.dataset.state = state;
    status.textContent = STATE_LABEL[state];
  }

  /** Starts (or re-bases) the test clock. */
  setStarted(at: number) {
    this.startedAt = at;
    this.frozenSeconds = null;
    this.tick();
  }

  /** Freezes the clock at its current value (test finished). */
  stopTimer() {
    if (this.startedAt !== null && this.frozenSeconds === null) this.frozenSeconds = Math.max(0, Math.floor((Date.now() - this.startedAt) / 1000));
    this.tick();
  }

  setProfile(profile: { xp?: number | null; streak?: number | null; coins?: number | null }) {
    if (typeof profile.xp === "number") this.setText("xp", profile.xp.toLocaleString("uk-UA"));
    if (typeof profile.streak === "number") this.setText("streak", String(profile.streak));
    if (typeof profile.coins === "number") this.setText("coins", profile.coins.toLocaleString("uk-UA"));
  }

  setIntegrity(level: "ok" | "warn" | "bad", label: string) {
    const row = this.q(".integrity");
    if (!row) return;
    row.classList.toggle("warn", level === "warn");
    row.classList.toggle("bad", level === "bad");
    const labelEl = row.querySelector(".label");
    if (labelEl) labelEl.textContent = label;
  }

  nudge(message: string) {
    const slot = this.q(".slot");
    if (!slot) return;
    slot.querySelector(".note")?.remove();
    const note = this.el("div", "note", message);
    slot.prepend(note);
    if (this.noteTimer) clearTimeout(this.noteTimer);
    this.noteTimer = setTimeout(() => note.remove(), 6000);
  }

  showLogin() {
    this.showAction("Увійди в НМТ Арену, щоб отримати XP за цей тест.", "Увійти", () => this.onLogin());
  }

  showTerms(onOpen: () => void) {
    this.showAction("Прийми правила НМТ Арени, інакше цей тест не зарахується. Потім повернись на цю сторінку.", "Відкрити правила", onOpen);
  }

  showRetry(message: string, onRetry: () => void) {
    this.showAction(message, "Надіслати ще раз", onRetry);
  }

  showMessage(message: string, important = false) {
    this.q(".slot")?.replaceChildren(this.el("div", "msg", message));
    if (important) this.expand();
  }

  showResult(result: SubmitResult) {
    const slot = this.q(".slot");
    if (!slot) return;
    const status = result.integrity.status;
    const toast = this.el("div", `toast ${status}`);
    const coins = result.coins_earned ?? 0;
    toast.append(
      this.doc.createTextNode(status === "voided" ? "Сесію не зараховано" : coins > 0 ? `+${result.xp_earned} XP · +${coins} ₴` : `+${result.xp_earned} XP`)
    );
    toast.append(this.el("small", "", result.integrity.message));
    if (result.integrity.sanction_until) {
      toast.append(this.el("small", "", `Обмеження до ${new Date(result.integrity.sanction_until).toLocaleString("uk-UA")}`));
    }
    if (result.badges_earned.length) toast.append(this.el("small", "", `Нові бейджі: ${result.badges_earned.map(badgeLabel).join(", ")}`));
    if (result.daily_challenge.won) toast.append(this.el("small", "", `Щоденний виклик: +${result.daily_challenge.xp} XP`));
    toast.append(this.el("small", "", `${result.rank} · стрік ${result.streak}`));
    slot.replaceChildren(toast);
    this.setProfile({ xp: result.new_total_xp, streak: result.streak, coins: result.new_coin_balance });
    this.setState("finished");
    this.setIntegrity(
      status === "clean" ? "ok" : status === "reduced" ? "warn" : "bad",
      status === "clean" ? "Чесна гра" : status === "reduced" ? "XP зменшено" : "Не зараховано"
    );
    this.expand();
  }

  // ---- internals -------------------------------------------------------------

  private showAction(message: string, label: string, onClick: () => void) {
    const slot = this.q(".slot");
    if (!slot) return;
    const btn = this.el("button", "btn", label);
    btn.type = "button";
    btn.addEventListener("click", onClick);
    slot.replaceChildren(this.el("div", "msg", message), btn);
    this.expand();
  }

  private expand() {
    if (!this.wrap?.classList.contains("collapsed")) return;
    this.wrap.classList.remove("collapsed");
    this.session("set", COLLAPSE_KEY, "0");
    this.win.requestAnimationFrame(() => this.clampIntoView());
  }

  private tick() {
    const s = this.frozenSeconds ?? (this.startedAt === null ? null : Math.max(0, Math.floor((Date.now() - this.startedAt) / 1000)));
    let label = "-";
    if (s !== null) {
      const h = Math.floor(s / 3600);
      const m = Math.floor((s % 3600) / 60);
      const sec = String(s % 60).padStart(2, "0");
      label = h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
    }
    this.setText("timer", label);
    // Mirror the running timer on the collapsed icon.
    const badge = this.q(".fab .badge");
    if (badge) {
      const running = s !== null && this.frozenSeconds === null;
      badge.hidden = !running;
      if (running) badge.textContent = label;
    }
  }

  private clampIntoView() {
    const wrap = this.wrap;
    if (!wrap) return;
    const margin = 8;
    const w = wrap.offsetWidth || 56;
    const h = wrap.offsetHeight || 56;
    const rect = wrap.getBoundingClientRect();
    const left = Math.min(Math.max(margin, rect.left), Math.max(margin, this.win.innerWidth - w - margin));
    const top = Math.min(Math.max(margin, rect.top), Math.max(margin, this.win.innerHeight - h - margin));
    wrap.style.left = `${left}px`;
    wrap.style.top = `${top}px`;
    wrap.style.right = "auto";
    this.session("set", POSITION_KEY, JSON.stringify({ left, top }));
  }

  private restorePosition() {
    const wrap = this.wrap;
    if (!wrap) return;
    try {
      const raw = this.session("get", POSITION_KEY);
      const pos = raw ? (JSON.parse(raw) as { left?: unknown; top?: unknown }) : null;
      if (typeof pos?.left === "number" && typeof pos.top === "number" && Number.isFinite(pos.left) && Number.isFinite(pos.top)) {
        wrap.style.left = `${pos.left}px`;
        wrap.style.top = `${pos.top}px`;
        wrap.style.right = "auto";
      }
    } catch {
      /* ignore bad session state */
    }
  }

  private makeDraggable(handles: HTMLElement[]) {
    const wrap = this.wrap;
    if (!wrap) return;
    let dragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let startLeft = 0;
    let startTop = 0;
    const margin = 8;
    const start = (event: PointerEvent) => {
      const current = event.currentTarget as HTMLElement;
      const target = event.composedPath()[0] as HTMLElement | undefined;
      if (!current.classList.contains("fab") && target?.closest?.("button,a,input")) return;
      dragging = true;
      moved = false;
      startX = event.clientX;
      startY = event.clientY;
      const rect = wrap.getBoundingClientRect();
      startLeft = rect.left;
      startTop = rect.top;
      current.setPointerCapture?.(event.pointerId);
      event.preventDefault();
    };
    const move = (event: PointerEvent) => {
      if (!dragging) return;
      const left = startLeft + event.clientX - startX;
      const top = startTop + event.clientY - startY;
      if (Math.abs(event.clientX - startX) > 3 || Math.abs(event.clientY - startY) > 3) moved = true;
      wrap.style.left = `${Math.min(Math.max(margin, left), Math.max(margin, this.win.innerWidth - wrap.offsetWidth - margin))}px`;
      wrap.style.top = `${Math.min(Math.max(margin, top), Math.max(margin, this.win.innerHeight - wrap.offsetHeight - margin))}px`;
      wrap.style.right = "auto";
    };
    const end = () => {
      if (!dragging) return;
      dragging = false;
      this.justDragged = moved;
      this.clampIntoView();
      setTimeout(() => {
        this.justDragged = false;
      }, 0);
    };
    const resize = () => this.clampIntoView();
    for (const handle of handles) {
      handle.addEventListener("pointerdown", start);
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", end);
      handle.addEventListener("pointercancel", end);
    }
    this.win.addEventListener("resize", resize);
    this.cleanups.push(() => this.win.removeEventListener("resize", resize));
  }

  private session(op: "get", key: string): string | null;
  private session(op: "set", key: string, value: string): void;
  private session(op: "get" | "set", key: string, value?: string) {
    try {
      if (op === "get") return this.win.sessionStorage.getItem(key);
      this.win.sessionStorage.setItem(key, value ?? "");
    } catch {
      /* storage disabled */
    }
    return null;
  }

  private stat(label: string, key: string, value: string) {
    const row = this.el("div", "stat");
    const val = this.el("span", key, value);
    val.dataset.key = key;
    row.append(this.el("span", "", label), val);
    return row;
  }

  private setText(key: string, value: string) {
    const node = this.root?.querySelector(`[data-key="${key}"]`);
    if (node) node.textContent = value;
  }

  private logo() {
    const img = this.el("img");
    img.src = logoUrl;
    img.alt = "";
    return img;
  }

  private q<T extends HTMLElement = HTMLElement>(selector: string) {
    return this.root?.querySelector<T>(selector) ?? null;
  }

  private el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", textContent?: string) {
    const node = this.doc.createElement(tag);
    if (className) node.className = className;
    if (textContent !== undefined) node.textContent = textContent;
    return node;
  }
}
