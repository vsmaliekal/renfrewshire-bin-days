import type { BinId } from '../types';

interface Props {
  bin: BinId;
  size?: number;
}

/** Abstracted wheelie bin. Colour comes from the .c-* class via currentColor. */
export function BinGlyph({ bin, size = 24 }: Props) {
  return (
    <svg
      className={`bin c-${bin}`}
      width={size}
      height={Math.round((size / 42) * 52)}
      viewBox="0 0 42 52"
      aria-hidden="true"
      focusable="false"
    >
      <rect className="bin__lid" x="3" y="6" width="36" height="7" rx="3.5" />
      <path className="bin__body" d="M7 15h28l-3 28a3 3 0 0 1-3 2.7H13A3 3 0 0 1 10 43z" />
      <circle className="bin__wheel" cx="13" cy="49" r="3" />
      <circle className="bin__wheel" cx="29" cy="49" r="3" />
    </svg>
  );
}
