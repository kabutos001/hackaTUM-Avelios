import { clock } from '../../../lib/clock';
import type { Feedback, FeedbackFact } from '../../../types/api';
import { PANEL } from '../constants';
import KeyPill from './KeyPill';

interface FoundCardProps {
  feedback: Feedback;
  className: string;
}

/** What came out in the conversation, and what the student did well. */
export default function FoundCard({ feedback, className }: FoundCardProps) {
  const { found, wentWell, bestMoment } = feedback;

  return (
    <section className={`${PANEL} flex flex-col ${className}`}>
      <h2 className="text-xl font-bold">What you uncovered</h2>
      {found.length === 0 ? (
        <p className="text-vip-muted mt-4 text-sm">
          Nothing from the patient’s history came out in the conversation.
        </p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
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
    <li className="flex gap-3 text-sm">
      <span className="text-vip-mint font-bold">✓</span>
      <p>
        <span className="font-bold">{fact.topic}</span>
        {fact.key && <KeyPill />}
        <span className="text-vip-muted block">{fact.fact}</span>
      </p>
    </li>
  );
}
