# Configuration Docker

## Cadrage produit

**Décision :** décrire le conteneur dans `compose.yaml` et isoler les valeurs propres à PluckyPuffin dans `.env`. Le script `scripts/deploy-unraid.sh` applique ces mêmes paramètres au Docker CLI, disponible sur le NAS sans installer Compose. Cela rend le port, l’identité Linux, les bibliothèques visibles, les racines de publication autorisées et le dossier de travail modifiables sans éditer une longue commande Docker ni le code.

Les montages source restent en lecture seule. Chaque variable `PUBLISH_*` désigne un sous-dossier de sa bibliothèque monté en écriture, et `PUBLISH_*_REL` donne le même chemin relatif depuis `SOURCE_*`. Le réglage `PUBLISH_MOVIES_REL=.` permet de publier dans tous les sous-dossiers de `movies`. Les vidéos en dehors du périmètre de publication restent inspectables.

Pour couvrir les sous-dossiers actuels et futurs de `movies`, configurez sur PluckyPuffin les deux lignes suivantes dans `/mnt/user/appdata/pisteurr/.env`, puis redéployez le conteneur.

```dotenv
PUBLISH_MOVIES=/mnt/user/data/movies
PUBLISH_MOVIES_REL=.
```

`PUBLISH_MOVIES` doit alors désigner le même répertoire que `SOURCE_MOVIES`. Docker monte `movies` en écriture côté publication. Pisteurr crée les copies `-ACCRA` à côté des sources dans les sous-dossiers. Les fichiers directement à la racine de `movies` sont exclus. Les autres bibliothèques exigent une racine de publication plus étroite que leur montage source.

## Valeurs configurables

| Clé `.env` | Valeur de départ | Effet |
| --- | --- | --- |
| `PUID`, `PGID` | `99`, `100` | Utilisateur/groupe du conteneur ; doivent pouvoir lire les sources, écrire les dossiers de publication retenus et utiliser le dossier temporaire. |
| `WEB_BIND_IP` | `127.0.0.1` | Interface d’écoute hôte ; loopback par défaut, à conserver derrière le tunnel SSH. |
| `WEB_PORT` | `8787` | Port hôte du navigateur. |
| `SOURCE_MOVIES`, `SOURCE_TV`, `SOURCE_ANIMES`, `SOURCE_DOCUMENTAIRES`, `SOURCE_REALITYTV`, `SOURCE_SHORTS`, `SOURCE_STANDUPS`, `SOURCE_THEATRE` | sous-dossiers de `/mnt/user/data` | Racines vidéo distinctes, montées en lecture seule et présentées sous le dossier correspondant dans l’application. |
| `PUBLISH_*` | vide par défaut | Chemin hôte du dossier de publication. Avec `PUBLISH_MOVIES_REL=.`, utiliser le même répertoire que `SOURCE_MOVIES`. |
| `PUBLISH_*_REL` | vide par défaut | Chemin relatif exact de `PUBLISH_*` depuis `SOURCE_*`. Le script Docker CLI vérifie qu’il correspond au chemin hôte réel. |
| `TEMP_DIR` | `/mnt/user/appdata/pisteurr/tmp` | Espace temporaire du transcodage et du staging. Peut être placé sur un autre volume; la publication crée alors une copie locale atomique dans le dossier destination. |

Compose refuse de créer automatiquement un dossier source, publication ou travail manquant (`create_host_path: false`) afin qu’une faute de chemin ne crée pas silencieusement un emplacement vide. `.env.example` est volontairement non démarrable tant que les racines de publication n’ont pas été explicitement choisies.

## Mise en place

Pour une livraison de version, suivre le [runbook de déploiement Unraid](DEPLOYMENT-UNRAID.md), qui précise la sélection du `merged_sha`, le prévol, le build distant et le healthcheck. Les commandes ci-dessous ne remplacent pas ses contrôles de SHA et de checkout propre.

Depuis Mombasa, dans une copie propre du dépôt :

```bash
./scripts/deploy-to-unraid.sh --dry-run
./scripts/deploy-to-unraid.sh
```

Le script local transfère le commit propre vers un répertoire versionné du NAS par SSH et lance le déploiement Docker CLI à distance. À la première exécution, `.env.example` initialise `/mnt/user/appdata/pisteurr/.env`. Configurez `TEMP_DIR`, puis les dossiers `PUBLISH_*` et leurs chemins relatifs avant une mise en service. Ce fichier persistant n’est jamais inclus dans l’archive Git transférée. Les sources, racines de publication et dossier temporaire doivent exister; le script vérifie les racines de publication sous leur source et interdit le chevauchement du dossier temporaire. Le script distant construit l’image avant de toucher au conteneur existant, attend le healthcheck avant de supprimer l’ancien conteneur et le restaure si le nouveau échoue. La migration initiale nomme explicitement `piste-claire-preview`. Ne pas exposer `WEB_BIND_IP` sur `0.0.0.0` sans configurer une authentification et une exposition réseau appropriées.

Simuler l’envoi sans SSH, puis simuler la commande Docker distante sans construire ni toucher au service :

```bash
./scripts/deploy-to-unraid.sh --dry-run
ssh root@192.168.1.10 'cd /mnt/user/appdata/pisteurr/releases/<commit> && ./scripts/deploy-unraid.sh --dry-run --replace-container piste-claire-preview'
```

Sur un hôte avec Docker Compose, configurez l’ensemble des racines `PUBLISH_*` et `PUBLISH_*_REL`, puis utilisez `docker compose --env-file .env config` et `docker compose up -d --build`.

Pour consulter : `docker logs --follow pisteurr`. L’arrêt manuel utilise `docker stop pisteurr`. Les copies restent dans leur dossier source après arrêt du conteneur.

## Sécurité et exploitation

- Les sources sont huit bind mounts indépendants en lecture seule. `downloads`, `incomplete`, `nextcloud`, `photos`, `music` et `transcode` ne sont pas inclus par défaut.
- Chaque `PUBLISH_*` est un bind mount RW explicite sous `/media/publish/<bibliothèque>`. Les sources restent montées séparément en lecture seule. Aucun accès RW global n’est accordé à `/mnt/user/data`.
- `TEMP_DIR` est monté sous `/work` et doit être accessible à PUID/PGID. Il ne doit pas être une source ni une racine de publication. Les traitements peuvent consommer la taille du fichier produit, puis le copier dans le dossier source si les systèmes de fichiers diffèrent.
- La publication finale utilise un temporaire caché créé dans le dossier de destination. Le système de fichiers de destination doit prendre en charge les liens physiques pour créer une sortie, ainsi que le renommage atomique pour remplacer une sortie après confirmation.
- Le conteneur utilise un utilisateur non privilégié, un rootfs en lecture seule, `no-new-privileges`, aucune capability Linux et un tmpfs `/tmp` de 32 Mio.
- Le service sur PluckyPuffin utilise huit sources en lecture seule, un dossier de publication sous Movies et un dossier de travail séparé. Il reste accessible sur le port loopback via tunnel SSH. `scripts/deploy-to-unraid.sh` transfère les versions depuis Mombasa et `scripts/deploy-unraid.sh` applique les mises à jour avec Docker CLI.

La configuration Compose est validée par CI. Sur PluckyPuffin, le script CLI utilise les mêmes variables et protections ; aucune installation de Compose n’est nécessaire.

## Passes de conception

PO : permettre de retrouver immédiatement une copie ACCRA tout en préservant l’original. Architecture : le suffixe est normalisé côté serveur; des dossiers de publication étroits et explicites permettent l’écriture dans le parent source. Le travail de transcodage est séparé et configurable. UX : afficher dossier, suffixe, indisponibilité et collision. UI : conserver le panneau de sortie, ajouter le chemin, la mention « à côté de la source » et un avertissement lisible. Maquette : `docs/mockups/index.html` montre le parcours et ses états simulés.
