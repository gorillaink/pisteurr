# Recette de BLI-001

Utiliser FFmpeg, ffprobe et Python 3 sur l’hôte. Le générateur synthétise un petit MKV avec deux vidéos H.264 distinctes, deux pistes AAC (français et anglais), des sous-titres SubRip, deux chapitres et une pièce jointe. Il crée aussi un MP4 avec une couverture et une langue indéterminée, un MOV dans un sous-dossier, un MKV de durée inconnue, un MKV VP8, un MKV contenant deux pistes audio multicanal, un fichier illisible et deux liens symboliques.

## Recette native isolée

Depuis la racine du dépôt, démarrer une instance de recette sous un utilisateur non privilégié. L’enveloppe FFmpeg permet de retenir un seul traitement pour mettre une autre sortie en concurrence à un instant reproductible.

```sh
qa_dir=$(mktemp -d)
tests/fixtures.sh "$qa_dir/source"
mkdir "$qa_dir/output" "$qa_dir/gate" "$qa_dir/bin"
ln -s "$PWD/tests/ffmpeg-gate.sh" "$qa_dir/bin/ffmpeg"

PISTE_QA_REAL_FFMPEG="$(command -v ffmpeg)" PISTE_QA_GATE="$qa_dir/gate" \
  PATH="$qa_dir/bin:$PATH" PISTE_BIND=127.0.0.1 PISTE_PORT=8788 \
  PISTE_SOURCE="$qa_dir/source" PISTE_OUTPUT="$qa_dir/output" \
  python3 app.py &
qa_pid=$!

until curl -fsS http://127.0.0.1:8788/healthz >/dev/null 2>&1; do
  kill -0 "$qa_pid" || exit 1
  sleep 0.1
done

python3 tests/smoke.py --url http://127.0.0.1:8788 \
  --source "$qa_dir/source" --output "$qa_dir/output" \
  --test-write-failure --gate "$qa_dir/gate"

kill "$qa_pid"
```

Le dossier temporaire permet d’inspecter les fichiers de sortie après l’arrêt. L’option `--test-write-failure` retire temporairement les droits d’écriture du dossier de sortie et les restaure avant de relancer. L’option `--gate` demande à l’enveloppe de suspendre l’appel FFmpeg après l’acceptation du traitement. La recette vérifie le refus d’un second traitement, crée un fichier au nom demandé, libère FFmpeg et vérifie que la publication échoue en préservant les octets du fichier créé.

## Recette Docker

Suivre le lancement décrit dans le [README](../README.md) avec deux dossiers de recette temporaires. Monter la source générée en lecture seule et la sortie en lecture-écriture sous l’UID de recette. Exécuter `tests/smoke.py` depuis l’hôte avec l’URL publiée et les chemins hôtes correspondants. Utiliser `--test-write-failure` si l’UID du conteneur est non privilégié et que le système de fichiers hôte applique les permissions POSIX. Répéter la vérification des droits et du lien physique sur le volume Unraid choisi avant la mise en service.

## Vérifications

- L’inventaire et l’inspection couvrent les trois formats, les index globaux, les langues, les chapitres, les exclusions et les chemins refusés.
- Les sorties vérifiées avec ffprobe couvrent la sélection audio et sous-titres, AAC, AC-3, Opus, les conteneurs MKV et MP4 et leurs chapitres. La conversion AAC vérifie que les paquets diffèrent de ceux de l’entrée AAC.
- L’encodage Opus conserve six canaux pour une entrée E-AC-3 5.1(side). Une entrée FLAC 7.1 ne propose pas l’encodage AC-3 et une demande explicite est refusée avant le traitement.
- Les deux pistes vidéo conservées ont chacune les mêmes empreintes SHA-256 de paquets et d’images décodées que leur piste source. Dans `media.py`, `remux` choisit `-c copy` par défaut, mappe chaque flux retenu et réserve les options d’encodage aux flux audio sélectionnés.
- Les empreintes des fichiers source et des destinations préexistantes restent identiques. La recette vérifie aussi la reprise après échec et l’absence de temporaires résiduels.
- La recette vérifie le signalement d’une durée inconnue et la réussite du traitement correspondant. Avec l’enveloppe FFmpeg, elle contrôle que la progression est indéterminée pendant l’état en cours.

Les contrôles visuels, de clavier et de navigation dans le navigateur complètent cette recette API.

## Résultat de la recette native

La recette complète passe sur Mombasa sous Python 3.10.12 et FFmpeg 4.4.2, avec l’UID 1000 et les options `--test-write-failure` et `--gate`. Un essai séparé avec un montage source vide renvoie HTTP 200 avec une liste vide. Le même montage privé de permissions renvoie HTTP 503 avec le code `source_unavailable`.

## Reprise après collision — interface

Un scénario navigateur Playwright sur le serveur et les médias de recette isolés simule les deux contrats existants : HTTP 409 `output_exists` au lancement et HTTP 202 suivi d’un état `failed/output_exists` à la publication. Dans chacun, le bouton secondaire apparaît ; après activation, le champ de sortie a le focus et tout son contenu est sélectionné. Les sélections de pistes et le mode Opus restent identiques. Le compteur d’appels POST reste à un jusqu’à une nouvelle confirmation. Une erreur `output_unavailable` générique ne montre pas le bouton. Le scénario du lancement active le bouton avec Tab puis Entrée ; l’autre via clic.

La passe visuelle de la maquette documente également clavier et viewport mobile 375 px : sélection du nom au clavier, cible de 44 px et absence de défilement horizontal. Le test Playwright de production UI a passé en local ; le test API complet a repassé avec collisions concurrentes et à la publication, échec d’écriture et fixtures synthétiques. Le dépôt demeure non déployé sur les volumes réels.

La revue de code Qwen4 sur OracularOriole a reçu les extraits réels de `app.js`, `index.html` et UX. Elle n’a identifié aucun défaut démontrable et n’a proposé aucun changement. Sa réponse est archivée sous `/home/alex/oracular-inference/agentic/results/20261211T140341Z/`.

## Sélection d’une vidéo dans la médiathèque serveur

La recette vérifie que `GET /api/files?path=…` ne retourne que les enfants immédiats, y compris à deux niveaux de profondeur. Elle vérifie les dossiers manquants, le rejet des traversées, l’exclusion des liens symboliques et l’inspection d’une source imbriquée. La recette médias complète reste inchangée.

Le navigateur sur le serveur synthétique couvre recherche dans le dossier, ouverture, focus du fil d’Ariane, sélection d’une vidéo imbriquée, remontée à la racine sans perdre la sélection inspectée, viewport 375 px et cibles tactiles de 44 px. La maquette couvre les mêmes transitions et l’état vide ; elle ne simule pas encore l’erreur de chargement.

## Preview PluckyPuffin avant migration

Le conteneur `piste-claire-preview` sert l’image reconstruite sur `127.0.0.1:8787`. Les mounts inspectés sont huit répertoires vidéo sous `/mnt/user/data` vers les enfants correspondants de `/media/source` (lecture seule). `downloads`, `incomplete`, `nextcloud`, `photos`, `music` et `transcode` ne sont pas montés. `/media/output` est le bind persistant `/mnt/user/output` en écriture. Le conteneur utilise un utilisateur non privilégié `99:100`, rootfs en lecture seule, capabilities retirées, aucune publication hors loopback et `restart=unless-stopped`. `GET /api/files` retourne immédiatement les enfants de la racine ; les requêtes vers `movies/en` chargent uniquement ses 4 169 enfants immédiats. La page affiche 4 169 entrées en 0,42 s sur le poste, sans débordement à 375 px.

Depuis la bibliothèque, une vidéo réelle a été choisie dans `/mnt/user/data` et inspectée avec ffprobe. Aucun traitement réel n’a été relancé après le signalement. Le conteneur n’est pas publié via le reverse proxy.

Le contrôle de portée demande aussi `/api/files?path=downloads` : il renvoie 404. La liste racine ne contient que les huit bibliothèques montées.

Après l’échec signalé par l’utilisateur, l’ancien conteneur s’est arrêté (code 255 à 20:09:38 CET, avant le reboot ultérieur), avec `OOMKilled=false`. Le journal Docker était vide ; le tmpfs de 2 Gio a disparu avec l’arrêt, donc il est impossible de prouver s’il était plein. L’utilisateur a autorisé son remplacement par le bind persistant `/mnt/user/output`. `docker exec` a confirmé que l’UID conteneur `99:100` pouvait créer puis supprimer un fichier de contrôle. Aucune conversion réelle n’a été relancée.

## Déploiement PISTEURR sur PluckyPuffin

CI `48952779892` réussie pour le commit `4f08aee`. L’archive a été transférée depuis Mombasa et le build sur PluckyPuffin a réussi. Le script a attendu l’état `healthy`, puis retiré `piste-claire-preview`.

Après basculement, `pisteurr` est sain sur `127.0.0.1:8787`; `/healthz` retourne `{"status":"ok"}` et la page porte le titre `PISTEURR`. `docker inspect` confirme UID/GID `99:100`, rootfs lecture seule, `cap-drop=ALL`, `no-new-privileges` et `restart=unless-stopped`. Les huit bibliothèques restent en lecture seule et `/mnt/user/output` en lecture/écriture ; une création/suppression temporaire via le processus applicatif a confirmé l’écriture. Aucun FFmpeg n’était actif au basculement. Aucun transcodage réel n’a été effectué dans cette recette de déploiement.

## Recette native de BLI-003 — PISTEURR

Sur fixtures synthétiques isolées, `tests/smoke.py` passe avec les variantes multiples AAC/AC-3/Opus depuis une piste source, les langues/titres, l’empreinte des paquets vidéo et audio copiés, les chapitres, les cas de codec/canaux incompatibles, les collisions et l’absence de temporaires résiduels. `python3 -m py_compile app.py media.py`, `node --check web/app.js` et `node --check web/i18n.js` passent.

La maquette active a été vérifiée dans Chromium : à 1440 px, la mise en page ne déborde pas ; le contrôle à 375 px a révélé un débordement d’en-tête, corrigé en empilant marque et commandes. Le changement de locale, l’ouverture des préférences, les valeurs audio par défaut anglais/français et la suggestion avec confirmation ont été rejoués dans la maquette. La confirmation applique les préférences et la langue proposée est présentée comme une suggestion simulée.

Le navigateur a aussi vérifié l’application réelle avec les fixtures : préférence English/French sélectionnées à l’ouverture, aperçu local d’une piste inconnue rendu en `audio/mpeg`, message de détection indisponible quand Whisper n’est pas installé et sélection inchangée. À 375 px, la première vérification a trouvé 95 px de débordement provenant du bouton Préférences à largeur forcée ; le style est corrigé. Après correction, l’application sans sélection et avec la piste inconnue ne déborde pas à 375 px ou à 1440 px.

Le daemon Docker local n’étant pas accessible et CMake absent, la validation du build est réalisée par GitHub Actions. Le run `48907202324` (commit `95b41db`) passe : image compilée depuis whisper.cpp v1.9.6 épinglé, modèle vérifié par SHA-1, conteneur isolé, recette complète des flux et détection sur la fixture vocale amont vérifiée par SHA-256. Whisper reconnaît `eng`, renvoie une transcription exploitable et son score brut dans [0,1], et l’API exige une confirmation. Le score est étiqueté non calibré; l’interface avertit sur les accents et dialogues multilingues. Les tests média, JavaScript et les contrôles de chemins passent également. Le run `48908022564` valide la configuration Compose ; `48909415155` valide le script CLI par syntaxe et dry-run ; `48909992467` ajoute le test Docker simulé du déploiement réussi et du rollback, puis repasse la recette Docker complète. Aucune commande ne modifie le NAS.


## Fermeture du panneau Préférences au clavier

Rejouer le scénario `pilot/preferences-escape.cjs` du dépôt local `piste-claire-harness` sur le candidat isolé. Dans la maquette active, les données restent simulées. À 1 280 et 375 px de largeur, atteindre Préférences avec Tab et ouvrir avec Entrée. Le focus rejoint le titre. Échap ferme le panneau et remet le focus sur le bouton Préférences. Le bouton Fermer conserve cette même action, puis le panneau peut être rouvert.

## Compatibilité avec la production Movies et les choix de pistes

Utiliser des médias synthétiques et une copie de la configuration de montage. Tester `PUBLISH_MOVIES_REL=.` avec la source Movies en lecture seule et un second montage de cette même racine pour la publication. Le conteneur doit démarrer. Les sources dans les sous-dossiers peuvent recevoir une sortie ACCRA à côté du fichier, tandis que les fichiers directement sous Movies restent non publiables. Les autres bibliothèques conservent leurs restrictions.

Rejouer les tests des préférences de sous-titres et le parcours de changement de conteneur avec un média synthétique TrueHD et PGS. Vérifier la copie des paquets en MKV, le blocage en MP4 sans perte des sélections et l’accès au premier conflit au clavier. Vérifier aussi la fermeture des préférences avec Échap et le retour du focus au bouton qui les ouvre.
