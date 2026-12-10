/**
 * A date as Claude reads it in a prompt: "mardi 8 décembre 2026 à 09:12", in the owner's time zone.
 * Written in French, with the day of the week, so that Claude turns "avant vendredi" into an
 * absolute date in the language of the summary.
 */
export function formatPromptDate(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone,
  }).format(date);
}
