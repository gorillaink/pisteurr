# Routage des modèles

Pour un lot du pilote du modèle en V, entrer par le [harness sur Mombassa](/home/alex/projects/piste-claire-harness/README.md). Luna enregistre le contrat, la base Git, le profil et le rouge attendu avant d’affecter le code. Oriole et Beaver Strata peuvent travailler en parallèle sur des tâches indépendantes. Gemma Tester et Gemma UX/BA examinent la même révision dans des sessions distinctes après les checks. Luna approuve le commit destiné au merge et l’humain approuve l’artefact destiné à la production.

Luna tient le plan. **Toute génération ou modification de code passe obligatoirement par Qwen4‑35B A3B Q4_K_M sous HIP sur OracularOriole**. Le lanceur interroge le moteur déjà actif s’il confirme le modèle et son profil HIP, ou utilise le banc d’OracularOriole pour charger Qwen4. Il transmet les mandats métier et UX à Ollama sur le MacBook Pro via SSH. Les API restent sur la boucle locale de leurs hôtes.

| Travail | Modèle | Preuve ou validation attendue |
| --- | --- | --- |
| **Tout code :** correctif, fonctionnalité, refactorisation, script, test ou configuration exécutable | **Qwen4‑35B A3B Q4_K_M sous HIP sur OracularOriole** | Mandat transmis au rôle `developpement`; vérifier le modèle servi et le statut `measured`; revue et tests par un agent distinct. |
| Analyse métier, critères et cas limites (`ba`) | Gemma 4 31B Q4_K_L sur le MacBook Pro, GPT Sol en repli | Sol rend les critères exécutables. Astra tranche les contradictions qui changent le contrat. |
| Proposition UX écrite et récupération (`ux`) | Gemma 4 31B Q4_K_L sur le MacBook Pro, GPT Terra en repli | Terra vérifie le parcours et les états sur la maquette. |
| Sélection ou proposition des tests CI | Qwen4‑35B sous HIP sur OracularOriole via le rôle `ci` | Sol vérifie les tests et leur couverture. |
| Évolution API et schéma SQL | GPT‑OSS‑120B sous Vulkan sur OracularOriole | Sol vérifie le contrat. Astra arbitre les migrations et transactions délicates. Ce profil s’applique si un futur BLI introduit du SQL. |
| Coordination courante | GPT Luna | Suit le lot, les dépendances, les preuves et les reprises. Escalade les arbitrages. |
| Architecture, arbitrages et feu vert final | GPT Astra | Relit le diff et les preuves dans une session indépendante de l’implémentation. Coordonne directement lorsque les arbitrages dominent. |
| Maquettes, UI, UX sur interface réelle et QA visuelle | GPT Terra | Vérifie les états, l’accessibilité, le clavier et le rendu sur les tailles ciblées. |
| Intégration, QA fonctionnelle indépendante et diagnostic DevOps hors sélection CI | GPT Sol | Exécute et vérifie les modifications, les tests et les opérations autorisées. Le profil QA est distinct de la réalisation. |

## Utilisation par le coordinateur

Pour chaque tâche de code, préparer un fichier Markdown avec l’objectif, l’extrait strictement nécessaire, les contraintes et la preuve attendue, puis invoquer le rôle `developpement`. Demander un diff ou du code à relire. Vérifier le modèle et le statut de la génération. Les sorties restent des propositions jusqu’à lecture et test par l’équipe.

```bash
/home/alex/oracular-inference/agentic/project-generation.sh ba /chemin/vers/mandat.md
```

Le lanceur accepte `ba`, `ux`, `developpement`, `ci` et `api-sql`. Vérifier le statut `measured`, le modèle dans `models.json`, la machine dans `machine.txt` et la réponse dans `answer.md`. Pour Gemma, les traces indiquent aussi la pression mémoire avant la requête et pendant que le modèle réside en mémoire. En cas d’indisponibilité, de délai dépassé ou de réponse tronquée, signaler le motif avant de décider de la suite.

Si le Mac ou Gemma ne peut pas fournir un livrable exploitable, enregistrer l’incident. GPT Sol reprend le métier et GPT Terra reprend l’UX. Dans le pilote, enregistrer la dérogation humaine dans le run avant de solliciter le rôle de repli. Relire le résultat et consigner la preuve dans le suivi du BLI.

Le premier BLI a été réalisé avec des agents GPT hébergés avant l’adoption de cette règle. Le routage Qwen4 obligatoire s’applique à tous les travaux de code suivants.

Références de décision sur Mombasa : `/home/alex/oracular-inference/agentic/RAPPORT-QUALIFICATION.md`, `RAPPORT-GEMMA4-BF16.md` et `RAPPORT-ORCHESTRATION.md` dans le même dossier.

## Historique des essais sur OracularOriole

Le banc a exécuté trois mandats du projet avec les alias attendus.

- Gemma Q4 a proposé des critères de nettoyage. La revue a relevé qu’il attendait une seule piste vidéo au lieu des deux pistes du mandat. Le critère corrigé doit vérifier les deux pistes et l’empreinte du fichier source.
- Gemma BF16 a proposé un message de collision et une action de renommage qui conserve les réglages. L’unité a terminé le mandat court avec les garde-fous du banc.
- Qwen4 a généré une fonction de sélection des pistes vidéo ordinaires. Ses trois assertions sont passées dans un bac à sable sans réseau. Le contrôle porte sur une proposition et le moteur de nettoyage continue d’utiliser son implémentation existante.

Les mandats et pointeurs de résultats sont dans `artifacts/oriole-*.md` et `artifacts/oriole-*.log`. Les réponses et journaux du banc sont dans `/home/alex/oracular-inference/agentic/results/`. GPT‑OSS est prévu pour les tâches combinant API et SQL, déjà comparées lors de la qualification initiale. Aucun mandat de ce type ne s’appliquait à ce lot.


## Pilote du modèle en V

Luna ouvre le run dans le dépôt local `piste-claire-harness` sur Mombassa. Elle prend le commit courant de `origin/main` comme base et gèle le dossier d’acceptation. Gemma propose les critères. Le runner isolé confirme le rouge avant le dispatch de code. Oriole et Beaver peuvent traiter des tâches indépendantes, avec un seul codeur par tâche. Les deux revues Gemma portent sur le même commit après les checks. Un repli vers Sol ou Terra requiert une dérogation humaine enregistrée dans le run. Luna approuve le commit destiné au merge et l’humain approuve l’image issue du commit fusionné.
