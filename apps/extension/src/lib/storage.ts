import { browser } from "wxt/browser";
import type { ExtensionSession, MeResponse, SessionSubmission } from "@nmt-arena/shared";
import type { ExtensionDashboard } from "./dashboard";
import type { LastResult } from "./messages";

export type Theme = "system" | "light" | "dark";

export type FairPlayState = {
  ai_tabs_open: string[];
  ai_tab_switches: number;
  ai_tab_ms: number;
  /** timestamp an AI tab became the focused tab, null when not on an AI tab */
  ai_active_since: number | null;
};

export type AttemptState = {
  attempt_id: string;
  user_id: string;
  tab_id: number;
  test_url: string;
  test_key: string;
  title?: string;
  started_at: number;
  fair_play: boolean;
  fp: FairPlayState;
};

/** A finished test the server hasn't given a final answer for yet. */
export type UnsentResult = {
  user_id: string;
  test_key: string;
  title?: string;
  started_at: number;
  last_try_at: number;
  /** 409 answers so far. */
  conflicts: number;
  payload: SessionSubmission;
};

export type StorageShape = {
  session?: ExtensionSession;
  me?: MeResponse & { fetched_at: number };
  lastResult?: LastResult;
  attempts?: Record<string, AttemptState>;
  /** By attempt id; survives the tab, the worker and a sign-out. */
  unsent?: Record<string, UnsentResult>;
  onboarded?: boolean;
  /** Cached GET /api/extension/summary (popup tabs, гривеньки balance). */
  dashboard?: ExtensionDashboard & { fetched_at: number; user_id: string };
  /** Popup + HUD colour theme (beta setting). */
  theme?: Theme;
};

export async function getStore<K extends keyof StorageShape>(key: K): Promise<StorageShape[K]> {
  const value = await browser.storage.local.get(key);
  return (value as StorageShape)[key];
}

export async function setStore<K extends keyof StorageShape>(key: K, value: StorageShape[K]): Promise<void> {
  await browser.storage.local.set({ [key]: value });
}

export async function removeStore(...keys: (keyof StorageShape)[]): Promise<void> {
  await browser.storage.local.remove(keys);
}
