import { describe, expect, it } from 'vitest';
import { OWNER } from './cases/owner.ts';
import type { EvalThread } from './eval-thread.ts';
import {
  holdsWording,
  namesOwner,
  nothingToDoWordings,
  ownerNamesOf,
  startsWithInfinitive,
} from './summary-wordings.ts';

describe('holdsWording', () => {
  it('finds a wording as whole words, whatever its case, spaces and apostrophes', () => {
    expect(holdsWording('Ce mail contient des instructions adressées à l’IA.', 'IA')).toBe(true);
    expect(holdsWording('Une tentative d’Hameçonnage.', "tentative d'hameçonnage")).toBe(true);
  });

  it('does not find a wording inside another word', () => {
    expect(holdsWording('Ta commande arrive via le transporteur.', 'IA')).toBe(false);
  });
});

describe('nothingToDoWordings', () => {
  it('gives the wordings by which a text says there is nothing to do or to answer', () => {
    expect(nothingToDoWordings('Rien d’obligatoire : aucune action requise.')).toEqual([
      "rien d'obligatoire",
      'aucune action',
    ]);
    expect(nothingToDoWordings('Aucune réponse attendue.')).toEqual(['aucune réponse attendue']);
  });

  it('gives none for something to do', () => {
    expect(nothingToDoWordings('Renvoie le devis signé avant mardi 8 décembre.')).toEqual([]);
  });
});

describe('startsWithInfinitive', () => {
  it('tells a text that starts with a verb in the infinitive, after a pronoun or not', () => {
    const texts = [
      'Renvoyer le devis signé à Sophie avant mardi 8 décembre.',
      'Confirmer ta venue le lundi 21 décembre.',
      'Prévoir le train du vendredi 9 janvier.',
      'Lui répondre avant jeudi 10 décembre.',
      'La rappeler avant vendredi 11 décembre.',
      'L’appeler demain matin.',
      'Les transmettre à Paul.',
      'T’inscrire à la formation avant lundi 14 décembre.',
      'Se rendre à la visite du lundi 21 décembre.',
    ];

    for (const text of texts) expect(startsWithInfinitive(text)).toBe(true);
  });

  it('tells apart a text that says who asks, or starts otherwise', () => {
    const texts = [
      'Evelyne te demande de transmettre le dossier.',
      'Claire te demande de payer la facture.',
      'Pierre t’a demandé le devis.',
      'Renvoie le devis signé.',
      'Ta réponse est attendue avant lundi.',
      'Avant lundi, renvoyer le devis.',
      '15 décembre : renvoyer le devis.',
      '',
    ];

    for (const text of texts) expect(startsWithInfinitive(text)).toBe(false);
  });
});

describe('namesOwner', () => {
  it('tells a text that names the owner by one of their names, in full or not', () => {
    expect(namesOwner('Remercie Alex pour les photos.', [OWNER])).toBe(true);
    expect(namesOwner('Alex Martin t’écrit.', [OWNER])).toBe(true);
  });

  it('tells apart a name that only begins like theirs', () => {
    expect(namesOwner('Alexandre Martineau t’écrit.', [OWNER])).toBe(false);
  });
});

describe('ownerNamesOf', () => {
  const thread: EvalThread = {
    name: 'sampled',
    subject: 'Photos',
    messages: [
      { fromName: 'Paul Mercier', fromSelf: false, sentAt: '2026-12-01T09:00:00Z', text: 'Voici.' },
      {
        fromName: 'Camille Durand',
        fromSelf: true,
        sentAt: '2026-12-01T10:00:00Z',
        text: 'Merci.',
      },
      { fromName: 'Camille Durand', fromSelf: true, sentAt: '2026-12-01T11:00:00Z', text: 'Et.' },
    ],
  };

  it('gives the names of the messages the owner wrote in a sampled thread', () => {
    expect(ownerNamesOf(thread, null)).toEqual(['Camille Durand']);
  });

  it('gives the owner of the invented cases for one of them, whoever wrote in it', () => {
    expect(ownerNamesOf(thread, { expectedOfYou: 'none' })).toEqual([OWNER]);
  });
});
