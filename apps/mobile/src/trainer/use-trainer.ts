import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import * as Application from "expo-application";
import {
  attemptStartResponseSchema,
  integritySignalsSchema,
  sessionSubmissionSchema,
  type SessionResult
} from "@nmt-arena/shared";
import { START_RETRY_DELAYS, SUBMIT_RETRY_DELAYS, TOO_LATE_MESSAGE_UA, isTooLateToStart, type ZnoResult } from "@nmt-arena/zno-tracker";
import { ApiError, api } from "@/lib/api";
import type { PageMessage } from "./protocol";
import { awayEnd, awayRestart, awayStart, emptyAway, mergeAppSignals, type AppAway } from "./signals";
import { flushUnsent, onUnsentSettled, saveUnsent, sendUnsent } from "./unsent";

export type TrainerPhase =
  | "browsing" // any zno.osvita.ua page that is not a supported test
  | "unsupported" // topic / list page: looks like a test, no XP
  | "login" // test page, not signed in
  | "starting"
  | "active"
  | "sending"
  | "unsent" // finished and stored, but the server couldn't be reached
  | "done"
  | "error";

export type TrainerState = {
  phase: TrainerPhase;
  title: string | null;
  questionCount: number | null;
  answered: number;
  startedAt: number | null;
  distractions: number;
  aiWarning: boolean;
  message: string | null;
  result: (SessionResult & { score: number; total: number }) | null;
};

const initial: TrainerState = {
  phase: "browsing",
  title: null,
  questionCount: null,
  answered: 0,
  startedAt: null,
  distractions: 0,
  aiWarning: false,
  message: null,
  result: null
};

const browser = Platform.OS === "ios" ? "ios-app" : "android-app";

/**
 * App-side counterpart of the extension's content controller + background worker:
 * starts a server attempt when a test page opens, collects the injected tracker's signals,
 * adds app-background time, and submits the parsed result to /api/sessions.
 */
export function useTrainer(userId: string | null, onFinished?: () => void) {
  const [state, setState] = useState<TrainerState>(initial);
  const attempt = useRef<{ id: string; userId: string; startedAt: number; url: string } | null>(null);
  const page = useRef<{ url: string; title?: string; count?: number } | null>(null);
  /** URL of the test page whose attempt is being started. */
  const starting = useRef<string | null>(null);
  const user = useRef(userId);
  const latched = useRef(false);
  const away = useRef<AppAway>(emptyAway());
  const answered = useRef(new Set<number>());
  const firstAnswerAt = useRef<number | null>(null);
  /** The last start failed on the network or the server, so it is worth repeating. */
  const startFailed = useRef(false);
  const startRetries = useRef(0);
  const [startRetry, setStartRetry] = useState<{ delay: number } | null>(null);
  const patch = (next: Partial<TrainerState>) => setState((s) => ({ ...s, ...next }));

  useEffect(() => {
    user.current = userId;
  }, [userId]);

  // App backgrounding during a test counts like leaving the test tab (from the first answer on).
  useEffect(() => {
    const sub = AppState.addEventListener("change", (status) => {
      const now = Date.now();
      if (status === "active") {
        if (away.current.since !== null) {
          away.current = awayEnd(away.current, now);
          if (page.current && !latched.current && answered.current.size) setState((s) => ({ ...s, distractions: s.distractions + 1, message: "Повернись до тесту — відволікання зменшує XP" }));
        }
      } else if (status === "background") {
        away.current = awayStart(away.current, now);
      }
    });
    return () => sub.remove();
  }, []);

  const start = useCallback(async () => {
    const current = page.current;
    if (!current || attempt.current || starting.current === current.url || latched.current) return;
    if (!userId) {
      patch({ phase: "login", message: "Увійди в НМТ Арену, щоб тест приніс XP." });
      return;
    }
    if (isTooLateToStart(firstAnswerAt.current, Date.now())) {
      startFailed.current = false;
      patch({ phase: "error", message: TOO_LATE_MESSAGE_UA });
      return;
    }
    starting.current = current.url;
    startFailed.current = false;
    setStartRetry(null);
    patch({ phase: "starting", message: null });
    try {
      // First, or the server could hand out the unsent test's attempt again.
      await flushUnsent(userId);
      const raw = await api("/api/attempts/start", {
        method: "POST",
        body: {
          test_url: current.url.split("#")[0],
          question_count: current.count && current.count >= 3 && current.count <= 200 ? current.count : undefined,
          title: current.title?.slice(0, 200) || undefined,
          client_version: Application.nativeApplicationVersion ?? undefined,
          browser,
          fair_play: false
        }
      });
      attemptStartResponseSchema.parse(raw);
      const { attempt_id } = raw as { attempt_id: string };
      if (page.current?.url !== current.url || latched.current) return; // navigated away or finished meanwhile
      const startedAt = Date.now();
      attempt.current = { id: attempt_id, userId, startedAt, url: current.url };
      away.current = awayRestart(away.current, startedAt);
      setState((s) => ({ ...s, phase: "active", startedAt, message: s.message ?? "Спробу розпочато. Результат зарахується автоматично." }));
    } catch (error) {
      if (page.current?.url !== current.url || latched.current) return;
      const status = error instanceof ApiError ? error.status : 0;
      startFailed.current = status === 0 || status === 429 || status >= 500;
      const delay = startFailed.current ? START_RETRY_DELAYS[startRetries.current++] : undefined;
      if (delay !== undefined) setStartRetry({ delay });
      patch({
        phase: status === 401 ? "login" : "error",
        message: status === 401 ? "Сесія завершилась — увійди знову." : `Не вдалося розпочати спробу: ${error instanceof Error ? error.message : "помилка"}`
      });
    } finally {
      if (starting.current === current.url) starting.current = null;
    }
  }, [userId]);

  // Final answers, whoever sent the result (this screen, app start, return to the app).
  useEffect(
    () =>
      onUnsentSettled((item, outcome) => {
        const { attempt_id, score, total_questions } = item.payload;
        if (!latched.current || attempt.current?.id !== attempt_id) {
          if (outcome.status === "sent") patch({ message: `Попередній результат зараховано: +${outcome.result.xp_earned} XP` });
        } else if (outcome.status === "sent") {
          patch({ phase: "done", message: null, result: { ...outcome.result, score, total: total_questions } });
          onFinished?.();
        } else {
          patch({ phase: "error", message: `Не вдалося зберегти результат: ${outcome.message}` });
        }
      }),
    [onFinished]
  );

  const deliver = useCallback(async (current: { id: string; userId: string }) => {
    const patchIfShown = (next: Partial<TrainerState>) => {
      if (latched.current && attempt.current?.id === current.id) patch(next);
    };
    for (let i = 0; i <= SUBMIT_RETRY_DELAYS.length && user.current === current.userId; i += 1) {
      if ((await sendUnsent(current.id)).status !== "retry") return; // shown by the listener above
      const delay = SUBMIT_RETRY_DELAYS[i];
      if (delay === undefined) break;
      patchIfShown({ message: "Проблема зі зв’язком, пробую ще раз…" });
      await new Promise((r) => setTimeout(r, delay));
    }
    if (user.current === current.userId) {
      patchIfShown({ phase: "unsent", message: "Результат збережено, але ще не надіслано. Спробуємо знову автоматично протягом 6 годин." });
    } else {
      patchIfShown({ phase: "login", message: "Результат збережено. Увійди у свій акаунт, щоб зарахувати його." });
    }
  }, []);

  const retry = useCallback(() => {
    if (!attempt.current) return;
    patch({ phase: "sending", message: "Надсилаю результат…" });
    void deliver(attempt.current);
  }, [deliver]);

  const submit = useCallback(
    async (result: ZnoResult, pageSignals: Extract<PageMessage, { type: "result" }>["signals"]) => {
      const current = attempt.current;
      if (!current) {
        patch({ phase: "done", message: userId ? "Результат не зараховано: спроба не розпочалася на початку тесту." : "Результат не зараховано: увійди в НМТ Арену до початку тесту." });
        return;
      }
      patch({ phase: "sending", message: `Результат: ${result.score} з ${result.total_questions}. Надсилаю…` });
      const now = Date.now();
      const signals = integritySignalsSchema.safeParse({
        ...mergeAppSignals(pageSignals, away.current, now),
        fair_play: false,
        ai_tabs_open: [],
        ai_tab_switches: 0,
        ai_tab_ms: 0
      });
      const payload = sessionSubmissionSchema.safeParse({
        attempt_id: current.id,
        score: result.score,
        total_questions: result.total_questions,
        client_time_spent_seconds: Math.round((now - current.startedAt) / 1000),
        subject_slug: result.subject_slug,
        signals: signals.success ? signals.data : undefined
      });
      if (!payload.success) {
        patch({ phase: "error", message: "Некоректні дані результату." });
        return;
      }
      await saveUnsent({ user_id: current.userId, started_at: current.startedAt, conflicts: 0, payload: payload.data });
      await deliver(current);
    },
    [deliver, userId]
  );

  const onPageMessage = useCallback(
    (message: PageMessage) => {
      switch (message.type) {
        case "page": {
          if (latched.current || page.current?.url !== message.url) {
            // New page: an unsubmitted attempt stays on the server and simply expires.
            attempt.current = null;
            latched.current = false;
          }
          if (!attempt.current) {
            // A (re)loaded page starts without answers.
            answered.current = new Set();
            firstAnswerAt.current = null;
            startFailed.current = false;
            startRetries.current = 0;
            setStartRetry(null);
          }
          if (message.test) {
            page.current = { url: message.url, title: message.test.title, count: message.test.question_count };
            if (attempt.current) {
              patch({ phase: "active" }); // same test reloaded: its attempt goes on
              return;
            }
            setState({ ...initial, phase: "starting", title: message.test.title ?? null, questionCount: message.test.question_count ?? null });
            void start();
          } else {
            page.current = null;
            setState({
              ...initial,
              phase: message.looksLikeTest ? "unsupported" : "browsing",
              message: message.looksLikeTest ? "XP нараховується за пробні тести НМТ/ЗНО (сторінки виду zno.osvita.ua/предмет/номер/)." : null
            });
          }
          return;
        }
        case "signal": {
          if (latched.current || !page.current) return;
          if (message.kind === "answer") {
            if (!answered.current.size) away.current = awayRestart(away.current, Date.now());
            if (message.question) answered.current.add(message.question);
            patch({ answered: answered.current.size });
            firstAnswerAt.current ??= Date.now();
            if (!attempt.current && (startFailed.current || !isTooLateToStart(firstAnswerAt.current, Date.now()))) void start();
          } else if (message.kind === "paste") {
            setState((s) => ({ ...s, distractions: s.distractions + 1, message: "Вставлення тексту під час тесту зменшує XP" }));
          } else if (message.kind === "ai-extension") {
            patch({ aiWarning: true, message: "Виявлено ШІ-помічник на сторінці — сесію можуть не зарахувати" });
          } else if (message.kind === "hidden" || message.kind === "blur") {
            if (answered.current.size) setState((s) => ({ ...s, distractions: s.distractions + 1 }));
          }
          return;
        }
        case "result": {
          if (latched.current || !page.current || message.url !== page.current.url) return;
          latched.current = true;
          void submit(message.result, message.signals);
          return;
        }
      }
    },
    [start, submit]
  );

  useEffect(() => {
    if (!startRetry) return;
    const timer = setTimeout(() => void start(), startRetry.delay);
    return () => clearTimeout(timer);
  }, [startRetry, start]);

  // Signing in while a test page is open starts the attempt right away.
  useEffect(() => {
    if (userId && page.current && !attempt.current && !latched.current) void start();
  }, [userId, start]);

  const dismissResult = useCallback(() => patch({ result: null }), []);

  return { state, onPageMessage, dismissResult, retry };
}
