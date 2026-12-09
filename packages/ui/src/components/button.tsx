import type { ComponentProps } from 'react';
import { type ButtonSize, type ButtonVariant, buttonClassNames } from '../button-class-names.ts';
import { joinClassNames } from '../join-class-names.ts';
import { Kbd } from './kbd.tsx';

interface ButtonProps extends ComponentProps<'button'> {
  variant: ButtonVariant;
  size?: ButtonSize;
  /** Keyboard shortcut shown at the end of the button, such as ⌘↵. */
  shortcut?: string | undefined;
  /** Round and lifted, floating over what scrolls beneath, such as "Envoyer" on a phone. */
  floating?: boolean;
}

/**
 * A button with a text label, after an optional icon. Its type defaults to `button`, so that it never
 * submits a form by accident.
 */
export function Button({
  variant,
  size = 'md',
  shortcut,
  floating = false,
  type = 'button',
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={joinClassNames(
        buttonClassNames(variant, size),
        floating ? 'rounded-full shadow-float' : 'rounded-md',
        className,
      )}
      {...props}
    >
      {children}
      {shortcut !== undefined && (
        // Shown for sighted users only: read aloud, it would be appended to the button's name.
        <Kbd
          surface={variant === 'primary' ? 'accent' : 'plain'}
          aria-hidden="true"
          className="ml-auto"
        >
          {shortcut}
        </Kbd>
      )}
    </button>
  );
}
