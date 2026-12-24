import { sessionResultSchema } from "@nmt-arena/shared";
import { UNSENT_TTL_MS, isFinalSubmitStatus } from "@nmt-arena/zno-tracker";
import { HttpError, apiFetch } from "./auth";
import { API_URL } from "./config";
import type { LastResult, SubmitReply } from "./messages";
import { getStore, setStore, type UnsentResult } from "./storage";

/** The worker wakes up often; automatic resends stay well under the server's rate limit. */
const AUTO_RETRY_GAP_MS = 60_000;

let lock: Promise<unknown> = Promise.resolve();
function mutateUnsent(fn: (unsent: Record<string, UnsentResult>) => void): Promise<void> {
  const run = lock.then(async () => {
    const unsent = { ...((await getStore("unsent")) ?? {}) };
    fn(unsent);
    await setStore("unsent", unsent);
  });
  lock = run.catch(() => undefined);
  return run;
}

/** Stores a finished test before the first send, so a dead worker or a closed tab can't lose it. */
export function saveUnsent(item: UnsentResult) {
  return mutateUnsent((unsent) => {
    unsent[item.payload.attempt_id] = item;
  });
}

type Outcome = Pick<LastResult, "result" | "error">;

const isExpired = (item: UnsentResult) => Date.now() - item.started_at > UNSENT_TTL_MS;

export async function hasUnsent(attemptId: string) {
  return Boolean((await getStore("unsent"))?.[attemptId]);
}

export async function countUnsent(userId: string | undefined) {
  return Object.values((await getStore("unsent")) ?? {}).filter((item) => item.user_id === userId && !isExpired(item)).length;
}

const sending = new Map<string, Promise<SubmitReply>>();

/** Sends one stored result. Parallel calls for the same attempt share a single request. */
export function sendUnsent(attemptId: string): Promise<SubmitReply> {
  let run = sending.get(attemptId);
  if (!run) {
    run = deliver(attemptId).finally(() => sending.delete(attemptId));
    sending.set(attemptId, run);
  }
  return run;
}

/** Resends everything stored for the signed-in user; returns how many results were accepted. */
export async function flushUnsent(force: boolean): Promise<number> {
  let sent = 0;
  for (const [id, item] of Object.entries((await getStore("unsent")) ?? {})) {
    if (!force && !isExpired(item) && Date.now() - item.last_try_at < AUTO_RETRY_GAP_MS) continue;
    if ((await sendUnsent(id)).ok) sent += 1;
  }
  return sent;
}

async function deliver(attemptId: string): Promise<SubmitReply> {
  const item = (await getStore("unsent"))?.[attemptId];
  if (!item) return settledReply(attemptId);
  if (isExpired(item)) return settle(item, { error: "Минуло понад 6 годин від початку тесту, тож результат уже не зарахувати." });

  const session = await getStore("session");
  if (!session) return notConnected();
  if (session.user.id !== item.user_id) {
    return { ok: false, reason: "error", message: "Цей тест пройдено з іншого акаунта. Увійди в нього, щоб зарахувати результат.", terminal: false, saved: true };
  }

  await mutateUnsent((unsent) => {
    if (unsent[attemptId]) unsent[attemptId] = { ...item, last_try_at: Date.now() };
  });
  try {
    const raw = await apiFetch(`${API_URL}/api/sessions`, { method: "POST", body: JSON.stringify(item.payload) });
    return await settle(item, { result: sessionResultSchema.parse(raw) });
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 0;
    if (isFinalSubmitStatus(status, item.conflicts)) return settle(item, { error: (error as HttpError).message });
    if (status === 401 && !(await getStore("session"))) return notConnected();
    if (status === 409) {
      await mutateUnsent((unsent) => {
        const current = unsent[attemptId];
        if (current) unsent[attemptId] = { ...current, conflicts: current.conflicts + 1 };
      });
    }
    return { ok: false, reason: "error", message: "Немає зв’язку із сервером.", terminal: false, saved: true };
  }
}

const notConnected = (): SubmitReply => ({
  ok: false,
  reason: "not_connected",
  message: "Потрібно знову увійти в NMT Arena.",
  terminal: false,
  saved: true
});

/** Final answer: publish it for the popup and the test page, then forget the stored payload. */
async function settle(item: UnsentResult, outcome: Outcome): Promise<SubmitReply> {
  const { attempt_id, score, total_questions } = item.payload;
  // Another account's outcome is not this user's "last session".
  if ((await getStore("session"))?.user.id === item.user_id) {
    await setStore("lastResult", { at: Date.now(), attempt_id, test_key: item.test_key, title: item.title, score, total: total_questions, ...outcome });
  }
  await mutateUnsent((unsent) => {
    delete unsent[attempt_id];
  });
  return finalReply(outcome);
}

/** Reply for an attempt that already has its final answer (e.g. a background resend got there first). */
async function settledReply(attemptId: string): Promise<SubmitReply> {
  const last = await getStore("lastResult");
  return finalReply(last?.attempt_id === attemptId ? last : {});
}

function finalReply({ result, error }: Outcome): SubmitReply {
  if (result) return { ok: true, result };
  return { ok: false, reason: "error", message: error ?? "Спробу не знайдено або вже надіслано.", terminal: true };
}
