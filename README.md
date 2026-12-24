# PISTEURR

PISTEURR est une application Web locale pour retirer ou conserver les pistes de sous-titres et d’audio d’un MKV, MP4 ou MOV, sans réencoder la vidéo. Elle tourne dans Docker sur PluckyPuffin, parcourt les dossiers vidéo NAS montés en lecture seule et crée une copie `-ACCRA` à côté de sa source lorsqu’elle se trouve dans une racine de publication configurée.

Pour chaque piste audio, vous pouvez conserver le flux original, l’écarter ou ajouter une ou plusieurs variantes encodées (AAC, AC-3, Opus si le conteneur et les canaux le permettent). La langue et le titre suivent chaque variante. AC-3/AAC/Opus sont des encodages, pas des copies du flux E-AC-3 d’origine. Des préférences locales permettent de garder certaines langues par défaut. Les pistes sans langue déclarée peuvent être écoutées et analysées sur le serveur avec Whisper multilingue; toute proposition doit être confirmée et ne désélectionne jamais une piste automatiquement.

L’interface est disponible en français, anglais, allemand et espagnol. Les préférences sont stockées dans le navigateur. Les médias et extraits ne partent pas vers un service cloud.

## Code source

Dépôt privé : [github.com/gorillaink/pisteurr](https://github.com/gorillaink/pisteurr). Les fichiers média, secrets, `.env`, environnements de test et résultats privés ne sont pas versionnés.

## Ouvrir la carte du backlog

Depuis la racine du dépôt, lancez le serveur de la carte avec Python 3.10 ou plus.

```bash
python3 tools/backlog_server.py
```

Sous PowerShell, utilisez `python tools/backlog_server.py`. Gardez le terminal ouvert et lancez une seule instance par dossier de backlog. Ouvrez [Backlog Pisteurr](http://127.0.0.1:8791). Les enregistrements se font dans les fiches du dépôt. Le [backlog produit](docs/backlog/README.md) décrit les règles de création et de classement.

## Déployer sur PluckyPuffin

Pré-requis : depuis Mombasa, accès SSH au NAS et une copie locale du dépôt ; sur PluckyPuffin, Docker Engine et les shares vidéo montés. `compose.yaml` décrit le conteneur pour les hôtes Compose ; les scripts de déploiement utilisent le Docker CLI du NAS sans installer Compose ni stocker de clé GitHub sur le NAS. Le fichier `.env` persistant du NAS porte les chemins, l’identité et le port.

```bash
git clone https://github.com/gorillaink/pisteurr.git
cd pisteurr
./scripts/deploy-to-unraid.sh --dry-run
./scripts/deploy-to-unraid.sh
```

Le script local transfère le commit propre par SSH dans un dossier de version. Il initialise le `.env` persistant du NAS depuis `.env.example` s’il n’existe pas, puis construit l’image sur le NAS. Avant la migration, configurez `TEMP_DIR` et choisissez pour chaque bibliothèque les plus petits sous-dossiers à traiter dans les variables `PUBLISH_*` et `PUBLISH_*_REL`. Le script distant vérifie ces chemins, garde les bibliothèques sources RO, ne monte en RW que les sous-dossiers choisis, attend le healthcheck avant de supprimer l’ancien conteneur et restaure celui-ci si le nouveau échoue. Le `.env` précédent doit être adapté : retirez `OUTPUT_DIR` et configurez les variables `PUBLISH_*`. La première migration remplace explicitement `piste-claire-preview`. Les versions sources restent disponibles sous `/mnt/user/appdata/pisteurr/releases/`.

Pour installer une mise à jour ultérieure :

```bash
git pull --ff-only
./scripts/deploy-to-unraid.sh
```

Depuis le NAS, vérifier `http://127.0.0.1:8787/healthz`. Pour ouvrir Pisteurr, utiliser [pisteurr.gorillaink.be](https://pisteurr.gorillaink.be/) sur le réseau domestique via le DNS UniFi, ou via Tailscale à distance. Le proxy requiert deux facteurs Authelia pour l’interface et l’API. [Routage et recette](docs/backlog/BLI-014.md)

Le Dockerfile construit `whisper.cpp` depuis la révision épinglée et télécharge le modèle multilingue `base` pendant le build, avec empreinte SHA-1 vérifiée contre la liste officielle. Le build nécessite une connexion Internet, mais la détection audio s’exécute ensuite localement. Le modèle prend environ 142 Mio sur disque et environ 388 Mo de mémoire selon le tableau amont. Pour une annulation, garder l’image précédente avec un tag Docker avant de reconstruire.

Les huit bibliothèques vidéo sont montées indépendamment en lecture seule. `downloads`, `photos`, `music` et les autres dossiers adjacents restent hors des montages. Chaque `PUBLISH_*` cible un dossier de publication existant. Le réglage `PUBLISH_MOVIES_REL=.` couvre tous les sous-dossiers de `movies`. Les fichiers hors des dossiers autorisés restent consultables. `TEMP_DIR` est séparé des sources et doit être accessible à `PUID:PGID`. La copie terminée est publiée atomiquement, même si le dossier de travail se trouve sur un autre système de fichiers. Le remplacement d’une sortie existante exige une confirmation explicite.

**État du NAS :** PISTEURR est déployé et sain sous le nom de conteneur `pisteurr`, sur `127.0.0.1:8787`. Le moteur Docker installé n’expose pas `docker compose`; le déploiement et les mises à jour s’effectuent depuis Mombasa avec `scripts/deploy-to-unraid.sh`, puis `scripts/deploy-unraid.sh` sur le NAS. Le déploiement du commit `4f08aee` a remplacé le preview après vérification du healthcheck.

## Développement et recette

Prérequis de développement : Python 3.12, FFmpeg et ffprobe. Pour la détection locale, fournir aussi le binaire `whisper-cli` et le modèle multilingue (ou construire l’image Docker).

Le parcours d’intégration s’exécute dans le conteneur isolé défini par CI. Il monte le même dossier de test RO sous `/media/source` et RW sous `/media/publish`, et utilise un dossier distinct sous `/work`. Les étapes sont décrites dans `.github/workflows/ci.yml`.

La [maquette interactive](docs/mockups/index.html) utilise des données simulées; aucun média n’y est lu ou créé. Les décisions produit, architecture et UX/UI figurent dans [`docs/backlog/BLI-003.md`](docs/backlog/BLI-003.md), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/UX.md`](docs/UX.md) et [`docs/UI.md`](docs/UI.md).

Le [Backlog produit](docs/backlog/README.md) rassemble les BLI, leurs dépendances et la séquence de livraison.
