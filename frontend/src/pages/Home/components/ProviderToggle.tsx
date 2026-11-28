import type { Provider } from '../../../types/api';
import { PROVIDERS } from '../constants';

interface Props {
  value: Provider;
  onChange: (provider: Provider) => void;
  disabled: boolean;
}

export default function ProviderToggle({ value, onChange, disabled }: Props) {
  return (
    <div role="radiogroup" aria-label="Model" className="flex items-center gap-2 text-sm">
      <span className="text-gray-500">Model</span>
      <div className="flex rounded-lg border border-gray-200 bg-white p-0.5">
        {PROVIDERS.map(({ id, label }) => (
          <button
            key={id}
            role="radio"
            aria-checked={value === id}
            onClick={() => onChange(id)}
            disabled={disabled}
            className={`cursor-pointer rounded-md px-3 py-1 transition-colors disabled:cursor-not-allowed ${
              value === id ? 'bg-vip-purple text-white' : 'text-gray-700 hover:bg-gray-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
