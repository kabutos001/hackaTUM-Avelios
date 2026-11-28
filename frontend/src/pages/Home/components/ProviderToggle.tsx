import type { Provider } from '../../../types/api';
import { PROVIDERS } from '../constants';

interface Props {
  value: Provider;
  onChange: (provider: Provider) => void;
  disabled: boolean;
}

export default function ProviderToggle({ value, onChange, disabled }: Props) {
  return (
    <div role="radiogroup" aria-label="Voice model" className="flex items-center gap-3">
      <span className="hidden md:inline">Voice model</span>
      <div className="border-vip-line bg-vip-panel flex rounded-lg border p-0.5">
        {PROVIDERS.map(({ id, label }) => (
          <button
            key={id}
            role="radio"
            aria-checked={value === id}
            onClick={() => onChange(id)}
            disabled={disabled}
            className={`cursor-pointer rounded-md px-3 py-1 font-medium transition-colors disabled:cursor-not-allowed ${
              value === id ? 'bg-vip-lilac text-vip-ink' : 'text-vip-muted hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
