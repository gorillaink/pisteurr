# UX — BLI-001

Entrée : BLI-001 et ARCHITECTURE.md. Une personne gérant sa médiathèque traite un fichier à la fois, sans déplacer la source. Le parcours garde bibliothèque, pistes et sortie visibles ensemble pour comparer les choix avant de lancer.

## Parcours et hiérarchie

1. Choisir un fichier dans la bibliothèque (chemin relatif lisible). L’inspection affiche son nom, sa durée et les pistes ; revenir à la liste reste possible. Si le fichier disparaît ou ne peut être lu, nommer la source et proposer le retour.
2. Toutes les pistes audio commencent cochées en copie ; les sous-titres commencent décochés. Chaque audio retenu a son propre mode. Toutes les vraies vidéos sont conservées par copie. Une langue absente ou indéterminée est « Langue inconnue ».
3. Choisir MKV ou MP4. Préremplir le nom avec `-ACCRA` une seule fois avant l’extension et montrer le dossier source complet comme destination. Le nom reste modifiable. Montrer chapitres, exclusions et sous-titres incrustés. Les incompatibilités sont rattachées au flux et indiquent les solutions ; le bouton reste désactivé jusqu’à correction ou si la source ne relève d’aucune racine de publication autorisée.
4. Lancer et suivre l’état ; afficher un pourcentage seulement s’il est mesurable. Au succès, afficher le nom produit. À l’échec, expliquer la cause disponible et permettre de corriger puis relancer. Une collision invite à changer le nom ; une occupation invite à attendre. Aucun temporaire n’est présenté comme résultat.

## Wireframe structurel

```text
[ PISTEURR    /  bibliothèque locale                         ]
[ Bibliothèque       ] [ Source sélectionnée          ] [ Sortie         ]
[ recherche          ] [ Vidéo — copie obligatoire    ] [ MKV / MP4      ]
[ fichier sélectionné] [ Audio — cases + mode         ] [ nom de fichier ]
[ autres fichiers    ] [ Sous-titres — cases          ] [ avertissements ]
[                    ] [ limites et exclusions        ] [ Lancer         ]
```

Sur mobile : en-tête, bibliothèque, pistes, puis sortie dans l’ordre de lecture. Les sections restent accessibles sans geste horizontal. Un retour à la bibliothèque permet de choisir une autre source.

## États et accessibilité

Bibliothèque vide : expliquer l’absence de fichiers compatibles ; inaccessible : expliquer l’accès et proposer de réessayer. Inspection en cours : annoncer le chargement ; échec : identifier le fichier et revenir. Aucune source : inviter à choisir un fichier et désactiver la sortie. Un flux incompatible affiche sa raison et les choix possibles ; conserver l’état de sélection lors du changement de conteneur. Traitement : état déterminé ou indéterminé annoncé dans une région de statut ; occupation et échec proposent une action de reprise. Succès : nom du résultat et retour à une nouvelle sélection.

Ordre clavier : recherche et fichiers, sélections et modes, format, nom puis lancement ; ordre DOM identique à l’ordre visuel. Utiliser boutons, cases, listes natives et labels explicites ; ne pas dépendre de la couleur. Focus visible, libellés complets, annonces `status`/`alert`, cibles tactiles d’au moins 44 px. Après sélection, focaliser le titre de la source ; après lancement ou échec, focaliser le statut. Pas de dialogue ni de piège clavier.

Conclusion : le scénario principal et les alternatives de compatibilité, de collision et de reprise sont représentables avec une seule page ; la validation effective reste une responsabilité du serveur.

## Parcourir les fichiers du serveur

La bibliothèque montre le dossier source configuré sur PluckyPuffin. Au niveau courant, dossiers et vidéos compatibles sont présentés dans une seule liste, les dossiers d’abord. Un fil d’Ariane donne le chemin relatif et permet de remonter à n’importe quel parent ; l’action « Ouvrir le dossier … » permet de descendre. La recherche filtre seulement le niveau visible et son contenu immédiat. Ouvrir un fichier inspecte cette source sans quitter le navigateur.

Au chargement, l’état indique « Chargement du dossier … ». Un dossier vide indique qu’il ne contient aucun média compatible et conserve le fil d’Ariane. Une erreur de lecture nomme le dossier, propose de réessayer et laisse remonter. Si le dossier disparaît entre navigation et ouverture, le serveur répond que ce dossier n’est plus disponible ; les résultats obsolètes ne remplacent pas le dossier choisi ensuite. Le filtre reste désactivé tant que le contenu du dossier est indisponible ; le fil d’Ariane et Réessayer restent utilisables. Il n’y a pas de retour automatique au parent, afin que le message d’erreur reste associé au dossier demandé. La racine du serveur n’est jamais exposée comme chemin système.

Ordre clavier : fil d’Ariane, recherche, dossiers, fichiers. Après ouverture d’un dossier, le focus se déplace sur le nom courant dans le fil d’Ariane ; l’ordre Tab/Entrée natif ouvre les dossiers et sélectionne les vidéos sans imposer de raccourcis personnalisés. Les boutons de dossier ont des noms explicites et le statut annonce le chemin courant. En mobile, le fil d’Ariane revient à la ligne, le chemin long est lisible sans défilement horizontal et les entrées conservent une cible de 44 px.

## Reprise après collision de nom

Une collision peut être signalée au lancement (HTTP 409) ou après acceptation du traitement (`output_exists`). Dans les deux cas, conserver la source, le format, le nom et tous les choix de pistes et de modes. Le statut explique : « Un fichier porte déjà ce nom. Modifiez-le pour publier sans perdre vos réglages. » Il propose l’action secondaire « Modifier le nom ». Son activation au clavier ou à la souris focalise et sélectionne le champ du nom ; elle ne relance pas le traitement. La personne modifie le nom, puis relance explicitement. Les autres erreurs gardent leur message et ne proposent pas cette action.

```text
[ Nom du fichier : existant.mkv ]
[ Créer le fichier → ]
[ Collision de nom
  Un fichier porte déjà ce nom. Modifiez-le pour publier sans perdre vos réglages.
  Modifier le nom ]
```

Le statut reçoit le focus à l’échec ; le bouton suit le message dans l’ordre clavier. Son activation déplace le focus au champ, sans piège clavier. Sur mobile, le statut et l’action restent dans la colonne de sortie. La maquette simule la collision à la demande avec `existant.mkv` ; aucune écriture réelle n’a lieu.

## BLI-003 — PISTEURR : réglages, versions audio, langue inconnue

### Passe UX

L’utilisateur garde une ligne par piste source, puis choisit explicitement les sorties de cette piste. Première option : **conserver l’original (copie)**. Une section « Ajouter une version compatible » expose des cases indépendantes AAC, AC-3 et Opus compatibles avec le conteneur/canaux. Un résumé précise le nombre de pistes de sortie. La vidéo reste au-dessus en lecture seule.

Un bouton « Préférences » ouvre un panneau de réglages sans quitter la sélection. Langue d’interface (fr/en/de/es) et langues audio conservées par défaut sont séparées. Expliquer « les autres langues démarrent désélectionnées » et indiquer que les choix du fichier courant ne changent pas lors de l’édition des préférences.

Pour une langue non déclarée : afficher « Langue inconnue » et un bouton « Préparer l’extrait de 20 secondes ». Ne pas charger d’extraits automatiquement. Pendant la préparation, annoncer l’activité et désactiver le bouton. Après succès, afficher les commandes audio avec la durée détectée; l’utilisateur démarre lui-même la lecture. En cas d’échec HTTP, média vide ou erreur de décodage, expliquer le problème et laisser réessayer. L’extrait demeure temporaire et sa ressource est libérée au changement de fichier. L’action séparée « Détecter la langue sur le serveur » conserve son propre état. Si résultat exploitable, présenter langue + extrait texte court + avertissement « suggestion, à confirmer », avec le texte transcrit, le score brut du modèle clairement étiqueté non calibré, un avertissement sur les accents et dialogues multilingues, puis les boutons « Confirmer la langue » et « Laisser inconnue ». Ne jamais modifier automatiquement la case de conservation. Si silence/musique/erreur, garder la sélection actuelle et donner l’action de décision manuelle.

### Structure et états

```text
[PISTEURR]                              [Langue: FR] [Préférences]
[Bibliothèque] [Fichier / source] [Sortie]
               Vidéo — copie obligatoire
               Français · E-AC-3
               ☑ Conserver l’original (copie)
               Ajouter une version compatible
                 ☐ AC-3  ☐ AAC  ☐ Opus
               Langue inconnue · AAC
               ☑ Conserver l’original (copie)
               [▶ Écouter 20 s] [Détecter la langue]
               Résultat à confirmer: Français — « … »
                 [Confirmer] [Laisser inconnue]
```

États supplémentaires : préférences sauvées / invalide, détection en cours / non disponible / silence ou résultat incertain / confirmé; compatibilité par encodeur; estimation de sorties non disponible; worker occupé. Une erreur de détection ne change pas la piste. L’extrait est un flux local et temporaire, sans stockage durable.

Ordre clavier : sélection source → piste → conserver original → variantes → écoute/analyse → confirmation → format et sortie → lancement. Panneau de préférences utilisable sans dialogue modal ni piège focus; revenir au point d’appel après fermeture. Les lecteurs portent un libellé de piste explicite, les états sont annoncés avec `status`/`alert`, aucun état ne dépend uniquement de la couleur.

### Passe UI

Le design system existant s’applique. Chaque piste est une carte avec une ligne d’identification (langue, codec, canaux et titre) et sous-lignes indentées : case « Conserver l’original » puis variantes comme cases avec mention « encodage ». Les variantes sont visuellement groupées sous « Ajouter une version », sans afficher la copie comme un mode exclusif. Pour petite largeur, un contrôle par ligne pleine largeur et pas de rangée horizontale. L’accent anis marque le choix, le cuivre signale l’analyse ou l’incertitude, sans usage couleur seul. Réglages dans panneau latéral ou section extensible; sélecteurs natifs et focus visible.

Maquette active: `docs/mockups/index.html`; données, détection et sortie simulées clairement étiquetées. Le parcours permet de choisir des pistes, ajouter plusieurs variantes, changer langue/préférences, simuler confirmation et incertitude.
