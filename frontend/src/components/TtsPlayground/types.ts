export interface State {
  open: boolean;
  text: string;
  patientId: string;
  busy: boolean;
  error: string | null;
}

export type Action =
  | { type: 'toggle' }
  | { type: 'setText'; text: string }
  | { type: 'setPatient'; patientId: string }
  | { type: 'start' }
  | { type: 'done'; error?: string };
