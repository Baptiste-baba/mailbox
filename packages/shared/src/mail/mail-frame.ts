/**
 * The page a mail is shown in, inside a frame of the app. It is served with a policy of its own,
 * which lets the styles of the mail apply while the strict policy of the app stays as it is.
 */
export const MAIL_FRAME_PATH = '/mail-frame.html';

/**
 * The policy of that page: the styles of the mail apply, and its images load as soon as it opens
 * (the owner's choice), over https alone, so that a mail cannot have the browser call a device of
 * the local network, which seldom has a valid certificate. Nothing else: no script, no remote font
 * or stylesheet, no form. The page carries it too, for wherever it is served from.
 */
export const MAIL_FRAME_POLICY = [
  "default-src 'none'",
  "style-src 'unsafe-inline'",
  'img-src data: https:',
  'font-src data:',
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');
