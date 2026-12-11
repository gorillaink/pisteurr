# PISTEURR

PISTEURR est une application Web locale pour retirer ou conserver les pistes de sous-titres et d’audio d’un MKV, MP4 ou MOV, sans réencoder la vidéo. Elle tourne dans Docker sur PluckyPuffin, parcourt les dossiers vidéo NAS montés en lecture seule et écrit un nouveau fichier dans un dossier de sortie distinct.

Pour chaque piste audio, vous pouvez conserver le flux original, l’écarter ou ajouter une ou plusieurs variantes encodées (AAC, AC-3, Opus si le conteneur et les canaux le permettent). La langue et le titre suivent chaque variante. AC-3/AAC/Opus sont des encodages, pas des copies du flux E-AC-3 d’origine. Des préférences locales permettent de garder certaines langues par défaut. Les pistes sans langue déclarée peuvent être écoutées et analysées sur le serveur avec Whisper multilingue; toute proposition doit être confirmée et ne désélectionne jamais une piste automatiquement.

L’interface est disponible en français, anglais, allemand et espagnol. Les préférences sont stockées dans le navigateur. Les médias et extraits ne partent pas vers un service cloud.

## Code source

Dépôt privé : [github.com/gorillaink/pisteurr](https://github.com/gorillaink/pisteurr). Les fichiers média, secrets, `.env`, environnements de test et résultats privés ne sont pas versionnés.

## Déployer sur PluckyPuffin

Pré-requis : Docker Engine, Docker Compose, accès au dossier du dépôt et aux shares montés. Le fichier [`compose.yaml`](compose.yaml) contient les limites du conteneur; `.env` contient les chemins, l’identité et le port locaux.

```bash
git clone https://github.com/gorillaink/pisteurr.git
cd pisteurr
cp .env.example .env
# Adapter .env aux chemins et droits de ce NAS
docker compose config
docker compose up -d --build
```

Pour installer une mise à jour après validation du nouveau code :

```bash
git pull --ff-only
docker compose config
docker compose up -d --build --force-recreate
```

Vérifier ensuite `http://127.0.0.1:8787/healthz`. L’interface écoute sur loopback par défaut; l’accès depuis le poste passe par tunnel SSH :

```bash
ssh -N -L 8787:127.0.0.1:8787 root@192.168.1.10
```

Le Dockerfile construit `whisper.cpp` depuis la révision épinglée et télécharge le modèle multilingue `base` pendant le build, avec empreinte SHA-1 vérifiée contre la liste officielle. Le build nécessite une connexion Internet, mais la détection audio s’exécute ensuite localement. Le modèle prend environ 142 Mio sur disque et environ 388 Mo de mémoire selon le tableau amont. Pour une annulation, garder l’image précédente avec un tag Docker avant de reconstruire.

Les huit bibliothèques vidéo sont montées indépendamment en lecture seule; `downloads`, `photos`, `music` et les autres dossiers adjacents ne sont pas exposés. `/mnt/user/output` est le dossier de sortie persistant configuré par défaut. Celui-ci doit être inscriptible par `PUID:PGID` et supporter les liens physiques.

**État du NAS :** le preview `piste-claire-preview` tourne actuellement sur le NAS et n’a pas été remplacé par PISTEURR. Le moteur Docker installé n’expose pas actuellement `docker compose`; il faut installer/rendre disponible Compose avant d’utiliser directement la procédure ci-dessus. L’application modifiée reste à valider avant son déploiement sur ce conteneur.

## Développement et recette

Prérequis de développement : Python 3.12, FFmpeg et ffprobe. Pour la détection locale, fournir aussi le binaire `whisper-cli` et le modèle multilingue (ou construire l’image Docker).

```bash
mkdir -p /tmp/pisteurr-dev/sorties
./tests/fixtures.sh /tmp/pisteurr-dev/videos
PISTE_SOURCE=/tmp/pisteurr-dev/videos \
PISTE_OUTPUT=/tmp/pisteurr-dev/sorties \
PISTE_PORT=8787 python3 app.py
```

Dans un autre terminal :

```bash
python3 tests/smoke.py --url http://127.0.0.1:8787 \
  --source /tmp/pisteurr-dev/videos --output /tmp/pisteurr-dev/sorties
```

La [maquette interactive](docs/mockups/index.html) utilise des données simulées; aucun média n’y est lu ou créé. Les décisions produit, architecture et UX/UI figurent dans [`docs/backlog/BLI-003.md`](docs/backlog/BLI-003.md), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/UX.md`](docs/UX.md) et [`docs/UI.md`](docs/UI.md).
