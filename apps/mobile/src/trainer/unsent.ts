import { sessionResultSchema, type SessionResult, type SessionSubmission } from "@nmt-arena/shared";
import { UNSENT_TTL_MS, isFinalSubmitStatus } from "@nmt-arena/zno-tracker";
import { ApiError, api } from "@/lib/api";
import { secureStorage } from "@/lib/secure-storage";

/** A finished test the server hasn't given a final answer for yet; it survives an app restart. */
export type UnsentResult = {
  user_id: string;
  started_at: number;
  /** 409 answers so far. */
  conflicts: number;
  payload: SessionSubmission;
};

export type SubmitOutcome =
  | { status: "sent"; result: SessionResult }
  | { status: "final"; message: string } // the server will never accept it: dropped
  | { status: "retry" } // still stored
  | { status: "gone" }; // settled by an earlier send

type Settled = Extract<SubmitOutcome, { status: "sent" | "final" }>;
type Listener = (item: UnsentResult, outcome: Settled) => void;

const KEY = "nmt.unsent";
let items: Promise<UnsentResult[]> | null = null;
let writes: Promise<unknown> = Promise.resolve();

function load(): Promise<UnsentResult[]> {
  items ??= secureStorage
    .getItem(KEY)
    .then((raw) => {
      const list: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? (list as UnsentResult[]) : [];
    })
    .catch(() => []);
  return items;
}

/** The list in memory is the truth while the app runs; storage only has to catch up in order. */
async function update(fn: (list: UnsentResult[]) => UnsentResult[]) {
  const next = load().then(fn);
  items = next;
  writes = writes
    .then(async () => {
      const list = await next;
      await (list.length ? secureStorage.setItem(KEY, JSON.stringify(list)) : secureStorage.removeItem(KEY));
    })
    .catch(() => undefined);
  await writes;
}

const idOf = (item: UnsentResult) => item.payload.attempt_id;

/** Stores a finished test before the first send. The first result of an attempt is the one that counts. */
export const saveUnsent = (item: UnsentResult) => update((list) => (list.some((i) => idOf(i) === idOf(item)) ? list : [...list, item]));

const listeners = new Set<Listener>();
/** Called once per result when it gets its final answer, whoever sent it. */
export function onUnsentSettled(listener: Listener) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

const sending = new Map<string, Promise<SubmitOutcome>>();

/** Sends one stored result. Parallel calls for the same attempt share a single request. */
export function sendUnsent(attemptId: string): Promise<SubmitOutcome> {
  let run = sending.get(attemptId);
  if (!run) {
    run = deliver(attemptId).finally(() => sending.delete(attemptId));
    sending.set(attemptId, run);
  }
  return run;
}

/** Resends everything stored for this user (app start, sign-in, return to the app, next test). */
export async function flushUnsent(userId: string) {
  for (const item of await load()) {
    if (item.user_id === userId || isExpired(item)) await sendUnsent(idOf(item));
  }
}

const isExpired = (item: UnsentResult) => Date.now() - item.started_at > UNSENT_TTL_MS;

async function deliver(attemptId: string): Promise<SubmitOutcome> {
  const item = (await load()).find((i) => idOf(i) === attemptId);
  if (!item) return { status: "gone" };
  if (isExpired(item)) return settle(item, { status: "final", message: "Минуло понад 6 годин від початку тесту, тож результат уже не зарахувати." });
  try {
    const result = sessionResultSchema.parse(await api("/api/sessions", { method: "POST", body: item.payload }));
    return await settle(item, { status: "sent", result });
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 0;
    if (isFinalSubmitStatus(status, item.conflicts)) return settle(item, { status: "final", message: (error as ApiError).message });
    if (status === 409) await update((list) => list.map((i) => (idOf(i) === attemptId ? { ...i, conflicts: i.conflicts + 1 } : i)));
    return { status: "retry" };
  }
}

async function settle(item: UnsentResult, outcome: Settled): Promise<SubmitOutcome> {
  await update((list) => list.filter((i) => idOf(i) !== idOf(item)));
  for (const listener of listeners) listener(item, outcome);
  return outcome;
}
