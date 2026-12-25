import { browser } from "wxt/browser";
import { START_RETRY_DELAYS, SUBMIT_RETRY_DELAYS, TOO_LATE_MESSAGE_UA, isTooLateToStart } from "@nmt-arena/zno-tracker";
import type { LastResult, Message, SubmitReply } from "../lib/messages";
import { send } from "../lib/runtime";
import { isXhrResultMessage } from "../lib/xhr";
import { parseZnoResult, parseZnoXhrResult, type ZnoResult } from "./detector";
import { ArenaHUD } from "./hud";
import { SignalTracker, type Distraction } from "./signals";
import { looksLikeTestPage, parseTestPage } from "./testPage";

const NUDGE = "Повернись до тесту — відволікання зменшує XP";
const RESULT_DEBOUNCE_MS = 500;

export function runZnoContent(doc: Document = document, win: Window = window) {
  const url = win.location.href;
  const hud = new ArenaHUD(() => void send({ type: "login:open" }), doc, win);
  hud.mount();

  // Profile numbers (XP / streak / гривеньки) from the background's cache.
  const loadProfile = () =>
    void send({ type: "status:get" }).then((status) => {
      if (!status) return;
      hud.setProfile({ xp: status.me?.total_xp, streak: status.me?.current_streak, coins: status.coins });
    });
  loadProfile();
  const onProfileChange = (changes: Record<string, unknown>, area: string) => {
    if (area === "local" && ("me" in changes || "dashboard" in changes)) loadProfile();
  };
  browser.storage.onChanged.addListener(onProfileChange);

  const info = parseTestPage(doc, url);
  const wrap = doc.querySelector("#wrap");
  if (!info || !wrap) {
    // Beta UX: the HUD is present on every zno.osvita.ua page. Topic ("tag-…") and list pages look
    // like tests but have no stable test id the server accepts yet.
    if (looksLikeTestPage(doc)) {
      hud.setState("unsupported");
      hud.showMessage("XP нараховується за пробні тести НМТ/ЗНО (сторінки виду zno.osvita.ua/предмет/номер/).");
    } else {
      hud.setState("idle");
    }
    return;
  }

  let attempt: { id: string; startedAt: number } | null = null;
  let starting = false;
  let startTerminal = false;
  let needsTerms = false;
  /** The last start failed on the network or the server, so it is worth repeating. */
  let startFailed = false;
  let startRetries = 0;
  let startTimer: ReturnType<typeof setTimeout> | null = null;
  let latched = false;
  let firstAnswerAt: number | null = null;
  const tooLate = () => isTooLateToStart(firstAnswerAt, Date.now());

  hud.setState("active");
  hud.setStarted(Date.now());

  const tracker = new SignalTracker(doc, win, (kind: Distraction | "answer" | "return") => {
    if (latched) return;
    switch (kind) {
      case "return":
        if (firstAnswerAt === null) break; // time away counts from the first answer
        hud.nudge(NUDGE);
        hud.setIntegrity("warn", "Було відволікання");
        break;
      case "paste":
        hud.nudge("Вставлення тексту під час тесту зменшує XP");
        hud.setIntegrity("warn", "Було відволікання");
        break;
      case "ai-extension":
        hud.nudge("Вимкни ШІ-помічники на цій сторінці — інакше сесію можуть не зарахувати");
        hud.setIntegrity("bad", "ШІ-розширення");
        break;
      case "answer":
        firstAnswerAt ??= Date.now();
        if (!attempt && !starting && !startTerminal && !needsTerms && (startFailed || !tooLate())) void start();
        break;
      default:
        break;
    }
  });
  tracker.start();

  async function start() {
    if (attempt || starting || latched) return;
    if (startTimer) clearTimeout(startTimer);
    startTimer = null;
    if (tooLate()) {
      needsTerms = startFailed = false;
      hud.showMessage(TOO_LATE_MESSAGE_UA, true);
      return;
    }
    starting = true;
    try {
      const reply = await send({ type: "attempt:start", test_url: url, question_count: info!.question_count, title: info!.title });
      if (latched) return; // the test is over and its outcome is already shown
      const askedForTerms = needsTerms;
      needsTerms = reply !== null && !reply.ok && reply.reason === "terms";
      startFailed = reply !== null && !reply.ok && reply.reason === "error" && !reply.terminal;
      const retryDelay = startFailed ? START_RETRY_DELAYS[startRetries++] : undefined;
      if (retryDelay !== undefined) startTimer = setTimeout(() => void start(), retryDelay);
      if (!reply) {
        hud.showMessage("Розширення перезапускається — онови сторінку.");
        return;
      }
      if (reply.ok) {
        attempt = { id: reply.attempt_id, startedAt: reply.started_at };
        if (firstAnswerAt !== null) tracker.restartAway(); // time away before the attempt is not held against the student
        hud.setStarted(reply.started_at);
        hud.showMessage("Спробу розпочато. Результат зарахується автоматично.");
      } else if (reply.reason === "not_connected") {
        hud.showLogin();
      } else if (reply.reason === "terms") {
        // Don't reopen a panel the student has collapsed on every return to the tab.
        if (!askedForTerms) hud.showTerms(() => void send({ type: "welcome:open" }));
      } else {
        startTerminal = Boolean(reply.terminal);
        hud.showMessage(`Не вдалося розпочати спробу: ${reply.message ?? "помилка"}`);
      }
    } finally {
      starting = false;
    }
  }

  // Start as soon as the test page loads; retry once the user logs in (session appears in storage).
  void start();
  const onStorage = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    if (area === "local" && changes.session?.newValue && !attempt && !latched) void start();
  };
  browser.storage.onChanged.addListener(onStorage);
  // The student comes back after accepting the rules in another tab.
  const onReturn = () => {
    if (needsTerms && doc.visibilityState === "visible") void start();
  };
  doc.addEventListener("visibilitychange", onReturn);
  win.addEventListener("focus", onReturn);

  // ---- result detection -------------------------------------------------------
  // 1) Preferred: the "finish test" XHR response relayed by the MAIN-world tap (zno-xhr.content.ts).
  //    Untrusted (any page script can post it) → strict validation + same parser; server re-verifies.
  const onWindowMessage = (event: MessageEvent) => {
    if (latched || event.source !== win || event.origin !== win.location.origin) return;
    if (!isXhrResultMessage(event.data)) return;
    const result = parseZnoXhrResult(event.data.responseText, url);
    if (result) finish(result);
  };
  win.addEventListener("message", onWindowMessage);

  // 2) Fallback: #wrap children are replaced by resultExit() — parse the live DOM.
  let debounce: ReturnType<typeof setTimeout> | null = null;
  const observer = new MutationObserver(() => {
    if (latched) return;
    if (debounce) clearTimeout(debounce);
    debounce = setTimeout(check, RESULT_DEBOUNCE_MS);
  });
  observer.observe(wrap, { childList: true });

  function check() {
    if (latched) return;
    const result = parseZnoResult(doc, url);
    if (result) finish(result);
  }

  function finish(result: ZnoResult) {
    if (latched) return;
    latched = true;
    if (debounce) clearTimeout(debounce);
    if (startTimer) clearTimeout(startTimer);
    observer.disconnect();
    win.removeEventListener("message", onWindowMessage);
    browser.storage.onChanged.removeListener(onStorage);
    doc.removeEventListener("visibilitychange", onReturn);
    win.removeEventListener("focus", onReturn);
    tracker.stop();
    hud.stopTimer();
    void submit(result);
  }

  async function submit(result: ZnoResult) {
    if (!attempt) {
      hud.setState("finished");
      hud.showMessage(
        starting
          ? "Результат не зараховано: спроба ще не встигла розпочатися."
          : needsTerms
            ? "Результат не зараховано: спершу прийми правила на nmt-arena.fun/welcome."
            : tooLate()
              ? "Результат не зараховано: спроба не розпочалася на початку тесту."
              : "Результат не зараховано: спробу не було розпочато. Увійди в НМТ Арену до початку тесту."
      );
      return;
    }
    hud.setState("sending");
    hud.showMessage(`Результат: ${result.score} з ${result.total_questions}. Надсилаю…`);
    await deliver({
      type: "attempt:submit",
      attempt_id: attempt.id,
      score: result.score,
      total_questions: result.total_questions,
      subject_slug: result.subject_slug,
      client_time_spent_seconds: Math.round((Date.now() - attempt.startedAt) / 1000),
      signals: tracker.snapshot()
    });
  }

  async function deliver(payload: Extract<Message, { type: "attempt:submit" }>) {
    let reply: SubmitReply | null = null;
    for (let i = 0; i <= SUBMIT_RETRY_DELAYS.length; i += 1) {
      reply = await send(payload);
      if (reply?.ok) {
        hud.showResult(reply.result);
        return;
      }
      if (reply?.terminal) {
        showFailure(reply.message);
        return;
      }
      if (reply?.reason === "not_connected") break; // resending is pointless until the user signs in
      const delay = SUBMIT_RETRY_DELAYS[i];
      if (delay === undefined) break;
      hud.showMessage("Проблема зі зв’язком, пробую ще раз…");
      await new Promise((r) => setTimeout(r, delay));
    }

    // The background keeps the result and resends it later (sign-in, next test, browser start): show that outcome here too.
    const onSettled = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      const last = area === "local" ? (changes.lastResult?.newValue as LastResult | undefined) : undefined;
      if (last?.attempt_id !== payload.attempt_id) return;
      browser.storage.onChanged.removeListener(onSettled);
      if (last.result) hud.showResult(last.result);
      else showFailure(last.error ?? "помилка");
    };
    browser.storage.onChanged.addListener(onSettled);
    hud.setState("unsent");
    if (reply?.reason === "not_connected") {
      hud.showLogin();
      return;
    }
    hud.showRetry(
      reply?.saved
        ? "Результат збережено, але ще не надіслано. Спробуємо знову автоматично протягом 6 годин."
        : "Не вдалося зберегти результат. Не закривай сторінку й спробуй ще раз.",
      () => {
        browser.storage.onChanged.removeListener(onSettled);
        hud.setState("sending");
        hud.showMessage("Надсилаю результат…");
        void deliver(payload);
      }
    );
  }

  function showFailure(message: string) {
    hud.setState("finished");
    hud.showMessage(`Не вдалося зберегти результат: ${message}`);
  }
}
