import { BATCH_TEXT_LIMIT } from '@mailbox/ai';
import { describe, expect, it } from 'vitest';
import {
  keptSummaries,
  messageSummariesOf,
  promptTextOf,
  readSummaries,
  scriptConversation,
  scriptMessages,
} from './summaries-requests.ts';
import { useSummariesSuite } from './summaries-suite.ts';
import { insertTestMessage, insertTestThread, storedMessageIds } from './test-mail.ts';

const FIRST_MESSAGE_AT = new Date('2026-12-01T10:00:00.000Z');
const ADDRESS = /[\w.+-]+@[\w-]+(\.[\w-]+)+/;
const STORED_ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
// An invented mail sent as HTML only, laid out as invoices and newsletters are.
const INVOICE_HTML =
  '<table role="presentation"><tr><td style="padding:16px">' +
  '<p>Votre <b>facture</b> de décembre est disponible.</p>' +
  '<p><a href="https://factures.example.com/suivi?id=42">Voir la facture</a>' +
  '<img src="https://factures.example.com/logo.png" alt=""></p></td></tr></table>';

const suite = useSummariesSuite();

function insertThread(): Promise<string> {
  return insertTestThread(suite.database, suite.mailboxId, { lastMessageAt: FIRST_MESSAGE_AT });
}

function minutesLater(minutes: number): Date {
  return new Date(FIRST_MESSAGE_AT.getTime() + minutes * 60_000);
}

/** A thread of four senders: named, unnamed, named by their address, and the owner. */
async function insertThreadOfFourSenders(): Promise<string> {
  const threadId = await insertThread();
  const unnamed = { name: '', address: 'paul.mercier@example.org' };
  await insertTestMessage(suite.database, threadId, { sentAt: minutesLater(1), from: unnamed });
  const namedByAddress = { name: 'lea@example.net', address: 'lea@example.net' };
  await insertTestMessage(suite.database, threadId, {
    sentAt: minutesLater(2),
    from: namedByAddress,
  });
  const owner = { name: 'Alex Martin', address: 'Alex@Studio.Example' };
  await insertTestMessage(suite.database, threadId, { sentAt: minutesLater(3), from: owner });
  return threadId;
}

async function openThreadOfFourSenders(): Promise<void> {
  const threadId = await insertThreadOfFourSenders();
  scriptConversation(suite.claude);
  scriptMessages(suite.claude, ['m1', 'm2', 'm3', 'm4']);
  await readSummaries(suite.api, suite.cookie, threadId, { ask: true });
}

describe('what the summaries of a thread send to Claude', () => {
  it('names each sender without an address, and marks the messages of the owner', async () => {
    await openThreadOfFourSenders();

    expect(suite.claude.requests).toHaveLength(2);
    for (const request of suite.claude.requests) {
      const prompt = promptTextOf(request);
      expect(prompt).toContain('<message ref="m1" de="Camille Roux" moi="non"');
      expect(prompt).toContain('<message ref="m2" de="(sans nom)" moi="non"');
      expect(prompt).toContain('<message ref="m3" de="(sans nom)" moi="non"');
      expect(prompt).toContain('<message ref="m4" de="Alex Martin" moi="oui"');
    }
  });

  it('holds no mail address and no id of the database', async () => {
    await openThreadOfFourSenders();

    expect(suite.claude.requests).toHaveLength(2);
    for (const request of suite.claude.requests) {
      const body = JSON.stringify(request.body);
      expect(body).not.toMatch(ADDRESS);
      expect(body).not.toMatch(STORED_ID);
    }
  });
});

describe('what the summaries of a mail sent as HTML only send to Claude', () => {
  it('is the text of the mail, without any of its markup', async () => {
    const threadId = await insertThread();
    await insertTestMessage(suite.database, threadId, {
      sentAt: minutesLater(1),
      bodyText: null,
      bodyHtml: INVOICE_HTML,
    });
    scriptConversation(suite.claude);
    scriptMessages(suite.claude, ['m1', 'm2']);

    await readSummaries(suite.api, suite.cookie, threadId, { ask: true });

    expect(suite.claude.requests).toHaveLength(2);
    for (const request of suite.claude.requests) {
      const prompt = promptTextOf(request);
      expect(prompt).toContain('Votre facture de décembre est disponible.\n\nVoir la facture');
      expect(prompt).not.toMatch(/<(table|tr|td|p|b|a|img)\b|href|https:/);
    }
  });
});

describe('the summaries of the messages of a long thread', () => {
  it('are made in several calls, without leaving a message out', async () => {
    const messageLength = 5_000;
    const messageCount = 60;
    const threadId = await insertTestThread(suite.database, suite.mailboxId, {
      lastMessageAt: FIRST_MESSAGE_AT,
      messageCount,
      messageText: 'x'.repeat(messageLength),
    });
    const refs = Array.from({ length: messageCount }, (_, index) => `m${index + 1}`);
    const perBatch = Math.floor(BATCH_TEXT_LIMIT / messageLength);
    scriptConversation(suite.claude);
    for (let start = 0; start < messageCount; start += perBatch) {
      scriptMessages(suite.claude, refs.slice(start, start + perBatch));
    }

    const events = await readSummaries(suite.api, suite.cookie, threadId, { ask: true });

    expect(suite.claude.messages.requests.length).toBeGreaterThan(1);
    expect(suite.claude.messages.requests).toHaveLength(Math.ceil(messageCount / perBatch));
    const messageIds = await storedMessageIds(suite.database, threadId);
    expect([...messageSummariesOf(events).keys()].sort()).toEqual([...messageIds].sort());
    expect(await keptSummaries(suite.database, messageIds)).toHaveLength(messageCount + 1);
  });
});
