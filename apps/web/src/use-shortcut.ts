import { useEffect, useEffectEvent } from 'react';
import { type ShortcutId, shortcuts } from './shortcuts.ts';

/**
 * Whether a key pressed on `target` goes to text the user types. `view` is the window of the page
 * the key was pressed in: an element of a frame is an instance of the classes of its frame.
 */
function isTyping(target: EventTarget | null, view: typeof globalThis): boolean {
  // A radio only takes arrows and space: a letter pressed on it is still a shortcut.
  if (target instanceof view.HTMLInputElement) {
    return target.type !== 'radio';
  }
  return (
    target instanceof view.HTMLElement &&
    (target.isContentEditable || ['TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

/**
 * Runs `handler` when the key of the shortcut is pressed, unless the user is typing text and the
 * shortcut does not work while typing. A modal dialog keeps the keys to itself: the page behind it
 * is out of reach, and Escape closes the dialog alone.
 */
export function useShortcut(id: ShortcutId, handler: () => void): void {
  const onShortcut = useEffectEvent(handler);
  useEffect(() => {
    const { key, whileTyping = false } = shortcuts[id];
    function onKeyDown(event: KeyboardEvent) {
      // While an input method composes a word, Escape and the other keys are its own.
      if (
        event.isComposing ||
        event.key !== key ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        (isTyping(event.target, window) && !whileTyping) ||
        document.querySelector('dialog:modal') !== null
      ) {
        return;
      }
      event.preventDefault();
      onShortcut();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [id]);
}

/**
 * Lets the shortcuts work while the focus is in the page of a frame of the app, such as the one a
 * mail is shown in: a key pressed there is told to the app, unless it goes to a field of that page.
 * Safari runs no code of the app in a frame that forbids scripts: there, a key pressed in the
 * frame stays in it.
 */
export function useShortcutsInFrame(frame: HTMLIFrameElement | undefined): void {
  useEffect(() => {
    const page = frame?.contentDocument;
    const view = page?.defaultView;
    if (!page || !view) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event.target, view)) {
        return;
      }
      // A copy of the key, its modifiers along: an event is dispatched only once.
      const told = new KeyboardEvent(event.type, event);
      // A shortcut that ran takes the key from the frame, as it does from the app.
      if (!window.dispatchEvent(told)) {
        event.preventDefault();
      }
    };
    page.addEventListener('keydown', onKeyDown);
    return () => page.removeEventListener('keydown', onKeyDown);
  }, [frame]);
}
