interface SwitchProps {
  checked: boolean;
  onChange: () => void;
  /** Visible text next to the switch. Without it, pass `ariaLabel`. */
  label?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

export default function Switch({ checked, onChange, label, ariaLabel, disabled }: SwitchProps) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onChange}
      disabled={disabled}
      className="text-vip-muted flex shrink-0 cursor-pointer items-center gap-2 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span
        className={`relative h-5 w-9 rounded-full transition-colors ${checked ? 'bg-vip-mint' : 'bg-vip-line'}`}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-4' : ''}`}
        />
      </span>
      {label}
    </button>
  );
}
