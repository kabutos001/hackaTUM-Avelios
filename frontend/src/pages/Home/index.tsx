import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';

import { createTrainingSession, getPatients } from '../../api/training-sessions';
import type { PatientCard, Provider } from '../../types/api';
import ProviderToggle from './components/ProviderToggle';

export default function Home() {
  const navigate = useNavigate();
  const [patients, setPatients] = useState<PatientCard[] | null>(null);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [provider, setProvider] = useState<Provider>('gemini');

  useEffect(() => {
    getPatients()
      .then(setPatients)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Could not load the patients.')
      );
  }, []);

  const handleStart = async (patientId: string) => {
    setStartingId(patientId);
    setError(null);
    try {
      const session = await createTrainingSession({ patientId, provider });
      navigate(`/session/${session.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start a session.');
      setStartingId(null);
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col gap-4 px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-900">Who would you like to see?</h1>
      <ProviderToggle value={provider} onChange={setProvider} disabled={startingId !== null} />
      {error && <p className="text-sm text-red-700">{error}</p>}
      {patients === null && !error && <p className="text-sm text-gray-500">Loading…</p>}
      {patients?.map((patient) => (
        <button
          key={patient.id}
          onClick={() => void handleStart(patient.id)}
          disabled={startingId !== null}
          className="hover:border-vip-purple cursor-pointer rounded-xl border border-gray-200 bg-white px-4 py-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        >
          <p className="text-base font-semibold text-gray-900">
            {patient.name}, {patient.age}
          </p>
          <p className="mt-1 text-sm text-gray-600">{patient.summary}</p>
          {startingId === patient.id && <p className="mt-2 text-xs text-gray-400">Starting…</p>}
        </button>
      ))}
    </div>
  );
}
