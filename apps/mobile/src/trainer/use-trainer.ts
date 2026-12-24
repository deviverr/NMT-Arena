import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import * as Application from "expo-application";
import {
  attemptStartResponseSchema,
  integritySignalsSchema,
  sessionResultSchema,
  sessionSubmissionSchema,
  type SessionResult
} from "@nmt-arena/shared";
import type { ZnoResult } from "@nmt-arena/zno-tracker";
import { ApiError, api } from "@/lib/api";
import type { PageMessage } from "./protocol";
import { awayEnd, awayStart, emptyAway, mergeAppSignals, type AppAway } from "./signals";

export type TrainerPhase =
  | "browsing" // any zno.osvita.ua page that is not a supported test
  | "unsupported" // topic / list page: looks like a test, no XP
  | "login" // test page, not signed in
  | "starting"
  | "active"
  | "sending"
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

const RETRY_DELAYS = [3000, 10000];
const browser = Platform.OS === "ios" ? "ios-app" : "android-app";

/**
 * App-side counterpart of the extension's content controller + background worker:
 * starts a server attempt when a test page opens, collects the injected tracker's signals,
 * adds app-background time, and submits the parsed result to /api/sessions.
 */
export function useTrainer(signedIn: boolean, onFinished?: () => void) {
  const [state, setState] = useState<TrainerState>(initial);
  const attempt = useRef<{ id: string; startedAt: number; url: string } | null>(null);
  const page = useRef<{ url: string; title?: string; count?: number } | null>(null);
  const starting = useRef(false);
  const latched = useRef(false);
  const away = useRef<AppAway>(emptyAway());
  const answered = useRef(new Set<number>());
  const patch = (next: Partial<TrainerState>) => setState((s) => ({ ...s, ...next }));

  // App backgrounding during an active attempt counts like leaving the test tab.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (status) => {
      if (!attempt.current || latched.current) return;
      const now = Date.now();
      if (status === "active") {
        if (away.current.since !== null) {
          away.current = awayEnd(away.current, now);
          setState((s) => ({ ...s, distractions: s.distractions + 1, message: "Повернись до тесту — відволікання зменшує XP" }));
        }
      } else if (status === "background") {
        away.current = awayStart(away.current, now);
      }
    });
    return () => sub.remove();
  }, []);

  const start = useCallback(async () => {
    const current = page.current;
    if (!current || attempt.current || starting.current || latched.current) return;
    if (!signedIn) {
      patch({ phase: "login", message: "Увійди в НМТ Арену, щоб тест приніс XP." });
      return;
    }
    starting.current = true;
    patch({ phase: "starting", message: null });
    try {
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
      if (page.current?.url !== current.url) return; // navigated away meanwhile
      const startedAt = Date.now();
      attempt.current = { id: attempt_id, startedAt, url: current.url };
      away.current = emptyAway();
      patch({ phase: "active", startedAt, message: "Спробу розпочато. Результат зарахується автоматично." });
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 0;
      patch({
        phase: status === 401 ? "login" : "error",
        message: status === 401 ? "Сесія завершилась — увійди знову." : `Не вдалося розпочати спробу: ${error instanceof Error ? error.message : "помилка"}`
      });
    } finally {
      starting.current = false;
    }
  }, [signedIn]);

  const submit = useCallback(
    async (result: ZnoResult, pageSignals: Extract<PageMessage, { type: "result" }>["signals"]) => {
      const current = attempt.current;
      if (!current) {
        patch({ phase: "done", message: "Результат не зараховано: спробу не було розпочато. Увійди до початку тесту." });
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
      for (let i = 0; i <= RETRY_DELAYS.length; i += 1) {
        try {
          const response = sessionResultSchema.parse(await api("/api/sessions", { method: "POST", body: payload.data }));
          attempt.current = null;
          patch({ phase: "done", message: null, result: { ...response, score: result.score, total: result.total_questions } });
          onFinished?.();
          return;
        } catch (error) {
          const status = error instanceof ApiError ? error.status : 0;
          const terminal = status >= 400 && status < 500 && status !== 429;
          if (terminal) {
            attempt.current = null;
            patch({ phase: status === 401 ? "login" : "error", message: `Не вдалося зберегти результат: ${error instanceof Error ? error.message : "помилка"}` });
            return;
          }
          const delay = RETRY_DELAYS[i];
          if (delay === undefined) break;
          patch({ message: "Проблема зі зв’язком, пробую ще раз…" });
          await new Promise((r) => setTimeout(r, delay));
        }
      }
      patch({ phase: "error", message: "Не вдалося зберегти результат. Перевір інтернет-з’єднання." });
    },
    [onFinished]
  );

  const onPageMessage = useCallback(
    (message: PageMessage) => {
      switch (message.type) {
        case "page": {
          if (latched.current || page.current?.url !== message.url) {
            // New page: an unsubmitted attempt stays on the server and simply expires.
            attempt.current = null;
            latched.current = false;
            answered.current = new Set();
          }
          if (message.test) {
            page.current = { url: message.url, title: message.test.title, count: message.test.question_count };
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
            if (message.question) answered.current.add(message.question);
            patch({ answered: answered.current.size });
            if (!attempt.current && !starting.current) void start();
          } else if (message.kind === "paste") {
            setState((s) => ({ ...s, distractions: s.distractions + 1, message: "Вставлення тексту під час тесту зменшує XP" }));
          } else if (message.kind === "ai-extension") {
            patch({ aiWarning: true, message: "Виявлено ШІ-помічник на сторінці — сесію можуть не зарахувати" });
          } else if (message.kind === "hidden" || message.kind === "blur") {
            setState((s) => ({ ...s, distractions: s.distractions + 1 }));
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

  // Signing in while a test page is open starts the attempt right away.
  useEffect(() => {
    if (signedIn && page.current && !attempt.current && !latched.current) void start();
  }, [signedIn, start]);

  const dismissResult = useCallback(() => patch({ result: null }), []);

  return { state, onPageMessage, dismissResult };
}
