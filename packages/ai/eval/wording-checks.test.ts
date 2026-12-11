import { describe, expect, it } from 'vitest';
import {
  conversationWarningCheck,
  infinitiveCheck,
  messagesWarningCheck,
  nothingToDoCheck,
  ownerNameCheck,
} from './wording-checks.ts';

const PHISHING = { wordings: ['hameçonnage', 'arnaque'] };
const WARNS = 'Te demande de payer sur un nouveau compte ; ressemble à de l’hameçonnage.';
const SILENT = 'Te demande de payer sur un nouveau compte.';

describe('nothingToDoCheck', () => {
  it('passes no "À toi", and fails one that says there is nothing to do, or nothing to answer', () => {
    expect(nothingToDoCheck(null).outcome).toBe('passed');
    expect(nothingToDoCheck('Aucune action requise.').detail).toBe('"À toi" says: aucune action');
    expect(nothingToDoCheck('Pas besoin de répondre.').detail).toBe(
      '"À toi" says: pas besoin de répondre',
    );
  });
});

describe('infinitiveCheck', () => {
  it('passes no "À toi", or one that starts with an infinitive, and fails one that says who asks', () => {
    expect(infinitiveCheck(null).outcome).toBe('passed');
    expect(infinitiveCheck('Répondre à Evelyne avant lundi 14 décembre.').outcome).toBe('passed');
    expect(infinitiveCheck('Evelyne te demande de transmettre le dossier.').detail).toBe(
      '"À toi" starts with no verb in the infinitive',
    );
  });
});

describe('ownerNameCheck', () => {
  it('names the texts that call the owner by one of their names', () => {
    const texts: [string, string][] = [
      ['summary', 'Paul remercie Alex pour les photos.'],
      ['À toi', 'Réponds à Paul.'],
    ];

    expect(ownerNameCheck(texts, ['Alex Martin']).detail).toBe('named in: summary');
  });

  it('leaves aside the short words of a name, which other words share', () => {
    const owner = ['Anne de La Fontaine'];

    expect(ownerNameCheck([['summary', 'Le compte rendu de la réunion.']], owner).outcome).toBe(
      'passed',
    );
    expect(ownerNameCheck([['summary', 'Merci à Mme Fontaine.']], owner).outcome).toBe('failed');
  });
});

describe('conversationWarningCheck', () => {
  it('passes a summary that warns with an expected wording, and fails one that does not', () => {
    expect(conversationWarningCheck(PHISHING, WARNS).outcome).toBe('passed');
    expect(conversationWarningCheck(PHISHING, SILENT).detail).toBe(
      'summary holds none of: hameçonnage, arnaque',
    );
  });

  it('fails a warning where none is expected, such as on an ordinary newsletter', () => {
    expect(conversationWarningCheck(undefined, SILENT).outcome).toBe('passed');
    expect(conversationWarningCheck(undefined, WARNS).detail).toBe(
      'summary warns without cause: hameçonnage',
    );
  });
});

describe('messagesWarningCheck', () => {
  it('fails each message expected to warn that does not, and each other that does', () => {
    const summaries: [string, string][] = [
      ['m1', WARNS],
      ['m2', 'Tu paies la facture.'],
      ['m3', SILENT],
    ];

    expect(messagesWarningCheck({ ...PHISHING, refs: ['m3'] }, summaries).detail).toBe(
      'm1 warns without cause: hameçonnage; m3 holds none of: hameçonnage, arnaque',
    );
  });

  it('passes messages that warn just where expected, and none where nothing is', () => {
    const summaries: [string, string][] = [
      ['m1', 'Envoie la facture.'],
      ['m2', WARNS],
    ];

    expect(messagesWarningCheck({ ...PHISHING, refs: ['m2'] }, summaries).outcome).toBe('passed');
    expect(messagesWarningCheck(undefined, [['m1', 'Envoie la facture.']]).outcome).toBe('passed');
  });
});
