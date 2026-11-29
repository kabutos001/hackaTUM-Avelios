import { useEffect, useReducer, useState } from 'react';

import { speakVerbatim } from '../../api/roleplay';
import { getPatients } from '../../api/training-sessions';
import type { PatientCard } from '../../types/api';
import FeatherIcon from '../FeatherIcon';
import { DEFAULT_PATIENT, TAGS } from './constants';
import TagChip from './TagChip';
import type { Action, State } from './types';

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'toggle':
      return { ...state, open: !state.open };
    case 'setText':
      return { ...state, text: action.text };
    case 'setPatient':
      return { ...state, patientId: action.patientId };
    case 'start':
      return { ...state, busy: true, error: null };
    case 'done':
      return { ...state, busy: false, error: action.error ?? null };
  }
}

/** Dev tool: type text, hear it in a patient's ElevenLabs voice exactly as typed. */
export default function TtsPlayground() {
  const [state, dispatch] = useReducer(reducer, {
    open: false,
    text: '',
    patientId: DEFAULT_PATIENT,
    busy: false,
    error: null,
  });
  const [patients, setPatients] = useState<PatientCard[]>([]);

  useEffect(() => {
    if (state.open && patients.length === 0) getPatients().then(setPatients, () => {});
  }, [state.open, patients.length]);

  async function speak() {
    if (!state.text.trim() || state.busy) return;
    dispatch({ type: 'start' });
    try {
      const url = URL.createObjectURL(await speakVerbatim(state.text, state.patientId));
      const audio = new Audio(url);
      audio.onended = () => URL.revokeObjectURL(url);
      await audio.play();
      dispatch({ type: 'done' });
    } catch (e) {
      dispatch({ type: 'done', error: e instanceof Error ? e.message : 'Speech failed' });
    }
  }

  return (
    <div className="fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-end gap-2">
      {state.open && (
        <div className="bg-vip-panel border-vip-line flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2 rounded-2xl border p-3 shadow-xl">
          <select
            value={state.patientId}
            onChange={(e) => dispatch({ type: 'setPatient', patientId: e.target.value })}
            className="bg-vip-inset rounded-lg px-2 py-1 text-base md:text-sm"
          >
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <textarea
            value={state.text}
            onChange={(e) => dispatch({ type: 'setText', text: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                speak();
              }
            }}
            rows={3}
            placeholder="[inhales deeply] [exhales slowly] Like that?"
            className="bg-vip-inset rounded-lg px-2 py-1 text-base md:text-sm"
          />
          <div className="flex flex-wrap gap-1">
            {TAGS.map((tag) => (
              <TagChip
                key={tag}
                tag={tag}
                onInsert={(t) => dispatch({ type: 'setText', text: `${state.text}${t} ` })}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={speak}
            disabled={state.busy || !state.text.trim()}
            className="bg-vip-mint text-vip-ink cursor-pointer rounded-lg py-1.5 text-sm font-semibold disabled:opacity-50"
          >
            {state.busy ? 'Speaking…' : 'Speak (Enter)'}
          </button>
          {state.error && <p className="text-vip-coral text-xs">{state.error}</p>}
        </div>
      )}
      <button
        type="button"
        onClick={() => dispatch({ type: 'toggle' })}
        aria-label="Speech playground"
        className="bg-vip-panel border-vip-line text-vip-mint flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border shadow-lg"
      >
        <FeatherIcon name={state.open ? 'x' : 'volume-2'} size={18} />
      </button>
    </div>
  );
}
