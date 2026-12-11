import { type ReactNode, type Ref, useId } from 'react';
import { joinClassNames } from '../join-class-names.ts';

type TintedBoxSize = 'md' | 'sm';

// The content, aside included, holds its room from the start, empty or short: a text arriving in
// it moves nothing below the box. `md` keeps three lines; `sm` one line beside a small button, as
// a status with its action takes, 44 px high on a touch screen.
const sizeClassNames: Record<TintedBoxSize, { box: string; content: string }> = {
  md: { box: 'px-4 py-3.5', content: 'min-h-[3lh] text-base' },
  sm: { box: 'px-3.5 py-2.75', content: 'min-h-8 touch:min-h-11 text-small' },
};

interface TintedBoxProps {
  title: string;
  /** Drawn before the title. */
  icon: ReactNode;
  /** `sm` among other content, such as inside an item of a list. */
  size?: TintedBoxSize;
  /** Set apart under the content, such as what the reader is asked to do. */
  aside?: ReactNode;
  /** Whether its content is still loading or being written: screen readers wait for it. */
  busy?: boolean;
  /**
   * The box, focusable by script only: when a control inside it goes away, the focus can stay on
   * the box rather than fall to the page.
   */
  ref?: Ref<HTMLElement>;
  children: ReactNode;
}

/**
 * A titled box on a light tint, for what stands out from the text around it. Its content keeps the
 * room of three lines in `md`, of one line with a small button in `sm`, whatever it holds; what is
 * aside takes from it.
 */
export function TintedBox({
  title,
  icon,
  size = 'md',
  aside,
  busy,
  ref,
  children,
}: TintedBoxProps) {
  const titleId = useId();
  const sizes = sizeClassNames[size];
  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-labelledby={titleId}
      aria-busy={busy}
      className={joinClassNames(
        'flex min-w-0 flex-col gap-1.5 rounded-lg border border-tint bg-tint/40 break-words',
        sizes.box,
      )}
    >
      <h3
        id={titleId}
        className="flex items-center gap-1.5 text-caption font-semibold text-tint-ink [&>svg]:icon-14"
      >
        {icon}
        {title}
      </h3>
      <div className={joinClassNames('flex flex-col gap-2.5', sizes.content)}>
        <div>{children}</div>
        {aside !== undefined && <div className="text-small">{aside}</div>}
      </div>
    </section>
  );
}
