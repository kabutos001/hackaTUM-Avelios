import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import {
  createTrainingSession,
  getTrainingSession,
  getTrainingSessionMessages,
  getTrainingSessionReport,
} from '../../api/training-sessions';
import BackLink from '../../components/BackLink';
import TopBar from '../../components/TopBar';
import { firstName } from '../../lib/patient';
import Checklist from './components/Checklist';
import CoverageGauge from './components/CoverageGauge';
import DiagnosisCard from './components/DiagnosisCard';
import FoundCard from './components/FoundCard';
import MissedCard from './components/MissedCard';
import NextTime from './components/NextTime';
import ReportActions from './components/ReportActions';
import TallyCard from './components/TallyCard';
import Timeline from './components/Timeline';
import { SAMPLE_ID } from './constants';
import { SAMPLE_REPORT } from './sample';
import type { ReportData } from './types';
import { downloadText, interviewSpan, storyShare, transcriptText } from './utils';

export default function Feedback() {
  const navigate = useNavigate();
  const { trainingSessionId } = useParams<{ trainingSessionId: string }>();
  const isSample = trainingSessionId === SAMPLE_ID;
  const [report, setReport] = useState<ReportData | null>(isSample ? SAMPLE_REPORT : null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'none' | 'error'>(
    isSample ? 'ready' : 'loading'
  );
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    if (!trainingSessionId || isSample) return;
    Promise.all([
      getTrainingSession(trainingSessionId),
      getTrainingSessionReport(trainingSessionId),
      getTrainingSessionMessages(trainingSessionId),
    ])
      .then(([session, stored, messages]) => {
        if (stored) setReport({ session, feedback: stored.payload, messages });
        setStatus(stored ? 'ready' : 'none');
      })
      .catch(() => setStatus('error'));
  }, [trainingSessionId, isSample]);

  if (status !== 'ready' || !report) {
    return (
      <>
        <TopBar left={<BackLink to="/">All patients</BackLink>} />
        <main className="text-vip-muted flex flex-1 flex-col items-center gap-4 p-16 text-sm">
          {status === 'loading' && <p>Loading…</p>}
          {status === 'error' && <p className="text-vip-coral">Could not load the report.</p>}
          {status === 'none' && (
            <>
              <p>There is no report for this interview yet.</p>
              <Link to={`/session/${trainingSessionId}/diagnosis`} className="text-vip-mint">
                Name your suspected diagnosis
              </Link>
            </>
          )}
        </main>
      </>
    );
  }

  const { session, feedback, messages } = report;
  const patientName = session.patient?.name ?? 'Your patient';
  const first = firstName(patientName);
  const total = feedback.found.length + feedback.missed.length;
  const missedKey = feedback.missed.filter((fact) => fact.key);
  const keyTotal = feedback.found.filter((fact) => fact.key).length + missedKey.length;
  // Without the two extra figures the diagnosis shares the row with the gauges.
  const hasExtraFigures = Boolean(feedback.openQuestions || feedback.cuesFollowedUp);

  const handleAgain = async () => {
    if (!session.patient) return;
    setStarting(true);
    try {
      const next = await createTrainingSession({
        patientId: session.patient.id,
        provider: session.provider,
      });
      navigate(`/session/${next.id}`);
    } catch {
      setStarting(false);
    }
  };

  return (
    <>
      <TopBar
        left={<BackLink to="/">All patients</BackLink>}
        center={
          <>
            Interview report<span className="text-vip-mint"> · {patientName}</span>
          </>
        }
        right={interviewSpan(session.createdAt, messages)}
      />
      <main className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-8 py-10">
          <div className="mb-2">
            <h1 className="text-4xl font-bold">
              You found{' '}
              <span className="text-vip-mint">
                {storyShare(feedback.found.length, total)} {first}’s story
              </span>
              .{' '}
              {feedback.missed.length > 0 ? 'Here’s what stayed hidden.' : 'Nothing stayed hidden.'}
            </h1>
            <p className="text-vip-muted mt-2">
              Feedback is generated from your transcript and compared with the full case. Hidden
              facts are revealed now that the interview is over.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
            <DiagnosisCard
              feedback={feedback}
              className={hasExtraFigures ? 'md:col-span-2 xl:col-span-4' : 'md:col-span-2'}
            />
            <CoverageGauge found={feedback.found.length} total={total} />
            <TallyCard
              label="Key facts found"
              tally={{
                count: keyTotal - missedKey.length,
                total: keyTotal,
                comment: missedKey.length
                  ? `Missed: ${missedKey.map((fact) => fact.topic.toLowerCase()).join(', ')}.`
                  : 'Everything that points to the diagnosis came out.',
              }}
            />
            {feedback.openQuestions && (
              <TallyCard label="Open questions" tally={feedback.openQuestions} />
            )}
            {feedback.cuesFollowedUp && (
              <TallyCard label="Cues followed up" tally={feedback.cuesFollowedUp} />
            )}
          </div>

          {feedback.checklist && <Checklist checklist={feedback.checklist} />}

          <div className="grid gap-5 lg:grid-cols-12">
            <FoundCard feedback={feedback} className="lg:col-span-5" />
            <MissedCard missed={feedback.missed} className="lg:col-span-7" />
          </div>

          <div className="grid gap-5 lg:grid-cols-12">
            {feedback.timeline && (
              <Timeline timeline={feedback.timeline} className="lg:col-span-7" />
            )}
            <NextTime
              points={feedback.toImprove}
              className={feedback.timeline ? 'lg:col-span-5' : 'lg:col-span-12'}
            />
          </div>

          <ReportActions
            patientFirstName={first}
            onDownload={() =>
              downloadText(`interview-${first.toLowerCase()}.txt`, transcriptText(messages, first))
            }
            onAgain={isSample ? undefined : () => void handleAgain()}
            starting={starting}
          />
        </div>
      </main>
    </>
  );
}
