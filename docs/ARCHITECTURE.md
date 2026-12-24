# Architecture de PISTEURR

## Décision pour BLI-001

Un seul conteneur sert le parcours Web et traite un fichier à la fois sur PluckyPuffin. Le navigateur reçoit les métadonnées et la progression. Les médias restent sur le NAS. Python (bibliothèque standard) sert les fichiers HTML/CSS/JS embarqués et une API JSON de même origine. Un worker lance ffprobe et FFmpeg par listes d’arguments. L’image embarque les exécutables et les encodeurs retenus.

Le serveur conserve en mémoire l’état des traitements. Un verrou réserve le seul emplacement actif avant le lancement et une seconde demande simultanée reçoit un conflit. Un rafraîchissement peut reprendre le suivi par identifiant. Un redémarrage perd l’historique et interrompt le traitement actif. Le fichier produit reste accessible sur le NAS après publication.

## Frontières et chemins

L’exploitant décrit le conteneur dans `compose.yaml` et règle les chemins, l’identité et le port dans `.env`. Sur PluckyPuffin, `scripts/deploy-to-unraid.sh` archive et transfère un commit propre par SSH dans un répertoire versionné ; `scripts/deploy-unraid.sh` traduit la configuration persistante vers Docker CLI, disponible sans Compose ni identifiants GitHub sur le NAS. Sur les autres hôtes, Compose reste possible. L’application publie le port sur la boucle locale du NAS et s’ouvre par tunnel SSH depuis le poste. Elle utilise un UID/GID non privilégié, des bind mounts source distincts en lecture seule, et des montages RW limités aux sous-dossiers de publication explicitement choisis. Le dossier temporaire de transcodage est séparé des sources et destinations. Le script distant vérifie les chemins, construit avant le remplacement, attend le healthcheck et restaure le conteneur précédent en cas d’échec. Les assets sont locaux et les journaux évitent les inventaires de la médiathèque.

Les chemins d’entrée sont relatifs à la source. Seuls les fichiers ordinaires MKV, MP4 et MOV sont proposés, avec comparaison des extensions sans distinction de casse. Refuser les chemins absolus, les traversées et les liens symboliques dans chaque composant. Ouvrir la source sous sa racine et garder cette identité entre inspection de lancement et traitement. Le nom proposé est le stem source suivi de `-ACCRA` une seule fois et de l’extension du conteneur choisi. Le dossier final est le parent relatif de la source, sous une racine de publication correspondante explicitement montée en écriture. Le navigateur envoie le POST en JSON et le serveur contrôle l’origine des requêtes de navigateur.

## Contrat HTTP proposé

| Requête | Réponse et comportement |
| --- | --- |
| GET /api/files?path=<dossier-relatif> | 200 avec `path`, `directories` et `files` ne contenant que les enfants immédiats. Chemin vide pour la racine configurée. Aucun balayage récursif. Rejeter traversées et liens symboliques ; 404 si le dossier relatif n’existe plus. Un montage source illisible déclenche une erreur distincte d’une liste vide. |
| GET /api/probe?path=… | 200 avec path, duration (secondes ou null), streams, chapters et warnings. Chaque flux porte son index global, son type, son codec, sa langue éventuelle, sa disposition et ses choix par conteneur. Les flux auxiliaires sont identifiés. |
| POST /api/jobs | Corps JSON avec path, container (mkv ou mp4), output (nom avec extension), audio (liste de couples index/mode), subtitles (liste d’index). Retour 202 avec id et state. Une collision confirmable renvoie HTTP 409 `output_exists`, le nom final `output` et un `replacement_token` opaque. Renvoyer le même corps avec ce jeton pour confirmer. Revalider la source, les types, les index et les choix du profil avant de lancer. |
| GET /api/jobs/<id> | 200 avec id, state (queued, running, succeeded ou failed), progress (pourcentage ou null), output au succès et error en cas d’échec. 404 si l’identifiant est inconnu ou perdu au redémarrage. |

Une erreur JSON porte un code stable et un message exploitable. Utiliser 400 pour une demande mal formée, 404 pour une source disparue, 409 pour une occupation ou une collision, 422 pour un média illisible ou une combinaison refusée. Une erreur après acceptation apparaît dans l’état du traitement. Une durée inconnue permet un suivi indéterminé.

## Règles média proposées

Mapper chaque flux retenu par index global. Recopier toutes les pistes vidéo ordinaires, exclure les couvertures signalées par attached_pic, les pièces jointes et les données auxiliaires, puis annoncer ces exclusions. Conserver les chapitres par mapping explicite. L’interface initialise toutes les pistes audio en copie et les sous-titres désactivés. Les sous-titres incrustés font partie de la vidéo.

| Profil MVP conservateur | MKV | MP4 |
| --- | --- | --- |
| Copie vidéo | H.264, HEVC, MPEG-4 Part 2, MPEG-2, VP8, VP9, AV1 | H.264, HEVC, MPEG-4 Part 2, AV1 |
| Copie audio | AAC, AC-3, E-AC-3, MP3, Opus, FLAC, Vorbis, DTS, TrueHD | AAC, AC-3, E-AC-3, MP3 |
| Encodage audio | AAC, AC-3, Opus | AAC, AC-3 |
| Sous-titres en copie | SubRip, ASS, SSA, PGS, DVD | mov_text |

Le serveur fournit une seule matrice à l’interface et à la validation. Les choix tiennent aussi compte du nombre de canaux et de leur disposition. AC-3 est limité à six canaux, AAC à seize et Opus aux dispositions prévues par le profil. Pour Opus, les variantes latérales 5.x prévues sont remappées à nombre de canaux égal. Une piste hors profil bloque uniquement si elle doit être conservée dans ce mode. Proposer le changement de conteneur ou de mode audio, ou la désélection pour les pistes facultatives. La validation des index et codecs précède le lancement. Un fichier endommagé peut encore échouer en cours de lecture.

La copie TrueHD et PGS en MKV suit les [mappages de codecs Matroska](https://datatracker.ietf.org/doc/draft-ietf-cellar-codec/). La recette compare les paquets sur l’image Docker de livraison. L’API répond `422 incompatible_stream` avant tout lancement et propose l’autre conteneur si le mode demandé y figure. Le navigateur envoie une entrée audio par mode coché, ce qui inclut les variantes choisies seules. Le traitement utilise les montages locaux et la publication atomique existants.

## Publication et recette

FFmpeg écrit d’abord dans un fichier privé et unique sous le dossier de travail configuré. Après succès, copier vers un nom temporaire caché et exclusif ouvert via le descripteur du dossier de destination, puis synchroniser ses octets (`fsync`). Un nouveau nom est publié par lien physique atomique. Une destination confirmée est publiée par renommage atomique dans ce même dossier. Cette étape permet de travailler sur un autre système de fichiers. En cas de succès, échec, ENOSPC, collision ou interruption contrôlée, supprimer les temporaires. Un arrêt brutal peut laisser un temporaire caché. Refuser les liens symboliques aux composants source et publication et vérifier que le chemin source est sous une racine de publication configurée.

La validation utilise des médias synthétiques dans des racines source/publication isolées. Vérifier les index, chapitres et empreintes des flux vidéo, la conservation de la source et du fichier concurrent, la libération du worker sur échec et le suivi sans durée. Tester dossiers de travail absents, non inscriptibles ou pleins, échec FFmpeg, collision concurrente, liens et traversées, systèmes de fichiers différents et nettoyage. Vérifier les droits de l’UID et l’absence d’écriture hors des dossiers source expressément autorisés. Mesurer séparément la durée et les écritures disque; le staging inter-systèmes de fichiers ajoute une copie complète et n’est pas présumé plus rapide.

## BLI-004 — Confirmation de remplacement

Le serveur signe la demande normalisée et les identités de la source, du dossier et du fichier de destination. Le secret reste en mémoire du processus. Le jeton opaque évite d’exposer les métadonnées système au navigateur. La confirmation est revalidée au lancement, et l’identité du fichier est contrôlée à nouveau après la copie et juste avant le renommage. Les cibles non régulières, le nom de la source et les alias du fichier source sont protégés. Un jeton obsolète exige une nouvelle confirmation si une cible admissible existe encore. Si la cible a disparu, relancer sans jeton. Une collision à la publication laisse le traitement en échec et conserve la nouvelle destination.

Le worker unique sérialise les traitements de l’application. Le contrôle final et le renommage sont deux appels système distincts, ce qui laisse une fenêtre pour les opérations d’un autre processus ayant accès en écriture au même dossier. Le renommage ne suit aucun lien et le seul nom modifié est celui de la destination confirmée. La source reste ouverte en lecture seule pendant le traitement.

## Navigation des fichiers du serveur

La racine source du conteneur est construite par bind mounts explicites en lecture seule de huit bibliothèques vidéo PluckyPuffin sous `/mnt/user/data` : `movies`, `tv`, `animes`, `documentaires`, `realitytv`, `shorts`, `standups` et `theatre`. Les dossiers adjacents `downloads`, `incomplete`, `nextcloud`, `photos`, `music` et `transcode` ne sont pas montés. `GET /api/files` ne parcourt que le dossier demandé et renvoie ses enfants immédiats ; l’interface demande le niveau suivant à l’ouverture d’un dossier. Le serveur ouvre chaque composant sous le descripteur de la racine avec `O_NOFOLLOW`; les chemins fournis par le navigateur sont toujours relatifs, sans composant vide, `.` ou `..`. Les liens symboliques et les fichiers non réguliers sont exclus. L’API de sonde et de traitement conserve ces mêmes chemins relatifs et vérifie à nouveau la source.

Le navigateur reçoit uniquement les noms des enfants visibles sous cette racine, pas d’autres chemins du NAS. Les racines de lecture et les racines de publication sont configurées séparément. Toute source peut être inspectée, mais la création est autorisée seulement si son parent est sous une racine de publication configurée. Le montage hôte en écriture doit couvrir seulement les dossiers explicitement choisis, sans monter `/mnt/user/data` globalement.

La passe UX peut prévoir les états liste vide ou inaccessible, inspection, choix incompatibles par flux, exclusions annoncées, occupation, progression déterminée ou indéterminée, collision, succès et reprise après erreur.

## BLI-003 — PISTEURR : variantes audio, langues, préférences

### Décisions d’architecture (proposées)

- **Modèle de sélection audio :** remplacer le couple unique `{index, mode}` par une liste de sorties `{index, mode}` où la répétition de `index` est permise si les modes sont distincts. La copie de la source est une sortie indépendante. Valider le couple index/mode et le profil de codec, conteneur et canaux. FFmpeg mappe le flux source une fois par sortie et assigne l’encodeur selon l’index de sortie audio, en conservant les métadonnées de langue et titre.
- **Préférences :** stocker `uiLocale` (`fr`, `en`, `de`, `es`) et `preferredAudioLanguages` sous des clés versionnées dans `localStorage`, avec migration des clés historiques non versionnées. Une préférence absente ou vide signifie « pas de filtre » et sélectionne toutes les pistes audio; une liste non vide ne sélectionne que les langues correspondantes. Normaliser les codes ISO 639-1 et ISO 639-2 bibliographiques/terminologiques (dont `fr`/`fra`/`fre`) avant comparaison. Les choix du fichier courant restent en mémoire et ne sont recalculés qu’à l’inspection du prochain fichier. Aucun stockage serveur/compte.
- **I18n :** centraliser les libellés et messages d’interface dans quatre dictionnaires versionnés, utiliser `Intl.DisplayNames` et `Intl.NumberFormat` avec locale active, définir `document.documentElement.lang`. Les messages FFmpeg/API ont un code d’erreur stable; la présentation localise le code, l’API conserve les détails de diagnostic côté serveur.
- **Écoute/extraction :** endpoint same-origin de courte durée, identifiant le fichier et index de flux; réouvrir la source avec les garde-fous fd existants. FFmpeg extrait un segment audio borné (20 s au plus), le convertit au codec supporté par le navigateur, taille de réponse limitée, aucun fichier public ni URL arbitraire. Timeout et réponse uniforme en cas d’absence de source/flux.
- **Détection locale :** exécuter `whisper.cpp` multilingue `base` sur un extrait borné de parole, sans réseau à l’exécution; modèle embarqué dans l’image et origine/hash documentaire. Le résultat renvoie code de langue, texte limité et probabilité brute du meilleur code de langue via l’API native whisper.cpp. Cette probabilité n’est pas calibrée et n’est pas une garantie de justesse : l’interface la nomme « score du modèle (non calibré) ». Exiger au moins quatre mots transcrits comme heuristique minimale; silence, absence de parole, erreur ou texte insuffisant renvoient un état incertain sans proposition. Signaler que les accents et dialogues multilingues réduisent la fiabilité. La détection est appelée explicitement, non à chaque ouverture, et ne modifie aucun choix.
- **Capacité/worker :** partager le verrou de traitement actif entre conversion, extraction et détection pour borner CPU et l’accès à une source unique; chaque appel a timeout et fermeture des processus. Les extraits temporaires résident dans `/tmp` tmpfs et sont supprimés dans `finally`. Les conversions restent au-dessus en priorité : soit rejeter la détection lorsque le worker est occupé, soit sérialiser, sans tuer le traitement.
- **Docker/update :** dépôt Git privé, build reproductible multi-stage, versions/outils et modèle documentés, healthcheck, Compose `.env` et script Docker CLI pour PluckyPuffin, procédure `git pull` + reconstruction et healthcheck avant finalisation, rollback du conteneur précédent. Conserver les protections actuelles : sources RO distinctes, sortie RW séparée, rootfs RO, UID/GID configurables, loopback par défaut, pas d’accès Docker socket.

### Flux de données / confiance

```mermaid
flowchart LR
  B[Navigateur<br/>préférences locales] -->|API same-origin| A[PISTEURR]
  A -->|lecture seule| S[Sources vidéo NAS]
  A -->|ffprobe / ffmpeg| W[Worker borné]
  W -->|extrait audio éphémère| L[whisper.cpp local]
  W -->|publication atomique| O[Sortie NAS]
  B -->|lecture excerpt| W
```

Les médias et extraits ne quittent pas le NAS. Le navigateur ne fournit qu’un chemin relatif sous les racines configurées et un index de flux revalidé après inspection.

### Risques et validation

- Les variantes dupliquent la bande passante de sortie et peuvent augmenter fortement sa taille; présenter les variantes explicitement avant lancement.
- AC-3 est une conversion avec perte, non une recopie; l’interface la nomme « Ajouter une version AC-3 ».
- Whisper peut halluciner sur silence/musique et est moins fiable sur dialogue multilingue. Des heuristiques + une confirmation sont requises; le test comprend parole fr/en, silence, musique, et piste sans parole.
- Docker doit intégrer le modèle multilingue et les dépendances d’analyse de façon reproductible sans téléchargement à l’exécution. Mesurer taille d’image et durée du build.
- Le suivi de traitement en mémoire ne survit toujours pas à un redémarrage; cela reste hors du changement demandé.

## BLI-013 — Préférences de langue communes

Le navigateur lit la liste commune, puis les listes audio actuelle, audio historique et sous-titres. La première liste valide fait foi, y compris une liste vide. Les entrées sont canonisées avec les alias ISO existants et les codes de langue indéterminée sont ramenés à `und`. La liste commune est enregistrée lors d’un changement dans le panneau. Le choix initial à l’ouverture utilise la même correspondance pour les deux types de pistes. Une liste absente ou illisible sans repli valide donne zéro sélection. Le contrat serveur reste celui de la soumission des pistes sélectionnées.
