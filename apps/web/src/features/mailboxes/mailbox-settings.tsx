import type { MailboxSummary } from '@mailbox/shared';
import { Button, Chip, ListCard, ListRow, Section, Swatch } from '@mailbox/ui';
import { useQuery } from '@tanstack/react-query';
import { PlusIcon } from 'lucide-react';
import { useState } from 'react';
import { mailProvidersQuery } from '../../api/mail-providers-query.ts';
import { mailboxesQuery } from '../../api/mailboxes-query.ts';
import { fr } from '../../i18n/fr.ts';
import { AddMailboxDialog } from './add-mailbox-dialog.tsx';
import { MailboxSyncBadge, MailboxSyncDetail } from './mailbox-sync-status.tsx';
import { ReconnectMailboxDialog } from './reconnect-mailbox-dialog.tsx';
import { RemoveMailboxDialog } from './remove-mailbox-dialog.tsx';

/** The connected mailboxes, in the settings: seeing them, adding, reconnecting or removing one. */
export function MailboxSettings() {
  const [adding, setAdding] = useState(false);
  const [reconnecting, setReconnecting] = useState<MailboxSummary>();
  const [removing, setRemoving] = useState<MailboxSummary>();
  const providers = useQuery(mailProvidersQuery);
  const gmailConfigured = providers.data?.providers.includes('gmail');
  return (
    <Section
      title={fr.mailboxes.title}
      level={2}
      description={fr.mailboxes.intro}
      action={
        <Button
          variant="primary"
          onClick={() => setAdding(true)}
          disabled={gmailConfigured !== true}
        >
          <PlusIcon />
          {fr.mailboxes.add}
        </Button>
      }
    >
      {gmailConfigured === false && (
        <p className="rounded-md bg-field px-4 py-3 text-small text-ink">
          {fr.mailboxes.notConfigured}
        </p>
      )}
      <MailboxList onReconnect={setReconnecting} onRemove={setRemoving} />
      <AddMailboxDialog open={adding} onClose={() => setAdding(false)} />
      <ReconnectMailboxDialog mailbox={reconnecting} onClose={() => setReconnecting(undefined)} />
      <RemoveMailboxDialog mailbox={removing} onClose={() => setRemoving(undefined)} />
    </Section>
  );
}

interface MailboxListProps {
  onReconnect: (mailbox: MailboxSummary) => void;
  onRemove: (mailbox: MailboxSummary) => void;
}

/** The mailboxes, in the order they were connected, or why there is none to show. */
function MailboxList({ onReconnect, onRemove }: MailboxListProps) {
  const mailboxes = useQuery(mailboxesQuery);
  const now = new Date();
  return (
    <ListCard
      items={mailboxes.data?.mailboxes}
      error={
        mailboxes.isError
          ? {
              message: fr.common.mailboxesError,
              action: { label: fr.common.retry, onClick: () => mailboxes.refetch() },
            }
          : undefined
      }
      emptyMessage={fr.mailboxes.none}
      renderRow={(mailbox) => (
        <MailboxRow
          mailbox={mailbox}
          now={now}
          onReconnect={() => onReconnect(mailbox)}
          onRemove={() => onRemove(mailbox)}
        />
      )}
    />
  );
}

interface MailboxRowProps {
  mailbox: MailboxSummary;
  now: Date;
  onReconnect: () => void;
  onRemove: () => void;
}

function MailboxRow({ mailbox, now, onReconnect, onRemove }: MailboxRowProps) {
  const trailing = (
    <>
      {mailbox.status === 'reconnectRequired' ? (
        <>
          <Chip tone="warn">{fr.mailboxes.reconnectRequired}</Chip>
          <Button
            variant="text"
            size="sm"
            onClick={onReconnect}
            aria-label={fr.mailboxes.reconnectMailbox(mailbox.name)}
          >
            {fr.common.reconnect}
          </Button>
        </>
      ) : (
        <MailboxSyncBadge sync={mailbox.sync} now={now} />
      )}
      <Button
        variant="text"
        size="sm"
        onClick={onRemove}
        aria-label={fr.mailboxes.removeLabel(mailbox.name)}
      >
        {fr.mailboxes.remove}
      </Button>
    </>
  );
  return (
    <ListRow
      leading={<Swatch color={mailbox.color} shape="circle" />}
      title={mailbox.name}
      trailing={trailing}
    >
      <span className="truncate text-small text-ink-2">{mailbox.address}</span>
      {mailbox.status === 'connected' && <MailboxSyncDetail sync={mailbox.sync} now={now} />}
    </ListRow>
  );
}
