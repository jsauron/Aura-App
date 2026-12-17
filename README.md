# ✦ Aura App

Application mobile entre amis, en français. Deux projets npm indépendants. Node 24 recommandé.

## Démarrage local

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

Ouvrir sur un iPhone du même réseau avec une version compatible d’Expo Go pour tester hors push, ou utiliser une build iOS. Le client déduit l’adresse du Mac depuis Metro sur le port 3000. Pour la remplacer, créer front/.env avec EXPO_PUBLIC_API_URL=http://IP_DU_MAC:3000/api. Utiliser uniquement des comptes fictifs sur un réseau de confiance en HTTP.

## Parcours

Créer deux pseudos, envoyer une invitation depuis Cercle et l’accepter depuis l’autre compte. Toucher la ligne d’un ami dans le classement, choisir ±5, ±20 ou ±50 et expliquer pourquoi. Le destinataire voit ses 100 dernières variations dans Activité. Actualisation au premier plan toutes les 12 secondes ou en tirant vers le bas.

Départ à 100. Le trait central indique zéro. Les jauges évoluent entre −1 000 et +1 000. Les niveaux positifs changent à 1, 250, 500, 750 et 1 000. Le mode suit le système jusqu’au premier choix manuel. Profil permet de changer de photo ou d’avatar et d’activer les notifications.

## Avant distribution iOS

- back est déployé sur Vercel (projet aura-api, https://aura-api-eight-murex.vercel.app/api) avec une base Turso (libSQL) fournie par l’intégration Vercel, qui définit TURSO_DATABASE_URL et TURSO_AUTH_TOKEN. Sans ces variables, back utilise un fichier SQLite local (AURA_DB, par défaut aura.sqlite). Déployer avec `vercel deploy --prod` depuis back. Prévoir sauvegardes et limitation des requêtes. Ajouter modération, suppression de compte et plafonds anti-abus avant ouverture publique.
- Vérifier le bundle ID proposé com.jsauron.aura, associer front à un projet EAS avec eas init, configurer EXPO_PUBLIC_API_URL pour la build puis lancer eas build --platform ios avec un compte Apple Developer et une clé APNs.
- Sur chaque iPhone, activer les notifications dans Profil. Tester une invitation puis une variation avec l’app destinataire en arrière-plan. Le pseudo, le montant et la justification peuvent être visibles sur l’écran verrouillé. L’envoi Expo est immédiat sans nouvelle tentative ni vérification des reçus. Après reconnexion, réactiver les notifications.

## Contrôles

- back — npm test (SQLite en mémoire, transport Expo simulé), npm run build
- front — npx tsc --noEmit et npx expo export --platform ios

## Saison et défis

Mettre à jour le serveur avant le client. Le serveur ajoute les tables au démarrage sans effacer les anciens scores. Relancer npm ci dans front et créer une nouvelle build iOS avec les capacités App Groups et le widget AuraScore. L’export Metro seul ne teste pas le code natif.

- Cercle — toucher un ami, choisir +5, +20 ou +50, décrire le défi et utiliser « Proposer ce défi ». Dans Activité, le destinataire accepte puis signale la réussite. Le créateur valide ou refuse. Seule la validation crédite la récompense, sans débiter le créateur. Les crédits et remboursements dépassant 1 000 sont bloqués.
- Activité — réagir à une justification ou contester un retrait une fois. Son auteur décide seul de rendre les points ou de maintenir le retrait. Ces interactions nécessitent une amitié active.
- Bilan — classement net du lundi à 00 h UTC, historique des 100 dernières variations, trois badges permanents, bilan du mois en cours et des mois actifs. Le partage génère une image 1080 × 1920 sans les motifs privés. Les destinations dépendent des apps installées.
- Profil — montrer son QR à un ami, qui le scanne dans Cercle puis confirme l’invitation. Appliquer manuellement la variante d’icône du score actuel.
- Widget — le dernier score lu par l’app est transmis à WidgetKit. Aucun rafraîchissement serveur autonome en arrière-plan. Tester sur deux iPhone les changements de score, vibrations, confettis, notifications, widget, déconnexion, QR, icônes et partage.
