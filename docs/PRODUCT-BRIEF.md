# Product brief — Pisteurr

*12 décembre 2026 · Application Web locale · Usage individuel sur PluckyPuffin*

## Problème

Une vidéo de la médiathèque peut contenir des langues audio et des sous-titres inutiles, ou une piste audio que le lecteur cible gère mal. Quand la langue d’une piste est absente, il faut aussi pouvoir l’identifier avant de décider de la garder. La personne qui gère sa médiathèque sur le NAS veut produire une copie adaptée à son usage, conserver la qualité de l’image et protéger l’original.

## Proposition de valeur

Pisteurr permet de **choisir les pistes d’une vidéo du NAS et de créer une copie adaptée à son lecteur**. L’utilisateur peut, par exemple, conserver une piste française E-AC-3 intacte et ajouter une version AC-3 ou AAC compatible, tout en écartant les pistes inutiles. Les flux vidéo sont recopiés sans réencodage. Le traitement des médias et l’analyse audio s’effectuent sur le serveur local.

## Expérience et périmètre

| Étape | Ce que permet Pisteurr |
| --- | --- |
| Trouver la vidéo | Parcourir les huit bibliothèques vidéo configurées sur le NAS, filtrer le dossier affiché et ouvrir un fichier MKV, MP4 ou MOV. |
| Choisir les pistes | Inspecter la vidéo, l’audio et les sous-titres. Pour chaque piste audio, conserver l’original, l’écarter ou ajouter une ou plusieurs variantes AAC, AC-3 ou Opus selon le conteneur et les canaux. Choisir les sous-titres à garder. |
| Identifier une langue inconnue | Écouter à la demande un extrait de 20 secondes au maximum. Demander une suggestion locale à Whisper, puis confirmer la langue ou la laisser inconnue. La suggestion seule ne change aucune sélection. |
| Créer et retrouver la copie | Choisir le format MKV ou MP4. PISTEURR propose le fichier `-ACCRA` dans le même dossier que la source, y compris dans les sous-dossiers. L’interface indique le chemin et le nom avant le lancement, les incompatibilités, puis l’état du traitement. Si une sortie existe, l’utilisateur peut confirmer son remplacement ou annuler et renommer en conservant ses réglages. |

Les préférences de langue sont communes aux pistes audio et aux sous-titres. Seules les langues cochées sont présélectionnées à la prochaine ouverture. Une liste vide laisse toutes ces pistes décochées. Le navigateur conserve les préférences et la langue de l’interface. Les codes équivalents, comme `fr`, `fra` et `fre`, suivent la même règle. Les choix du fichier ouvert restent modifiables. Au premier usage, la liste reprend les préférences audio enregistrées, même vides, ou les préférences de sous-titres en repli. [BLI-013](backlog/archive/done/2026-12/BLI-013.json)

**Garanties produit.** Les sources sont lues en lecture seule. L’écriture dans la médiathèque se limite aux racines de publication explicitement configurées dans Docker. Le serveur publie uniquement la copie terminée dans le dossier du fichier source. Le suffixe `-ACCRA` est ajouté une fois avant l’extension. Seul un fichier de destination distinct de la source peut être remplacé, après confirmation explicite et réussite du traitement. L’annulation et l’échec préservent la sortie existante. Les chapitres sont conservés lorsque le format le permet. Les sous-titres incrustés restent visibles et les éléments auxiliaires écartés sont signalés.

**Dossiers configurés pour publication.** Les huit bibliothèques restent parcourables en lecture. L’exploitant doit désigner séparément les racines où l’application peut créer des copies; seules les sources situées sous ces racines sont publiables. Cette distinction évite d’accorder en écriture toute la médiathèque par défaut.

**Hors périmètre.** Traitement par lot, téléversement depuis le poste, édition générale des métadonnées et comptes multi-utilisateurs.

[Backlog du parcours principal](backlog/BLI-001.md) · [Backlog audio et langues](backlog/BLI-003.md) · [Parcours UX](UX.md) · [Maquette interactive](mockups/index.html)

## État du produit

Les trois BLI historiques couvrent le nettoyage et la navigation, la configuration Docker et les variantes audio avec préférences et détection de langue. Le **dernier déploiement documenté**, au commit `4f08aee`, a passé le contrôle de santé sur PluckyPuffin. La recette a vérifié les montages en lecture seule et l’écriture d’un fichier temporaire dans la sortie. Une vidéo réelle a été inspectée pendant la phase de preview. La recette de déploiement a vérifié le service et les accès, tandis que les traitements complets ont été vérifiés en environnement isolé sur des médias synthétiques.

La recette synthétique couvre la copie à l’identique des flux vidéo, les variantes audio, les collisions et les échecs d’écriture. La CI Docker a vérifié la détection sur un échantillon de parole en anglais. La précision sur des pistes variées reste à établir. Le commit local `c220257` corrige la lecture des extraits. Sa mise en service n’est pas attestée dans la documentation du déploiement.

[Configuration Docker](backlog/BLI-002.md) · [Avancement des BLI](bli-implementation-progress.md) · [Recette et preuves](QA.md) · [README](../README.md)

## Validation produit proposée

| Question | Ce qu’il faut observer |
| --- | --- |
| Le parcours unitaire suffit-il ? | Faire traiter trois fichiers représentatifs et relever le temps entre la sélection et la copie retrouvée, ainsi que les reprises nécessaires. Examiner le traitement par lot si les usages portent surtout sur des séries entières. |
| La copie est-elle utile sur le lecteur cible ? | Vérifier qu’au moins un format de sortie convient aux sources habituelles, que les pistes attendues sont lisibles sur le lecteur et que l’utilisateur retrouve la copie dans le dossier de la source autorisée. |
| L’aide à la détection facilite-t-elle le choix ? | Sur des exemples de parole, de silence, de musique et de dialogues multilingues, relever les suggestions correctes, corrigées ou laissées inconnues après écoute. Garder la confirmation explicite comme condition d’application. |

Les indicateurs proposés sont la part des parcours menés jusqu’à une copie lisible sur le lecteur cible, le temps médian jusqu’à la copie retrouvée et la part des suggestions de langue confirmées correctement. Les seuils de performance et d’adoption restent à fixer après les premiers essais.

**Décision BLI-004.** Permettre au gestionnaire de médiathèque de recréer une copie au même emplacement et sous le même nom. Le remplacement vise le fichier signalé, dans la version présentée à la confirmation. Si le serveur détecte que la destination a changé, la personne doit consentir de nouveau après avoir relancé la demande. La recette vérifie cette limite avec un fichier synthétique modifié pendant le traitement. [Critères BLI-004](backlog/archive/done/2026-12/BLI-004.json)
