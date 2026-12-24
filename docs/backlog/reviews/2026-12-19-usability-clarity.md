# Revue indépendante de Pisteurr — usability, clarté et fonctionnalités

**Date :** 19 décembre 2026  
**Contexte transmis aux rôles :** uniquement la description produit Pisteurr fournie dans la demande.  
**Routage :** Business analyst et UX vers Gemma 4 31B Q4_K_L sur Alexandres-MacBook-Pro.local. Les réponses se trouvent dans `/home/alex/oracular-inference/agentic/results/20261219T125230Z-ba-vlcdvu3m/answer.md` et `/home/alex/oracular-inference/agentic/results/20261219T125230Z-ux-vzv1c1ho/answer.md`. Les deux réponses sont terminées. Le lanceur confirme le modèle et la machine ; aucun fichier `status.txt` de statut `measured` n’a été produit.

## Synthèse critique

- La proposition de valeur est compréhensible, mais la relation entre conteneur de sortie, pistes originales conservées et nouvelles versions audio encodées peut être plus explicite.
- Les choix de pistes devraient refléter les compatibilités du conteneur choisi et expliquer les changements nécessaires avant le lancement.
- Les suggestions Whisper gagneraient à être identifiées comme suggestions, avec leur état d’analyse, et rester modifiables par la personne.
- La description ne dit pas comment suivre un traitement long ni comment comprendre et reprendre après un échec.
- La destination finale (chemin et nom) doit être visible avant de lancer le traitement, avec une protection claire contre une collision avec la source.
- Les états sans pistes ou avec un fichier inutilisable, ainsi que l’accessibilité des contrôles, ne sont pas décrits.

## Points non confirmés à garder comme questions

Les évaluations ont aussi évoqué le traitement par lot, les profils sauvegardés, la capacité matérielle requise pour Whisper et des détails de stockage. La description seule ne permet pas de confirmer leur importance ou le comportement actuel. Ces idées ne sont donc pas transformées en engagement produit dans cette release.

## Stories issues de la revue

Les fiches BLI-015 à BLI-021 dans la release **Usability & clarity** traduisent ces points en besoins et critères vérifiables. Elles restent à cadrer avec les passes produit, architecture, UX et UI avant toute modification du parcours.
