// The text version of a newsletter, as mailing tools write it: each link after its label between
// angle brackets, with its tracking parameters.
export const newsletterPlainText = `Les nouveautés de novembre <https://news.example.com/view?id=8812&utm_source=mail>

Découvrez notre sélection du mois.

Voir la promotion <https://click.news.example.com/ls/click?upn=aZ81kQ-3d-3dXyz_4Pq&utm_campaign=nov>

Une question ? Écrivez à contact@www.shop.example.com ou <mailto:aide@shop.example.com>.

Se désinscrire <https://click.news.example.com/unsubscribe?u=4f2a9c&email=camille%40example.org>`;

// A plain text mail with bare addresses, one of them ending a sentence.
export const meetingInvitationText = `Bonjour Camille,

Pour notre point de jeudi, le lien de la visio : https://meet.example.com/abc-defg-hij?pwd=Q2x5

L'ordre du jour est sur www.equipe.example.org/points/jeudi.

Julien`;

// An HTML mail whose visible text is an address: the conversion keeps it as text.
export const htmlWithVisibleAddress = `<div>Si ce message ne s'affiche pas, ouvrez <a href="https://news.example.com/view?id=8812">https://news.example.com/view?id=8812</a></div>`;
