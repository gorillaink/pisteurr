# UI — BLI-001

Entrée : UX.md, BLI-001 et ARCHITECTURE.md. Direction « studio de médiathèque » : surfaces bleu pétrole et ardoise, texte ivoire, accent jaune anis réservé aux actions et sélections. Aucun visuel externe ni référence à Subler.

## Système visuel

- Fond `#0b171b`, panneaux `#14262c` et `#1a3037`, bordures `#344a50`, texte `#f2f5ec`, secondaire `#b5c5c3`, accent `#d9ed70` avec texte sombre ; danger `#ffc2a8`. Contraste renforcé et états exprimés aussi par texte et icône.
- Typographie système sans sérif ; titres compacts, chiffres et chemins en monospace. Grille 8 px ; panneaux de 12–16 px de rayon, séparations discrètes, ombres modestes.
- Barre supérieure compacte, bibliothèque latérale, zone de pistes dominante et panneau de sortie. Des repères numériques et pictogrammes textuels facilitent le balayage sans imagerie décorative.
- Bouton primaire plein anis ; secondaires bordés ; cases natives accentuées ; sélecteurs natifs. Focus en contour clair décalé, état désactivé accompagné d’une explication. Mouvement réduit respecté.
- Bureau : trois colonnes adaptatives ; tablette : bibliothèque pleine largeur puis pistes et sortie ; mobile : une colonne, contrôles pleine largeur, pas de défilement horizontal. Cibles tactiles au moins 44 px.

## Maquette active

[Ouvrir la maquette autonome](mockups/index.html). Toutes les données et le traitement y sont simulés ; aucun média n’est lu ou créé. Les exemples permettent de tester sélection, changement de format, incompatibilité, collision, progression, succès et échec. La maquette est une référence de structure et de style ; les règles effectives et les choix disponibles viennent du serveur.

## BLI-004 — Dialogue de remplacement

Utiliser un dialogue natif centré, sur une surface pétrole avec fond d’écran assombri. Le titre et le texte précisent le remplacement. Le nom et le dossier restent lisibles sur plusieurs lignes dans la police des chemins. Les actions suivent la lecture, avec « Annuler » bordé et focalisé à l’ouverture, puis « Remplacer le fichier » dans la couleur d’avertissement du thème. Les boutons conservent une cible de 44 px et le contour de focus existant. En mobile, empiler les actions et garder une marge autour du dialogue.

Dans la [maquette active](mockups/index.html), « Simuler une collision » prépare un fichier existant fictif. « Créer la copie » ouvre alors le dialogue. Rejouer l’annulation, la confirmation et l’échec en activant « Simuler une erreur d’écriture » avant de confirmer. Le statut de sortie sert à expliquer l’échec. La maquette étiquette ces états comme simulés.

## Destination ACCRA

Le panneau de sortie affiche deux informations dans cet ordre : le dossier de destination, en chemin relatif lisible et repliable, puis le nom de fichier éditable. Le nom prérempli présente `-ACCRA` avant l’extension. Une courte aide indique que le fichier sera créé à côté de la source. Si la destination ne figure pas dans une racine autorisée, afficher un avertissement textuel et désactiver l’action primaire. Le suffixe et l’extension restent visibles sur mobile; le chemin long peut revenir à la ligne et utiliser une police monospace déjà employée pour les chemins.

## Bibliothèque du serveur

Le titre de bibliothèque nomme la source comme étant sur le serveur. Le fil d’Ariane utilise des boutons compacts mais tactiles d’au moins 44 px ; le chemin peut revenir à la ligne. Les dossiers utilisent la même ligne de liste que les vidéos, avec une icône distincte et l’action visible « Ouvrir le dossier ». Dossiers avant vidéos ; compteur « éléments » pour éviter de confondre dossiers et vidéos. La recherche indique qu’elle porte sur le dossier affiché. Les états chargement, dossier vide et erreur s’intègrent à la région de statut existante. Sur écran étroit, le fil se replie sans créer de largeur minimale ni défilement horizontal.

La maquette affiche à sa racine des dossiers fictifs, dont « Films » et « Dossier vide ». Ouvrir Films puis choisir « Le grand voyage.mkv » permet de voir la sélection, et le fil d’Ariane permet de remonter sans effacer cette sélection. La recherche filtre le seul niveau affiché. La maquette marque les données comme simulées ; le chargement et l’erreur d’un dossier ne sont pas simulés. L’ancienne maquette est conservée dans [les archives](mockups/archive/index-before-server-navigation.html).

Vérification Chrome aux largeurs 1440 et 375 px : navigation au clavier jusqu’au fichier et retour à la racine, focus sur le dossier courant et sur la vidéo sélectionnée, filtrage, état vide, cibles d’au moins 44 px et absence de débordement horizontal. Les simulations de collision et d’erreur d’écriture restent accessibles après sélection.

## BLI-003 — identité PISTEURR, préférences et variantes audio

La marque de l’interface devient **PISTEURR**. L’en-tête ajoute le sélecteur de locale fr/en/de/es et un accès Préférences. Le réglage de langue d’interface est distinct des cases de langues audio préférées. La maquette active reprend le thème studio de médiathèque existant.

À l’installation, aucune case de langue préférée n’est cochée : cela signifie « sans filtre », et toutes les pistes audio de la source sont cochées. Avec une ou plusieurs préférences, seules les langues correspondantes sont cochées au prochain fichier. Le texte d’aide rend cette différence explicite; les réglages du fichier ouvert restent inchangés. La maquette rend ces états rejouables. Les libellés de préférence, y compris « Langue inconnue », gardent une cible de 44 px et l’aide suit la locale de la maquette.

Une carte audio sépare visuellement l’original copié de chaque version encodée. « Conserver l’original » est une case; les encodeurs possibles sont des cases « Ajouter une version AAC / AC-3 / Opus », avec limites indiquées par option plutôt que de bloquer à tort les autres variantes. La ligne garde la langue/titre communs. La maquette affiche E-AC-3 → original conservé + AC-3 et AAC ajoutés.

Pour les langues inconnues, la maquette montre un lecteur d’extrait, bouton de détection et résultat fictif étiqueté « simulation » à confirmer. Le résultat inclut le score du modèle non calibré et l’avertissement de fiabilité sur accents/dialogues multilingues. Les cas de silence/ambiguïté gardent le choix d’origine et sont rejouables. Les textes de maquette changent de langue via un sélecteur, focus visible, contrastes et responsive 375 px sont prévus.

Le lecteur ne s’affiche qu’après activation de « Préparer l’extrait de 20 secondes ». L’état de préparation et les erreurs sont annoncés dans la carte; après chargement, le lecteur natif montre la durée et attend l’action lecture. La maquette simule la préparation et précise qu’aucun son réel n’y est chargé.

## BLI-012 — Passe UI

Réutiliser le panneau existant avec deux groupes verticaux, chacun défini par un `fieldset` et une légende. Utiliser les cases natives avec l’accent existant, un contour de focus visible et des libellés de 44 px de haut. Séparer les groupes par un espace et un filet discret. Conserver la grille de quatre colonnes sur bureau et de deux sur mobile avec retour à la ligne du texte d’aide. Localiser les légendes et l’aide dans les langues d’interface existantes. La [maquette active](mockups/index.html) permet de retrouver une préférence après rechargement et de simuler le fichier suivant après modification des cases du fichier ouvert.

## BLI-013 — Passe UI

Réutiliser le panneau existant avec un seul groupe de cases à cocher et une légende explicite. L’aide suit le groupe dans l’ordre de lecture. Conserver les labels natifs, le focus visible et la grille responsive. Le groupe et l’aide suivent la langue de l’interface.

## Conflits de format — Passe UI

Utiliser le texte d’avertissement cuivre sous l’option concernée et le texte secondaire pour une option indisponible décochée. Les libellés et les cases restent visibles. Associer chaque note à sa case avec `aria-describedby` et conserver le contour de focus. Dans le panneau de sortie, placer le premier conflit et son accès au-dessus du bouton principal. Les messages se replient sous les options en colonne sur mobile.

Dans la [maquette active](mockups/index.html), ouvrir « Exemple TrueHD + PGS.mkv » et changer le format en MP4. Rejouer le retour à MKV, la suppression d’une sélection incompatible au clavier et la création simulée avec AAC seul.
