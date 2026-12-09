import { cdp } from 'vitest/browser';

/** A finger's target, as CLAUDE.md sets it. */
const FINGER = 44;

const CONTROLS =
  'a[href], button, summary, input:not([type="hidden"]), select, textarea, [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

/**
 * Drives the page with a finger, as a phone does: `(pointer: coarse)` matches and `touch:` styles
 * apply, until called again with `false`.
 */
export async function emulateTouchScreen(enabled: boolean) {
  await cdp().send('Emulation.setTouchEmulationEnabled', { enabled, maxTouchPoints: 5 });
}

/** What a finger presses for the control: a radio or a checkbox is drawn by its label. */
function pressedArea(control: Element): Element {
  const drawnByLabel =
    control instanceof HTMLInputElement &&
    (control.type === 'radio' || control.type === 'checkbox');
  return (drawnByLabel ? control.closest('label') : null) ?? control;
}

/** Whether a finger landing on the point reaches the control, on it or on one of its labels. */
function reaches(control: Element, x: number, y: number): boolean {
  const landed = document.elementFromPoint(x, y);
  if (landed === null) {
    return false;
  }
  const labels =
    'labels' in control && control.labels instanceof NodeList ? [...control.labels] : [];
  return [pressedArea(control), ...labels].some((area) => area.contains(landed));
}

/** How far from the point, step by step in one direction, a finger still reaches the control. */
function reachFrom(control: Element, x: number, y: number, [dx, dy]: [number, number]): number {
  let distance = 0;
  while (distance < FINGER && reaches(control, x + dx * (distance + 1), y + dy * (distance + 1))) {
    distance += 1;
  }
  return distance;
}

/** The size of what reaches the control through its centre, across and down. */
function targetSize(control: Element, x: number, y: number) {
  const reach = (direction: [number, number]) => reachFrom(control, x, y, direction);
  return {
    width: reach([-1, 0]) + 1 + reach([1, 0]),
    height: reach([0, -1]) + 1 + reach([0, 1]),
  };
}

function nameOf(control: Element): string {
  const name = control.getAttribute('aria-label') ?? control.textContent?.trim().slice(0, 40);
  return name || control.tagName.toLowerCase();
}

/**
 * Whether the whole of the control is on screen and uncovered, as far as its centre lines go: a
 * control partly out of the screen, or partly under another, has nothing to say about its size.
 */
function inFullView(control: Element, box: DOMRect): boolean {
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const edges: [number, number][] = [
    [x, y],
    [box.left + 1, y],
    [box.right - 1, y],
    [x, box.top + 1],
    [x, box.bottom - 1],
  ];
  return edges.every(([edgeX, edgeY]) => reaches(control, edgeX, edgeY));
}

/**
 * Waits for what moves on screen, such as a panel sliding in, to come to rest. What moves for ever,
 * such as the pulse of a placeholder, is left running.
 */
async function comeToRest() {
  const ending = document
    .getAnimations()
    .filter((animation) => animation.effect?.getTiming().iterations !== Number.POSITIVE_INFINITY);
  await Promise.allSettled(ending.map((animation) => animation.finished));
}

/**
 * The controls on screen that a finger can press, but whose target is smaller than 44 px across or
 * down, as "name: width × height", once the screen has come to rest. A control partly out of the
 * screen or under another one is left out.
 */
export async function smallTouchTargets(): Promise<string[]> {
  await comeToRest();
  const small: string[] = [];
  for (const control of document.querySelectorAll(CONTROLS)) {
    const box = pressedArea(control).getBoundingClientRect();
    if (control.closest('[inert]') !== null || !inFullView(control, box)) {
      continue;
    }
    const { width, height } = targetSize(
      control,
      box.left + box.width / 2,
      box.top + box.height / 2,
    );
    if (width < FINGER || height < FINGER) {
      small.push(`${nameOf(control)}: ${width} × ${height}`);
    }
  }
  return small;
}
