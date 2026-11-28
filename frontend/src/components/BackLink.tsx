import type { ReactNode } from 'react';
import { Link } from 'react-router';

import FeatherIcon from './FeatherIcon';

export default function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="text-vip-muted flex items-center gap-1.5 text-sm font-medium transition-colors hover:text-white"
    >
      <FeatherIcon name="chevron-left" size={16} />
      {children}
    </Link>
  );
}
