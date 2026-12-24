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

## Historique de la reprise après collision

Un scénario navigateur Playwright sur le serveur et les médias de recette isolés simule les deux contrats existants : HTTP 409 `output_exists` au lancement et HTTP 202 suivi d’un état `failed/output_exists` à la publication. Dans chacun, le bouton secondaire apparaît ; après activation, le champ de sortie a le focus et tout son contenu est sélectionné. Les sélections de pistes et le mode Opus restent identiques. Le compteur d’appels POST reste à un jusqu’à une nouvelle confirmation. Une erreur `output_unavailable` générique ne montre pas le bouton. Le scénario du lancement active le bouton avec Tab puis Entrée ; l’autre via clic.

La passe visuelle de la maquette documente également clavier et viewport mobile 375 px : sélection du nom au clavier, cible de 44 px et absence de défilement horizontal. Le test Playwright de production UI a passé en local ; le test API complet a repassé avec collisions concurrentes et à la publication, échec d’écriture et fixtures synthétiques. Le dépôt demeure non déployé sur les volumes réels.

La revue de code Qwen4 sur OracularOriole a reçu les extraits réels de `app.js`, `index.html` et UX. Elle n’a identifié aucun défaut démontrable et n’a proposé aucun changement. Sa réponse est archivée sous `/home/alex/oracular-inference/agentic/results/20261211T140341Z/`.

## Recette BLI-004 — remplacement confirmé

- **API.** La suite `tests/smoke.py --test-write-failure --gate …` utilise le serveur HTTP et FFmpeg avec des médias synthétiques. Elle couvre le sous-dossier, les collisions avant et pendant le traitement, le renouvellement du jeton, les cibles protégées, les échecs d’écriture en création et en remplacement et la reprise. La copie finale conserve les empreintes des paquets et des images décodées des deux pistes vidéo. Les empreintes des sources restent identiques. La destination est sur ext4 et le travail temporaire sur tmpfs.
- **Navigateur.** La recette indépendante dans Chromium à 1 440 et 375 px sélectionne une source `Épisode 1-ACCRA.mkv` en sous-dossier et crée la copie MP4 au même endroit avec un seul suffixe. Elle vérifie le motif d’indisponibilité et le refus HTTP 422 pour une source inspectable hors des dossiers autorisés.
- **Confirmation.** Le premier POST renvoie HTTP 409 alors que FFmpeg reste inactif. Le dialogue annonce le fichier et son dossier. « Annuler » reçoit le focus, Tab atteint « Remplacer le fichier » et Échap revient au nom. L’annulation conserve le format et les pistes sans second POST. La confirmation retourne HTTP 202. Les octets de la copie existante restent intacts pendant le traitement, puis le fichier complet la remplace sous le même nom.
- **Échec.** Retirer l’écriture au dossier de destination pendant le traitement confirmé produit `output_unavailable` avec un processus non privilégié. La copie existante et la source sont intactes. Un manque d’espace injecté après le début de la copie temporaire vérifie la même protection. Les deux dossiers temporaires sont contrôlés après les échecs. La recette vérifie aussi le refus d’une cible modifiée par un second processus pendant FFmpeg.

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

La maquette active a été vérifiée dans Chromium : à 1440 px, la mise en page ne déborde pas ; le contrôle à 375 px a révélé un débordement d’en-tête, corrigé en empilant marque et commandes. Le parcours des préférences a été rejoué : aucune préférence ne coche les langues dans le panneau, mais toutes les pistes audio de la source le sont; modifier les préférences ne touche pas les cases du fichier ouvert; « Simuler l’ouverture du fichier suivant » applique le filtre, y compris la préférence « Langue inconnue ». Le code `fre` est reconnu comme français. La suggestion est simulée et ne change la langue de la piste qu’après confirmation.

Le navigateur a aussi vérifié l’application réelle avec les fixtures : sans préférence, toutes les pistes audio sont sélectionnées et les sous-titres ne le sont pas. Choisir Français dans les préférences ne modifie pas les sélections du fichier courant; à l’inspection suivante, la piste `fra` est cochée, l’anglais et la piste de langue inconnue ne le sont pas. Avec `und` préféré, seule la piste inconnue est cochée; vider les préférences rétablit la sélection de toutes les pistes audio. Le panneau des préférences ne déborde pas à 375 px et ses libellés de langue offrent une cible de 44 px. La migration des clés historiques de préférences est couverte par le test automatisé.

Le 12 décembre 2026, `node tests/test_i18n_preferences.cjs` passe avec 9 tests; `node --check web/i18n.js`, `node --check web/app.js`, `python3 -m py_compile app.py media.py`, la validation JSON de la fiche archivée et `git diff --check` passent. La recette média et Whisper reste couverte par les runs CI consignés ci-dessous; elle n’a pas été relancée pour ce correctif limité aux préférences et à la maquette.

Déploiement PluckyPuffin le 12 décembre 2026 depuis la release locale `062b684d12b9f258008fd865972d81b4ec8c522e`. Le build Docker a réussi et le nouveau conteneur est `healthy`; `/healthz`, le texte de préférence, l’alias `fre` et la cible UI de 44 px ont été vérifiés depuis le serveur. L’image active est `sha256:fd74b18124acbe8bab476fb1587ac39e8bcdcb847030dee0ddb59c4509f89e5b`. Le conteneur conserve l’UID/GID `99:100`, le rootfs en lecture seule, le port publié sur `127.0.0.1:8787`, les sources en lecture seule et la sortie RW configurée. Aucun FFmpeg n’était actif; aucun média réel n’a été traité.

Le daemon Docker local n’étant pas accessible et CMake absent, la validation du build est réalisée par GitHub Actions. Le run `48907202324` (commit `95b41db`) passe : image compilée depuis whisper.cpp v1.9.6 épinglé, modèle vérifié par SHA-1, conteneur isolé, recette complète des flux et détection sur la fixture vocale amont vérifiée par SHA-256. Whisper reconnaît `eng`, renvoie une transcription exploitable et son score brut dans [0,1], et l’API exige une confirmation. Le score est étiqueté non calibré; l’interface avertit sur les accents et dialogues multilingues. Les tests média, JavaScript et les contrôles de chemins passent également. Le run `48908022564` valide la configuration Compose ; `48909415155` valide le script CLI par syntaxe et dry-run ; `48909992467` ajoute le test Docker simulé du déploiement réussi et du rollback, puis repasse la recette Docker complète. Aucune commande ne modifie le NAS.

## BLI-012 — Préférences de langues des sous-titres

- `node --test tests/test_i18n_preferences.cjs` : 12 tests passent. Couverture de l’absence de préférence, des listes vides ou invalides, des alias ISO, de `und` et de la persistance indépendante de l’audio.
- Maquette dans Chromium à 1 440 et 375 px : ordre des groupes, clavier, focus à l’ouverture et au retour, cases du fichier ouvert conservées, simulation du fichier suivant, restauration après rechargement et aucun débordement horizontal.
- Validation indépendante dans Chromium 148 sur l’application Python locale et quatre MKV synthétiques. Sans préférence, après vidage et sans correspondance, aucun sous-titre n’est coché. Une ou plusieurs langues s’appliquent à l’inspection suivante, avec `fr`, `fra` et `fre` équivalents, y compris pour les pistes comportant des indicateurs forced, SDH ou default. Les valeurs `unk`, `zxx`, `mis` et absente correspondent à `und`. Les préférences audio et sous-titres sont distinctes après rechargement. Les modifications des préférences préservent les cases du fichier ouvert.
- Le serveur a reçu les indices 3, 4 et 5 sélectionnés et `ffprobe` a confirmé la présence des trois sous-titres français dans le MKV de sortie. L’empreinte SHA‑256 de la source est restée identique.
- À 1 440, 375 et 320 px, cibles de 44 px et aucun débordement horizontal. Navigation clavier vérifiée. À 375 px, titre et aide vérifiés dans les quatre locales FR, EN, DE et ES. Captures et script de validation de la session dans `/tmp/bli012-qa.94s7SF/`.

## Copie TrueHD et conflits de format

- **Navigateur.** La maquette et l’application ont été vérifiées dans Chromium à 1 440 et 375 px. Le changement de format conserve les sélections et le focus du bouton radio. « Voir le choix » focalise la première case en conflit. Espace la décoche et conserve son focus. Une deuxième activation laisse la case décochée en MP4. Le retour à MKV rétablit la disponibilité et conserve les choix cochés. Vérification des messages en français, anglais, allemand et espagnol.
- **Sortie du navigateur.** Après avoir écarté la copie TrueHD, le PGS et Opus en MP4, cocher AAC. Le compteur affiche 1, le POST contient une seule entrée AAC et le fichier contient H.264 et AAC.
- **Recette isolée sur PluckyPuffin.** FFmpeg 5.1.9 a recopié les 2 384 paquets TrueHD et les 24 paquets H.264 du média synthétique. Le flux PGS extrait au format SUP conserve les octets et les horodatages. MP4 refuse la copie TrueHD ou PGS et l’encodage Opus avec HTTP 422 et propose MKV. La copie PCM est refusée dans les deux conteneurs et la réponse indique les modes d’encodage disponibles. La sortie MKV avec AAC et AC-3 cochés seuls contient les deux variantes. Les sources sont identiques et le dossier de travail est vide.
- **Non-régression.** La suite médias existante passe sur l’image candidate, y compris les collisions, les erreurs d’écriture et Whisper. Les 11 tests de publication, les tests de préférences du checkout et la simulation de rollback Docker passent.
