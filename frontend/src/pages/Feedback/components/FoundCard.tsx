import { clock } from '../../../lib/clock';
import type { Feedback, FeedbackFact } from '../../../types/api';
import { MAX_WENT_WELL, PANEL } from '../constants';
import KeyPill from './KeyPill';

interface FoundCardProps {
  feedback: Feedback;
  className: string;
}

/** What came out in the conversation, and what the student did well. */
export default function FoundCard({ feedback, className }: FoundCardProps) {
  const { found, bestMoment } = feedback;
  const wentWell = feedback.wentWell.slice(0, MAX_WENT_WELL);

  return (
    <section className={`${PANEL} flex flex-col ${className}`}>
      <h2 className="text-xl font-bold">What you uncovered</h2>
      {found.length === 0 ? (
        <p className="text-vip-muted mt-4 text-sm">
          Nothing from the patient’s history came out in the conversation.
        </p>
      ) : (
        <ul className="mt-4 mb-5 grid gap-2 sm:grid-cols-2">
          {found.map((fact) => (
            <FoundRow key={fact.topic} fact={fact} />
          ))}
        </ul>
      )}

      {(bestMoment || wentWell.length > 0) && (
        <div className="bg-vip-mint/10 mt-auto rounded-lg p-4">
          {bestMoment && (
            <>
              <h3 className="text-vip-mint text-sm font-bold">
                Best moment · {clock(bestMoment.atSeconds)}
              </h3>
              <p className="mt-1 text-sm leading-relaxed">{bestMoment.text}</p>
            </>
          )}
          {wentWell.length > 0 && (
            <>
              <h3 className={`text-vip-mint text-sm font-bold ${bestMoment ? 'mt-4' : ''}`}>
                What went well
              </h3>
              <ul className="mt-1 flex list-disc flex-col gap-1 pl-5">
                {wentWell.map((point) => (
                  <li key={point} className="text-sm leading-relaxed">
                    {point}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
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
