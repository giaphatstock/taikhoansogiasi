"use client";

import { useEffect, useState } from "react";

function msToMidnight(): number {
  const now = new Date();
  const end = new Date(now);
  end.setHours(24, 0, 0, 0);
  return end.getTime() - now.getTime();
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Daily countdown to local midnight. Renders placeholders until mounted to avoid hydration mismatch. */
export function Countdown() {
  const [ms, setMs] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setMs(msToMidnight());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  const s = ms === null ? null : Math.floor(ms / 1000);
  const parts = s === null ? ["--", "--", "--"] : [pad(Math.floor(s / 3600)), pad(Math.floor((s % 3600) / 60)), pad(s % 60)];

  return (
    <div className="flex items-center gap-1.5" aria-label="Thời gian còn lại của Flash Sale">
      {parts.map((p, i) => (
        <span key={i} className="flex items-center gap-1.5">
          <span className="grid h-9 min-w-9 place-items-center rounded-lg bg-white/95 px-1.5 text-base font-bold tabular-nums text-hot shadow-sm">{p}</span>
          {i < 2 && <span className="font-bold text-white">:</span>}
        </span>
      ))}
    </div>
  );
}
