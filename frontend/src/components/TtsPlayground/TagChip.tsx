interface TagChipProps {
  tag: string;
  onInsert: (tag: string) => void;
}

export default function TagChip({ tag, onInsert }: TagChipProps) {
  return (
    <button
      type="button"
      onClick={() => onInsert(tag)}
      className="bg-vip-inset text-vip-muted hover:text-vip-mint cursor-pointer rounded-full px-2 py-0.5 text-xs"
    >
      {tag}
    </button>
  );
}
