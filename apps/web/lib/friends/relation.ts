// Pure helpers for the friends feature (shared by API routes, /friends and profile pages).

export type FriendRow = {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: string | null;
};

export type FriendRelation =
  | { kind: "none" }
  | { kind: "friends"; id: string }
  | { kind: "outgoing"; id: string }
  | { kind: "incoming"; id: string };

/** Relation between `me` and `other`, from any rows visible to `me` (extra rows are ignored). */
export function friendRelation(rows: FriendRow[], me: string, other: string): FriendRelation {
  const pair = rows.filter(
    (r) => (r.requester_id === me && r.addressee_id === other) || (r.requester_id === other && r.addressee_id === me)
  );
  // Accepted wins over any stray pending row (pre-dedupe data).
  const accepted = pair.find((r) => r.status === "accepted");
  if (accepted) return { kind: "friends", id: accepted.id };
  const incoming = pair.find((r) => r.status === "pending" && r.addressee_id === me);
  if (incoming) return { kind: "incoming", id: incoming.id };
  const outgoing = pair.find((r) => r.status === "pending" && r.requester_id === me);
  if (outgoing) return { kind: "outgoing", id: outgoing.id };
  return { kind: "none" };
}

/**
 * Splits a user's rows into incoming / outgoing / accepted lists with at most one entry per
 * other person (so legacy duplicate rows never show someone twice).
 */
export function groupFriendRows<T extends FriendRow>(rows: T[], me: string) {
  const byOther = new Map<string, T[]>();
  for (const row of rows) {
    const other = row.requester_id === me ? row.addressee_id : row.requester_id;
    if (row.requester_id !== me && row.addressee_id !== me) continue;
    byOther.set(other, [...(byOther.get(other) ?? []), row]);
  }
  const incoming: T[] = [];
  const outgoing: T[] = [];
  const accepted: T[] = [];
  for (const [other, pair] of byOther) {
    const relation = friendRelation(pair, me, other);
    const row = pair.find((r) => r.id === (relation.kind === "none" ? "" : relation.id));
    if (!row) continue;
    if (relation.kind === "friends") accepted.push(row);
    else if (relation.kind === "incoming") incoming.push(row);
    else if (relation.kind === "outgoing") outgoing.push(row);
  }
  return { incoming, outgoing, accepted };
}

export type RequestFriendResult = { status: "pending" | "accepted"; id: string; auto_accepted: boolean; already: boolean };

/** User-facing Ukrainian message for the result of public.request_friend(). */
export function requestFriendMessage(result: RequestFriendResult): string {
  if (result.auto_accepted) return "Ви тепер друзі! Цей користувач уже надсилав тобі запит.";
  if (result.status === "accepted") return "Ви вже друзі.";
  if (result.already) return "Запит уже надіслано - чекаємо відповіді.";
  return "Запит надіслано.";
}
