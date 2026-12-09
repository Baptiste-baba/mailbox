import { fr } from '../../i18n/fr.ts';

/** What to do without the authenticator app, or without the password: folded until asked. */
export function LostAccess() {
  return (
    <details className="text-center">
      {/* Under a finger, the target grows to 44 px into the room around it: the text stays put. */}
      <summary className="mx-auto w-fit cursor-pointer list-none rounded-sm font-medium text-link touch:-my-3 touch:py-3 [&::-webkit-details-marker]:hidden">
        {fr.login.lostAccess}
      </summary>
      <p className="mt-3 text-small text-ink-2">{fr.login.lostAccessHelp}</p>
    </details>
  );
}
