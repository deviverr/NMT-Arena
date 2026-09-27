"use client";

import { useEffect, useState } from "react";

/** null while loading; false when the auth server cannot send emails yet. */
export function useEmailEnabled() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/auth/capabilities")
      .then((res) => (res.ok ? res.json() : { email: false }))
      .then((data: { email?: boolean }) => alive && setEnabled(Boolean(data.email)))
      .catch(() => alive && setEnabled(false));
    return () => {
      alive = false;
    };
  }, []);
  return enabled;
}
