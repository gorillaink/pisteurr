# Configuration Docker

## Cadrage produit

**Décision :** décrire le conteneur dans `compose.yaml` et isoler les valeurs propres à PluckyPuffin dans `.env`. Le script `scripts/deploy-unraid.sh` applique ces mêmes paramètres au Docker CLI, disponible sur le NAS sans installer Compose. Cela rend le port, l’identité Linux, les bibliothèques visibles et le dossier de sortie modifiables sans éditer une longue commande Docker ni le code.

Le choix reste fichier par fichier et les montages vidéo restent en lecture seule. La configuration ne monte pas la racine globale `/mnt/user/data` : chaque bibliothèque est explicitement sélectionnée. L’hypothèse est que les huit bibliothèques listées couvrent les besoins actuels ; ajouter ou retirer une bibliothèque consiste à éditer une entrée dans `.env` et le bind correspondant dans `compose.yaml`.

## Valeurs configurables

| Clé `.env` | Valeur de départ | Effet |
| --- | --- | --- |
| `PUID`, `PGID` | `99`, `100` | Utilisateur/groupe du conteneur ; doivent pouvoir lire les sources et écrire la sortie. |
| `WEB_BIND_IP` | `127.0.0.1` | Interface d’écoute hôte ; loopback par défaut, à conserver derrière le tunnel SSH. |
| `WEB_PORT` | `8787` | Port hôte du navigateur. |
| `SOURCE_MOVIES`, `SOURCE_TV`, `SOURCE_ANIMES`, `SOURCE_DOCUMENTAIRES`, `SOURCE_REALITYTV`, `SOURCE_SHORTS`, `SOURCE_STANDUPS`, `SOURCE_THEATRE` | sous-dossiers de `/mnt/user/data` | Racines vidéo distinctes, montées en lecture seule et présentées sous le dossier correspondant dans l’application. |
| `OUTPUT_DIR` | `/mnt/user/output` | Dossier persistant dédié, monté en écriture et distinct de toutes les sources. |

Compose refuse de créer automatiquement un dossier source ou de sortie manquant (`create_host_path: false`) afin qu’une faute de chemin ne crée pas silencieusement une bibliothèque vide.

## Mise en place

Depuis Mombasa, dans une copie propre du dépôt :

```bash
./scripts/deploy-to-unraid.sh --dry-run
./scripts/deploy-to-unraid.sh
```

Le script local transfère le commit propre vers un répertoire versionné du NAS par SSH et lance le déploiement Docker CLI à distance. À la première exécution, `.env.example` initialise `/mnt/user/appdata/pisteurr/.env` avec les chemins PluckyPuffin. Adapter ce fichier persistant avant la prochaine mise à jour si les chemins, le port ou l’identité changent. Il n’est jamais inclus dans l’archive Git transférée. Les répertoires sources et sortie doivent exister et être disjoints. Le script distant construit l’image avant de toucher au conteneur existant, attend le healthcheck avant de supprimer l’ancien conteneur et le restaure si le nouveau échoue. La migration initiale nomme explicitement `piste-claire-preview`. Ne pas exposer `WEB_BIND_IP` sur `0.0.0.0` sans configurer une authentification et une exposition réseau appropriées.

Simuler l’envoi sans SSH, puis simuler la commande Docker distante sans construire ni toucher au service :

```bash
./scripts/deploy-to-unraid.sh --dry-run
ssh root@192.168.1.10 'cd /mnt/user/appdata/pisteurr/releases/<commit> && ./scripts/deploy-unraid.sh --dry-run --replace-container piste-claire-preview'
```

Sur un hôte avec Docker Compose, `docker compose --env-file .env config` puis `docker compose up -d --build` reste disponible avec les mêmes variables et protections.

Pour consulter : `docker logs --follow pisteurr`. L’arrêt manuel utilise `docker stop pisteurr`. Les résultats restent dans `OUTPUT_DIR` après arrêt du conteneur.

## Sécurité et exploitation

- Les sources sont huit bind mounts indépendants en lecture seule. `downloads`, `incomplete`, `nextcloud`, `photos`, `music` et `transcode` ne sont pas inclus par défaut.
- La sortie est un bind mount persistant séparé. Le compte conteneur doit pouvoir créer des fichiers et des liens physiques dans ce dossier. Le système de fichiers de la sortie doit prendre en charge les liens physiques.
- Le conteneur utilise un utilisateur non privilégié, un rootfs en lecture seule, `no-new-privileges`, aucune capability Linux et un tmpfs `/tmp` de 32 Mio.
- Le preview actif utilise huit sources en lecture seule, un bind persistant `/mnt/user/output` et le port loopback via tunnel SSH. Il est lancé avec Docker CLI car le moteur Docker de PluckyPuffin ne dispose pas actuellement de `docker compose`. `scripts/deploy-to-unraid.sh` transfère les versions depuis Mombasa, puis `scripts/deploy-unraid.sh` prend en charge la migration et les mises à jour sur ce NAS.

La configuration Compose est validée par CI. Sur PluckyPuffin, le script CLI utilise les mêmes variables et protections ; aucune installation de Compose n’est nécessaire.

## Passes de conception

PO : rendre les chemins et droits d’exploitation modifiables en un lieu facile à sauvegarder et relire. Architecture : Compose porte les limites du conteneur et `.env` porte les valeurs hôte ; les chemins source sont des bind mounts distincts et RO, la sortie est séparée et persistante. L’interface Web et la maquette ne changent pas : cette modification concerne uniquement le déploiement Docker et les opérations, sans changement de parcours utilisateur.
