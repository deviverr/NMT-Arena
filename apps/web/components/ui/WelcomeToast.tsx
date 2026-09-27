"use client";

import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";

// Shows a one-off success toast after login/signup. The auth callback may pass
// welcome=1 through /profile/me, which resolves to the canonical profile route.
export function WelcomeToast({ show }: { show: boolean }) {
  const [visible, setVisible] = useState(show);

  useEffect(() => {
    if (!show) return;
    // Remove ?welcome=1 so a refresh doesn't re-trigger the toast.
    const url = new URL(window.location.href);
    url.searchParams.delete("welcome");
    window.history.replaceState(null, "", url.pathname + url.search);
    const t = setTimeout(() => setVisible(false), 3500);
    return () => clearTimeout(t);
  }, [show]);

  if (!visible) return null;

  return (
    <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 animate-pop" role="status" aria-live="polite">
      <div className="flex items-center gap-2 rounded-2xl bg-arena-600 px-5 py-3 font-bold text-white shadow-lg">
        <CheckCircle2 className="size-5" aria-hidden />
        Вхід виконано
      </div>
    </div>
  );
}
