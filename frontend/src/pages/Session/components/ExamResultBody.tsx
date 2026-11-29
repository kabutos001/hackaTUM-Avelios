import type { Examination } from '../../../types/api';
import EcgChart from './EcgChart';
import EcgMeasurements from './EcgMeasurements';
import ExamFindings from './ExamFindings';
import ExamImageView from './ExamImageView';
import LabSheet from './LabSheet';
import RevealableFindings from './RevealableFindings';
import VitalsMonitor from './VitalsMonitor';

/** The result in the form the instrument gives it: a trace, a monitor, a lab
 * sheet or an image for the student to read, or the written findings. */
export default function ExamResultBody({ exam }: { exam: Examination }) {
  if (exam.raw?.kind === 'ecg') {
    return (
      <>
        <EcgMeasurements findings={exam.findings} />
        <EcgChart trace={exam.raw.trace} />
      </>
    );
  }
  if (exam.raw?.kind === 'vitals') return <VitalsMonitor vitals={exam.raw.vitals} />;
  if (exam.raw?.kind === 'labs') return <LabSheet labs={exam.raw.labs} />;
  if (exam.image) {
    return (
      <>
        <ExamImageView image={exam.image} label={exam.label} />
        <RevealableFindings findings={exam.findings} />
      </>
    );
  }
  return <ExamFindings findings={exam.findings} />;
}
