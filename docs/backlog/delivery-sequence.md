# Séquence de livraison proposée

*12 décembre 2026*

## Version ACCRA

| Rang | Item | Résultat requis |
| --- | --- | --- |
| 4 | [BLI-004](archive/done/2026-12/BLI-004.json) | La copie -ACCRA se publie à côté de la source autorisée. Le remplacement confirmé et la protection des fichiers sont vérifiés en recette isolée. |
| 5 | [BLI-005](items/next/BLI-005.json) | Docker donne accès en écriture aux seuls dossiers configurés pour publication et à l’espace temporaire. |
| 6 | [BLI-006](items/next/BLI-006.json) | Le correctif local de lecture des extraits est vérifié dans le navigateur sur la version candidate. |
| 7 | [BLI-007](items/next/BLI-007.json) | Trois essais mesurent la lisibilité sur le lecteur cible et le temps jusqu’à la copie retrouvée. |
| 8 | [BLI-009](items/next/BLI-009.json) | Après recette et autorisation, la version est mise en service avec les racines approuvées et un retour arrière documenté. |

BLI-004 est validé sur des racines synthétiques. Pour la version candidate, BLI-005 valide la correspondance entre racines de lecture et de publication et BLI-006 vérifie la lecture des extraits dans une instance de recette isolée. Les trois résultats alimentent BLI-007 avant la décision de mise en service. [Architecture](../ARCHITECTURE.md) · [Configuration Docker](../CONFIGURATION-DOCKER.md)

## Après le parcours principal

- [BLI-008](items/later/BLI-008.json) mesure la précision et les abstentions de la détection sur plusieurs types d’extrait. Il peut avancer indépendamment du chantier ACCRA.
- [BLI-011](items/later/BLI-011.json) cadre les métadonnées vidéo nécessaires au nommage des fichiers.
- [BLI-010](items/icebox/BLI-010.json) reste en attente d’un usage récurrent sur plusieurs fichiers. Les observations de BLI-007 servent à décider si un cadrage par lot est justifié.
