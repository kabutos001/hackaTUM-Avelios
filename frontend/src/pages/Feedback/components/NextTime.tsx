import { COUNT_WORD } from '../constants';
import { splitLead } from '../utils';

interface NextTimeProps {
  points: string[];
  className: string;
}

/** The "to improve" points, as the one panel that stands out. */
export default function NextTime({ points, className }: NextTimeProps) {
  if (points.length === 0) return null;
  return (
    <section className={`bg-vip-mint text-vip-ink rounded-xl p-6 ${className}`}>
      <h2 className="text-xl font-bold">{COUNT_WORD[points.length] ?? 'Things'} for next time</h2>
      <ol className="mt-4 flex flex-col gap-4">
        {points.map((point, i) => (
          <NextTimePoint key={point} number={i + 1} point={point} />
        ))}
      </ol>
    </section>
  );
}

function NextTimePoint({ number, point }: { number: number; point: string }) {
  const [lead, rest] = splitLead(point);
  return (
    <li className="flex gap-3 text-sm leading-relaxed">
      <span className="font-bold">{number}</span>
      <p>
        <span className="font-bold">{lead}</span>
        {rest}
      </p>
    </li>
  );
}
