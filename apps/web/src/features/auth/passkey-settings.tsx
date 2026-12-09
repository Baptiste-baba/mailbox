import type { PasskeySummary } from '@mailbox/shared';
import { Button, ListCard, ListRow, Section } from '@mailbox/ui';
import { useQuery } from '@tanstack/react-query';
import { KeyRoundIcon, PlusIcon } from 'lucide-react';
import { useState } from 'react';
import { passkeysQuery } from '../../api/passkeys-query.ts';
import { formatDayPhrase } from '../../dates/format-day-phrase.ts';
import { fr } from '../../i18n/fr.ts';
import { AddPasskeyDialog } from './add-passkey-dialog.tsx';
import { passkeysSupported } from './passkey-ceremony.ts';
import { RemovePasskeyDialog } from './remove-passkey-dialog.tsx';

/** The passkeys of the account, in the security settings: adding one, removing one. */
export function PasskeySettings() {
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<PasskeySummary>();
  return (
    <Section
      title={fr.passkey.listTitle}
      level={3}
      description={fr.passkey.listIntro}
      // Where the browser cannot create passkeys, none is offered to add.
      action={
        passkeysSupported() ? (
          <Button variant="primary" onClick={() => setAdding(true)}>
            <PlusIcon />
            {fr.passkey.add}
          </Button>
        ) : undefined
      }
    >
      <PasskeyList onRemove={setRemoving} />
      <AddPasskeyDialog open={adding} onClose={() => setAdding(false)} />
      <RemovePasskeyDialog passkey={removing} onClose={() => setRemoving(undefined)} />
    </Section>
  );
}

/** The passkeys, oldest first, or why there is none to show. */
function PasskeyList({ onRemove }: { onRemove: (passkey: PasskeySummary) => void }) {
  const passkeys = useQuery(passkeysQuery);
  const now = new Date();
  return (
    <ListCard
      items={passkeys.data?.passkeys}
      error={
        passkeys.isError
          ? {
              message: fr.passkey.loadError,
              action: { label: fr.common.retry, onClick: () => passkeys.refetch() },
            }
          : undefined
      }
      emptyMessage={fr.passkey.none}
      renderRow={(passkey) => (
        <PasskeyRow passkey={passkey} now={now} onRemove={() => onRemove(passkey)} />
      )}
    />
  );
}

interface PasskeyRowProps {
  passkey: PasskeySummary;
  now: Date;
  onRemove: () => void;
}

function PasskeyRow({ passkey, now, onRemove }: PasskeyRowProps) {
  const lastUsed =
    passkey.lastUsedAt === null ? undefined : formatDayPhrase(passkey.lastUsedAt, now);
  return (
    <ListRow
      leading={<KeyRoundIcon aria-hidden="true" className="icon-18" />}
      title={passkey.name}
      trailing={
        <Button
          variant="text"
          size="sm"
          onClick={onRemove}
          aria-label={fr.passkey.removeLabel(passkey.name)}
        >
          {fr.passkey.remove}
        </Button>
      }
    >
      <span className="text-small text-ink-2">
        {fr.passkey.history(formatDayPhrase(passkey.createdAt, now), lastUsed)}
      </span>
    </ListRow>
  );
}
