import type { Feedback, TrainingSession, TrainingSessionMessage } from '../../types/api';

/** Everything the report screen shows. */
export interface ReportData {
  session: TrainingSession;
  feedback: Feedback;
  messages: TrainingSessionMessage[];
}

/** How a figure reads: fine, could be better, or a gap. */
export type Rating = 'good' | 'warn' | 'bad';
