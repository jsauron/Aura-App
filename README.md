# ✦ Aura App

Application mobile entre amis, en français. Deux projets npm indépendants. Node 24 recommandé.

## Démarrage

Le client utilise par défaut `https://aura-api-eight-murex.vercel.app/api`. Pour utiliser cette API, lancer uniquement le terminal du front. Pour tester avec une base isolée, suivre les deux étapes ci-dessous et configurer `front/.env` avant de lancer Expo.

Dans un premier terminal à la racine du dépôt

```sh
cd back
npm ci
npm run dev -- --hostname 0.0.0.0
```

Dans un deuxième terminal

```sh
cd front
npm ci
npm start
```

Pour le serveur local, créer `front/.env` avec `EXPO_PUBLIC_API_URL=http://IP_DU_MAC:3000/api`. Ouvrir sur un iPhone du même réseau. Utiliser uniquement des comptes fictifs sur un réseau de confiance en HTTP.

## Parcours

Créer deux pseudos, envoyer une invitation depuis Profil → Gérer mon cercle et l’accepter depuis l’autre compte. Toucher la ligne d’un ami dans le classement, choisir ±5, ±20 ou ±50 ou toucher ⊕ pour un montant personnalisé, puis justifier son geste. Le maximum est de 1 000 points par geste dans les limites de la jauge. Au-delà de 100 points, une confirmation supplémentaire est demandée. Tant que le serveur ne renvoie pas maxChange, le client garde la limite de 100 points. Le destinataire voit ses 100 dernières variations dans Activité. Actualisation au premier plan toutes les 12 secondes ou en tirant vers le bas.

Départ à 100. Le trait central indique zéro. Les jauges évoluent entre −1 000 et +1 000. Les niveaux positifs changent à 1, 250, 500, 750 et 1 000. Le mode suit le système jusqu’au premier choix manuel. Profil permet de changer de photo ou d’avatar et d’activer les notifications.

## Avant distribution iOS

- back est déployé sur Vercel (projet aura-api, https://aura-api-eight-murex.vercel.app/api) avec une base Turso (libSQL) fournie par l’intégration Vercel, qui définit TURSO_DATABASE_URL et TURSO_AUTH_TOKEN. Sans ces variables, back utilise un fichier SQLite local (AURA_DB, par défaut aura.sqlite). Déployer avec `vercel deploy --prod` depuis back. Prévoir sauvegardes et limitation des requêtes. Ajouter modération, suppression de compte et plafonds anti-abus avant ouverture publique.
- Vérifier le bundle ID proposé com.jsauron.aura, associer front à un projet EAS avec eas init, vérifier que EXPO_PUBLIC_API_URL ne remplace pas l’URL par une adresse locale puis lancer eas build --platform ios avec un compte Apple Developer et une clé APNs.
- Sur chaque iPhone, activer les notifications dans Profil. Tester une invitation puis une variation avec l’app destinataire en arrière-plan. Le pseudo, le montant et la justification peuvent être visibles sur l’écran verrouillé. L’envoi Expo est immédiat sans nouvelle tentative ni vérification des reçus. Après reconnexion, réactiver les notifications.

## Contrôles

- back — npm test (fichier SQLite temporaire, transport Expo simulé), npm run build
- front — npx tsc --noEmit et npx expo export --platform ios

## Saison et défis

Mettre à jour le serveur avant le client. Le serveur ajoute les tables au démarrage sans effacer les anciens scores. Relancer npm ci dans front et créer une nouvelle build iOS avec les capacités App Groups et le widget AuraScore. L’export Metro seul ne teste pas le code natif.

- Cercle — toucher un ami, choisir +5, +20 ou +50, décrire le défi et utiliser « Proposer ce défi ». Dans Activité, le destinataire accepte puis signale la réussite. Le créateur valide ou refuse. Seule la validation crédite la récompense, sans débiter le créateur. Les crédits et remboursements dépassant 1 000 sont bloqués.
- Activité — réagir à une justification ou contester un retrait une fois. Son auteur décide seul de rendre les points, de maintenir le retrait ou de l’augmenter avec justification dans la limite de 1 000 points au total. Ces interactions nécessitent une amitié active.
- Bilan — classement net du lundi à 00 h UTC, historique des 100 dernières variations, trois badges permanents, bilan du mois en cours et des mois actifs. Le partage génère une image 1080 × 1920 sans les motifs privés. Les destinations dépendent des apps installées.
- Profil — montrer son QR à un ami, qui le scanne dans Cercle puis confirme l’invitation. L’icône suit automatiquement le score à l’ouverture et pendant l’utilisation. Le réglage « Icône automatique » permet de désactiver ce comportement.
- Widget — le dernier score lu par l’app est transmis à WidgetKit. Aucun rafraîchissement serveur autonome en arrière-plan. Tester sur deux iPhone les changements de score, vibrations, confettis, notifications, widget, déconnexion, QR, icônes et partage.

## Historique d’un ami

Dans Cercle, toucher un ami du classement puis « Voir l’historique ». Tirer vers le bas pour actualiser. La vue affiche les 100 dernières variations reçues, de la plus récente à la plus ancienne. Seules les justifications écrites par la personne qui consulte sont visibles. L’historique personnel dans Activité reste inchangé.

Le client envoie `POST /api` avec le jeton de session habituel et `{"action":"friendHistory","name":"pseudo"}`. La réponse contient `history.name`, `history.score` et `history.events`. Chaque événement contient son identifiant, sa date en millisecondes, sa variation, le score juste après cette variation et un motif éventuellement nul. Le serveur refuse une session absente ou expirée (401) et toute consultation sans amitié active (403).

### Intégration sur le serveur Turso

Réutiliser `back/app/api/history.js` si les tables et colonnes sont celles de ce dépôt. Aucun changement de schéma nécessaire. Avec un client libSQL nommé `client`, importer `friendHistory` et ajouter ce bloc dans la route POST après validation de la session et normalisation du pseudo, avant les actions qui modifient les données. La variable `id` doit provenir de la session authentifiée.

```js
if (action === "friendHistory") {
  const readRows = async (sql, ...args) => (await client.execute({ sql, args })).rows;
  const history = await friendHistory(readRows, id, name);
  return history
    ? Response.json({ history })
    : Response.json({ error: "Historique réservé aux amis" }, { status: 403 });
}
```

Déployer le serveur avant de distribuer le nouveau client. Rejouer les contrôles de `back/test.mjs` avec des profils de démonstration sur une base de test, notamment l’accès dans les deux sens, le masquage des motifs de tiers et la révocation dès la suppression de l’amitié.

### Mises à jour iOS avec EAS Update

Les PR exécutent les contrôles **Backend** et **Mobile iOS** sans publier. Après fusion sur `main`, une modification dans `front/` déclenche aussi **EAS Update iOS** si les deux contrôles passent. Les changements du backend seul ne déclenchent pas cet envoi.

#### Première activation

1. Déployer le dossier `back/` de `main` sur le projet Vercel existant. Vérifier depuis la racine avec `node .github/scripts/ios.mjs backend`. La route publique `GET /api/compatibility` annonce le contrat 1 et la capacité `media`. Elle ne teste pas l’état de Turso. Pour une nouvelle fonctionnalité qui dépend de l’API, faire évoluer la liste des capacités et les exigences dans `.github/scripts/ios.mjs` ensemble.
2. Dans [Expo](https://expo.dev/settings/access-tokens), créer un jeton dédié, limité au compte `jsauron` avec le rôle Developer. Sur GitHub, dans **Settings → Environments → eas-ios-production**, vérifier que la seule branche autorisée est `main` et enregistrer le jeton comme secret d’environnement `EXPO_TOKEN`. Conserver la clé GIPHY dans l’environnement Expo `production`.
3. Dans **Actions → Aura CI → Run workflow**, choisir `main` et laisser la case de publication décochée pour simuler. Pour diffuser après un blocage ou pour la première mise à jour, relancer sur `main` en cochant la case. Le déploiement du serveur à lui seul ne relance pas GitHub Actions.

Le contrôle compare l’empreinte au dernier build iOS de distribution terminé sur EAS, sans confirmer sa disponibilité sur TestFlight. Il refuse une API incompatible, une configuration inattendue, un canal suspendu ou réparti entre plusieurs branches et un commit dépassé. Consulter l’étape en échec dans Actions. Aucun build natif ne démarre automatiquement.

L’application vérifie les mises à jour au lancement, les télécharge en arrière-plan et les applique au démarrage suivant. Vérifier le canal et la version de runtime dans le tableau de bord Expo. Les builds 1 et 2 ne prennent pas en charge ce mécanisme.

Si l’empreinte native change (module natif, configuration iOS, SDK), distribuer un nouveau build TestFlight avec `npx eas-cli@latest build --platform ios --profile production --auto-submit`. Les modifications du serveur nécessitent toujours un déploiement séparé. L’URL de production par défaut dans App.tsx doit rester cohérente avec eas.json et l’environnement EAS production.


### Feed du cercle

Déployer le serveur depuis le dossier `back` du projet déjà lié à `hassenes-projects/aura-api`. Depuis la racine du dépôt sur le poste autorisé, après avoir enregistré les éventuels changements locaux :

```sh
git switch main
git pull --ff-only origin main
cd back
npm ci
npm test
vercel deploy --prod
```

Les tables posts, reactions et comments sont créées automatiquement. Aucun import de secrets ni reprise des justifications historiques. Les nouvelles activités sont visibles par leurs participants et leurs amis communs actuels. Les réactions et commentaires sont partagés avec les lecteurs de la carte. L’API renvoie les 50 dernières publications accessibles et jusqu’à 50 commentaires récents par carte. Les badges et changements de titre accompagnent la variation de score correspondante. Pour tester, utiliser trois comptes amis entre eux puis retirer un lien et vérifier la disparition des cartes entre tiers.

Le client du build 3 mis à jour détecte la présence de feed dans la réponse du serveur. En attendant le déploiement du backend, il conserve l’historique personnel et les récompenses de 5, 20 et 50 points.


## Auteurs

- [Jeanne Sauron](https://github.com/jsauron)
- [Hassene Afif](https://github.com/hasseneafif)

### GIF dans les commentaires

Créer une clé API iOS sur le [tableau de bord GIPHY](https://developers.giphy.com/dashboard/). Configurer `EXPO_PUBLIC_GIPHY_API_KEY` dans l’environnement production d’Expo puis utiliser le workflow Aura CI décrit plus haut. Expo inclut cette clé client publique dans le bundle. Pour les essais locaux, utiliser `front/.env.local` (ignoré par Git). Sans clé, le bouton GIF est masqué.

Dans Activité → Feed → Commenter, toucher GIF, rechercher, sélectionner puis envoyer avec ou sans légende. Le commentaire stocke uniquement le marqueur `[GIF GIPHY identifiant]` et le texte éventuel dans les 280 caractères existants. Les anciens clients voient le marqueur en clair. GIPHY reçoit les recherches, les identifiants des GIF consultés et les événements de consultation, sélection et envoi associés à un identifiant aléatoire par installation. Les légendes et pseudos ne sont pas envoyés à GIPHY. Tenir compte de ces échanges dans les informations de confidentialité avant distribution publique.

Lancer `node --test tests/commentGifs.cjs` dans `front/` pour les tests simulés. Sur iPhone, vérifier aussi les tendances, le chargement d’un GIF chez un autre ami et le retrait d’un GIF avant envoi.
