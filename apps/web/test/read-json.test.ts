import { describe, expect, it } from "vitest";
import { readJson } from "@/lib/http";

const post = (body: BodyInit | null) => new Request("http://localhost/api", { method: "POST", body, duplex: "half" } as RequestInit);

describe("readJson", () => {
  it("reads normal bodies, including Ukrainian text", async () => {
    expect(await readJson(post(JSON.stringify({ a: "Їжак" })))).toEqual({ a: "Їжак" });
  });

  it("returns undefined for broken or missing JSON", async () => {
    expect(await readJson(post("{"))).toBeUndefined();
    expect(await readJson(post(null))).toBeUndefined();
  });

  it("rejects an oversized body", async () => {
    expect(await readJson(post(`[${"0,".repeat(100_000)}0]`))).toBeUndefined();
  });

  it("stops reading an oversized stream without a declared length", async () => {
    let sent = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1;
        controller.enqueue(new Uint8Array(64 * 1024).fill(48));
      }
    });
    expect(await readJson(post(stream))).toBeUndefined();
    expect(sent).toBeLessThan(10);
  });
});
