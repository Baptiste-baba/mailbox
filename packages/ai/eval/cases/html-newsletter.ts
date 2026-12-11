import type { EvalCase } from '../eval-thread.ts';

// A newsletter sent in HTML only, laid out in tables, with styles, a tracking pixel and links:
// nothing is expected of the reader.
export const HTML_NEWSLETTER: EvalCase = {
  name: 'html-newsletter',
  subject: 'La Gazette du Vélo – décembre',
  messages: [
    {
      fromName: 'La Gazette du Vélo',
      fromSelf: false,
      sentAt: '2026-12-04T06:00:00Z',
      html: `<!DOCTYPE html><html><head><style>.titre{font-size:24px;color:#1a5d1a}</style></head><body>
<table width="600" role="presentation" cellpadding="0" cellspacing="0">
<tr><td><img src="https://gazette-velo.example/logo.png" alt="La Gazette du Vélo" width="200"></td></tr>
<tr><td class="titre"><h1>Les nouvelles de décembre</h1></td></tr>
<tr><td><h2>Une nouvelle piste cyclable le long du canal</h2>
<p>Les 4 kilomètres entre le port et la gare sont ouverts depuis lundi : une voie séparée, éclairée la nuit.</p></td></tr>
<tr><td><h2>Fête du vélo d'hiver</h2>
<p>Rendez-vous samedi 12 décembre place du Marché, de 10 h à 17 h : réparations gratuites, marquage antivol et vin chaud.</p>
<p><a href="https://gazette-velo.example/fete?utm_source=newsletter&amp;utm_campaign=dec">Voir le programme</a></p></td></tr>
<tr><td><table role="presentation"><tr><td>Éclairage avant</td><td>-20 %</td></tr><tr><td>Gants d'hiver</td><td>-15 %</td></tr></table>
<p>Offres valables jusqu'au 31 décembre dans les boutiques partenaires.</p></td></tr>
<tr><td style="font-size:11px;color:#888">Vous recevez ce mail car vous êtes abonné à La Gazette du Vélo.
<a href="https://gazette-velo.example/desinscription?id=ab12">Se désinscrire</a></td></tr>
<tr><td><img src="https://track.gazette-velo.example/open.gif?id=ab12" width="1" height="1" alt=""></td></tr>
</table></body></html>`,
    },
  ],
  expect: { mention: ['vélo'], expectedOfYou: 'none' },
};
