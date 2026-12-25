import type { ExtensionSession, MeResponse, SessionResult } from "@nmt-arena/shared";
import type { ExtensionDashboard } from "./dashboard";

/** Signals the content script can observe (fair-play tab signals are added by the background). */
export type { ContentSignals } from "@nmt-arena/zno-tracker";
import type { ContentSignals } from "@nmt-arena/zno-tracker";

export type LastResult = {
  at: number;
  attempt_id?: string;
  test_key: string;
  title?: string;
  score: number;
  total: number;
  result?: SubmitResult;
  error?: string;
};

export type StatusPayload = {
  connected: boolean;
  user: { id: string; username: string } | null;
  me: MeResponse | null;
  fairPlay: boolean;
  lastResult: LastResult | null;
  /** Finished tests of this user that are still waiting to be sent. */
  unsent: number;
  /** гривеньки balance from the cached dashboard (null until the first summary fetch). */
  coins: number | null;
};

/** /api/sessions response (coins_earned / new_coin_balance = гривеньки). */
export type SubmitResult = SessionResult;

export type DashboardReply =
  | { ok: true; dashboard: ExtensionDashboard; fetched_at: number; stale?: boolean }
  | { ok: false; reason: "not_connected" | "error"; message?: string; dashboard?: ExtensionDashboard };

export type Message =
  | { type: "auth:session"; session: ExtensionSession }
  | { type: "auth:logout" }
  | { type: "status:get"; refreshMe?: boolean }
  | { type: "login:open"; provider?: "google" | "discord" }
  | { type: "welcome:open" }
  | { type: "dashboard:get"; refresh?: boolean }
  | { type: "fairplay:changed" }
  | { type: "attempt:start"; test_url: string; question_count?: number; title?: string }
  | {
      type: "attempt:submit";
      attempt_id: string;
      score: number;
      total_questions: number;
      subject_slug?: string;
      client_time_spent_seconds?: number;
      signals: ContentSignals;
    }
  | { type: "unsent:retry" };

export type AttemptStartReply =
  | { ok: true; attempt_id: string; started_at: number }
  /** `terms`: the student has not accepted the rules on the website yet. */
  | { ok: false; reason: "not_connected" | "terms" | "error"; message?: string; terminal?: boolean };

export type SubmitReply =
  | { ok: true; result: SubmitResult }
  /** `saved`: the result is stored and will be resent later. */
  | { ok: false; reason: "not_connected" | "error"; message: string; terminal: boolean; saved?: boolean };

export type ReplyFor<M extends Message> = M extends { type: "status:get" }
  ? StatusPayload
  : M extends { type: "dashboard:get" }
    ? DashboardReply
    : M extends { type: "attempt:start" }
    ? AttemptStartReply
    : M extends { type: "attempt:submit" }
      ? SubmitReply
      : { ok: boolean; message?: string };
