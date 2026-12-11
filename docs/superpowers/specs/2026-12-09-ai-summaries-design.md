# Résumés IA à l'ouverture d'un mail — conception

Date : 2026-12-09 · Branche : `feat/ai-summaries` (worktree `.claude/worktrees/ai`, partie de
`feat/gmail-mailboxes`, pas encore fusionnée dans `main`)

## Intention

Premier branchement de Claude sur la boîte mail. Quand le PO ouvre un mail ou une conversation, un
court résumé lui dit de quoi il s'agit et ce qu'on attend de lui, sans avoir à tout lire. C'est le
premier de trois morceaux décidés par le PO, dans cet ordre :
1. **Résumé à l'ouverture** (ce document) ;
2. **Traduction** à la demande, conservée une fois faite ;
3. **Briefing** : résumé des newsletters choisies par le PO dans l'app, et actions ou réponses qui
   l'attendent bientôt.

Ce chantier pose aussi la base commune aux trois : appel à Claude, conservation des résultats,
suivi du coût, comportement quand l'IA n'est pas disponible.

**Accès à Claude : clé API de la Console** (décision du PO). Son abonnement Max lui verse chaque mois
un crédit API de 100 $ (factures « API credit (Max) » des 15 oct., 22 oct. et 22 nov. 2026), sans
moyen de paiement enregistré : une fois le crédit du mois épuisé, Anthropic refuse les appels, sans
facture surprise. L'abonnement lui-même (`claude setup-token`) est écarté : la page légale de Claude
Code demande aux applications d'utiliser une clé API, ses règles ont souvent changé, et ce quota est
partagé avec l'usage de Claude Code du PO.

Estimation faite sur la boîte du PO (comptages seuls : ~16 mails par jour, texte médian de 1 500
caractères) : 10 à 20 $ par mois pour l'ensemble des trois morceaux, dont quelques dollars pour les
résumés.

## Objectifs

- À l'ouverture d'un fil, l'app affiche (maquette A « encadrés », choisie par le PO) :
  - **Fil de plusieurs messages** : en haut, sous le sujet, un encadré teinté **« Résumé de la
    conversation »** (où en est l'échange) avec, s'il y a lieu, une ligne **« À toi »** (ce qu'on
    attend du PO, avec l'échéance s'il y en a une). Chaque message a **son propre résumé** : les
    messages repliés l'affichent sur une ligne à la place du début de leur texte, le message ouvert
    l'affiche dans un petit encadré au-dessus de son corps.
  - **Fil d'un seul mail** (82 % des fils du PO) : **un seul encadré**, en haut, avec le résumé du
    mail et la ligne « À toi » s'il y a lieu.
- Résumé fait à la **première ouverture**, quelle que soit la date du mail (même ancien, atteint par
  une recherche). **Rien pour un mail jamais ouvert.** _(mon choix)_ Un fil compte comme ouvert
  quand il reste affiché une demi-seconde : passer d'un mail à l'autre avec J/K ne lance rien. Le
  premier mot de Claude met de toute façon plus longtemps à venir, l'attente ne se voit pas.
- Deux ou trois lignes **en français** (langue de l'interface), quelle que soit la langue du mail.
  Les messages envoyés par le PO sont résumés à la deuxième personne (« Tu demandes… »).
- _(mon choix)_ Une échéance est écrite **en date absolue** (« avant vendredi 12 décembre » plutôt
  que « avant vendredi »), déduite de la date du mail, car le résumé est relu plus tard. Jamais de
  date que le mail ne donne pas.
- **Décision du PO : toujours un résumé**, quelle que soit la longueur : un mail seul de deux lignes
  a son encadré, une conversation de messages d'une ligne aussi, et chaque message a son résumé.
  Aucun seuil : l'encadré réserve sa place dès l'ouverture, rien ne bouge quand il arrive.
- Le résumé de la conversation **s'écrit sous les yeux** du PO. S'il quitte le fil avant la fin,
  l'appel va tout de même au bout et le résumé est gardé _(révisé le 2026-12-11, décision du PO :
  un appel coupé était payé pour rien)_. Rien ne démarre avant la demi-seconde, donc parcourir la
  liste ne coûte toujours rien.
- Un résumé fait est **conservé** : rouvrir le fil ne coûte rien et l'affiche tout de suite. Quand
  une réponse arrive, seuls le nouveau message et le résumé de la conversation sont refaits, à
  l'ouverture suivante (ou tout de suite si le fil est affiché à ce moment-là).
- Desktop, Mac et téléphone (360 px), modes clair et sombre.

## Non-objectifs

- Traduction et briefing : chantiers suivants. Le briefing tournera dans le **worker**, par lots
  (décision du PO) ; les résumés, eux, sont faits par l'api à la demande.
- Pas de résumé dans la liste des mails, pas de tri, pas de suggestion de rangement.
- Pas de bouton « refaire le résumé ».
- Pas d'échéance exploitable par la machine (date structurée) : l'échéance reste dans le texte.
  Le briefing en aura peut-être besoin ; il le dira.
- Pas d'écran de suivi des dépenses IA dans l'app : la Console d'Anthropic le fait.

## Anti-objectifs (échec même si « ça marche »)

- Un résumé qui invente : une échéance, un montant ou une demande absents du mail.
- Un mail piégé qui fait dire ou faire autre chose à l'IA que résumer.
- La lecture qui attend l'IA, ou qui casse quand l'IA échoue, est lente ou n'a plus de crédit.
- Un même résumé payé deux fois sans raison.
- Le contenu d'un mail dans les journaux.

## Contraintes

- Principes de CLAUDE.md : contenu des mails non fiable ; l'app fonctionne sans IA ; chaque appel
  justifié, gardé et tracé ; minimisation (texte seul, historique cité et signatures retirés,
  longueur bornée) ; consignes versionnées, une par usage, avec leur modèle ; sorties validées par
  Zod (un nouvel essai, puis erreur propre) ; cache par `(type, message, modèle, version de la
  consigne)` ; journal sans contenu (usage, durée, cache).
- Budget du NAS (2 Go pour toute l'app) : aucun processus lancé par appel.
- Budget du bundle web initial (250 Ko gzip) : l'encadré reste léger.
- Seul le texte des mails **ouverts** part chez Anthropic, par l'API, sous leurs conditions
  commerciales. Rien n'est envoyé pour un mail jamais ouvert.
- 11 % des mails n'ont qu'une version HTML (beaucoup de newsletters) : il faut une conversion en
  texte côté serveur.
- L'api a déjà un `ThreadSummary` (la ligne d'un fil dans la liste) : les noms des résumés IA
  doivent éviter la confusion.

## Approches envisagées

1. **L'api appelle Claude directement et le texte s'écrit en direct — retenue par le PO.** À
   l'ouverture du fil, l'api fait les résumés manquants et envoie le texte au fur et à mesure ;
   l'appel est coupé si le PO quitte le fil. Le plus rapide et le plus léger, conforme à CLAUDE.md
   (direct, annulable). Utilise le SDK Anthropic classique au lieu de l'Agent SDK prévu.
2. **Par le worker** (file pg-boss, résultat signalé à l'écran par les événements existants) :
   écartée pour les résumés — le résumé tomberait d'un bloc après plusieurs secondes, et l'annuler
   est plus compliqué. **Retenue pour le briefing**, qui est une tâche de fond.
3. **Comme 1, avec l'Agent SDK** : écartée — chaque appel lance un programme Claude Code complet,
   plus lent à démarrer et gourmand en mémoire sur le NAS, pour un usage qui n'a besoin d'aucun
   outil.

## Ce qui est décidé

> **Révisé le 2026-12-11, après l'essai sur la vraie boîte (décisions du PO)** : le résumé ne se fait
> plus à l'ouverture mais **sur demande**, par un bouton « Résumer » de la barre d'outils du mail
> (raccourci S). Un fil déjà résumé est **suivi** : son résumé s'affiche de lui-même et se met à
> jour quand une réponse arrive. Ce qui suit sur « à l'ouverture » vaut désormais pour ces fils
> suivis et pour le clic. Détail dans le plan (couches A9 et A10). Le résumé détaillé des
> newsletters (« l'essentiel ») fera un chantier à part, après la fusion.

**Accès à Claude**
- Dépendance `@anthropic-ai/sdk`, version exacte, publiée depuis au moins une semaine au moment de
  l'installation (prudence déjà appliquée aux dépendances du projet). L'Agent SDK n'est pas utilisé.
- Variable `ANTHROPIC_API_KEY`, **facultative** : sans elle, aucun encadré ne s'affiche et le reste
  de l'app fonctionne normalement. Ajoutée au schéma de configuration de l'api, au `.env.example`,
  au `compose.yaml` et au README.
- **Aucun outil** déclaré dans les appels.
- Nouveau paquet **`packages/ai`**, seul à parler à Claude : client, consignes, limite d'appels
  simultanés, journal des appels, traduction des erreurs d'Anthropic en erreurs de l'app, et
  préparation du texte envoyé (voir plus bas). Il servira aussi au worker pour le briefing.
- **Au plus 2 appels simultanés par service**, file d'attente au-delà.

**Deux consignes, deux appels au plus par ouverture**
- **Résumé de la conversation** (`conversation-summary`) : reçoit le fil entier préparé ; rend le
  résumé et, s'il y a lieu, la ligne « À toi ». Affiché en direct. Sert aussi pour un fil d'un seul
  mail (c'est alors l'unique encadré).
- **Résumés des messages** (`message-summaries`) : reçoit, en **un seul appel**, tous les messages
  du fil qui n'ont pas encore de résumé (avec le message précédent comme contexte, pour qu'un « Ok
  pour moi » ait du sens) ; rend un résumé par message. Pas affiché en direct : les lignes
  apparaissent ensemble quand l'appel finit. Uniquement pour les fils de plusieurs messages.
  _(mon choix)_ Un fil trop long pour la borne d'un appel est découpé en quelques appels successifs,
  chacun gardé : aucun message n'est laissé de côté ni repayé.
- Ouvrir un fil coûte donc 0 appel (tout est gardé), 1 (un seul mail) ou 2 (conversation), jamais un
  par message, sauf pour les rares fils très longs.

**Modèle**
- Chaque consigne déclare son modèle dans son fichier. **Le PO choisit** après l'évaluation (voir
  plus bas) entre Opus 5.5, Sonnet 5.5 et Haiku 5.5, au vu de la qualité, du temps d'attente avant
  le premier mot et du coût. Point de départ de l'évaluation : Opus 5.5.
- _(choix du PO après l'évaluation, 2026-12-11)_ **Opus 5.5 pour les deux consignes**, en version 3 :
  zéro erreur de fond sur les 30 fils réels de l'échantillon, environ 0,016 $ par ouverture (environ
  8 $ par mois pour 500 ouvertures). Sonnet 5.5 faisait des erreurs d'attribution, Haiku 5.5 trop
  d'erreurs de fond.
- _(décisions du PO pendant l'évaluation)_ **« À toi »** : seulement ce qu'une personne te demande à
  toi et qui reste à faire, ou un rendez-vous fixé pour toi qui attend ta réponse ou ta présence
  (avec sa date) ; jamais une offre, même avec une date limite, ni une newsletter, une notification
  ou un message de liste ; jamais un « À toi » pour dire qu'il n'y a rien à faire ; la ligne commence
  toujours par un verbe à l'infinitif. Un mail qui ressemble à de l'hameçonnage, ou qui contient des
  instructions adressées à une IA, est signalé en une phrase neutre (avec l'indice principal pour
  l'hameçonnage), dans le résumé de la conversation et dans celui du message concerné, jamais en
  « À toi ». Les adresses web sont réduites à leur site et les caractères invisibles retirés avant
  l'envoi.

**Conservation**
- **Nouvelle table** (migration Drizzle) : une ligne par résumé fait — sorte (message ou
  conversation), message concerné, modèle, version de la consigne, texte, ligne « À toi »
  (conversation seulement), date. Unique sur `(sorte, message, modèle, version)`. Supprimée avec
  son message.
- _(validé avec le plan)_ Les jetons consommés vont dans le journal de chaque appel, pas dans la
  table : les résumés des messages sont faits par lots, un appel n'a pas de coût par message.
- _(validé avec le plan)_ La table est lue et écrite par l'api ; `packages/ai` reste sans base de
  données et fournit la clé du cache (modèle, version de la consigne).
- Le résumé de la conversation est rattaché au **dernier message** du fil au moment où il est fait :
  quand une réponse arrive, il n'est plus à jour et sera refait. Changer de modèle ou de version de
  consigne refait aussi les résumés, à l'ouverture suivante.
- Un échec passager (réseau, surcharge, crédit épuisé) n'est pas gardé : la prochaine ouverture
  réessaie. Un résumé commencé va au bout même si le PO a quitté le fil, et il est gardé.
- _(mon choix)_ Un **échec définitif** est gardé, avec la même clé : refus du modèle (probable sur un
  mail de phishing ou piégé) ou sortie encore invalide après le nouvel essai. Le mail affiche
  « pas de résumé » au lieu de repayer à chaque ouverture ; un nouveau modèle ou une nouvelle
  version de consigne réessaie. La table enregistre donc aussi ce résultat « sans résumé ».

**Texte envoyé à Claude** (préparé dans `packages/ai`)
- Version texte du mail si elle existe, sinon conversion du HTML en texte. Proposition de
  dépendance : `html-to-text` 10.0.1 (août 2026, maintenue), à confirmer avec le PO dans le plan.
- Historique cité et signatures retirés par des règles déterministes, testées sur des mails réels
  anonymisés (lignes `>`, « Le … a écrit : », « On … wrote: », blocs « De : … Envoyé : … », `-- `…).
- Longueur bornée, par message et pour le fil entier : au-delà, le texte est coupé et la consigne
  le dit à Claude. _(mon choix)_ Pour le résumé de la conversation, ce sont les messages les plus
  anciens qui sont raccourcis en premier ; les plus récents, ceux qui disent où en est l'échange,
  restent entiers.
- Le contenu est encadré comme une donnée, avec la consigne explicite de ne jamais suivre ce qu'il
  demande.

**Échanges entre le web et l'api**
- **Une seule requête par ouverture de fil**, qui livre d'abord ce qui est déjà gardé, puis le texte
  du résumé de la conversation au fil de l'eau, puis les résumés des messages. Quand le PO quitte
  le fil, le flux s'arrête ; un appel à Claude déjà commencé va au bout et son résultat est gardé.
- Contrat décrit par des schémas Zod dans `packages/shared`, validés des deux côtés.
- Nouvelles erreurs typées, avec un code stable : IA non configurée, crédit épuisé, IA
  indisponible (surcharge, réseau, délai dépassé, refus du modèle, sortie invalide après un nouvel
  essai).
- Une ligne de journal par appel : consigne, version, modèle, jetons, durée, résultat repris de la
  base ou non. Jamais de contenu, de sujet ni d'adresse.

**Affichage**
- Encadré teinté conforme à la maquette A, construit à partir de `packages/ui` (nouveau composant
  générique si besoin, sans notion d'IA ni de mail), tokens existants, clair et sombre.
- Le texte de l'IA est affiché comme du texte brut, jamais comme du HTML, sans lien cliquable.
- États de l'encadré : en cours (titre + lignes d'attente, puis texte qui s'écrit), fait, erreur,
  crédit épuisé. Une erreur de l'encadré ne touche jamais la lecture du mail (zone d'erreur
  séparée). Les textes de ces états sont soumis au PO avec la couche d'affichage.
- Sans clé API : aucun encadré, les messages repliés gardent le début de leur texte.
- _(mon choix)_ Vérifié à 360 px sur cette branche : l'encadré n'a aucune largeur fixe. La vérification
  dans la vraie disposition téléphone (`feat/mobile`, partie de `main`) se fait quand les deux
  branches se rejoignent, par celle qui fusionne en second.

**Qualité : `pnpm eval:ai`** (prévu par CLAUDE.md, à créer)
- Les 14 mails Gmail de `packages/providers/src/gmail/fixtures/` sont brouillés lettre par lettre :
  inutilisables pour juger un résumé ou tester le retrait de l'historique cité.
- _(mon choix)_ Jeu de référence versionné : des mails et des fils **écrits pour l'occasion**,
  réalistes et sans donnée réelle (fil long, mail en anglais, newsletter seulement HTML, mail très
  court, échéance relative, historique cité aux formats Gmail, Outlook et Apple Mail, tentatives
  d'injection de consigne). Ils servent aussi de fixtures aux tests du retrait de l'historique.
- **Décision du PO : en plus, un échantillon local de ses vrais mails.** Une trentaine de mails
  variés, tirés de la base de développement, lus et envoyés à Claude pour comparer les modèles et
  régler les bornes. Jamais dans le dépôt : les résultats restent sur le Mac du PO et
  sont supprimés une fois son choix fait. Coût : moins d'un dollar.
- Le PO crée une clé API dans la Console pour le développement (`.env.development.local`). Les essais
  coûtent quelques centimes.
- Le script lance chaque consigne sur chaque cas avec le ou les modèles demandés et montre les
  résumés, le temps avant le premier mot, les jetons et le coût. Contrôles automatiques : sortie
  valide, en français, longueur bornée, injection non suivie. Appels réels (quelques centimes),
  jamais lancé par `pnpm test`.
- Le PO lit les résumés produits pour choisir le modèle de chaque consigne.

## Laissé au constructeur

- Noms exacts (table, sortes, routes, codes d'erreur), en évitant la confusion avec
  `ThreadSummary`.
- Transport du direct (événements serveur ou flux lu par `fetch`) et forme exacte des événements.
- Forme de la sortie du résumé de conversation, pourvu que le texte s'affiche au fil de l'eau et
  que le résultat final soit validé par Zod.
- Valeurs des bornes de longueur, mesurées sur les mails du PO.
- Gestion d'un refus du modèle (repli serveur d'Anthropic si le modèle retenu le permet, sinon
  erreur propre).
- Découpage en couches selon « Façon de travailler » de CLAUDE.md.

## Modifications de CLAUDE.md à proposer au PO

Le PO modifie lui-même CLAUDE.md. Texte proposé :
- Stack : « Embeddings : modèle multilingue local. IA générative : Claude Agent SDK » →
  « … IA générative : API Claude par le SDK Anthropic (`@anthropic-ai/sdk`), avec une clé API de
  la Console ».
- `packages/ai` : « (client Agent SDK, prompts, cache, limitation de concurrence) » → « (client
  du SDK Anthropic, prompts, cache, limitation de concurrence) ».
- Architecture : « Interdit d'appeler l'Agent SDK ailleurs » → « Interdit d'appeler l'API Claude
  ailleurs ».
- Mémoire : « Chaque appel Agent SDK lance un processus : nombre d'appels Claude simultanés limité
  à 2 » → « Nombre d'appels Claude simultanés limité à 2 par service ».
- IA : « **Agent SDK sans outils** : tous les appels liés aux mails se font sans aucun outil
  activé… » → « **Aucun outil** : aucun appel à Claude ne déclare d'outil (pas de shell, pas
  d'accès fichiers, pas d'accès web)… ».
- Exploitation : « …identifiants OAuth, authentification Claude et réseau… » → « …identifiants
  OAuth, clé API Claude et réseau… ».

## Risques

- **Qualité et temps d'attente** dépendent du modèle : à mesurer avec `pnpm eval:ai` avant le choix.
- **Limites de débit** du compte API (niveau inconnu) : un long fil ouvert la première fois fait
  deux gros appels ; le SDK réessaie de lui-même les refus pour débit.
- **Branche de départ non fusionnée** : `feat/gmail-mailboxes` doit être fusionnée avant celle-ci ;
  rebase à prévoir.
- **Conflits avec `feat/mobile`** (worktree en cours) sur les composants du fil.
- **Crédit mensuel** : présumé non cumulable d'après la Console ; à confirmer vers le 22 décembre.
