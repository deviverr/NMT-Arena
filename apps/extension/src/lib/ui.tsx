import { useCallback, useEffect, useState } from "react";
import { browser } from "wxt/browser";
import type { StatusPayload } from "./messages";
import { send } from "./runtime";

export const FAIR_PLAY_TEXT =
  "Режим чесної гри: розширення бачить лише, чи відкриті вкладки ШІ-сервісів під час тесту, не читає їх вміст";

export function useStatus(refreshMe: boolean) {
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const reload = useCallback(async (refresh = false) => {
    const next = await send({ type: "status:get", refreshMe: refresh });
    if (next) setStatus(next);
  }, []);
  useEffect(() => {
    void reload(false).then(() => (refreshMe ? reload(true) : undefined));
    const onChanged = (_changes: unknown, area: string) => {
      if (area === "local") void reload(false);
    };
    browser.storage.onChanged.addListener(onChanged);
    const onPerm = () => void reload(false);
    browser.permissions.onAdded?.addListener(onPerm);
    browser.permissions.onRemoved?.addListener(onPerm);
    return () => {
      browser.storage.onChanged.removeListener(onChanged);
      browser.permissions.onAdded?.removeListener(onPerm);
      browser.permissions.onRemoved?.removeListener(onPerm);
    };
  }, [reload, refreshMe]);
  return { status, reload };
}

/** Must be called directly from a click handler (user gesture) for permissions.request. */
export async function setFairPlay(enabled: boolean): Promise<boolean> {
  try {
    if (enabled) await browser.permissions.request({ permissions: ["tabs"] });
    else await browser.permissions.remove({ permissions: ["tabs"] });
  } catch {
    /* user dismissed / unsupported */
  }
  const granted = await browser.permissions.contains({ permissions: ["tabs"] }).catch(() => false);
  await send({ type: "fairplay:changed" });
  return granted;
}

export function FairPlayToggle({
  enabled,
  onChange,
  className = "row"
}: {
  enabled: boolean;
  onChange: (v: boolean) => void;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <label className={className} style={{ alignItems: "flex-start" }}>
      <span>
        <strong>Режим чесної гри</strong>
        <br />
        <span className="muted" style={{ fontSize: 12 }}>
          Розширення бачить лише, чи відкриті вкладки ШІ-сервісів під час тесту, не читає їх вміст. Чесні сесії отримують позначку «чесна гра».
        </span>
      </span>
      <input
        type="checkbox"
        className="switch"
        role="switch"
        aria-checked={enabled}
        aria-label={FAIR_PLAY_TEXT}
        checked={enabled}
        disabled={busy}
        onChange={(e) => {
          const want = e.currentTarget.checked;
          setBusy(true);
          void setFairPlay(want).then((granted) => {
            setBusy(false);
            onChange(granted);
          });
        }}
      />
    </label>
  );
}
