# Architecture de PISTEURR

## Décision pour BLI-001

Un seul conteneur sert le parcours Web et traite un fichier à la fois sur PluckyPuffin. Le navigateur reçoit les métadonnées et la progression. Les médias restent sur le NAS. Python (bibliothèque standard) sert les fichiers HTML/CSS/JS embarqués et une API JSON de même origine. Un worker lance ffprobe et FFmpeg par listes d’arguments. L’image embarque les exécutables et les encodeurs retenus.

Le serveur conserve en mémoire l’état des traitements. Un verrou réserve le seul emplacement actif avant le lancement et une seconde demande simultanée reçoit un conflit. Un rafraîchissement peut reprendre le suivi par identifiant. Un redémarrage perd l’historique et interrompt le traitement actif. Le fichier produit reste accessible sur le NAS après publication.

## Frontières et chemins

L’exploitant décrit le conteneur dans `compose.yaml` et règle les chemins, l’identité et le port dans `.env`. Sur PluckyPuffin, `scripts/deploy-to-unraid.sh` archive et transfère un commit propre par SSH dans un répertoire versionné ; `scripts/deploy-unraid.sh` traduit la configuration persistante vers Docker CLI, disponible sans Compose ni identifiants GitHub sur le NAS. Sur les autres hôtes, Compose reste possible. L’application publie le port sur la boucle locale du NAS et s’ouvre par tunnel SSH depuis le poste. Elle utilise un UID/GID non privilégié, des bind mounts source distincts en lecture seule et un bind mount de sortie dédié en lecture/écriture. Le script distant vérifie que les dossiers hôtes existent et sont disjoints, construit avant le remplacement, attend le healthcheck et restaure le conteneur précédent en cas d’échec. Les assets sont locaux et les journaux évitent les inventaires de la médiathèque.

Les chemins d’entrée sont relatifs à la source. Seuls les fichiers ordinaires MKV, MP4 et MOV sont proposés, avec comparaison des extensions sans distinction de casse. Refuser les chemins absolus, les traversées et les liens symboliques dans chaque composant. Ouvrir la source sous sa racine et garder cette identité entre inspection de lancement et traitement. La destination est un nom de fichier simple à la racine de sortie dont l’extension correspond au conteneur. Le navigateur envoie le POST en JSON et le serveur contrôle l’origine des requêtes de navigateur.

## Contrat HTTP proposé

| Requête | Réponse et comportement |
| --- | --- |
| GET /api/files?path=<dossier-relatif> | 200 avec `path`, `directories` et `files` ne contenant que les enfants immédiats. Chemin vide pour la racine configurée. Aucun balayage récursif. Rejeter traversées et liens symboliques ; 404 si le dossier relatif n’existe plus. Un montage source illisible déclenche une erreur distincte d’une liste vide. |
| GET /api/probe?path=… | 200 avec path, duration (secondes ou null), streams, chapters et warnings. Chaque flux porte son index global, son type, son codec, sa langue éventuelle, sa disposition et ses choix par conteneur. Les flux auxiliaires sont identifiés. |
| POST /api/jobs | Corps JSON avec path, container (mkv ou mp4), output (nom avec extension), audio (liste de couples index/mode), subtitles (liste d’index). Retour 202 avec id et state. Revalider la source, les types, les index uniques et les choix du profil avant de lancer. |
| GET /api/jobs/<id> | 200 avec id, state (queued, running, succeeded ou failed), progress (pourcentage ou null), output au succès et error en cas d’échec. 404 si l’identifiant est inconnu ou perdu au redémarrage. |

Une erreur JSON porte un code stable et un message exploitable. Utiliser 400 pour une demande mal formée, 404 pour une source disparue, 409 pour une occupation ou une collision, 422 pour un média illisible ou une combinaison refusée. Une erreur après acceptation apparaît dans l’état du traitement. Une durée inconnue permet un suivi indéterminé.

## Règles média proposées

Mapper chaque flux retenu par index global. Recopier toutes les pistes vidéo ordinaires, exclure les couvertures signalées par attached_pic, les pièces jointes et les données auxiliaires, puis annoncer ces exclusions. Conserver les chapitres par mapping explicite. L’interface initialise toutes les pistes audio en copie et les sous-titres désactivés. Les sous-titres incrustés font partie de la vidéo.

| Profil MVP conservateur | MKV | MP4 |
| --- | --- | --- |
| Copie vidéo | H.264, HEVC, MPEG-4 Part 2, MPEG-2, VP8, VP9, AV1 | H.264, HEVC, MPEG-4 Part 2, AV1 |
| Copie audio | AAC, AC-3, E-AC-3, MP3, Opus, FLAC, Vorbis, DTS | AAC, AC-3, E-AC-3, MP3 |
| Encodage audio | AAC, AC-3, Opus | AAC, AC-3 |
| Sous-titres en copie | SubRip, ASS, SSA, PGS, DVD | mov_text |

Le serveur fournit une seule matrice à l’interface et à la validation. Les choix tiennent aussi compte du nombre de canaux et de leur disposition. AC-3 est limité à six canaux, AAC à seize et Opus aux dispositions prévues par le profil. Pour Opus, les variantes latérales 5.x prévues sont remappées à nombre de canaux égal. Une piste hors profil bloque uniquement si elle doit être conservée dans ce mode. Proposer le changement de conteneur ou de mode audio, ou la désélection pour les pistes facultatives. La validation des index et codecs précède le lancement. Un fichier endommagé peut encore échouer en cours de lecture.

## Publication et recette

FFmpeg écrit dans un fichier temporaire privé et unique sur le volume de sortie, avec muxeur explicite. Attendre la fin avec code zéro, appliquer les permissions `0640` puis publier par lien physique atomique au nom demandé. Une destination existante fait échouer la publication et garde ses octets. Supprimer le temporaire en fin de traitement, succès ou échec. Un arrêt brutal peut laisser un temporaire réservé, jamais présenté comme résultat. Si le volume refuse le lien physique, signaler la cause et laisser l’utilisateur choisir une sortie appropriée.

La recette de BLI-001 utilise des médias synthétiques et un dossier isolé. Vérifier les index, chapitres et empreintes des flux vidéo, la conservation de la source et du fichier concurrent, la libération du worker sur échec et le suivi sans durée. Vérifier les droits de l’UID et la publication par lien sur le système de fichiers Unraid réellement choisi avant mise en service. Les performances dépendent du débit des volumes et du réencodage audio.

## Évolution de l’interface — reprise après collision

Une collision `output_exists` peut arriver avant acceptation (HTTP 409) ou après encodage, au moment de publier. Dans les deux cas, l’interface donne une action explicite qui focalise et sélectionne le nom de sortie. Aucun nouvel appel n’est fait avant activation du bouton principal. Le contrat HTTP, le worker et la publication restent inchangés ; une erreur d’écriture générique n’est pas assimilée à une collision. La maquette active couvre ces états, y compris le parcours clavier et mobile.

## Navigation des fichiers du serveur

La racine source du conteneur est construite par bind mounts explicites en lecture seule de huit bibliothèques vidéo PluckyPuffin sous `/mnt/user/data` : `movies`, `tv`, `animes`, `documentaires`, `realitytv`, `shorts`, `standups` et `theatre`. Les dossiers adjacents `downloads`, `incomplete`, `nextcloud`, `photos`, `music` et `transcode` ne sont pas montés. `GET /api/files` ne parcourt que le dossier demandé et renvoie ses enfants immédiats ; l’interface demande le niveau suivant à l’ouverture d’un dossier. Le serveur ouvre chaque composant sous le descripteur de la racine avec `O_NOFOLLOW`; les chemins fournis par le navigateur sont toujours relatifs, sans composant vide, `.` ou `..`. Les liens symboliques et les fichiers non réguliers sont exclus. L’API de sonde et de traitement conserve ces mêmes chemins relatifs et vérifie à nouveau la source.

Le navigateur reçoit uniquement les noms des enfants visibles sous cette racine, pas d’autres chemins du NAS. La racine de sortie reste distincte. Pour la prévisualisation réouverte, les médias réels peuvent être montés en lecture seule tandis que les sorties restent dans un dossier de recette ; l’accès d’écriture aux shares réels est un choix de déploiement séparé.

La passe UX peut prévoir les états liste vide ou inaccessible, inspection, choix incompatibles par flux, exclusions annoncées, occupation, progression déterminée ou indéterminée, collision, succès et reprise après erreur.

## BLI-003 — PISTEURR : variantes audio, langues, préférences

### Décisions d’architecture (proposées)

- **Modèle de sélection audio :** remplacer le couple unique `{index, mode}` par une liste de sorties `{index, mode}` où la répétition de `index` est permise si les modes sont distincts. La copie de la source est une sortie indépendante. Valider le couple index/mode et le profil de codec, conteneur et canaux. FFmpeg mappe le flux source une fois par sortie et assigne l’encodeur selon l’index de sortie audio, en conservant les métadonnées de langue et titre.
- **Préférences :** stocker `uiLocale` (`fr`, `en`, `de`, `es`) et `preferredAudioLanguages` sous des clés versionnées dans `localStorage`. Les choix du fichier courant restent en mémoire et ne sont recalculés qu’à l’inspection du prochain fichier. Aucun stockage serveur/compte.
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
