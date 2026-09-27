"use client";

import { useMemo, useState } from "react";
import { Copy, QrCode } from "lucide-react";

export function SharePanel({ title, url, code }: { title: string; url: string; code?: string }) {
  const [copied, setCopied] = useState(false);
  const qrUrl = useMemo(() => `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(url)}`, [url]);

  async function copy() {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className="rounded-2xl border border-line bg-card p-4">
      <div className="flex items-center gap-2">
        <QrCode className="size-5 text-accent" />
        <h3 className="font-black">{title}</h3>
      </div>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
        <img src={qrUrl} alt="" width={120} height={120} className="size-28 rounded-xl bg-card p-2" />
        <div className="min-w-0 flex-1">
          {code && <p className="font-mono text-2xl font-black tracking-widest">{code}</p>}
          <p className="truncate text-sm text-subtle">{url}</p>
          <button type="button" onClick={copy} className="arena-button-secondary mt-3 text-sm">
            <Copy className="size-4" />
            {copied ? "Скопійовано" : "Скопіювати"}
          </button>
        </div>
      </div>
    </div>
  );
}
