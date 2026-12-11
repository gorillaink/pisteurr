# Configuration Docker

## Cadrage produit

**Décision :** décrire le conteneur dans `compose.yaml` et isoler les valeurs propres à PluckyPuffin dans `.env`. Cela rend le port, l’identité Linux, les bibliothèques visibles et le dossier de sortie modifiables sans éditer la commande Docker ni le code.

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

Sur PluckyPuffin, depuis la copie du dépôt :

```bash
cp .env.example .env
mkdir -p /mnt/user/output
docker compose config
docker compose up -d --build
```

Éditer `.env` avant `docker compose config` pour adapter chemins, port et identité ; créer préalablement chaque chemin source et sortie choisi. Le fichier `.env` est ignoré par Git. Ne pas exposer `WEB_BIND_IP` sur `0.0.0.0` sans configurer une authentification et une exposition réseau appropriées.

Pour arrêter ou consulter : `docker compose down` et `docker compose logs -f pisteurr`. Les résultats restent dans `OUTPUT_DIR` après arrêt du conteneur.

## Sécurité et exploitation

- Les sources sont huit bind mounts indépendants en lecture seule. `downloads`, `incomplete`, `nextcloud`, `photos`, `music` et `transcode` ne sont pas inclus par défaut.
- La sortie est un bind mount persistant séparé. Le compte conteneur doit pouvoir créer des fichiers et des liens physiques dans ce dossier. Le système de fichiers de la sortie doit prendre en charge les liens physiques.
- Le conteneur utilise un utilisateur non privilégié, un rootfs en lecture seule, `no-new-privileges`, aucune capability Linux et un tmpfs `/tmp` de 32 Mio.
- Le preview actif utilise huit sources en lecture seule, un bind persistant `/mnt/user/output` et le port loopback via tunnel SSH. Il est lancé avec Docker CLI car le moteur Docker de PluckyPuffin ne dispose pas actuellement de `docker compose`.

Le moteur Docker de PluckyPuffin ne dispose pas actuellement de `docker compose`. La composition est donc validée localement mais n’est pas le mécanisme de lancement du preview actif. Elle décrit les mêmes montages et protections ; Compose devra être rendu disponible sur la cible pour gérer ensuite le conteneur avec ces fichiers.

## Passes de conception

PO : rendre les chemins et droits d’exploitation modifiables en un lieu facile à sauvegarder et relire. Architecture : Compose porte les limites du conteneur et `.env` porte les valeurs hôte ; les chemins source sont des bind mounts distincts et RO, la sortie est séparée et persistante. L’interface Web et la maquette ne changent pas : cette modification concerne uniquement le déploiement Docker et les opérations, sans changement de parcours utilisateur.
