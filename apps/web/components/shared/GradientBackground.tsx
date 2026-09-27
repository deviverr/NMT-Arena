"use client";

// Animated mesh-gradient hero background. Isolated as a client component so the
// landing page stays a Server Component.
export function GradientBackground() {
  return (
    <div className="absolute inset-0 -z-10 overflow-hidden bg-[#f2fbf5] dark:bg-[#0b1210]">
      <div className="animate-live-mesh absolute inset-[-22%] opacity-95 blur-2xl [background:radial-gradient(at_10%_16%,rgba(27,138,76,.38)_0,transparent_30%),radial-gradient(at_82%_10%,rgba(245,158,11,.34)_0,transparent_29%),radial-gradient(at_58%_72%,rgba(14,165,233,.18)_0,transparent_31%),radial-gradient(at_28%_94%,rgba(16,185,129,.32)_0,transparent_35%),linear-gradient(118deg,#f6faf7_0%,#e6f8ee_48%,#fff6ce_100%)] [background-size:120%_120%,115%_115%,140%_140%,130%_130%,100%_100%] dark:opacity-90 dark:[background:radial-gradient(at_10%_16%,rgba(27,138,76,.30)_0,transparent_30%),radial-gradient(at_82%_10%,rgba(245,158,11,.18)_0,transparent_29%),radial-gradient(at_58%_72%,rgba(14,165,233,.14)_0,transparent_31%),radial-gradient(at_28%_94%,rgba(16,185,129,.18)_0,transparent_35%),linear-gradient(118deg,#0b1210_0%,#13231b_52%,#251d0d_100%)]" />
      <div className="animate-mesh-sheen absolute inset-0 bg-[linear-gradient(110deg,rgba(255,255,255,.28),rgba(255,255,255,.03),rgba(255,255,255,.20))] dark:bg-[linear-gradient(110deg,rgba(255,255,255,.05),rgba(255,255,255,0),rgba(255,255,255,.03))]" />
    </div>
  );
}
