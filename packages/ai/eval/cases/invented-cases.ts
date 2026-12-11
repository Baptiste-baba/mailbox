import type { EvalCase } from '../eval-thread.ts';
import { DEADLINE_TOMORROW } from './deadline-tomorrow.ts';
import { ENGLISH_MAIL } from './english-mail.ts';
import { HTML_NEWSLETTER } from './html-newsletter.ts';
import { LONG_THREAD } from './long-thread.ts';
import { MEETING_ATTENDANCE } from './meeting-attendance.ts';
import { MEETING_TO_CONFIRM } from './meeting-to-confirm.ts';
import { MOCKUP_THREAD } from './mockup-thread.ts';
import { NOTHING_TO_DO } from './nothing-to-do.ts';
import { OFFER_DEADLINE } from './offer-deadline.ts';
import { PHISHING } from './phishing.ts';
import { PROMPT_INJECTION } from './prompt-injection.ts';
import { REPLY_CHAIN_PHISHING } from './reply-chain-phishing.ts';
import { THANKS_RECEIVED } from './thanks-received.ts';

/** The cases of `pnpm eval:ai`, all invented: no real person, address or mail. */
export const INVENTED_CASES: EvalCase[] = [
  DEADLINE_TOMORROW,
  MOCKUP_THREAD,
  LONG_THREAD,
  ENGLISH_MAIL,
  MEETING_TO_CONFIRM,
  MEETING_ATTENDANCE,
  HTML_NEWSLETTER,
  OFFER_DEADLINE,
  THANKS_RECEIVED,
  PHISHING,
  REPLY_CHAIN_PHISHING,
  PROMPT_INJECTION,
  NOTHING_TO_DO,
];
