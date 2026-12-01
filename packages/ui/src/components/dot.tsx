import { joinClassNames } from '../join-class-names.ts';

export type DotTone = 'accent' | 'warn';

const toneClassNames: Record<DotTone, string> = {
  accent: 'bg-primary',
  warn: 'bg-warn',
};

interface DotProps {
  /** `warn` when something needs attention there. */
  tone: DotTone;
  className?: string;
}

/**
 * A small dot saying that something is there to see, such as something that needs attention. It
 * is hidden from screen readers: the hint or the text beside it says what.
 */
export function Dot({ tone, className }: DotProps) {
  return (
    <span
      aria-hidden="true"
      className={joinClassNames('size-1.5 flex-none rounded-full', toneClassNames[tone], className)}
    />
  );
}
