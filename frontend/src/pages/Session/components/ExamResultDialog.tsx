import FeatherIcon from '../../../components/FeatherIcon';
import type { Examination } from '../../../types/api';
import { DEFAULT_EXAM_ICON, EXAM_ICON } from '../constants';
import ExamResultBody from './ExamResultBody';

interface ExamResultDialogProps {
  exam: Examination;
  onClose: () => void;
}

/** The findings of one examination, over the interview. */
export default function ExamResultDialog({ exam, onClose }: ExamResultDialogProps) {
  return (
    <div
      className="bg-vip-bg/80 fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={`${exam.label} result`}
        className={`border-vip-line bg-vip-panel max-h-[80vh] w-full overflow-y-auto rounded-2xl border p-7 shadow-2xl ${exam.raw?.kind === 'ecg' ? 'max-w-4xl' : 'max-w-lg'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <FeatherIcon
            name={EXAM_ICON[exam.exam] ?? DEFAULT_EXAM_ICON}
            size={22}
            color="text-vip-mint"
          />
          <h2 className="flex-1 text-xl font-bold">{exam.label}</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="text-vip-muted cursor-pointer hover:text-white"
          >
            <FeatherIcon name="x" size={20} />
          </button>
        </div>
        {exam.request && (
          <p className="text-vip-muted mt-1 text-sm">You asked for: {exam.request}</p>
        )}
        <div className="text-sm">
          <ExamResultBody exam={exam} />
        </div>
        <button
          onClick={onClose}
          className="bg-vip-mint text-vip-ink mt-6 w-full cursor-pointer rounded-lg px-4 py-2.5 text-sm font-bold transition-opacity hover:opacity-90"
        >
          Back to the interview
        </button>
      </div>
    </div>
  );
}
