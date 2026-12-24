# UX — BLI-001

Entrée : BLI-001 et ARCHITECTURE.md. Une personne gérant sa médiathèque traite un fichier à la fois, sans déplacer la source. Le parcours garde bibliothèque, pistes et sortie visibles ensemble pour comparer les choix avant de lancer.

## Parcours et hiérarchie

1. Choisir un fichier dans la bibliothèque (chemin relatif lisible). L’inspection affiche son nom, sa durée et les pistes ; revenir à la liste reste possible. Si le fichier disparaît ou ne peut être lu, nommer la source et proposer le retour.
2. Toutes les pistes audio commencent cochées en copie ; les sous-titres commencent décochés. Chaque audio retenu a son propre mode. Toutes les vraies vidéos sont conservées par copie. Une langue absente ou indéterminée est « Langue inconnue ».
3. Choisir MKV ou MP4. Préremplir le nom avec `-ACCRA` une seule fois avant l’extension et montrer le dossier source complet comme destination. Le nom reste modifiable. Montrer chapitres, exclusions et sous-titres incrustés. Les incompatibilités sont rattachées au flux et indiquent les solutions ; le bouton reste désactivé jusqu’à correction ou si la source ne relève d’aucune racine de publication autorisée.
4. Lancer et suivre l’état. Afficher un pourcentage seulement s’il est mesurable. Au succès, afficher le nom produit. À l’échec, expliquer la cause disponible et permettre de corriger puis relancer. Au lancement, une collision admissible demande une confirmation de remplacement. Une occupation invite à attendre.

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

Ordre clavier : recherche et fichiers, sélections et modes, format, nom puis lancement ; ordre DOM identique à l’ordre visuel. Utiliser boutons, cases, listes natives et labels explicites ; ne pas dépendre de la couleur. Focus visible, libellés complets, annonces `status`/`alert`, cibles tactiles d’au moins 44 px. Après sélection, focaliser le titre de la source ; après lancement ou échec, focaliser le statut.

Conclusion : le scénario principal et les alternatives de compatibilité, de collision et de reprise sont représentables avec une seule page ; la validation effective reste une responsabilité du serveur.

## Parcourir les fichiers du serveur

La bibliothèque montre le dossier source configuré sur PluckyPuffin. Au niveau courant, dossiers et vidéos compatibles sont présentés dans une seule liste, les dossiers d’abord. Un fil d’Ariane donne le chemin relatif et permet de remonter à n’importe quel parent ; l’action « Ouvrir le dossier … » permet de descendre. La recherche filtre seulement le niveau visible et son contenu immédiat. Ouvrir un fichier inspecte cette source sans quitter le navigateur.

Au chargement, l’état indique « Chargement du dossier … ». Un dossier vide indique qu’il ne contient aucun média compatible et conserve le fil d’Ariane. Une erreur de lecture nomme le dossier, propose de réessayer et laisse remonter. Si le dossier disparaît entre navigation et ouverture, le serveur répond que ce dossier n’est plus disponible ; les résultats obsolètes ne remplacent pas le dossier choisi ensuite. Le filtre reste désactivé tant que le contenu du dossier est indisponible ; le fil d’Ariane et Réessayer restent utilisables. Il n’y a pas de retour automatique au parent, afin que le message d’erreur reste associé au dossier demandé. La racine du serveur n’est jamais exposée comme chemin système.

Ordre clavier : fil d’Ariane, recherche, dossiers, fichiers. Après ouverture d’un dossier, le focus se déplace sur le nom courant dans le fil d’Ariane ; l’ordre Tab/Entrée natif ouvre les dossiers et sélectionne les vidéos sans imposer de raccourcis personnalisés. Les boutons de dossier ont des noms explicites et le statut annonce le chemin courant. En mobile, le fil d’Ariane revient à la ligne, le chemin long est lisible sans défilement horizontal et les entrées conservent une cible de 44 px.

## BLI-004 — Parcours de confirmation

L’action de création ouvre une confirmation si le serveur signale une collision admissible. Le dialogue nomme le fichier et son dossier et explique l’effet du remplacement. « Remplacer le fichier » lance la demande confirmée. « Annuler » et Échap ferment le dialogue, conservent le format, le nom et les pistes, et focalisent le nom pour permettre une correction. Le focus initial va sur « Annuler » et reste dans le dialogue jusqu’à sa fermeture.

```text
[ Sortie / Créer le fichier ]
  [ Remplacer le fichier existant ?
    Nom final / Dossier de destination
    Ce fichier existe déjà. La nouvelle copie le remplacera une fois prête.
    Annuler     Remplacer le fichier ]
```

Une collision détectée après lancement garde le statut d’échec et l’action « Modifier le nom ». Relancer permet au serveur de présenter une nouvelle confirmation si la destination le permet. Une cible protégée invite à changer le nom. Une erreur d’écriture affiche sa cause dans le statut et conserve les réglages. Si le dossier est hors périmètre, le panneau en explique la raison avant le lancement.

## BLI-003 — PISTEURR : réglages, versions audio, langue inconnue

### Passe UX

L’utilisateur garde une ligne par piste source, puis choisit explicitement les sorties de cette piste. Première option : **conserver l’original (copie)**. Une section « Ajouter une version compatible » expose des cases indépendantes AAC, AC-3 et Opus compatibles avec le conteneur/canaux. Un résumé précise le nombre de pistes de sortie. La vidéo reste au-dessus en lecture seule.

Un bouton « Préférences » ouvre un panneau de réglages sans quitter la sélection. Langue d’interface (fr/en/de/es) et langues audio conservées par défaut sont séparées. Sans langue audio préférée, toutes les pistes audio sont cochées à l’ouverture d’un fichier. Dès qu’une ou plusieurs langues sont préférées, seules les pistes correspondantes sont cochées au prochain fichier; les codes équivalents comme `fre` et `fra` correspondent. Indiquer que les choix du fichier courant ne changent pas lors de l’édition des préférences. Une liste vide signifie qu’aucun filtre ne s’applique.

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

## BLI-012 — Passe UX

Entrées : [cadrage et architecture BLI-012](backlog/BLI-012.md), mandat Gemma `20261212T161739Z-ux-vd4f9xnp`. Retenir l’ordre audio puis sous-titres proposé par Gemma. Afficher la même liste de langues quel que soit le fichier ouvert, afin de préparer le suivant même si la source courante ne contient pas la langue recherchée.

```text
[Préférences] → [Titre du panneau] [Fermer]
                 [Langues audio : cases + aide]
                 [Langues de sous-titres : cases + aide]
[Source ouverte]  →  ses cases restent modifiables
[Fichier suivant] →  ses cases commencent selon les préférences
```

Ouvrir le panneau place le focus sur son titre. Tab parcourt « Fermer », les cases audio, puis les cases de sous-titres. Fermer rend le focus au bouton « Préférences ». Les préférences sont enregistrées au changement. L’aide explique qu’une liste vide laisse les sous-titres décochés et que l’effet commence au prochain fichier. Si aucune piste ne correspond, l’utilisateur peut toujours en cocher une manuellement. Décocher toutes les langues rétablit le choix par défaut. La maquette identifie ses données simulées et permet de rejouer l’ouverture du fichier suivant.

## BLI-013 — Passe UX

Dans Préférences, choisir les langues dans un seul groupe Audio et sous-titres. L’aide explique que seules les langues cochées sont reprises à la prochaine ouverture et qu’une liste vide laisse les pistes décochées. Le fichier ouvert conserve ses choix manuels. La fermeture rend le focus au bouton Préférences. La maquette permet de rejouer l’ouverture suivante.

## Conflits de format — Passe UX

En passant de MKV à MP4, laisser les choix cochés en place. Afficher l’incompatibilité au niveau de chaque choix, par exemple la copie TrueHD, la variante Opus et le sous-titre PGS. La sortie reste bloquée tant qu’un choix coché est incompatible. Pour sortir en MP4 avec AAC, cocher AAC puis décocher la copie TrueHD et le PGS. En revenant à MKV, retrouver les choix qui sont encore cochés et pouvoir recocher les options redevenues compatibles.

Après le changement de format, garder le focus sur le bouton radio. Près de « Créer le fichier », nommer la première piste en conflit et donner accès au contrôle correspondant. Après désélection avec Espace, garder le focus sur la case. Le texte associé indique que l’option est indisponible dans ce format. Les pistes et la sortie restent dans le même ordre de lecture sur mobile.
