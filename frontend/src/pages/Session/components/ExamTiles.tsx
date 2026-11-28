import FeatherIcon from '../../../components/FeatherIcon';
import type { ExaminationCatalogItem } from '../../../types/api';
import { DEFAULT_EXAM_ICON, EXAM_ICON } from '../constants';
import type { ExamTileState } from '../types';

interface ExamTilesProps {
  catalog: ExaminationCatalogItem[];
  stateOf: (exam: string) => ExamTileState;
  requestOf: (exam: string) => string | undefined;
  /** Request an available exam, or show the findings of a done one. */
  onSelect: (exam: string) => void;
}

/** The examinations as tiles: icon in the middle, name below. */
export default function ExamTiles({ catalog, stateOf, requestOf, onSelect }: ExamTilesProps) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2.5">
      {catalog.map((item) => (
        <ExamTile
          key={item.id}
          item={item}
          state={stateOf(item.id)}
          request={requestOf(item.id)}
          onSelect={() => onSelect(item.id)}
        />
      ))}
    </ul>
  );
}

const TILE_CLASSES: Record<ExamTileState, string> = {
  locked: 'border-vip-line text-vip-muted/50 cursor-not-allowed',
  available:
    'border-vip-line text-white cursor-pointer hover:border-vip-mint hover:bg-vip-mint/5 hover:text-vip-mint',
  pending: 'border-vip-amber text-vip-amber cursor-wait',
  busy: 'border-vip-line text-vip-muted cursor-wait',
  done: 'border-vip-mint/60 bg-vip-mint/10 text-vip-mint cursor-pointer hover:bg-vip-mint/20',
};

const TILE_HINT: Partial<Record<ExamTileState, string>> = {
  locked: 'Say that you want to do this examination to unlock it',
  pending: 'Examining…',
  done: 'Show the result',
};

interface ExamTileProps {
  item: ExaminationCatalogItem;
  state: ExamTileState;
  request: string | undefined;
  onSelect: () => void;
}

function ExamTile({ item, state, request, onSelect }: ExamTileProps) {
  const icon =
    state === 'locked'
      ? 'lock'
      : state === 'pending'
        ? 'loader'
        : (EXAM_ICON[item.id] ?? DEFAULT_EXAM_ICON);

  return (
    <li>
      <button
        onClick={onSelect}
        disabled={state !== 'available' && state !== 'done'}
        title={TILE_HINT[state] ?? `Examine: ${request ?? item.label}`}
        className={`bg-vip-inset relative flex h-24 w-full flex-col items-center justify-center gap-2 rounded-xl border p-2 transition-colors ${TILE_CLASSES[state]}`}
      >
        {state === 'done' && (
          <FeatherIcon name="check" size={14} className="absolute top-2 right-2" />
        )}
        <FeatherIcon
          name={icon}
          size={26}
          strokeWidth={1.6}
          className={state === 'pending' ? 'animate-spin' : undefined}
        />
        <span className="text-center text-xs leading-tight font-bold">{item.label}</span>
        {request && state === 'available' && (
          <span className="text-vip-muted line-clamp-1 text-center text-[0.65rem]">{request}</span>
        )}
      </button>
    </li>
  );
}
