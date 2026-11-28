import { useCallback, useState } from 'react';

import FeatherIcon from '../../../components/FeatherIcon';
import PatientAvatar from '../../../components/PatientAvatar';
import Switch from '../../../components/Switch';
import { firstName } from '../../../lib/patient';
import type { PatientCard } from '../../../types/api';

interface WelcomeCardProps {
  patient: PatientCard | null;
  onStart: (micGranted: boolean) => void;
}

/** Open the mic and close it straight away. True if that worked. */
async function probeMic(): Promise<boolean> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    return true;
  } catch {
    return false;
  }
}

export default function WelcomeCard({ patient, onStart }: WelcomeCardProps) {
  const [micEnabled, setMicEnabled] = useState(false);
  const [requesting, setRequesting] = useState(false);

  const handleMicToggle = useCallback(async () => {
    if (micEnabled) {
      setMicEnabled(false);
      return;
    }

    setRequesting(true);
    setMicEnabled(await probeMic());
    setRequesting(false);
  }, [micEnabled]);

  return (
    <div className="bg-vip-bg/80 fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
      <div className="border-vip-line bg-vip-panel w-full max-w-md rounded-2xl border px-8 py-10 shadow-2xl">
        {patient && (
          <div className="mb-5 flex justify-center">
            <PatientAvatar name={patient.name} />
          </div>
        )}

        <h2 className="mb-2 text-center text-2xl font-bold">
          Ready to meet {patient ? firstName(patient.name) : 'your patient'}?
        </h2>
        <p className="text-vip-muted mb-8 text-center text-sm">
          Take the history as you would in a real consultation. When you are done, end the interview
          and name your suspected diagnosis.
        </p>

        <div className="border-vip-line bg-vip-inset mx-auto mb-8 flex max-w-xs items-center gap-3 rounded-xl border px-4 py-3">
          <div className="bg-vip-line text-vip-muted flex h-10 w-10 shrink-0 items-center justify-center rounded-full">
            <FeatherIcon name="mic" size={18} />
          </div>
          <div className="flex-1">
            <p className="text-sm font-medium">Microphone access</p>
            <p className="text-vip-muted text-xs">Enable voice input</p>
          </div>
          <Switch
            checked={micEnabled}
            onChange={() => void handleMicToggle()}
            disabled={requesting}
            ariaLabel="Toggle microphone access"
          />
        </div>

        <div className="flex justify-center">
          <button
            onClick={() => onStart(micEnabled)}
            className="bg-vip-mint text-vip-ink cursor-pointer rounded-lg px-10 py-3 text-sm font-bold transition-opacity hover:opacity-90"
          >
            Start interview
          </button>
        </div>
      </div>
    </div>
  );
}
