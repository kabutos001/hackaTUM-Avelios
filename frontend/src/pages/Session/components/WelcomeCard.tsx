import { useCallback, useEffect, useState } from 'react';

interface WelcomeCardProps {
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

export default function WelcomeCard({ onStart }: WelcomeCardProps) {
  const [micEnabled, setMicEnabled] = useState(false);
  const [requesting, setRequesting] = useState(false);

  // A browser-level 'granted' doesn't mean the mic works (the OS can still block
  // the browser, or there's no device), so confirm by actually opening it.
  // With the permission already granted this doesn't prompt.
  useEffect(() => {
    let status: PermissionStatus | null = null;
    const sync = () => {
      if (status?.state === 'granted') void probeMic().then(setMicEnabled);
      else setMicEnabled(false);
    };
    navigator.permissions
      .query({ name: 'microphone' as PermissionName })
      .then((s) => {
        status = s;
        status.onchange = sync;
        sync();
      })
      .catch(() => {});
    return () => {
      if (status) status.onchange = null;
    };
  }, []);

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="w-full max-w-md rounded-2xl bg-white px-8 py-10 shadow-xl">
        {/* Wave emoji */}
        <div className="mb-5 flex justify-center">
          <div className="bg-vip-tile-purple flex h-14 w-14 items-center justify-center rounded-full">
            <span className="text-2xl">&#x1F44B;</span>
          </div>
        </div>

        {/* Heading */}
        <h2 className="mb-2 text-center text-xl font-bold text-gray-900">Hello, welcome!</h2>
        <p className="mb-8 text-center text-sm font-medium text-gray-700">
          Are you ready to meet your patient?
        </p>

        {/* Microphone toggle */}
        <div className="mx-auto mb-6 flex max-w-xs items-center gap-3 rounded-xl border border-gray-200 px-4 py-3">
          {/* Mic icon */}
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-100">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="currentColor"
              className="h-5 w-5 text-gray-500"
            >
              <path d="M12 2a3 3 0 0 1 3 3v7a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3Z" />
              <path d="M19 10a1 1 0 0 0-2 0 5 5 0 0 1-10 0 1 1 0 0 0-2 0 7 7 0 0 0 6 6.93V19H9a1 1 0 0 0 0 2h6a1 1 0 0 0 0-2h-2v-2.07A7 7 0 0 0 19 10Z" />
            </svg>
          </div>

          <div className="flex-1">
            <p className="text-sm font-medium text-gray-900">Microphone access</p>
            <p className="text-xs text-gray-400">Enable voice input</p>
          </div>

          {/* Toggle switch */}
          <button
            onClick={() => void handleMicToggle()}
            disabled={requesting}
            aria-label="Toggle microphone access"
            className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors duration-200 hover:opacity-80 ${
              micEnabled ? 'bg-vip-purple' : 'bg-gray-300'
            }`}
          >
            <span
              className="absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-200"
              style={{ transform: micEnabled ? 'translateX(20px)' : 'translateX(0)' }}
            />
          </button>
        </div>

        {/* Start button */}
        <div className="flex justify-center">
          <button
            onClick={() => onStart(micEnabled)}
            className="bg-vip-purple cursor-pointer rounded-lg px-8 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90"
          >
            Start
          </button>
        </div>
      </div>
    </div>
  );
}
