import type { ReactNode } from 'react';

interface TopBarProps {
  left: ReactNode;
  center?: ReactNode;
  right?: ReactNode;
}

/** The bar across the top of every screen. Each page fills the three slots. */
export default function TopBar({ left, center, right }: TopBarProps) {
  return (
    <header className="border-vip-line grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-4 border-b px-4 py-3 md:px-8 md:py-4">
      <div className="flex items-center gap-3">{left}</div>
      <div className="text-base font-bold">{center}</div>
      <div className="text-vip-muted flex items-center justify-end gap-3 text-sm">{right}</div>
    </header>
  );
}
