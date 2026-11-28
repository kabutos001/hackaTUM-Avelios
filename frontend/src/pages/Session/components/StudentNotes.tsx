interface StudentNotesProps {
  value: string;
  onChange: (value: string) => void;
}

/** The student's own notes, kept in the browser for this session. */
export default function StudentNotes({ value, onChange }: StudentNotesProps) {
  return (
    <label className="flex min-h-0 flex-1 flex-col">
      <span className="text-vip-muted text-xs font-bold tracking-widest uppercase">My notes</span>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Write down what you learn: complaints, timing, risk factors, your ideas…"
        className="border-vip-line bg-vip-inset placeholder:text-vip-muted/60 focus:border-vip-mint mt-2 min-h-32 flex-1 resize-none rounded-xl border px-4 py-3 text-base leading-relaxed outline-none md:text-sm"
      />
    </label>
  );
}
