import type { VitalsReading } from '../../../../types/api';

export interface VitalTileSpec {
  label: string;
  unit: string;
  /** Monitor colour of the number, as on a bedside monitor. */
  color: string;
  /** The number to show, or null when it was not measured. */
  read: (vitals: VitalsReading) => string | null;
}

const plain = (value: number | null) => (value === null ? null : String(value));

export const VITAL_TILES: VitalTileSpec[] = [
  { label: 'HR', unit: '/min', color: 'text-[#4ade80]', read: (v) => plain(v.heart_rate) },
  {
    label: 'NIBP',
    unit: 'mmHg',
    color: 'text-white',
    read: (v) =>
      v.systolic === null || v.diastolic === null ? null : `${v.systolic}/${v.diastolic}`,
  },
  { label: 'SpO₂', unit: '%', color: 'text-[#38bdf8]', read: (v) => plain(v.spo2) },
  { label: 'RR', unit: '/min', color: 'text-[#facc15]', read: (v) => plain(v.respiratory_rate) },
  {
    label: 'Temp',
    unit: '°C',
    color: 'text-[#f9a8d4]',
    read: (v) => (v.temperature === null ? null : v.temperature.toFixed(1)),
  },
];
