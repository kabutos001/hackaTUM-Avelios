import { useEffect, useState } from 'react';

import { clock } from '../../../lib/clock';

/** Time since the interview started, ticking. `null` shows 00:00. */
export default function InterviewClock({ startedAt }: { startedAt: number | null }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <span className="border-vip-line bg-vip-panel flex items-center gap-2 rounded-md border px-3 py-1.5 text-white tabular-nums">
      <span className="bg-vip-coral h-2 w-2 rounded-full" />
      {clock(startedAt === null ? 0 : (now - startedAt) / 1000)}
    </span>
  );
}
