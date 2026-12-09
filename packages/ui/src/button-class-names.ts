import { joinClassNames } from './join-class-names.ts';
import { pressableClassNames } from './pressable-class-names.ts';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'text';
export type ButtonSize = 'lg' | 'field' | 'md' | 'sm';

// Hover states reuse the colour tokens. The border of `secondary` is drawn within its height, so every
// variant of a size lines up.
export const buttonVariantClassNames: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-on-primary available:hover:bg-primary-hover',
  secondary: 'border border-line bg-surface text-ink available:hover:bg-field',
  // An action that cannot be undone, such as removing: never the default one.
  danger: 'bg-danger-tint text-danger available:hover:bg-danger-tint-hover',
  text: 'text-link available:hover:bg-field',
};

// `field` is as tall as the fields and bars (44 px), for a button that stands among them.
const sizeClassNames: Record<ButtonSize, string> = {
  lg: 'h-12 text-body [&>svg]:icon-18',
  field: 'h-11 text-base [&>svg]:icon-18',
  md: 'h-10 text-base [&>svg]:icon-18',
  sm: 'h-8 text-small [&>svg]:icon-16',
};

const paddingClassNames: Record<ButtonSize, string> = {
  lg: 'px-5',
  field: 'px-4',
  md: 'px-4',
  sm: 'px-3',
};

function paddingClassName(variant: ButtonVariant, size: ButtonSize): string {
  return variant === 'text' ? 'px-2' : paddingClassNames[size];
}

/**
 * The look of a button with a text label, after an optional icon, whether it acts here or leads
 * elsewhere. Its corners are left to it: rounded, or round when it floats.
 */
export function buttonClassNames(variant: ButtonVariant, size: ButtonSize): string {
  return joinClassNames(
    'inline-flex flex-none items-center justify-center gap-2 whitespace-nowrap font-medium touch:min-h-11 touch:min-w-11',
    pressableClassNames,
    buttonVariantClassNames[variant],
    sizeClassNames[size],
    paddingClassName(variant, size),
  );
}
