# PISTEURR

Application Web locale de nettoyage des pistes vidéo, destinée à Docker sur PluckyPuffin.

## Organisation

- Pour un run du modèle en V, lancer le preflight du [harness](/home/alex/projects/piste-claire-harness/README.md) avant de rédiger le contrat. Utiliser le SHA courant de `main` et un runner Docker sain. Garder la dette statique dans une tâche et une PR dédiées. Donner à chaque codeur un mandat étroit et re-découper après un timeout. Toute fusion conserve la protection de `main`, la PR et son check GitHub obligatoire; aucune approbation humaine préalable n’est requise pour fusionner ou supprimer une branche.
- Laisser le routeur du harness faire avancer le run et suivre GitHub. Le coordinateur enregistre le `candidate_sha` dont les deux revues et la CI ont réussi. Après fusion, déployer directement l’image vérifiée du `merged_sha`, sans approbation humaine supplémentaire. Faire des commits petits et ciblés à mesure que le travail devient cohérent.

- Suivre PO → architecture → UX → UI → maquettes → implémentation pour les changements de parcours. Tenir le backlog dans docs/backlog et la validation dans docs/bli-implementation-progress.md.
- Le coordinateur coordonne les lots bornés. Confier l’analyse métier (`ba`) et les propositions UX écrites (`ux`) à **Gemma 4 31B Q4_K_L sur le MacBook Pro** via le [routage partagé](docs/ROUTAGE-AGENTS.md). Pour un lot du pilote, utiliser le [harness versionné](/home/alex/projects/piste-claire-harness/README.md). Si Gemma est indisponible, enregistrer l’incident. Sol reprend le métier et Terra reprend l’UX après dérogation humaine pour les lots du pilote. Relire les livrables et consigner le motif et le profil utilisé.
- Hors pilote du modèle en V, envoyer tout mandat de code, même mono-fichier, à **Qwen4‑35B A3B Q4_K_M sous HIP sur OracularOriole** via le [lanceur partagé](docs/ROUTAGE-AGENTS.md). Relire et intégrer sa proposition, puis faire valider par un rôle QA distinct. Consigner et signaler tout échec du codeur.
- Pour un lot du pilote du modèle en V, confier l’affectation des mandats au routeur du harness, selon les règles de [routage partagé](docs/ROUTAGE-AGENTS.md). Chaque mandat a un seul codeur; le routeur peut affecter des mandats indépendants à OracularOriole et Beaver en parallèle.
- Utiliser jusqu’à trois sous-agents actifs, seulement pour un travail utile. Partager le BLI, ses critères, les fichiers attribués et la preuve attendue. Paralléliser les modifications qui touchent des fichiers distincts.
- Auditer les BLI et leurs dépendances, réaliser, faire vérifier par une instance QA distincte, corriger, revalider et consigner les preuves avant fermeture. Continuer les BLI éligibles dans le périmètre autorisé.
- Obtenir l’autorisation humaine requise par le mandat pour les opérations destructrices, la mise en service de production, les modifications majeures incompatibles et les push ou merge sur branches protégées.

## Contrat produit

Les sources sont montées en lecture seule. La vidéo est recopiée sans encodage. BLI-004 autorise le remplacement d’un fichier de destination distinct de la source, après confirmation explicite et traitement réussi. Les vérifications utilisent des médias synthétiques et un dossier de sortie temporaire. Consulter les décisions de conception dans docs et les commandes de démarrage dans README.md.
