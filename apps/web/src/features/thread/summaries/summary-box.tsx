import { Chip, Skeleton, StateMessage, TintedBox } from '@mailbox/ui';
import { CatchBoundary, type ErrorComponentProps } from '@tanstack/react-router';
import { TextAlignStartIcon } from 'lucide-react';
import { type RefObject, useCallback, useEffect, useRef } from 'react';
import { fr } from '../../../i18n/fr.ts';
import type { SummaryState } from './summaries-state.ts';

type SummaryBoxSize = 'md' | 'sm';
type FailureCode = Extract<SummaryState, { status: 'failed' }>['code'];

const failureMessages: Record<FailureCode, string> = {
  AI_CREDIT_EXHAUSTED: fr.summaries.creditExhausted,
  AI_KEY_REJECTED: fr.summaries.keyRejected,
  AI_UNAVAILABLE: fr.summaries.unavailable,
};

// Lines of text a summary takes before it is written: as many as its box keeps room for.
const skeletonWidths: Record<SummaryBoxSize, string[]> = {
  md: ['w-full', 'w-5/6', 'w-2/3'],
  sm: ['w-3/4'],
};

function SummarySkeleton({ size }: { size: SummaryBoxSize }) {
  return skeletonWidths[size].map((width) => (
    <span key={width} className="flex h-lh items-center">
      <Skeleton tone="tint" className={`h-3 ${width}`} />
    </span>
  ));
}

// The box of a message sits under the box of its conversation, which already tells the credit
// back with the next one: the short words keep the same sentence from showing twice.
function failureMessage(code: FailureCode, size: SummaryBoxSize): string {
  return code === 'AI_CREDIT_EXHAUSTED' && size === 'sm'
    ? fr.summaries.creditExhaustedShort
    : failureMessages[code];
}

interface SummaryFailureProps {
  code: FailureCode;
  size: SummaryBoxSize;
  onRetry: (() => void) | undefined;
}

function SummaryFailure({ code, size, onRetry }: SummaryFailureProps) {
  // Only an AI down for a while may answer a retry: an exhausted credit or a refused key stay so
  // until someone acts.
  const retryable = code === 'AI_UNAVAILABLE' && onRetry !== undefined;
  const action = retryable ? { label: fr.common.retry, onClick: onRetry } : undefined;
  return <StateMessage layout="inline" message={failureMessage(code, size)} action={action} />;
}

// The text of the AI is set as a text node: never markup, never a link, whatever it holds.
function SummaryContent({ summary, size, onRetry }: Omit<SummaryBoxProps, 'title'>) {
  switch (summary.status) {
    case 'waiting':
      return <SummarySkeleton size={size} />;
    case 'writing':
    case 'done':
      return <p>{summary.summary}</p>;
    case 'missing':
      return <StateMessage layout="inline" message={fr.summaries.missing} />;
    case 'failed':
      return <SummaryFailure code={summary.code} size={size} onRetry={onRetry} />;
  }
}

function expectedOfYouIn(summary: SummaryState): string | undefined {
  const written = summary.status === 'writing' || summary.status === 'done';
  return written ? (summary.expectedOfYou ?? undefined) : undefined;
}

function ExpectedOfYou({ text }: { text: string }) {
  return (
    <p className="flex items-baseline gap-2.5">
      <Chip tone="tint" size="sm">
        {fr.summaries.expectedOfYou}
      </Chip>
      <span className="min-w-0">{text}</span>
    </p>
  );
}

// A « Réessayer » goes away once clicked: the focus stays on its box rather than fall to the page.
function focusingFirst(box: RefObject<HTMLElement | null>, action: () => void): () => void {
  return () => {
    box.current?.focus();
    action();
  };
}

/** Stands in for the content of a box that fails to render: the mail around it stays readable. */
function SummaryCrash({ onRetry }: { onRetry: () => void }) {
  return (
    <StateMessage
      layout="inline"
      message={fr.summaries.unavailable}
      action={{ label: fr.common.retry, onClick: onRetry }}
    />
  );
}

interface SummaryBoxProps {
  title: string;
  /** `sm` for a message of a conversation, inside its item. */
  size: SummaryBoxSize;
  summary: SummaryState;
  /** Asks for the summary again; absent while it cannot be. */
  onRetry: (() => void) | undefined;
  /** Told the box as it shows, such as to give it the focus. */
  onShown?: ((box: HTMLElement) => void) | undefined;
}

/**
 * A summary written by the AI, in its box from the start: lines in waiting, then the text as it is
 * written, with what is expected of the owner when there is something; else why there is none.
 * The box stays whatever happens inside it, a failure to render included.
 */
export function SummaryBox({ title, size, summary, onRetry, onShown }: SummaryBoxProps) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (box.current !== null) {
      onShown?.(box.current);
    }
  }, [onShown]);
  const retry = onRetry === undefined ? undefined : focusingFirst(box, onRetry);
  // Made once: a new component at each render would remount the fallback.
  const crash = useCallback(
    ({ reset }: ErrorComponentProps) => <SummaryCrash onRetry={focusingFirst(box, reset)} />,
    [],
  );
  const expected = expectedOfYouIn(summary);
  const busy = summary.status === 'waiting' || summary.status === 'writing';
  return (
    <TintedBox
      ref={box}
      title={title}
      icon={<TextAlignStartIcon />}
      size={size}
      aside={expected === undefined ? undefined : <ExpectedOfYou text={expected} />}
      busy={busy}
    >
      <CatchBoundary getResetKey={() => summary.status} errorComponent={crash}>
        <SummaryContent size={size} summary={summary} onRetry={retry} />
      </CatchBoundary>
    </TintedBox>
  );
}
