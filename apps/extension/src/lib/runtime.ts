import { browser } from "wxt/browser";
import type { Message, ReplyFor } from "./messages";

/** Promise-based message to the background, never throws (returns null when the worker is unavailable). */
export async function send<M extends Message>(message: M): Promise<ReplyFor<M> | null> {
  try {
    return ((await browser.runtime.sendMessage(message)) ?? null) as ReplyFor<M> | null;
  } catch {
    return null;
  }
}

export function detectBrowser(): "chrome" | "firefox" | "safari" | "edge" | "other" {
  const target = import.meta.env.BROWSER;
  if (target === "firefox") return "firefox";
  if (target === "safari") return "safari";
  if (typeof navigator !== "undefined" && /\bEdg\//.test(navigator.userAgent)) return "edge";
  if (target === "chrome") return "chrome";
  return "other";
}
