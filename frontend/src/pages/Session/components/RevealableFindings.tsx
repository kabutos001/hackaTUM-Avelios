import { useState } from 'react';

import FeatherIcon from '../../../components/FeatherIcon';
import type { ExaminationFinding } from '../../../types/api';
import ExamFindings from './ExamFindings';

/** The written report under an image: hidden until the student has looked. */
export default function RevealableFindings({ findings }: { findings: ExaminationFinding[] }) {
  const [shown, setShown] = useState(false);

  if (shown) return <ExamFindings findings={findings} />;
  return (
    <button
      onClick={() => setShown(true)}
      className="border-vip-line text-vip-muted hover:border-vip-mint hover:text-vip-mint mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-bold transition-colors"
    >
      <FeatherIcon name="file-text" size={16} />
      Read it yourself first, then show the report
    </button>
  );
}
