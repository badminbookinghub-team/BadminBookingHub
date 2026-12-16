import { ICON_PATHS, type IconName } from './icon-paths';

export type { IconName };

/**
 * Line icons of the Penpot design system (spec 22 §3): 24-unit grid, 1.75 stroke, round caps.
 * Decorative only: every icon sits next to a text label, so it is hidden from screen readers.
 */
export function Icon({ name, size = 20 }: { readonly name: IconName; readonly size?: number }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
