import type { Feedback } from '../../../types/api';
import { EYEBROW, PANEL, VERDICT_CLASSES, VERDICT_LABEL } from '../constants';

interface DiagnosisCardProps {
  feedback: Feedback;
  className: string;
}

export default function DiagnosisCard({ feedback, className }: DiagnosisCardProps) {
  return (
    <section className={`${PANEL} ${className}`}>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className={EYEBROW}>Diagnosis</h2>
        <span
          className={`rounded px-2.5 py-1 text-xs font-bold tracking-wide uppercase ${VERDICT_CLASSES[feedback.diagnosisVerdict]}`}
        >
          {VERDICT_LABEL[feedback.diagnosisVerdict]}
        </span>
      </div>
      <p className="mt-3 text-2xl font-bold">{feedback.actualDiagnosis}</p>
      <p className="text-vip-muted mt-1 text-sm">You said: “{feedback.suspectedDiagnosis}”</p>
      <p className="mt-3 text-sm leading-relaxed">{feedback.diagnosisComment}</p>
    </section>
  );
}
