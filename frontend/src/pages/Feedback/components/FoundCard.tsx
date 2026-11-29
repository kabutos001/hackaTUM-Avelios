import type { Feedback, FeedbackFact } from '../../../types/api';
import { PANEL } from '../constants';
import KeyPill from './KeyPill';

interface FoundCardProps {
  feedback: Feedback;
  className: string;
}

/** What came out in the conversation. */
export default function FoundCard({ feedback, className }: FoundCardProps) {
  const { found } = feedback;

  return (
    <section className={`${PANEL} ${className}`}>
      <h2 className="text-xl font-bold">What you uncovered</h2>
      {found.length === 0 ? (
        <p className="text-vip-muted mt-4 text-sm">
          Nothing from the patient’s history came out in the conversation.
        </p>
      ) : (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {found.map((fact) => (
            <FoundRow key={fact.topic} fact={fact} />
          ))}
        </ul>
      )}
    </section>
  );
}

function FoundRow({ fact }: { fact: FeedbackFact }) {
  return (
    <li className="bg-vip-inset rounded-md px-3 py-2 text-sm">
      <p className="font-bold">
        <span className="text-vip-mint">✓</span> {fact.topic}
        {fact.key && <KeyPill />}
      </p>
      <p className="text-vip-muted mt-0.5 text-xs leading-snug">{fact.fact}</p>
    </li>
  );
}
