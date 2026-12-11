import { joinClassNames } from '../join-class-names.ts';

type SkeletonTone = 'field' | 'tint';

const toneClassNames: Record<SkeletonTone, string> = {
  field: 'bg-field',
  // On a tinted box, where the colour of the fields hardly shows.
  tint: 'bg-tint',
};

interface SkeletonProps {
  /** Size and placement of the placeholder, set by the caller to match the content it stands for. */
  className?: string;
  tone?: SkeletonTone;
}

/** A placeholder in the shape of content that is loading, so that nothing moves when it arrives. */
export function Skeleton({ className, tone = 'field' }: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={joinClassNames(
        'block rounded-sm motion-safe:animate-pulse',
        toneClassNames[tone],
        className,
      )}
    />
  );
}
