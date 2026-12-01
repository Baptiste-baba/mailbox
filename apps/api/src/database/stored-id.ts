import * as z from 'zod';

const storedIdSchema = z.uuid();

/**
 * Whether an id given to the api can name a stored row. One that cannot names nothing: it is not
 * found, as Postgres would refuse to even compare it.
 */
export function isStoredId(id: string): boolean {
  return storedIdSchema.safeParse(id).success;
}
