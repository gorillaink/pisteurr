# Routage des modèles

Luna tient le plan et affecte la génération à OracularOriole lorsque la tâche correspond à un rôle testé. Les tâches locales partent via un tunnel SSH vers le banc avec ses garde-fous mémoire. Le banc charge un modèle à la fois. Le plafond de trois sous-agents Codex concerne les tâches déléguées dans la session, tandis que le verrou du banc sérialise les appels locaux.

| Travail | Modèle | Preuve ou validation attendue |
| --- | --- | --- |
| Analyse métier, critères et cas limites | Gemma 4 31B Q4_K_M sur OracularOriole | Sol rend les critères exécutables lors de la validation. Astra tranche les contradictions qui changent le contrat. |
| Proposition UX écrite et récupération | Gemma 4 31B BF16 sur OracularOriole, pour un essai court | Terra valide le parcours et les états sur la maquette. La marge mémoire du BF16 impose de conserver les garde-fous. |
| Correctif sur plusieurs fichiers et sélection des tests CI | Qwen4‑35B sous HIP sur OracularOriole | Sol vérifie le changement et les tests. Un QA distinct réalise la recette. |
| Évolution API et schéma SQL | GPT‑OSS‑120B sous Vulkan sur OracularOriole | Sol vérifie le contrat. Astra arbitre les migrations et transactions délicates. Ce profil s’applique si un futur BLI introduit du SQL. |
| Coordination courante | GPT Luna | Suit le lot, les dépendances, les preuves et les reprises. Escalade les arbitrages. |
| Architecture, arbitrages et feu vert final | GPT Astra | Relit le diff et les preuves dans une session indépendante de l’implémentation. Coordonne directement lorsque les arbitrages dominent. |
| Maquettes, UI, UX sur interface réelle et QA visuelle | GPT Terra | Vérifie les états, l’accessibilité, le clavier et le rendu sur les tailles ciblées. |
| Intégration, QA fonctionnelle indépendante et diagnostic DevOps hors sélection CI | GPT Sol | Exécute et vérifie les modifications, les tests et les opérations autorisées. Le profil QA est distinct de la réalisation. |

## Utilisation par le coordinateur

Préparer un fichier Markdown avec le BLI, l’extrait strictement nécessaire, les contraintes et la preuve attendue. Pour du code, demander un diff ou du code à relire. Le modèle reçoit ce document, et ses sorties restent des propositions jusqu’à lecture et test par l’équipe.

```bash
/home/alex/oracular-inference/agentic/project-generation.sh ba /chemin/vers/mandat.md
```

Rôles du lanceur disponibles : `ba`, `ux`, `developpement`, `ci` et `api-sql`. Le lanceur confirme le modèle servi et indique le chemin du fichier `answer.md` et des journaux. En cas d’arrêt du garde-fou, de délai ou de réponse tronquée, consigner le motif et décider explicitement de la suite. Les profils GPT restent disponibles pour leurs rôles et pour un relais décidé par le coordinateur. Le lanceur n’appelle aucun service GPT hébergé.

Le premier BLI a été réalisé avec des agents GPT hébergés. Le routage documenté ici s’applique aux travaux suivants.

Références de décision sur Mombasa : `/home/alex/oracular-inference/agentic/RAPPORT-QUALIFICATION.md`, `RAPPORT-GEMMA4-BF16.md` et `RAPPORT-ORCHESTRATION.md` dans le même dossier.

## Vérification sur PISTEURR

Le banc a exécuté trois mandats du projet avec les alias attendus.

- Gemma Q4 a proposé des critères de nettoyage. La revue a relevé qu’il attendait une seule piste vidéo au lieu des deux pistes du mandat. Le critère corrigé doit vérifier les deux pistes et l’empreinte du fichier source.
- Gemma BF16 a proposé un message de collision et une action de renommage qui conserve les réglages. L’unité a terminé le mandat court avec les garde-fous du banc.
- Qwen4 a généré une fonction de sélection des pistes vidéo ordinaires. Ses trois assertions sont passées dans un bac à sable sans réseau. Le contrôle porte sur une proposition et le moteur de nettoyage continue d’utiliser son implémentation existante.

Les mandats et pointeurs de résultats sont dans `artifacts/oriole-*.md` et `artifacts/oriole-*.log`. Les réponses et journaux du banc sont dans `/home/alex/oracular-inference/agentic/results/`. GPT‑OSS est prévu pour les tâches combinant API et SQL, déjà comparées lors de la qualification initiale. Aucun mandat de ce type ne s’appliquait à ce lot.


## Pilote du modèle en V

Luna ouvre le run dans le dépôt local `piste-claire-harness` sur Mombassa. Elle prend le commit courant de `origin/main` comme base et gèle le dossier d’acceptation. Gemma propose les critères. Le runner isolé confirme le rouge avant le dispatch de code. Oriole et Beaver peuvent traiter des tâches indépendantes, avec un seul codeur par tâche. Les deux revues Gemma portent sur le même commit après les checks. Un repli vers Sol ou Terra requiert une dérogation humaine enregistrée dans le run. Luna approuve le commit destiné au merge et l’humain approuve l’image issue du commit fusionné.
