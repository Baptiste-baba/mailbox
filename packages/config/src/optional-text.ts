import * as z from 'zod';

// Compose hands over a variable left unset as an empty text: the same as no variable.
export const optionalTextSchema = z
  .string()
  .optional()
  .transform((text) => (text === '' ? undefined : text));
