import { type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import {
  COLLAPSED_FROM,
  type CollapseFrame,
  collapseDistance,
  collapseFrame,
  collapseProgress,
} from './header-collapse-frame.ts';

/** From beside ☰ to inside its bubble, the title moves this far to the right. */
const TITLE_SHIFT = 12;
/** Inside the bubble, room before the title and after the badge. */
const BUBBLE_PADDING = 14;
const BADGE_GAP = 8;
const CHIP_GAP = 10;
/** Where the end of a scroll is not told, how long a pause in it waits before the header settles. */
const SETTLE_DELAY = 140;

type Part<Element extends HTMLElement = HTMLElement> = RefObject<Element | null>;

export interface HeaderParts {
  title: Part<HTMLHeadingElement>;
  chip: Part<HTMLSpanElement>;
  badge: Part<HTMLSpanElement>;
  bubble: Part<HTMLButtonElement>;
  segment: Part<HTMLDivElement>;
  tabs: Part<HTMLDivElement>;
  search: Part<HTMLDivElement>;
}

/** The elements of the header that move as the list scrolls. */
export function useHeaderParts(): HeaderParts {
  const title = useRef<HTMLHeadingElement>(null);
  const chip = useRef<HTMLSpanElement>(null);
  const badge = useRef<HTMLSpanElement>(null);
  const bubble = useRef<HTMLButtonElement>(null);
  const segment = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLDivElement>(null);
  return useMemo(() => ({ title, chip, badge, bubble, segment, tabs, search }), []);
}

/** How far `scroller` can scroll. */
function scrollRange(scroller: HTMLElement): number {
  return scroller.scrollHeight - scroller.clientHeight;
}

/** How much the title shrinks into its bubble, where it takes the size of body text. */
function bubbleTitleScale(title: HTMLElement | null): number {
  if (title === null) {
    return 1;
  }
  const bodySize = getComputedStyle(document.documentElement).getPropertyValue('--text-body');
  return Number.parseFloat(bodySize) / Number.parseFloat(getComputedStyle(title).fontSize);
}

function place(part: Part, transform: string, opacity: number) {
  if (part.current !== null) {
    part.current.style.transform = transform;
    part.current.style.opacity = String(opacity);
  }
}

// Transforms and opacity only, read from widths that do not change while the list scrolls: the
// browser never lays the page out again for a frame.
function paint(parts: HeaderParts, frame: CollapseFrame, titleScale: number) {
  const scale = 1 - (1 - titleScale) * frame.shrink;
  const shift = TITLE_SHIFT * frame.shrink;
  const titleWidth = parts.title.current?.offsetWidth ?? 0;
  const badgeWidth = parts.badge.current?.offsetWidth ?? 0;
  const afterTitle = shift + titleWidth * scale;
  place(parts.title, `translateX(${shift}px) scale(${scale})`, 1);
  place(parts.chip, `translateX(${afterTitle + CHIP_GAP}px)`, 1 - frame.chipOut);
  place(parts.badge, `translateX(${afterTitle + BADGE_GAP}px)`, frame.badgeIn);
  const bubbleWidth =
    BUBBLE_PADDING +
    titleWidth * titleScale +
    (badgeWidth > 0 ? BADGE_GAP + badgeWidth : 0) +
    BUBBLE_PADDING;
  if (parts.bubble.current !== null) {
    parts.bubble.current.style.width = `${bubbleWidth}px`;
  }
  place(parts.bubble, `scaleX(${0.82 + 0.18 * frame.bubbleIn})`, frame.bubbleIn);
  place(parts.segment, `translateY(${(1 - frame.segmentIn) * 14}px)`, frame.segmentIn);
  place(parts.tabs, 'none', 1 - frame.tabsOut);
  place(parts.search, 'none', 1 - frame.searchOut);
}

/** Never half way: between the two states, the header goes on to the nearest. */
function settle(scroller: HTMLElement, reducedMotion: boolean) {
  const top = scroller.scrollTop;
  const distance = collapseDistance(scrollRange(scroller));
  if (top > 0 && top < distance) {
    scroller.scrollTo({
      top: top < distance / 2 ? 0 : distance,
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  }
}

/**
 * Calls `render` once a frame while `scroller` scrolls, and `settleNow` once the scroll ends: finger
 * lifted and momentum spent, where the browser tells it; a pause in the scroll elsewhere. Returns
 * how to stop.
 */
function followScroll(scroller: HTMLElement, render: () => void, settleNow: () => void) {
  let frame = 0;
  const renderFrame = () => {
    frame = 0;
    render();
  };
  const endsScroll = 'onscrollend' in scroller;
  let settleTimer: ReturnType<typeof setTimeout> | undefined;
  const onScroll = () => {
    frame ||= requestAnimationFrame(renderFrame);
    if (!endsScroll) {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(settleNow, SETTLE_DELAY);
    }
  };
  scroller.addEventListener('scroll', onScroll, { passive: true });
  scroller.addEventListener('scrollend', settleNow);
  return () => {
    scroller.removeEventListener('scroll', onScroll);
    scroller.removeEventListener('scrollend', settleNow);
    cancelAnimationFrame(frame);
    clearTimeout(settleTimer);
  };
}

/**
 * Turns the header into bubbles as `scroller` scrolls, and back: the scroll drives every step, so
 * that the header follows the finger. `layoutKey` names what changes the widths, such as the
 * title. Returns whether the bubbles are the header now.
 */
export function useHeaderCollapse(
  scroller: HTMLElement | null,
  parts: HeaderParts,
  layoutKey: string,
): boolean {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const titleScale = bubbleTitleScale(parts.title.current);
    const render = () => {
      const progress =
        scroller === null ? 0 : collapseProgress(scroller.scrollTop, scrollRange(scroller));
      paint(parts, collapseFrame(progress, reducedMotion.matches), titleScale);
      setCollapsed(progress > COLLAPSED_FROM);
    };
    render();
    return scroller === null
      ? undefined
      : followScroll(scroller, render, () => settle(scroller, reducedMotion.matches));
  }, [scroller, parts, layoutKey]);
  return collapsed;
}
