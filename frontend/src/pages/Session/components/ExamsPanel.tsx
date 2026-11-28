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
    <section className="border-vip-line bg-vip-panel flex min-h-0 w-[88%] min-w-0 shrink-0 snap-center flex-col gap-5 overflow-y-auto rounded-2xl border p-4 md:flex-1 md:basis-0 md:p-5">
      <div>
        <h2 className="text-vip-muted text-xs font-bold tracking-widest uppercase">Examinations</h2>
        <p className="text-vip-muted mt-1 text-xs">
          Say what you want to examine to unlock it, e.g. “let me take your blood pressure”.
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
