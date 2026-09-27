import { browser } from "wxt/browser";
import { send } from "../lib/runtime";
import { isXhrResultMessage } from "../lib/xhr";
import { parseZnoResult, parseZnoXhrResult, type ZnoResult } from "./detector";
import { ArenaHUD } from "./hud";
import { SignalTracker, type Distraction } from "./signals";
import { looksLikeTestPage, parseTestPage } from "./testPage";

const NUDGE = "Повернись до тесту — відволікання зменшує XP";
const RESULT_DEBOUNCE_MS = 500;
const SUBMIT_RETRY_DELAYS = [3000, 10000];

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
  let latched = false;

  hud.setState("active");
  hud.setStarted(Date.now());

  const tracker = new SignalTracker(doc, win, (kind: Distraction | "answer" | "return") => {
    if (latched) return;
    switch (kind) {
      case "return":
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
        if (!attempt && !starting && !startTerminal) void start();
        break;
      default:
        break;
    }
  });
  tracker.start();

  async function start() {
    if (attempt || starting || latched) return;
    starting = true;
    try {
      const reply = await send({ type: "attempt:start", test_url: url, question_count: info!.question_count, title: info!.title });
      if (!reply) {
        hud.showMessage("Розширення перезапускається — онови сторінку.");
        return;
      }
      if (reply.ok) {
        attempt = { id: reply.attempt_id, startedAt: reply.started_at };
        hud.setStarted(reply.started_at);
        hud.showMessage("Спробу розпочато. Результат зарахується автоматично.");
      } else if (reply.reason === "not_connected") {
        hud.showLogin();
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
    observer.disconnect();
    win.removeEventListener("message", onWindowMessage);
    browser.storage.onChanged.removeListener(onStorage);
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
          : "Результат не зараховано: спробу не було розпочато. Увійди в НМТ Арену до початку тесту."
      );
      return;
    }
    hud.setState("sending");
    hud.showMessage(`Результат: ${result.score} з ${result.total_questions}. Надсилаю…`);
    const payload = {
      type: "attempt:submit" as const,
      attempt_id: attempt.id,
      score: result.score,
      total_questions: result.total_questions,
      subject_slug: result.subject_slug,
      client_time_spent_seconds: Math.round((Date.now() - attempt.startedAt) / 1000),
      signals: tracker.snapshot()
    };
    for (let i = 0; i <= SUBMIT_RETRY_DELAYS.length; i += 1) {
      const reply = await send(payload);
      if (reply?.ok) {
        hud.showResult(reply.result);
        return;
      }
      if (reply && reply.terminal) {
        hud.setState("finished");
        if (reply.reason === "not_connected") hud.showLogin();
        else hud.showMessage(`Не вдалося зберегти результат: ${reply.message}`);
        return;
      }
      const delay = SUBMIT_RETRY_DELAYS[i];
      if (delay === undefined) break;
      hud.showMessage("Проблема зі зв’язком, пробую ще раз…");
      await new Promise((r) => setTimeout(r, delay));
    }
    hud.setState("finished");
    hud.showMessage("Не вдалося зберегти результат. Перевір інтернет-з’єднання.");
  }
}
