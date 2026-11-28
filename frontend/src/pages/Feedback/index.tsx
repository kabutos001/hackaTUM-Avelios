import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';

import { getTrainingSessionReport } from '../../api/training-sessions';
import type { Feedback as FeedbackData } from '../../types/api';
import FactList from './components/FactList';
import PointList from './components/PointList';
import { VERDICT_CLASSES, VERDICT_LABEL } from './constants';

export default function Feedback() {
  const { trainingSessionId } = useParams<{ trainingSessionId: string }>();
  const [feedback, setFeedback] = useState<FeedbackData | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'none' | 'error'>('loading');

  useEffect(() => {
    if (!trainingSessionId) return;
    getTrainingSessionReport(trainingSessionId)
      .then((report) => {
        setFeedback(report?.payload ?? null);
        setStatus(report ? 'ready' : 'none');
      })
      .catch(() => setStatus('error'));
  }, [trainingSessionId]);

  if (status !== 'ready' || !feedback) {
    return (
      <div className="mx-auto flex max-w-md flex-col gap-4 px-4 py-8 text-sm text-gray-600">
        {status === 'loading' && <p>Loading…</p>}
        {status === 'error' && <p className="text-red-700">Could not load the feedback.</p>}
        {status === 'none' && (
          <>
            <p>There is no feedback for this session yet.</p>
            <Link to={`/session/${trainingSessionId}/diagnosis`} className="text-vip-purple">
              Name your suspected diagnosis
            </Link>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 px-4 py-8">
      <section className={`rounded-xl px-4 py-4 ${VERDICT_CLASSES[feedback.diagnosisVerdict]}`}>
        <p className="text-xs font-semibold tracking-wide uppercase">
          {VERDICT_LABEL[feedback.diagnosisVerdict]}
        </p>
        <p className="mt-1 text-lg font-bold">{feedback.actualDiagnosis}</p>
        <p className="mt-1 text-sm">You said: {feedback.suspectedDiagnosis}</p>
        <p className="mt-2 text-sm">{feedback.diagnosisComment}</p>
      </section>

      <FactList
        title="What you found out"
        facts={feedback.found}
        emptyText="Nothing from the patient's history came out in the conversation."
      />
      <FactList
        title="What you missed"
        facts={feedback.missed}
        emptyText="Nothing. You covered the whole history."
      />
      <PointList title="What went well" points={feedback.wentWell} />
      <PointList title="What to do better" points={feedback.toImprove} />

      <Link
        to="/"
        className="bg-vip-purple rounded-lg px-8 py-3 text-center text-sm font-semibold text-white transition-opacity hover:opacity-90"
      >
        See another patient
      </Link>
    </div>
  );
}
