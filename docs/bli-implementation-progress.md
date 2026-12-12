# Avancement des BLI

| BLI | État | Périmètre et preuves |
| --- | --- | --- |
| [BLI-001](backlog/BLI-001.md) | Déployé et sain sur PluckyPuffin | Nettoyage vidéo avec choix d’une source dans la médiathèque serveur par navigation dossier. |
| [BLI-002](backlog/BLI-002.md) | Déployé ; mises à jour par script SSH | Chemins, port et identité configurables dans `.env`; Compose pour les hôtes standards, archive SSH depuis Mombasa et CLI avec healthcheck/rollback sur PluckyPuffin. |
| [BLI-003](backlog/BLI-003.md) | Déployé et sain | Marque PISTEURR, sorties audio multiples par piste, préférences et quatre locales, suggestion Whisper locale à confirmer, dépôt privé et CI Docker. |

## BLI-003 — PISTEURR

- Repo privé créé et initialisé : `https://github.com/gorillaink/pisteurr`. Premier commit publié sur `main` : `2498636`.
- `app.py` et `media.py` prennent en charge la copie originale et les variantes AAC, AC-3 et Opus pour une même piste; l’extrait et la détection passent par un worker local partagé. La détection ne choisit pas à la place de l’utilisateur.
- `web/` contient les préférences persistantes de langue audio, la locale d’interface fr/en/de/es et le parcours de suggestion/confirmation. L’écoute et l’analyse sont exécutées sur le serveur Docker local, sans service cloud.
- La maquette active couvre les variantes, préférences et détection simulée. La vérification à 375 px a révélé puis corrigé un débordement d’en-tête. Le navigateur a ensuite révélé le même problème dans l’application réelle, causé par la largeur globale du bouton secondaire; corrigé dans `web/styles.css` et vérifié à 375 et 1440 px, avec une piste de langue inconnue affichée.
- L’aperçu d’une piste inconnue a répondu `audio/mpeg` avec 12 892 octets dans le scénario synthétique. Le binaire Whisper n’existe pas sur l’environnement natif : l’API annonce proprement la fonctionnalité indisponible et conserve la sélection. La CI construit puis vérifie cette dépendance dans Docker.
- La recette `tests/smoke.py` passe sur médias synthétiques : vidéo inchangée, copie et variantes audio multiples, codecs/langues, navigation confinée, collisions et nettoyage des temporaires. Syntaxe Python et JavaScript passée.
- La machine de développement n’a pas de daemon Docker ni CMake. Le run GitHub Actions `48907202324` passe sur le commit `95b41db` : build de l’image, vérification des dépendances et du hash modèle, recette média complète, détection Whisper fonctionnelle sur une fixture vocale `eng` vérifiée par SHA-256, score brut borné et confirmation requise. L’analyse a révélé puis corrigé le WAV streamé à taille inconnue, et le helper est lié statiquement pour éviter une dépendance runtime manquante. Python, JavaScript et le reste des tests média passent.
- Le dépôt privé `gorillaink/pisteurr` sur `main` contient les changements. Comme Docker Compose et les identifiants GitHub manquent sur PluckyPuffin, `scripts/deploy-to-unraid.sh` transfère un commit propre depuis Mombasa ; `scripts/deploy-unraid.sh` applique ensuite les montages et protections via Docker CLI. Le run CI `48909992467` valide le rollback simulé et `48952779892` valide également le wrapper de transfert. Le commit `4f08aee` a été transféré sur PluckyPuffin ; le déploiement a remplacé `piste-claire-preview` par `pisteurr` après healthcheck sain. `/healthz`, le titre PISTEURR, les huit sources en lecture seule et l’écriture temporaire dans `/mnt/user/output` ont été vérifiés. Les protections du conteneur sont actives. Aucun transcodage n’était actif au basculement.

## Première itération

Le besoin et les critères ont été cadrés par le BA Sol. Le workflow du projet est défini dans `AGENTS.md`. Les profils de rôle et la limite de trois sous-agents sont configurés dans `.codex/`.

Le conteneur cible est PluckyPuffin (x86-64, Docker Engine 29.8.2). `pisteurr` est actif sur `127.0.0.1:8787`, accessible par tunnel SSH depuis Mombasa. Sa source est constituée des huit dossiers vidéo montés séparément en lecture seule ; les autres contenus du share Plex ne sont pas visibles. `/media/output` est le bind persistant `/mnt/user/output`, inscriptible par l’UID/GID `99:100`. Le conteneur utilise `restart=unless-stopped`, rootfs lecture seule, capacités retirées et `no-new-privileges`. Le dossier de sortie a été vérifié avec un fichier temporaire aussitôt supprimé. L’application n’est pas publiée via le reverse proxy. Le Docker CLI est disponible ; Compose ne l’est pas.

## Routage des travaux suivants

Le premier lot a utilisé des agents hébergés. Pour la suite, les mandats couverts par le [routage par rôle](ROUTAGE-AGENTS.md) partent d’abord sur OracularOriole. Le coordinateur consulte la réponse locale et les preuves avant de solliciter un profil GPT pour l’intégration, l’arbitrage ou la validation.

## Reprise après collision

- **BA — Gemma 4 Q4 sur OracularOriole :** critères pour collision HTTP 409 et `output_exists`, maintien des réglages, aucun traitement automatique. Réponse : `/home/alex/oracular-inference/agentic/results/20261211T135739Z/gemma4-q4-vulkan-8192-1-f16-on-project-load-none-thinking-384/answer.md`.
- **UX — Gemma 4 BF16 sur OracularOriole :** message de collision et action de sélection du nom ; erreur générique sans action. Proposition : `/home/alex/oracular-inference/agentic/results/20261211T134849Z/gemma4-bf16-vulkan-8192-1-f16-on-project-load-dio-thinking-0/answer.md`.
- **UI et maquette — Terra :** intégration dans le statut, ordre clavier, cibles tactiles et affichage mobile. Vérifications consignées dans `docs/UI.md` et `docs/mockups/index.html`.
- **Implémentation — Qwen4 35B HIP :** la première revue locale ne disposait que du résumé et a demandé les extraits réels ; elle n’est pas utilisée comme preuve. Après transmission du code, du HTML, du parcours UX et des critères, Qwen4 n’a démontré aucun bug et n’a proposé aucun patch. Réponse vérifiable : `/home/alex/oracular-inference/agentic/results/20261211T140341Z/qwen4-35b-hip-16384-1-f16-on-project-load-none-thinking-384/answer.md`. L’implémentation a été faite selon le mandat et vérifiée par le scénario navigateur.
- **QA distinct — Sol :** revue indépendante PASS sur les deux erreurs de collision et une erreur générique, clavier mobile à 375 px et absence d’appel POST avant confirmation. Réponse reçue dans la session Codex.
- **Relecture finale — Astra :** feu vert sur le code et le périmètre, sans changement API/serveur/déploiement. Elle a relevé un état documentaire Qwen périmé ; la correction et le pointeur de réponse figurent ci-dessus.
- **Recette API et navigateur :** recette complète documentée dans `docs/QA.md`; scénario ciblé et journal : `artifacts/reprise-collision-browser.cjs` et `artifacts/reprise-collision-browser.log`.

Le contrat serveur et les traitements médias ne changent pas pour cette reprise. BLI-001 est validé hors production ; le déploiement durable sur le NAS et le raccordement des dossiers réels attendent la validation humaine définie dans le mandat.

## Sélection d’un fichier serveur

- **PO — Gemma 4 Q4 sur OracularOriole :** recommande le choix progressif depuis la racine configurée, sans sélecteur du poste client ni scan récursif; les extensions restent celles déjà supportées. Réponse : `/home/alex/oracular-inference/agentic/results/20261211T144535Z/gemma4-q4-vulkan-8192-1-f16-on-project-load-none-thinking-384/answer.md`.
- **Architecture :** Plex confirme `/mnt/user/data` comme source actuelle. `GET /api/files?path=…` retourne seulement les enfants directs. L’application est confinée à ce share en lecture seule; aucune navigation vers d’autres shares ou le système racine.
- **UX — Gemma 4 BF16 sur OracularOriole :** racine → navigation dossier → sélection; recherche au niveau affiché; fil d’Ariane et reprise après erreur. Réponse : `/home/alex/oracular-inference/agentic/results/20261211T144710Z/gemma4-bf16-vulkan-8192-1-f16-on-project-load-dio-thinking-0/answer.md`.
- **UI/maquette — Terra :** racine simulée, dossiers avant vidéos, fil d’Ariane, conservation de la vidéo sélectionnée quand on navigue, responsive et focus vérifiés. L’ancienne maquette est archivée sous `docs/mockups/archive/`.
- **Développeur — Qwen4 35B HIP sur OracularOriole :** premier examen long tronqué, puis vérification ciblée. Qwen confirme l’équilibre des descripteurs de dossier et le focus programmatique `tabindex=-1`. Son dernier point considère l’état d’un dossier manquant incohérent ; la recette navigateur confirme que le message demeure lié au chemin demandé et que Réessayer/les parents permettent la récupération prévue dans `docs/UX.md`. Réponse : `/home/alex/oracular-inference/agentic/results/20261211T145933Z/qwen4-35b-hip-16384-1-f16-on-project-load-none-thinking-384/answer.md`.
- **QA distinct — Sol :** vérifie le confinement et confirme que l’erreur 403/404 garde Réessayer et la remontée par fil d’Ariane. Sol a repéré que le premier preview exposait aussi les shares adjacents sous `/mnt/user/data`; j’ai remplacé ce mount large par huit bind mounts vidéo en lecture seule. La vérification finale du conteneur limité a passé ; `downloads` renvoie 404. Le compteur de liste est masqué pendant le chargement/erreur.
- **Recettes :** `tests/smoke.py` passe avec un dossier imbriqué à deux niveaux, traversée, lien symbolique, source imbriquée et toute la recette média. Playwright passe à 1440 et 375 px, dont un dossier réel de 4 169 entrées (0,42 s à afficher, aucun débordement). Une vidéo réelle a été sélectionnée et inspectée par ffprobe ; aucun traitement n’a été lancé. Captures et journaux locaux sont sous `artifacts/`.

Le Qwen a proposé de désactiver le filtre en cas de dossier inaccessible ; cette zone est désactivée car aucun contenu n’est disponible, tandis que le fil d’Ariane et Réessayer restent utilisables. Le navigateur a vérifié la remontée à la racine après une réponse 404 simulée. La seconde revue Qwen confirme aussi l’absence de fuite de descripteur et le focus `tabindex=-1`.
