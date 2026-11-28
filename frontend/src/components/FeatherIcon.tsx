// @ts-expect-error — feather-icons has no bundled types
import feather from 'feather-icons';

interface FeatherIconProps {
  name: string;
  size?: number;
  strokeWidth?: number;
  rotate?: number;
  // Optional Tailwind text-color class for the icon stroke. Omitted icons
  // inherit `color` from the nearest ancestor (via `stroke="currentColor"`)
  // so existing parent-driven colorings keep working unchanged — only
  // callers that want to override the inherited color need to pass this.
  // Equivalent to setting the same class via `className`; provided as a
  // dedicated prop because color is the icon's single most common override.
  color?: string;
  className?: string;
}

export default function FeatherIcon({
  name,
  size = 16,
  strokeWidth = 2,
  rotate,
  color,
  className,
}: FeatherIconProps) {
  const contents = feather.icons[name]?.contents;
  if (!contents) return null;

  const transform = rotate !== undefined ? `rotate(${rotate} 12 12)` : undefined;
  const combinedClass = [color, className].filter(Boolean).join(' ') || undefined;

  return (
    <svg
      width={size}
      height={size}
      viewBox="-0.5 -0.5 25 25"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={combinedClass}
    >
      <g transform={transform} dangerouslySetInnerHTML={{ __html: contents }} />
    </svg>
  );
}
