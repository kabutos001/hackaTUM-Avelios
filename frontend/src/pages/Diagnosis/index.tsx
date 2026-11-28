import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';

import { submitDiagnosis } from '../../api/training-sessions';

export default function Diagnosis() {
  const navigate = useNavigate();
  const { trainingSessionId } = useParams<{ trainingSessionId: string }>();
  const [diagnosis, setDiagnosis] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <div className="mx-auto flex max-w-md flex-col gap-4 px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-900">What do you think it is?</h1>
      <p className="text-sm text-gray-600">Name your suspected diagnosis in your own words.</p>
      <textarea
        rows={3}
        value={diagnosis}
        onChange={(e) => setDiagnosis(e.target.value)}
        disabled={submitting}
        maxLength={500}
        placeholder="My suspected diagnosis is…"
        className="rounded-xl bg-gray-100 px-4 py-3 text-sm text-gray-900 outline-none placeholder:text-gray-400 disabled:opacity-60"
      />
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button
        onClick={() => void handleSubmit()}
        disabled={submitting || !diagnosis.trim()}
        className="bg-vip-purple cursor-pointer rounded-lg px-8 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {submitting ? 'Preparing your feedback…' : 'Get feedback'}
      </button>
      <button
        onClick={() => navigate(`/session/${trainingSessionId}`)}
        disabled={submitting}
        className="cursor-pointer text-sm text-gray-500 hover:text-gray-700 disabled:opacity-50"
      >
        Back to the patient
      </button>
    </div>
  );
}
