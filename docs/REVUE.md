# Revue indépendante de BLI-001

**Feu vert pour le lot local vérifié le 11 décembre 2026.** La recette native a été rejouée sur des médias synthétiques générés dans un répertoire temporaire, avec le code multicanal et les permissions de publication actuels. Les six critères d’acceptation sont couverts par cette recette, la lecture du code et les contrôles du parcours dans Chromium.

| Domaine | Conclusion et preuve |
| --- | --- |
| Inspection et choix | Les trois formats d’entrée, les langues indéterminées, les index globaux et les chapitres sont reconnus. Le navigateur coche les pistes audio, laisse les sous-titres décochés et décrit les éléments auxiliaires écartés. |
| Compatibilité | Le navigateur utilise les choix calculés par la sonde. Le serveur les revalide avant de lancer FFmpeg. La recette constate six canaux en sortie Opus sur une entrée 5.1(side) et un refus HTTP 422 pour la conversion AC-3 d’une entrée 7.1. |
| Préservation | Les deux vidéos distinctes gardent les empreintes des paquets et des images décodées. La recette vérifie les chapitres MKV et MP4 ainsi que les empreintes des fichiers sources. |
| Écriture | La publication par lien physique succède au traitement, au changement de permissions et à la synchronisation du fichier. La recette simule une collision entre acceptation et publication, vérifie les octets du fichier concurrent et la réussite d’une relance. Le mode relevé sur la sortie Opus est 0640. |
| API et parcours | Les quatre routes prévues sont présentes. Le POST contrôle le type JSON et l’origine navigateur. Le suivi accepte la durée inconnue et reprend après rafraîchissement grâce à l’identifiant conservé dans l’onglet. Les preuves Chromium couvrent le clavier, un résultat nommé et le blocage VP8/MP4 sur mobile. |
| Distribution | Le Dockerfile embarque les assets et FFmpeg, puis sélectionne un utilisateur non privilégié. La commande documentée publie le port sur la boucle locale et prévoit un tunnel SSH, un montage source en lecture seule et une sortie dédiée en écriture. La recette Docker sur le NAS atteste le montage source en lecture seule et la création de lien sous UID 99 dans le répertoire d’essai. |

La commande de recette native documentée dans QA.md a terminé avec le code 0, options de panne d’écriture et de collision concurrente activées. Les preuves Docker et navigateur examinées se trouvent dans artifacts/plucky-smoke.log, artifacts/plucky-browser.log et artifacts/plucky-docker-prereqs.log. La vérification native indépendante couvre également les corrections multicanal et le mode de publication.

Le visa porte sur le lot testé. Les chemins de médiathèque et de destination définitifs, les droits du compte de lecture sur cette destination et la mise en service relèvent de la configuration de production.
