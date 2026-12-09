import type { ComponentProps } from 'react';
import { type ButtonSize, type ButtonVariant, buttonClassNames } from '../button-class-names.ts';
import { joinClassNames } from '../join-class-names.ts';

interface ButtonLinkProps extends ComponentProps<'a'> {
  variant: ButtonVariant;
  size?: ButtonSize;
}

/**
 * A link drawn as a button with a text label, after an optional icon: it leads elsewhere, such as
 * another app, rather than acting on the page.
 */
export function ButtonLink({ variant, size = 'md', className, ...props }: ButtonLinkProps) {
  return (
    <a
      className={joinClassNames(buttonClassNames(variant, size), 'rounded-md', className)}
      {...props}
    />
  );
}
