# Backlog produit de Pisteurr

*État au 12 décembre 2026*

Pisteurr permet à la personne qui gère une médiathèque sur le NAS de créer une copie adaptée à son lecteur. La copie `-ACCRA` est publiée à côté de la source dans les seuls dossiers autorisés. Les flux vidéo sont copiés à l’identique et la source reste protégée. Une sortie existante peut être remplacée après confirmation explicite et traitement réussi. [Product brief](../PRODUCT-BRIEF.md)

## Lire le backlog

| Vue | Usage |
| --- | --- |
| [Actif](indexes/active.json) | Fiches ouvertes, classées par rang proposé |
| [Next](indexes/next.json) | Travaux de la version ACCRA, de la publication à la mise en service |
| [Later](indexes/later.json) | Évaluation des suggestions de langue et nommage vidéo |
| [Icebox](indexes/icebox.json) | Traitement par lot, à réexaminer selon les usages |
| [Done](indexes/done.json) | Périmètres déjà livrés et preuves historiques |
| [Statistiques](indexes/stats.json) | Répartition des fiches par file, priorité et état |

Le [séquencement](delivery-sequence.md) donne le chemin critique et les chantiers qui peuvent avancer en parallèle. Chaque fiche JSON contient un résultat attendu, son périmètre, ses sources, ses dépendances et des critères Given/When/Then. Les fiches portent les identifiants `BLI-NNN` existants. Le champ `rank` indique l’ordre proposé et peut évoluer sans renommer la fiche.

Les fiches ouvertes sont dans `items/<file>/` et les fiches clôturées dans `archive/done/AAAA-MM/`. Les fichiers [BLI-001](BLI-001.md), [BLI-002](BLI-002.md) et [BLI-003](BLI-003.md) restent les documents de cadrage d’origine. Le Markdown de BLI-002 contient aussi des éléments du cadrage ACCRA. Pour le périmètre historique vérifié sur PluckyPuffin avec une sortie dédiée, se référer aux fiches archivées et à la recette. Les nouveaux BLI portent le changement vers ACCRA. [Avancement et preuves](../bli-implementation-progress.md)

## Priorités et états

- **P1** couvre le parcours principal, la protection des fichiers et les prérequis de mise en service.
- **P2** couvre les validations produit utiles après le parcours principal.
- **P3** couvre les pistes à réexaminer à partir des usages observés.

| État | Définition |
| --- | --- |
| `ready` | Le périmètre et les critères permettent de démarrer. |
| `shaping` | Un point de cadrage ou de conception doit être résolu. |
| `in_progress` | Une implémentation ou une validation a commencé. |
| `blocked` | Une dépendance ou une condition identifiée empêche l’exécution du lot. |
| `parked` | La piste est conservée jusqu’au signal précisé dans la fiche. |
| `done` | Les preuves de clôture du périmètre de la fiche sont disponibles. |

## Modifier les fiches depuis la carte

La [carte locale](http://127.0.0.1:8791) démarre avec `python3 tools/backlog_server.py` depuis la racine du dépôt. Chaque enregistrement écrit la fiche JSON correspondante et recalcule les cinq vues et les statistiques dans `indexes/`. La création attribue le prochain identifiant et place une fiche active dans `items/later/`. Une fiche terminée rejoint l’archive du mois avec ses preuves de validation.

L’objectif et le placement de la carte sont des champs facultatifs dans les fiches. Le domaine de la carte est indépendant des tags `areas`. Les releases ajoutées sont enregistrées dans `releases.json`. En cas de modification concurrente, la carte invite à recharger la fiche et permet de récupérer le brouillon.

## Tenir les fiches à jour

1. Mettre à jour la fiche JSON selon le [schéma](schema/backlog-item.schema.json). Vérifier que les dépendances existent, sont sans cycle et précèdent les travaux qui en dépendent.
2. Inscrire les preuves de validation et leur référence dans [l’avancement des BLI](../bli-implementation-progress.md). Pour une clôture, renseigner `evidence` et `archivedIn`, puis déplacer la fiche dans `archive/done/AAAA-MM/` en conservant sa file d’origine.
3. Reporter le changement dans les index et les statistiques dans la même modification. Les fiches font foi et les index sont des vues dérivées.

La recette utilise des médias synthétiques et des dossiers temporaires. La mise en service sur PluckyPuffin suit l’autorisation humaine définie dans le mandat. [Mandat du projet](../../AGENTS.md) · [Recette](../QA.md)
