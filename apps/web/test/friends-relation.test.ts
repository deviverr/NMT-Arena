import { describe, expect, it } from "vitest";
import { friendRelation, groupFriendRows, requestFriendMessage, type FriendRow } from "../lib/friends/relation";

const A = "a";
const B = "b";
const C = "c";
const row = (id: string, requester_id: string, addressee_id: string, status: string): FriendRow => ({ id, requester_id, addressee_id, status });

describe("friendRelation", () => {
  it("returns none without rows", () => {
    expect(friendRelation([], A, B)).toEqual({ kind: "none" });
  });

  it("distinguishes outgoing and incoming requests", () => {
    expect(friendRelation([row("1", A, B, "pending")], A, B)).toEqual({ kind: "outgoing", id: "1" });
    expect(friendRelation([row("1", B, A, "pending")], A, B)).toEqual({ kind: "incoming", id: "1" });
  });

  it("prefers accepted over stray pending rows (legacy duplicates)", () => {
    const rows = [row("1", A, B, "pending"), row("2", B, A, "accepted")];
    expect(friendRelation(rows, A, B)).toEqual({ kind: "friends", id: "2" });
  });

  it("ignores declined rows and other pairs", () => {
    expect(friendRelation([row("1", A, B, "declined"), row("2", A, C, "accepted")], A, B)).toEqual({ kind: "none" });
  });
});

describe("groupFriendRows", () => {
  it("never lists the same person twice when both directions exist", () => {
    const rows = [row("1", A, B, "accepted"), row("2", B, A, "accepted"), row("3", C, A, "pending"), row("4", A, C, "pending")];
    const grouped = groupFriendRows(rows, A);
    expect(grouped.accepted.map((r) => r.id)).toEqual(["1"]);
    // Mutual pending: shown once, as incoming (A can accept it).
    expect(grouped.incoming.map((r) => r.id)).toEqual(["3"]);
    expect(grouped.outgoing).toEqual([]);
  });
});

describe("requestFriendMessage", () => {
  it("explains auto-accept and duplicates", () => {
    expect(requestFriendMessage({ status: "accepted", id: "1", auto_accepted: true, already: false })).toMatch(/тепер друзі/);
    expect(requestFriendMessage({ status: "accepted", id: "1", auto_accepted: false, already: true })).toMatch(/вже друзі/);
    expect(requestFriendMessage({ status: "pending", id: "1", auto_accepted: false, already: true })).toMatch(/уже надіслано/);
    expect(requestFriendMessage({ status: "pending", id: "1", auto_accepted: false, already: false })).toBe("Запит надіслано.");
  });
});
