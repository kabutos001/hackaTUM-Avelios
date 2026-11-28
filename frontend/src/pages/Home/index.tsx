import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';

import { createTrainingSession, getPatients } from '../../api/training-sessions';
import FeatherIcon from '../../components/FeatherIcon';
import TopBar from '../../components/TopBar';
import type { PatientCard, Provider } from '../../types/api';
import CreateCaseTile from './components/CreateCaseTile';
import PatientTile from './components/PatientTile';
import ProviderToggle from './components/ProviderToggle';

export default function Home() {
  const navigate = useNavigate();
  const [patients, setPatients] = useState<PatientCard[] | null>(null);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [provider, setProvider] = useState<Provider>('openai');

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
    <>
      <TopBar
        left={
          <>
            <span className="bg-vip-mint text-vip-ink flex h-9 w-9 items-center justify-center rounded-md">
              <FeatherIcon name="activity" size={20} />
            </span>
            <span className="text-lg font-bold text-white">
              VIP{' '}
              <span className="text-vip-muted hidden font-medium md:inline">
                · Virtual Interview Patient
              </span>
            </span>
          </>
        }
        right={
          <ProviderToggle value={provider} onChange={setProvider} disabled={startingId !== null} />
        }
      />
      <main className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-10">
          <h1 className="text-3xl font-bold md:text-4xl">
            Choose a <span className="text-vip-mint">patient</span> to interview.
          </h1>
          <p className="text-vip-muted mt-2">
            Each patient has a full history, a personality of their own, and a story they only tell
            when asked.
          </p>

          {error && <p className="text-vip-coral mt-6 text-sm">{error}</p>}
          {patients === null && !error && <p className="text-vip-muted mt-6 text-sm">Loading…</p>}

          <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {patients?.map((patient) => (
              <PatientTile
                key={patient.id}
                patient={patient}
                starting={startingId === patient.id}
                disabled={startingId !== null}
                onStart={() => void handleStart(patient.id)}
              />
            ))}
            {patients && <CreateCaseTile />}
          </div>
        </div>
      </main>
    </>
  );
}
