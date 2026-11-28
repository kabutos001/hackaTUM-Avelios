import type { ExaminationCatalogItem } from '../../../types/api';
import type { ExamTileState } from '../types';
import ExamTiles from './ExamTiles';
import StudentNotes from './StudentNotes';

interface ExamsPanelProps {
  catalog: ExaminationCatalogItem[];
  stateOf: (exam: string) => ExamTileState;
  /** What the doctor asked for, once an exam is unlocked. */
  requestOf: (exam: string) => string | undefined;
  onSelect: (exam: string) => void;
  error: string | null;
  notes: string;
  onNotesChange: (notes: string) => void;
}

/** What the student can do besides talking: order examinations, take notes. */
export default function ExamsPanel({
  catalog,
  stateOf,
  requestOf,
  onSelect,
  error,
  notes,
  onNotesChange,
}: ExamsPanelProps) {
  return (
    <section className="border-vip-line bg-vip-panel flex min-h-0 min-w-0 flex-1 basis-0 flex-col gap-5 overflow-y-auto rounded-2xl border p-5">
      <div>
        <h2 className="text-vip-muted text-xs font-bold tracking-widest uppercase">Examinations</h2>
        <p className="text-vip-muted mt-1 text-xs">
          An examination unlocks when you say you want to do it, e.g. “let me take your blood
          pressure”. Only what you ask for is examined. Click a finished one to see its result
          again.
        </p>
        <div className="mt-3">
          <ExamTiles
            catalog={catalog}
            stateOf={stateOf}
            requestOf={requestOf}
            onSelect={onSelect}
          />
        </div>
        {error && <p className="text-vip-coral mt-2 text-xs">{error}</p>}
      </div>
      <StudentNotes value={notes} onChange={onNotesChange} />
    </section>
  );
}
