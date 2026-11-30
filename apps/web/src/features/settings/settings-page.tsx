import { Section, StateMessage } from '@mailbox/ui';
import type { ErrorComponentProps } from '@tanstack/react-router';
import { useId } from 'react';
import { fr } from '../../i18n/fr.ts';
import { PasskeySettings, SessionActions } from '../auth/index.ts';
import { MailboxSettings } from '../mailboxes/index.ts';
import { SettingsBackButton } from './settings-back-button.tsx';

/** The settings of the app: the connected mailboxes, then the security of the account. */
export function SettingsPage() {
  const securityId = useId();
  return (
    <main className="h-full overflow-y-auto bg-page">
      <div className="mx-auto flex w-full max-w-216 flex-col px-8 pt-5 pb-16 compact:px-4 compact:pt-screen-5">
        <div className="flex items-center gap-3">
          <SettingsBackButton />
          <h1 className="text-title font-semibold text-heading">{fr.settings.title}</h1>
        </div>
        <div className="mt-8 flex flex-col gap-12">
          <MailboxSettings />
          <section aria-labelledby={securityId} className="flex flex-col gap-6">
            <h2 id={securityId} className="text-subject font-semibold text-heading">
              {fr.settings.security}
            </h2>
            <PasskeySettings />
            <Section title={fr.settings.devices} level={3} description={fr.settings.devicesIntro}>
              <SessionActions />
            </Section>
          </section>
        </div>
      </div>
    </main>
  );
}

/** The settings could not show: the rest of the app goes on. */
export function SettingsCrash({ reset }: ErrorComponentProps) {
  return (
    <main className="grid h-full place-items-center bg-page">
      <StateMessage
        message={fr.settings.crash}
        action={{ label: fr.common.retry, onClick: reset }}
      />
    </main>
  );
}
