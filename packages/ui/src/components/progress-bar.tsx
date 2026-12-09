import { joinClassNames } from '../join-class-names.ts';

interface ProgressBarProps {
  /** What advances, such as "Avancement de la copie": read by screen readers. */
  label: string;
  value: number;
  max: number;
}

/** How far a task has gone: the browser's own progress bar, drawn filling up in the primary colour. */
export function ProgressBar({ label, value, max }: ProgressBarProps) {
  return (
    <progress
      aria-label={label}
      max={max}
      value={value}
      className={joinClassNames(
        'block h-1.5 w-full appearance-none overflow-hidden rounded-full border-0 bg-field',
        '[&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-bar]:bg-field',
        '[&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-primary',
        '[&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-primary',
      )}
    />
  );
}
