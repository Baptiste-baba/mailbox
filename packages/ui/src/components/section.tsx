import { type ReactNode, useId } from 'react';

interface SectionProps {
  title: string;
  /** 2 for a section of the page, 3 for a part of a section. */
  level: 2 | 3;
  /** A line under the title, saying what the section holds. */
  description: string;
  /** Beside the title, such as the button adding an item. */
  action?: ReactNode;
  children: ReactNode;
}

const titleClassNames = {
  2: 'text-subject font-semibold text-heading',
  3: 'text-body font-semibold text-ink',
};

/** A titled part of a page, named by its title for screen readers. */
export function Section({ title, level, description, action, children }: SectionProps) {
  const titleId = useId();
  const Title = level === 2 ? 'h2' : 'h3';
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center justify-between gap-6">
          <Title id={titleId} className={titleClassNames[level]}>
            {title}
          </Title>
          {action}
        </div>
        <p className="text-small text-ink-2">{description}</p>
      </div>
      {children}
    </section>
  );
}
