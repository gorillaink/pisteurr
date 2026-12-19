# PISTEURR

Application Web locale de nettoyage des pistes vidéo, destinée à Docker sur PluckyPuffin.

## Organisation

- Pour les lots du modèle en V, suivre le [routage du pilote](docs/ROUTAGE-AGENTS.md#pilote-du-modèle-en-v).
- Suivre PO → architecture → UX → UI → maquettes → implémentation pour les changements de parcours. Tenir le backlog dans docs/backlog et la validation dans docs/bli-implementation-progress.md.
- Luna coordonne les lots bornés. Commencer les tâches éligibles par le [routage OracularOriole](docs/ROUTAGE-AGENTS.md), puis utiliser un profil GPT pour les rôles qui lui sont attribués. Un échec du modèle local reste visible. Aucun basculement automatique vers GPT.
- Utiliser jusqu’à trois sous-agents actifs, seulement pour un travail utile. Partager le BLI, ses critères, les fichiers attribués et la preuve attendue. Paralléliser les modifications qui touchent des fichiers distincts.
- Auditer les BLI et leurs dépendances, réaliser, faire vérifier par une instance QA distincte, corriger, revalider et consigner les preuves avant fermeture. Continuer les BLI éligibles dans le périmètre autorisé.
- Obtenir l’autorisation humaine requise par le mandat pour les opérations destructrices, la mise en service de production, les modifications majeures incompatibles et les push ou merge sur branches protégées.

## Contrat produit

Les sources sont montées en lecture seule. La vidéo est recopiée sans encodage. La sortie ne remplace jamais un fichier. Les vérifications utilisent des médias synthétiques et un dossier de sortie temporaire. Consulter les décisions de conception dans docs et les commandes de démarrage dans README.md.
