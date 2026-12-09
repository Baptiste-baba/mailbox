import type { TotpEnrollment } from '@mailbox/shared';
import { ButtonLink, CopyButton, QrCode } from '@mailbox/ui';
import { SmartphoneIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { fr } from '../../i18n/fr.ts';
import { useTouchScreen } from '../../shell/touch-screen.ts';

// Groups of four, as authenticator apps show their keys: easier to read and type.
function groupedSecret(secret: string): string {
  return secret.match(/.{1,4}/g)?.join(' ') ?? secret;
}

interface AuthenticatorEnrollmentProps {
  enrollment: TotpEnrollment;
  /** The field for the first code of the app, under the key. */
  children: ReactNode;
}

/**
 * A new secret for the authenticator app: the QR code to scan and, beside it, the key in clear for
 * an app that cannot scan, or a password manager on this computer. On a phone or a tablet, which
 * cannot scan its own screen, a link also hands the account to the app on it.
 */
export function AuthenticatorEnrollment({ enrollment, children }: AuthenticatorEnrollmentProps) {
  const touchScreen = useTouchScreen();
  return (
    <div className="grid grid-cols-[auto_1fr] items-center gap-8 phone:grid-cols-1 phone:gap-6">
      <QrCode
        value={enrollment.otpauthUri}
        label={fr.authenticator.qrLabel}
        className="size-50 phone:justify-self-center"
      />
      <div className="flex flex-col gap-4">
        {touchScreen && (
          // The QR code's own address: the app that handles it opens with the account filled in.
          <ButtonLink variant="secondary" size="lg" href={enrollment.otpauthUri}>
            <SmartphoneIcon />
            {fr.authenticator.addToApp}
          </ButtonLink>
        )}
        <div className="flex flex-col gap-1.5 rounded-lg bg-field px-4 py-3">
          <span className="text-caption text-ink-2">{fr.authenticator.secretLabel}</span>
          <div className="flex items-center justify-between gap-3">
            {/* Wraps between the groups only, never inside one. */}
            <code className="font-sans text-body font-medium tracking-wide">
              {groupedSecret(enrollment.secret)}
            </code>
            <CopyButton
              text={enrollment.secret}
              label={fr.authenticator.copy}
              copiedLabel={fr.authenticator.copied}
              failedLabel={fr.authenticator.copyFailed}
            />
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
