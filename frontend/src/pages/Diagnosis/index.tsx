import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';

import { getTrainingSession, submitDiagnosis } from '../../api/training-sessions';
import BackLink from '../../components/BackLink';
import PatientAvatar from '../../components/PatientAvatar';
import TopBar from '../../components/TopBar';
import { firstName } from '../../lib/patient';
import type { PatientCard } from '../../types/api';

export default function Diagnosis() {
  const navigate = useNavigate();
  const { trainingSessionId } = useParams<{ trainingSessionId: string }>();
  const [patient, setPatient] = useState<PatientCard | null>(null);
  const [diagnosis, setDiagnosis] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!trainingSessionId) return;
    getTrainingSession(trainingSessionId)
      .then((session) => setPatient(session.patient))
      .catch(() => {});
  }, [trainingSessionId]);

  const handleSubmit = async () => {
    if (!trainingSessionId || !diagnosis.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await submitDiagnosis(trainingSessionId, diagnosis.trim());
      navigate(`/session/${trainingSessionId}/feedback`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not get feedback.');
      setSubmitting(false);
    }
  };

  const name = patient ? firstName(patient.name) : 'your patient';

  return (
    <>
      <TopBar left={<BackLink to={`/session/${trainingSessionId}`}>Back to {name}</BackLink>} />
      <main className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-4 md:p-8">
        <div className="border-vip-line bg-vip-panel flex w-full max-w-xl flex-col gap-5 rounded-2xl border p-6 md:p-10">
          {patient && <PatientAvatar name={patient.name} />}
          <div>
            <h1 className="text-2xl font-bold md:text-3xl">
              What do you think is <span className="text-vip-mint">going on</span> with {name}?
            </h1>
            <p className="text-vip-muted mt-2 text-sm">
              Name your suspected diagnosis in your own words. Your report compares it with the full
              case.
            </p>
          </div>
          <textarea
            rows={3}
            value={diagnosis}
            onChange={(e) => setDiagnosis(e.target.value)}
            disabled={submitting}
            maxLength={500}
            placeholder="My suspected diagnosis is…"
            className="border-vip-line bg-vip-inset placeholder:text-vip-muted/70 focus:border-vip-mint rounded-xl border px-4 py-3 text-base outline-none disabled:opacity-60"
          />
          {error && <p className="text-vip-coral text-sm">{error}</p>}
          <button
            onClick={() => void handleSubmit()}
            disabled={submitting || !diagnosis.trim()}
            className="bg-vip-mint text-vip-ink cursor-pointer rounded-lg px-8 py-3 text-sm font-bold transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Comparing your interview with the full case…' : 'Get my report'}
          </button>
        </div>
      </main>
    </>
  );
}
