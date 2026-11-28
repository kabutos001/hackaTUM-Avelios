import type { FeedbackFact } from '../../../types/api';
import { PANEL } from '../constants';
import { keyFirst } from '../utils';
import KeyPill from './KeyPill';

interface MissedCardProps {
  missed: FeedbackFact[];
  className: string;
}

/** What stayed hidden and, where the feedback has one, the question that unlocks it. */
export default function MissedCard({ missed, className }: MissedCardProps) {
  const withQuestions = missed.some((fact) => fact.tryQuestion);

  return (
    <section className={`${PANEL} ${className}`}>
      <h2 className="text-xl font-bold">
        What you missed{withQuestions && ', and the question that unlocks it'}
      </h2>
      {missed.length === 0 ? (
        <p className="text-vip-muted mt-4 text-sm">Nothing. You covered the whole history.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-2">
          {keyFirst(missed).map((fact) => (
            <MissedRow key={fact.topic} fact={fact} />
          ))}
        </ul>
      )}
    </section>
  );
}

function MissedRow({ fact }: { fact: FeedbackFact }) {
  const hasHint = Boolean(fact.note || fact.tryQuestion);
  return (
    <li
      className={`bg-vip-inset grid gap-x-6 gap-y-2 rounded-md px-4 py-3 text-sm ${hasHint ? 'md:grid-cols-[2fr_3fr]' : ''}`}
    >
      <div>
        <p className="text-vip-coral text-xs font-bold tracking-wider uppercase">
          {fact.topic}
          {fact.key && <KeyPill />}
        </p>
        <p className="mt-1">{fact.fact}</p>
      </div>
      {hasHint && (
        <p className="text-vip-muted leading-relaxed">
          {fact.tryQuestion ? (
            <>
              <span className="font-bold text-white">Try:</span> “{fact.tryQuestion}”
            </>
          ) : (
            fact.note
          )}
        </p>
      )}
    </li>
  );
}
