import { Button, PaneCard } from '@mailbox/ui';
import { useNavigate } from '@tanstack/react-router';
import { MailIcon, UnplugIcon } from 'lucide-react';
import { fr } from '../../i18n/fr.ts';
import type { ConnectionFailureMessage } from './connection-failure-message.ts';

/** MailBox on one side, the mailbox on the other, and the link between them broken. */
function BrokenLink() {
  const tile =
    'grid size-14 place-items-center rounded-xl border border-line bg-surface shadow-card';
  const dashes = 'w-10 border-t-2 border-dashed border-muted';
  return (
    <div aria-hidden="true" className="flex items-center">
      <span className={tile}>
        <img src="/favicon.svg" alt="" className="size-8" />
      </span>
      <span className={dashes} />
      <span className="grid size-10 place-items-center rounded-full bg-warn-tint text-warn">
        <UnplugIcon className="icon-18" />
      </span>
      <span className={dashes} />
      <span className={`${tile} text-tint-ink`}>
        <MailIcon className="icon-24" />
      </span>
    </div>
  );
}

/**
 * Where the browser lands when a mailbox could not be connected: what went wrong, what the
 * provider said, and the way back to the settings to try again.
 */
export function ConnectionFailure({ failure }: { failure: ConnectionFailureMessage }) {
  const navigate = useNavigate();
  return (
    <main className="flex h-full bg-page">
      <PaneCard>
        <div className="flex flex-1 overflow-y-auto">
          <div className="m-auto flex w-full max-w-120 flex-col items-center gap-8 px-6 py-10">
            <BrokenLink />
            <div role="alert" className="flex flex-col gap-2 text-center">
              <h1 className="text-subject font-semibold text-heading">
                {fr.mailboxes.connectionFailed}
              </h1>
              <p className="text-body text-ink-2">{failure.message}</p>
              {failure.providerDetail !== undefined && (
                <p className="text-caption text-ink-2">
                  {fr.mailboxes.providerDetail(failure.providerDetail)}
                </p>
              )}
            </div>
            <Button
              variant="primary"
              size="lg"
              onClick={() => navigate({ to: '/settings' })}
              className="w-full"
            >
              {fr.mailboxes.backToSettings}
            </Button>
          </div>
        </div>
      </PaneCard>
    </main>
  );
}
