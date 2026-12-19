"use strict";

var PisteurrI18n = (() => {
  const messages = {
    en: {
      "Piste {index} ({codec}) · {mode} incompatible avec {format}.": "Track {index} ({codec}) · {mode} is incompatible with {format}.",
      "{mode} indisponible en {format}.": "{mode} is unavailable in {format}.",
      "Modes disponibles · {modes}.": "Available modes · {modes}.",
      "Format compatible · {format}.": "Compatible format · {format}.",
      "Décochez ce choix.": "Uncheck this option.",
      "Premier conflit sur la piste {index} ({codec}) · {mode}.": "First conflict on track {index} ({codec}) · {mode}.",
      "Voir le choix": "Go to option",
      "Pistes audio en sortie": "Audio tracks in output",
      "Vous pouvez retirer cette piste.": "You can deselect this track.",
      "Médiathèque du serveur": "Server media library", "Nettoyer les pistes d’une vidéo": "Clean up a video’s tracks",
      "Choisissez les pistes à garder. Votre vidéo est copiée sans encodage.": "Choose which tracks to keep. Your video is copied without re-encoding.",
      "Dossiers vidéo": "Video folders", "Rechercher dans ce dossier": "Search this folder", "Rechercher dans le dossier affiché": "Search the open folder",
      "Chargement de la bibliothèque…": "Loading the media library…", "Réessayer": "Try again", "Source serveur en lecture seule": "Read-only server source",
      "Les fichiers originaux restent à leur place.": "Original files stay in place.", "Fichier sélectionné": "Selected file", "Choisissez une source": "Choose a source",
      "Sélectionnez un fichier dans la bibliothèque pour afficher ses pistes.": "Select a file in the library to view its tracks.", "Revenir à la bibliothèque": "Back to library",
      "Préparer la sortie": "Prepare output", "Format du fichier": "File format", "Nom du fichier": "File name", "Enregistré dans le même dossier que la source.": "Saved in the same folder as the source.",
      "Chapitres": "Chapters", "Éléments écartés": "Items omitted", "Les sous-titres incrustés dans l’image restent visibles.": "Subtitles burned into the image remain visible.",
      "Créer le fichier": "Create file", "Modifier le nom": "Change name", "Langue inconnue": "Unknown language", "Durée inconnue": "Unknown duration",
      "Vidéo": "Video", "Audio": "Audio", "Choisissez les pistes": "Choose tracks", "Sous-titres": "Subtitles",
      "Facultatifs": "Optional", "Copie": "Copy", "Piste vidéo": "Video track", "Copie originale": "Original copy", "Garder la piste": "Keep track",
      "Aucune piste.": "No tracks.", "Aucun": "None", "conservé": "kept", "conservés": "kept", "image de couverture": "cover image",
      "images de couverture": "cover images", "pièce jointe": "attachment", "pièces jointes": "attachments", "piste de données": "data track",
      "pistes de données": "data tracks", "flux auxiliaire": "auxiliary stream", "flux auxiliaires": "auxiliary streams",
      "Aucun résultat dans ce dossier.": "No results in this folder.", "Ce dossier ne contient aucun dossier ni média MKV, MP4 ou MOV.": "This folder contains no folders or MKV, MP4, or MOV media.",
      "Médiathèque": "Media library", "Revenir à la racine de la médiathèque": "Return to the media library root", "Dossier": "Folder", "élément": "item", "éléments": "items",
      "Chargement de la médiathèque du serveur…": "Loading the server media library…", "Inspection en cours…": "Inspecting…", "Impossible d’inspecter": "Could not inspect",
      "Impossible de lire ce dossier.": "Could not read this folder.", "Chargement du dossier": "Loading folder", "Aucune piste vidéo à copier.": "No video track to copy.",
      "Corrigez les incompatibilités indiquées dans les pistes.": "Fix the compatibility issues shown on the tracks.", "Saisissez un nom simple terminé par": "Enter a simple file name ending in",
      "Saisissez un nom de sortie plus court.": "Enter a shorter output file name.", "Un traitement est déjà en cours": "A job is already running",
      "Attendez la fin du traitement avant de réessayer.": "Wait for the current job to finish before trying again.", "Le traitement a échoué": "Processing failed",
      "Impossible de lancer le traitement": "Could not start processing", "Corrigez le problème, puis relancez le traitement.": "Fix the problem, then try again.",
      "Un fichier porte déjà ce nom. Modifiez-le pour réessayer sans perdre vos réglages.": "A file with this name already exists. Change it and retry without losing your settings.",
      "Nom de sortie déjà utilisé": "Output name already in use", "Fichier prêt": "File ready", "Traitement en cours": "Processing",
      "Traitement en attente": "Waiting to process", "Progression indéterminée.": "Progress is unknown.", "Suivi indisponible": "Progress unavailable",
      "Le serveur ne retrouve plus ce traitement.": "The server can no longer find this job.", "Suivi interrompu": "Progress updates interrupted",
      "Nouvelle tentative de connexion en cours.": "Reconnecting…", "Envoi de la demande": "Submitting request", "Reprise du suivi": "Resuming progress updates",
      "Progression du traitement": "Processing progress", "Langue de l’interface": "Interface language", "Préférences": "Preferences",
      "Langues audio à conserver par défaut": "Audio languages to keep by default", "Sans préférence, toutes les pistes audio sont cochées. Avec des langues préférées, seules les correspondantes le seront au prochain fichier.": "Without a preference, all audio tracks are checked. With preferred languages, only matching ones will be checked for the next file.",
      "Les réglages du fichier courant ne changent pas.": "Settings for the current file will not change.", "Ajouter une langue": "Add a language", "Enregistrer": "Save",
      "Conserver l’original (copie)": "Keep original (copy)", "Ajouter une version compatible": "Add a compatible version", "encodage": "encoded version",
      "Écouter un extrait de 20 secondes": "Listen to a 20-second excerpt", "Détecter la langue sur le serveur": "Detect language on the server",
      "Cette suggestion peut être erronée, notamment sur la musique ou le silence.": "This suggestion may be wrong, especially for music or silence.",
      "Les accents ou les dialogues mêlant plusieurs langues peuvent réduire la fiabilité.": "Accents or dialogue mixing several languages can reduce reliability.",
      "Score du modèle (non calibré)": "Model score (not calibrated)",
      "Confirmer la langue": "Confirm language", "Laisser inconnue": "Leave unknown", "Langue détectée à confirmer": "Detected language — confirmation needed",
      "Analyse locale en cours…": "Local analysis in progress…", "Aucune parole suffisamment claire pour proposer une langue. Écoutez l’extrait et choisissez vous-même.": "No clear speech was found to suggest a language. Listen to the excerpt and choose yourself.",
      "Résultat simulé. Aucun média n’a été lu ni créé.": "Simulated result. No media was read or created.", "Maquette · données simulées": "Mockup · simulated data",
      "Médiathèque locale": "Local media library", "Ouvrir le dossier": "Open folder", "Piste": "Track", "Langue": "Language", "Format": "Format",
      "Copie sans encodage": "Copied without re-encoding", "Toujours conservée": "Always preserved", "Aucune piste compatible": "No compatible tracks",
      "La source ne sera jamais modifiée.": "The source will never be modified.", "Créer la copie": "Create copy", "Sortie audio prévue": "Audio outputs planned",
      "sorties audio prévues": "audio outputs planned", "source en lecture seule": "read-only source"
    },
    de: {
      "Piste {index} ({codec}) · {mode} incompatible avec {format}.": "Spur {index} ({codec}) · {mode} ist mit {format} inkompatibel.",
      "{mode} indisponible en {format}.": "{mode} ist in {format} nicht verfügbar.",
      "Modes disponibles · {modes}.": "Verfügbare Modi · {modes}.",
      "Format compatible · {format}.": "Kompatibles Format · {format}.",
      "Décochez ce choix.": "Deaktiviere diese Auswahl.",
      "Premier conflit sur la piste {index} ({codec}) · {mode}.": "Erster Konflikt bei Spur {index} ({codec}) · {mode}.",
      "Voir le choix": "Zur Auswahl",
      "Pistes audio en sortie": "Audiospuren in der Ausgabe",
      "Vous pouvez retirer cette piste.": "Du kannst diese Spur abwählen.",
      "Médiathèque du serveur": "Server-Medienbibliothek", "Nettoyer les pistes d’une vidéo": "Videospuren bereinigen",
      "Choisissez les pistes à garder. Votre vidéo est copiée sans encodage.": "Wähle die zu behaltenden Spuren. Das Video wird ohne Neukodierung kopiert.",
      "Dossiers vidéo": "Videoordner", "Rechercher dans ce dossier": "Diesen Ordner durchsuchen", "Rechercher dans le dossier affiché": "Angezeigten Ordner durchsuchen",
      "Chargement de la bibliothèque…": "Medienbibliothek wird geladen…", "Réessayer": "Erneut versuchen", "Source serveur en lecture seule": "Serverquelle schreibgeschützt",
      "Les fichiers originaux restent à leur place.": "Originaldateien bleiben unverändert am Speicherort.", "Fichier sélectionné": "Ausgewählte Datei", "Choisissez une source": "Quelle auswählen",
      "Sélectionnez un fichier dans la bibliothèque pour afficher ses pistes.": "Wähle eine Datei aus der Bibliothek, um ihre Spuren anzuzeigen.", "Revenir à la bibliothèque": "Zurück zur Bibliothek",
      "Préparer la sortie": "Ausgabe vorbereiten", "Format du fichier": "Dateiformat", "Nom du fichier": "Dateiname", "Enregistré dans le même dossier que la source.": "Wird im selben Ordner wie die Quelle gespeichert.",
      "Chapitres": "Kapitel", "Éléments écartés": "Ausgelassene Elemente", "Les sous-titres incrustés dans l’image restent visibles.": "Fest ins Bild eingebrannte Untertitel bleiben sichtbar.",
      "Créer le fichier": "Datei erstellen", "Modifier le nom": "Namen ändern", "Langue inconnue": "Unbekannte Sprache", "Durée inconnue": "Unbekannte Dauer",
      "Vidéo": "Video", "Toujours conservée": "Immer beibehalten", "Audio": "Audio", "Choisissez les pistes": "Spuren auswählen", "Sous-titres": "Untertitel",
      "Facultatifs": "Optional", "Copie": "Kopie", "Piste vidéo": "Videospur", "Copie originale": "Originalkopie", "Garder la piste": "Spur behalten",
      "Aucune piste.": "Keine Spuren.", "Aucun": "Keine", "conservé": "beibehalten", "conservés": "beibehalten", "image de couverture": "Coverbild",
      "images de couverture": "Coverbilder", "pièce jointe": "Anhang", "pièces jointes": "Anhänge", "piste de données": "Datenspur", "pistes de données": "Datenspuren",
      "flux auxiliaire": "Zusatzstream", "flux auxiliaires": "Zusatzstreams", "Aucun résultat dans ce dossier.": "Keine Ergebnisse in diesem Ordner.",
      "Ce dossier ne contient aucun dossier ni média MKV, MP4 ou MOV.": "Dieser Ordner enthält keine Ordner oder MKV-, MP4- oder MOV-Medien.", "Médiathèque": "Medienbibliothek",
      "Revenir à la racine de la médiathèque": "Zurück zur Medienbibliothek", "Dossier": "Ordner", "élément": "Element", "éléments": "Elemente",
      "Chargement de la médiathèque du serveur…": "Server-Medienbibliothek wird geladen…", "Inspection en cours…": "Wird geprüft…", "Impossible d’inspecter": "Prüfung nicht möglich",
      "Impossible de lire ce dossier.": "Dieser Ordner kann nicht gelesen werden.", "Aucune piste vidéo à copier.": "Keine Videospur zum Kopieren.",
      "Corrigez les incompatibilités indiquées dans les pistes.": "Behebe die angezeigten Inkompatibilitäten.", "Saisissez un nom de sortie plus court.": "Gib einen kürzeren Ausgabenamen ein.",
      "Un traitement est déjà en cours": "Ein Vorgang läuft bereits", "Attendez la fin du traitement avant de réessayer.": "Warte, bis der aktuelle Vorgang abgeschlossen ist.",
      "Le traitement a échoué": "Verarbeitung fehlgeschlagen", "Impossible de lancer le traitement": "Verarbeitung konnte nicht gestartet werden", "Corrigez le problème, puis relancez le traitement.": "Behebe das Problem und versuche es erneut.",
      "Un fichier porte déjà ce nom. Modifiez-le pour réessayer sans perdre vos réglages.": "Eine Datei mit diesem Namen ist bereits vorhanden. Ändere den Namen, ohne deine Einstellungen zu verlieren.",
      "Nom de sortie déjà utilisé": "Ausgabename bereits vergeben", "Fichier prêt": "Datei fertig", "Traitement en cours": "Verarbeitung läuft", "Traitement en attente": "Wartet auf Verarbeitung",
      "Progression indéterminée.": "Fortschritt unbekannt.", "Suivi indisponible": "Fortschritt nicht verfügbar", "Le serveur ne retrouve plus ce traitement.": "Der Server findet diesen Vorgang nicht mehr.",
      "Suivi interrompu": "Fortschrittsanzeige unterbrochen", "Nouvelle tentative de connexion en cours.": "Verbindung wird erneut hergestellt…", "Envoi de la demande": "Anfrage wird gesendet", "Reprise du suivi": "Fortschrittsanzeige wird fortgesetzt",
      "Progression du traitement": "Verarbeitungsfortschritt", "Langue de l’interface": "Oberflächensprache", "Préférences": "Einstellungen", "Langues audio à conserver par défaut": "Standardmäßig beizubehaltende Audiosprachen",
      "Sans préférence, toutes les pistes audio sont cochées. Avec des langues préférées, seules les correspondantes le seront au prochain fichier.": "Ohne Präferenz werden alle Audiospuren markiert. Mit bevorzugten Sprachen werden nur die passenden Sprachen bei der nächsten Datei markiert.", "Les réglages du fichier courant ne changent pas.": "Die Einstellungen der aktuellen Datei bleiben unverändert.",
      "Ajouter une langue": "Sprache hinzufügen", "Enregistrer": "Speichern", "Conserver l’original (copie)": "Original beibehalten (Kopie)", "Ajouter une version compatible": "Kompatible Version hinzufügen", "encodage": "kodierte Version",
      "Écouter un extrait de 20 secondes": "20-Sekunden-Ausschnitt anhören", "Détecter la langue sur le serveur": "Sprache auf dem Server erkennen", "Cette suggestion peut être erronée, notamment sur la musique ou le silence.": "Dieser Vorschlag kann falsch sein, besonders bei Musik oder Stille.", "Les accents ou les dialogues mêlant plusieurs langues peuvent réduire la fiabilité.": "Akzente oder Dialoge mit mehreren Sprachen können die Zuverlässigkeit verringern.", "Score du modèle (non calibré)": "Modellwert (nicht kalibriert)",
      "Confirmer la langue": "Sprache bestätigen", "Laisser inconnue": "Unbekannt lassen", "Langue détectée à confirmer": "Erkannte Sprache — Bestätigung erforderlich", "Analyse locale en cours…": "Lokale Analyse läuft…",
      "Aucune parole suffisamment claire pour proposer une langue. Écoutez l’extrait et choisissez vous-même.": "Keine ausreichend klare Sprache erkannt. Höre den Ausschnitt an und wähle selbst.", "Résultat simulé. Aucun média n’a été lu ni créé.": "Simulation. Es wurden keine Medien gelesen oder erstellt.", "Maquette · données simulées": "Mockup · simulierte Daten",
      "Médiathèque locale": "Lokale Medienbibliothek", "Ouvrir le dossier": "Ordner öffnen", "Piste": "Spur", "Langue": "Sprache", "Format": "Format", "Copie sans encodage": "Ohne Neukodierung kopiert", "Aucune piste compatible": "Keine kompatiblen Spuren", "La source ne sera jamais modifiée.": "Die Quelle wird niemals geändert.", "Créer la copie": "Kopie erstellen"
    },
    es: {
      "Piste {index} ({codec}) · {mode} incompatible avec {format}.": "Pista {index} ({codec}) · {mode} es incompatible con {format}.",
      "{mode} indisponible en {format}.": "{mode} no está disponible en {format}.",
      "Modes disponibles · {modes}.": "Modos disponibles · {modes}.",
      "Format compatible · {format}.": "Formato compatible · {format}.",
      "Décochez ce choix.": "Desmarca esta opción.",
      "Premier conflit sur la piste {index} ({codec}) · {mode}.": "Primer conflicto en la pista {index} ({codec}) · {mode}.",
      "Voir le choix": "Ir a la opción",
      "Pistes audio en sortie": "Pistas de audio en el resultado",
      "Vous pouvez retirer cette piste.": "Puedes desmarcar esta pista.",
      "Médiathèque du serveur": "Biblioteca multimedia del servidor", "Nettoyer les pistes d’une vidéo": "Limpiar las pistas de un vídeo",
      "Choisissez les pistes à garder. Votre vidéo est copiée sans encodage.": "Elige las pistas que quieres conservar. El vídeo se copia sin recodificar.", "Dossiers vidéo": "Carpetas de vídeo",
      "Rechercher dans ce dossier": "Buscar en esta carpeta", "Rechercher dans le dossier affiché": "Buscar en la carpeta abierta", "Chargement de la bibliothèque…": "Cargando la biblioteca…", "Réessayer": "Reintentar",
      "Source serveur en lecture seule": "Origen del servidor de solo lectura", "Les fichiers originaux restent à leur place.": "Los archivos originales permanecen en su sitio.", "Fichier sélectionné": "Archivo seleccionado",
      "Choisissez une source": "Elige un archivo de origen", "Sélectionnez un fichier dans la bibliothèque pour afficher ses pistes.": "Selecciona un archivo de la biblioteca para ver sus pistas.", "Revenir à la bibliothèque": "Volver a la biblioteca",
      "Préparer la sortie": "Preparar el resultado", "Format du fichier": "Formato del archivo", "Nom du fichier": "Nombre del archivo", "Enregistré dans le même dossier que la source.": "Se guarda en la misma carpeta que el origen.", "Chapitres": "Capítulos",
      "Éléments écartés": "Elementos excluidos", "Les sous-titres incrustés dans l’image restent visibles.": "Los subtítulos incrustados en la imagen seguirán visibles.", "Créer le fichier": "Crear archivo", "Modifier le nom": "Cambiar nombre", "Langue inconnue": "Idioma desconocido", "Durée inconnue": "Duración desconocida",
      "Vidéo": "Vídeo", "Toujours conservée": "Siempre se conserva", "Audio": "Audio", "Choisissez les pistes": "Elige las pistas", "Sous-titres": "Subtítulos", "Facultatifs": "Opcionales", "Copie": "Copia", "Piste vidéo": "Pista de vídeo", "Copie originale": "Copia original", "Garder la piste": "Conservar la pista",
      "Aucune piste.": "No hay pistas.", "Aucun": "Ninguno", "conservé": "conservado", "conservés": "conservados", "image de couverture": "imagen de portada", "images de couverture": "imágenes de portada", "pièce jointe": "archivo adjunto", "pièces jointes": "archivos adjuntos", "piste de données": "pista de datos", "pistes de données": "pistas de datos", "flux auxiliaire": "flujo auxiliar", "flux auxiliaires": "flujos auxiliares",
      "Aucun résultat dans ce dossier.": "No hay resultados en esta carpeta.", "Ce dossier ne contient aucun dossier ni média MKV, MP4 ou MOV.": "Esta carpeta no contiene otras carpetas ni archivos MKV, MP4 o MOV.", "Médiathèque": "Biblioteca multimedia", "Revenir à la racine de la médiathèque": "Volver a la raíz de la biblioteca", "Dossier": "Carpeta", "élément": "elemento", "éléments": "elementos",
      "Chargement de la médiathèque du serveur…": "Cargando la biblioteca del servidor…", "Inspection en cours…": "Inspeccionando…", "Impossible d’inspecter": "No se pudo inspeccionar", "Impossible de lire ce dossier.": "No se pudo leer esta carpeta.", "Aucune piste vidéo à copier.": "No hay ninguna pista de vídeo que copiar.",
      "Corrigez les incompatibilités indiquées dans les pistes.": "Corrige las incompatibilidades indicadas en las pistas.", "Saisissez un nom de sortie plus court.": "Escribe un nombre de salida más corto.", "Un traitement est déjà en cours": "Ya hay un proceso en curso", "Attendez la fin du traitement avant de réessayer.": "Espera a que termine el proceso actual.", "Le traitement a échoué": "El proceso ha fallado", "Impossible de lancer le traitement": "No se pudo iniciar el proceso", "Corrigez le problème, puis relancez le traitement.": "Corrige el problema y vuelve a intentarlo.",
      "Un fichier porte déjà ce nom. Modifiez-le pour réessayer sans perdre vos réglages.": "Ya existe un archivo con ese nombre. Cámbialo para volver a intentarlo sin perder la configuración.", "Nom de sortie déjà utilisé": "El nombre de salida ya existe", "Fichier prêt": "Archivo listo", "Traitement en cours": "Procesando", "Traitement en attente": "En espera de procesamiento", "Progression indéterminée.": "Progreso desconocido.", "Suivi indisponible": "Seguimiento no disponible", "Le serveur ne retrouve plus ce traitement.": "El servidor ya no encuentra este proceso.", "Suivi interrompu": "Seguimiento interrumpido", "Nouvelle tentative de connexion en cours.": "Reconectando…", "Envoi de la demande": "Enviando solicitud", "Reprise du suivi": "Reanudando el seguimiento", "Progression du traitement": "Progreso del proceso",
      "Langue de l’interface": "Idioma de la interfaz", "Préférences": "Preferencias", "Langues audio à conserver par défaut": "Idiomas de audio que se conservarán por defecto", "Sans préférence, toutes les pistes audio sont cochées. Avec des langues préférées, seules les correspondantes le seront au prochain fichier.": "Sin preferencia, se marcan todas las pistas de audio. Con idiomas preferidos, solo los coincidentes se marcarán en el próximo archivo.", "Les réglages du fichier courant ne changent pas.": "La configuración del archivo actual no cambiará.", "Ajouter une langue": "Añadir idioma", "Enregistrer": "Guardar", "Conserver l’original (copie)": "Conservar original (copia)", "Ajouter une version compatible": "Añadir una versión compatible", "encodage": "versión codificada", "Écouter un extrait de 20 secondes": "Escuchar un fragmento de 20 segundos", "Détecter la langue sur le serveur": "Detectar el idioma en el servidor", "Cette suggestion peut être erronée, notamment sur la musique ou le silence.": "La sugerencia puede ser errónea, especialmente con música o silencio.", "Les accents ou les dialogues mêlant plusieurs langues peuvent réduire la fiabilité.": "Los acentos o diálogos que mezclan varios idiomas pueden reducir la fiabilidad.", "Score du modèle (non calibré)": "Puntuación del modelo (sin calibrar)", "Confirmer la langue": "Confirmar idioma", "Laisser inconnue": "Dejar como desconocido", "Langue détectée à confirmer": "Idioma detectado: requiere confirmación", "Analyse locale en cours…": "Análisis local en curso…", "Aucune parole suffisamment claire pour proposer une langue. Écoutez l’extrait et choisissez vous-même.": "No se detectó habla suficientemente clara. Escucha el fragmento y elige manualmente.", "Résultat simulé. Aucun média n’a été lu ni créé.": "Resultado simulado. No se leyó ni creó ningún archivo multimedia.", "Maquette · données simulées": "Maqueta · datos simulados", "Médiathèque locale": "Biblioteca multimedia local", "Ouvrir le dossier": "Abrir carpeta", "Piste": "Pista", "Langue": "Idioma", "Format": "Formato", "Copie sans encodage": "Copia sin recodificar", "Aucune piste compatible": "No hay pistas compatibles", "La source ne sera jamais modifiée.": "El archivo de origen nunca se modificará.", "Créer la copie": "Crear copia"
    }
  };
  Object.assign(messages.en, {
    "Fermer": "Close", "Ajouter une version": "Add version",
    "La langue de cette piste n’est pas déclarée. Écoutez un extrait et demandez une suggestion locale. Elle ne modifie pas votre choix avant confirmation.": "This track has no language tag. Listen to an excerpt or request a local suggestion. Your choice will not change before you confirm.",
    "Langue confirmée. La sélection suit vos préférences audio.": "Language confirmed. Track selection now follows your audio preferences.", "La piste reste sélectionnée comme langue inconnue.": "The track remains selected as unknown."
  });
  Object.assign(messages.de, {
    "Fermer": "Schließen", "Ajouter une version": "Version hinzufügen",
    "La langue de cette piste n’est pas déclarée. Écoutez un extrait et demandez une suggestion locale. Elle ne modifie pas votre choix avant confirmation.": "Für diese Spur ist keine Sprache angegeben. Höre einen Ausschnitt an oder fordere einen lokalen Vorschlag an. Deine Auswahl wird erst nach Bestätigung geändert.",
    "Langue confirmée. La sélection suit vos préférences audio.": "Sprache bestätigt. Die Auswahl folgt nun deinen Audioeinstellungen.", "La piste reste sélectionnée comme langue inconnue.": "Die Spur bleibt als unbekannt ausgewählt."
  });
  Object.assign(messages.es, {
    "Fermer": "Cerrar", "Ajouter une version": "Añadir versión",
    "La langue de cette piste n’est pas déclarée. Écoutez un extrait et demandez une suggestion locale. Elle ne modifie pas votre choix avant confirmation.": "Esta pista no tiene etiqueta de idioma. Escucha un fragmento o solicita una sugerencia local. La selección no cambiará sin confirmación.",
    "Langue confirmée. La sélection suit vos préférences audio.": "Idioma confirmado. La selección de la pista ahora sigue tus preferencias de audio.", "La piste reste sélectionnée comme langue inconnue.": "La pista permanece seleccionada como idioma desconocido."
  });
  for (const [locale, additions] of Object.entries({
    en: {
      "Remplacer le fichier existant ?": "Replace the existing file?", "Annuler": "Cancel", "Remplacer le fichier": "Replace file",
      "Ce fichier existe déjà. La nouvelle copie le remplacera une fois prête.": "This file already exists. The new copy will replace it once ready.",
      "Ce nom désigne la vidéo source. Choisissez un autre nom.": "This name refers to the source video. Choose a different name.",
      "Cette destination est protégée. Choisissez un autre nom.": "This destination is protected. Choose a different name.",
      "Le fichier de destination a changé. Relancez la demande.": "The destination file changed. Submit the request again.",
      "Modifiez le nom ou relancez pour vérifier la destination.": "Change the name or submit again to check the destination.",
      "Destination, à côté de la source :": "Destination, beside the source:", "Dossier de la source": "Source folder",
      "Cette bibliothèque n’est pas configurée pour recevoir des copies.": "This library is not configured to receive copies.",
      "Cette source se trouve hors des dossiers configurés pour publication.": "This source is outside the configured publishing folders.",
      "Le dossier de destination n’est pas accessible en écriture.": "The destination folder is not writable.",
      "La détection locale de langue n’est pas installée.": "Local language detection is not installed.",
      "Impossible de préparer cet extrait audio.": "Could not prepare this audio excerpt.", "Cet extrait audio ne peut pas être lu.": "This audio excerpt cannot be played.",
      "L’extrait audio dépasse la limite autorisée.": "The audio excerpt exceeds the allowed size.", "L’extrait n’a pas pu être analysé.": "The excerpt could not be analyzed.",
      "L’analyse locale de l’extrait a échoué.": "Local analysis of the excerpt failed.", "Cette piste audio n’est plus disponible.": "This audio track is no longer available.",
      "Le traitement a échoué.": "Processing failed.", "Impossible d’écrire dans le dossier de sortie.": "Could not write to the output folder.",
      "Une erreur inattendue a interrompu le traitement.": "An unexpected error interrupted processing."
    },
    de: {
      "Remplacer le fichier existant ?": "Vorhandene Datei ersetzen?", "Annuler": "Abbrechen", "Remplacer le fichier": "Datei ersetzen",
      "Ce fichier existe déjà. La nouvelle copie le remplacera une fois prête.": "Diese Datei ist bereits vorhanden. Sobald die neue Kopie fertig ist, ersetzt sie die vorhandene Datei.",
      "Ce nom désigne la vidéo source. Choisissez un autre nom.": "Dieser Name bezeichnet das Quellvideo. Wähle einen anderen Namen.",
      "Cette destination est protégée. Choisissez un autre nom.": "Dieses Ziel ist geschützt. Wähle einen anderen Namen.",
      "Le fichier de destination a changé. Relancez la demande.": "Die Zieldatei hat sich geändert. Sende die Anfrage erneut.",
      "Modifiez le nom ou relancez pour vérifier la destination.": "Ändere den Namen oder sende die Anfrage erneut, um das Ziel zu prüfen.",
      "Destination, à côté de la source :": "Ziel, neben der Quelldatei:", "Dossier de la source": "Quellordner",
      "Cette bibliothèque n’est pas configurée pour recevoir des copies.": "Diese Bibliothek ist nicht für Kopien konfiguriert.",
      "Cette source se trouve hors des dossiers configurés pour publication.": "Diese Quelle liegt außerhalb der konfigurierten Veröffentlichungsordner.",
      "Le dossier de destination n’est pas accessible en écriture.": "Der Zielordner ist nicht beschreibbar.",
      "La détection locale de langue n’est pas installée.": "Die lokale Spracherkennung ist nicht installiert.",
      "Impossible de préparer cet extrait audio.": "Der Audioausschnitt konnte nicht vorbereitet werden.", "Cet extrait audio ne peut pas être lu.": "Dieser Audioausschnitt kann nicht abgespielt werden.",
      "L’extrait audio dépasse la limite autorisée.": "Der Audioausschnitt überschreitet die zulässige Größe.", "L’extrait n’a pas pu être analysé.": "Der Ausschnitt konnte nicht analysiert werden.",
      "L’analyse locale de l’extrait a échoué.": "Die lokale Analyse des Ausschnitts ist fehlgeschlagen.", "Cette piste audio n’est plus disponible.": "Diese Audiospur ist nicht mehr verfügbar.",
      "Le traitement a échoué.": "Die Verarbeitung ist fehlgeschlagen.", "Impossible d’écrire dans le dossier de sortie.": "Der Ausgabeordner ist nicht beschreibbar."
    },
    es: {
      "Remplacer le fichier existant ?": "¿Reemplazar el archivo existente?", "Annuler": "Cancelar", "Remplacer le fichier": "Reemplazar archivo",
      "Ce fichier existe déjà. La nouvelle copie le remplacera une fois prête.": "Este archivo ya existe. La nueva copia lo reemplazará cuando esté lista.",
      "Ce nom désigne la vidéo source. Choisissez un autre nom.": "Este nombre corresponde al vídeo de origen. Elige otro nombre.",
      "Cette destination est protégée. Choisissez un autre nom.": "Este destino está protegido. Elige otro nombre.",
      "Le fichier de destination a changé. Relancez la demande.": "El archivo de destino ha cambiado. Vuelve a enviar la solicitud.",
      "Modifiez le nom ou relancez pour vérifier la destination.": "Cambia el nombre o vuelve a enviar la solicitud para comprobar el destino.",
      "Destination, à côté de la source :": "Destino, junto al archivo de origen:", "Dossier de la source": "Carpeta de origen",
      "Cette bibliothèque n’est pas configurée pour recevoir des copies.": "Esta biblioteca no está configurada para recibir copias.",
      "Cette source se trouve hors des dossiers configurés pour publication.": "El origen está fuera de las carpetas configuradas para publicar.",
      "Le dossier de destination n’est pas accessible en écriture.": "No se puede escribir en la carpeta de destino.",
      "La détection locale de langue n’est pas installée.": "La detección local de idioma no está instalada.",
      "Impossible de préparer cet extrait audio.": "No se pudo preparar este fragmento de audio.", "Cet extrait audio ne peut pas être lu.": "No se puede reproducir este fragmento de audio.",
      "L’extrait audio dépasse la limite autorisée.": "El fragmento de audio supera el tamaño permitido.", "L’extrait n’a pas pu être analysé.": "No se pudo analizar el fragmento.",
      "L’analyse locale de l’extrait a échoué.": "El análisis local del fragmento ha fallado.", "Cette piste audio n’est plus disponible.": "Esta pista de audio ya no está disponible.",
      "Le traitement a échoué.": "El procesamiento ha fallado.", "Impossible d’écrire dans le dossier de sortie.": "No se puede escribir en la carpeta de salida."
    }
  })) Object.assign(messages[locale], additions);
  const subtitleLegend = "Langues de sous-titres à conserver par défaut";
  const subtitleHelp = "Sans préférence, aucun sous-titre n’est coché. Vos préférences s’appliquent au prochain fichier.";
  Object.assign(messages.en, {
    [subtitleLegend]: "Subtitle languages to keep by default",
    [subtitleHelp]: "Without a preference, no subtitles are checked. Your preferences apply to the next file.",
  });
  Object.assign(messages.de, {
    [subtitleLegend]: "Standardmäßig beizubehaltende Untertitelsprachen",
    [subtitleHelp]: "Ohne Präferenz sind keine Untertitel ausgewählt. Deine Präferenzen gelten für die nächste Datei.",
  });
  Object.assign(messages.es, {
    [subtitleLegend]: "Idiomas de subtítulos que se conservarán por defecto",
    [subtitleHelp]: "Sin preferencias, no se marca ningún subtítulo. Tus preferencias se aplican al próximo archivo.",
  });
  const aliases = { fr: "fra", fra: "fra", fre: "fra", en: "eng", eng: "eng", de: "deu", deu: "deu", ger: "deu", es: "spa", spa: "spa", nl: "nld", nld: "nld", dut: "nld", it: "ita", ita: "ita", pt: "por", por: "por", ja: "jpn", jpn: "jpn", zh: "zho", zho: "zho", chi: "zho", ar: "ara", ara: "ara", ru: "rus", rus: "rus", und: "und" };
  const originalText = new WeakMap();
  const originalAttrs = new WeakMap();
  const keys = { locale: "pisteurr.ui-locale.v1", audio: "pisteurr.audio-languages.v1", subtitles: "pisteurr.subtitle-languages.v1" };
  const legacyKeys = { locale: "pisteurr.ui-locale", audio: "pisteurr.audio-languages" };
  const get = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
  const put = (key, value) => { try { localStorage.setItem(key, value); } catch { /* Current-page preferences still work. */ } };
  const migrate = (key, legacy) => { const value = get(key); if (value === null) { const old = get(legacy); if (old !== null) put(key, old); } };
  migrate(keys.locale, legacyKeys.locale);
  migrate(keys.audio, legacyKeys.audio);
  let locale = get(keys.locale) || "fr";
  if (!["fr", "en", "de", "es"].includes(locale)) locale = "fr";

  function t(value) {
    const direct = messages[locale]?.[value];
    if (direct) return direct;
    let match = value.match(/^Ouvrir le dossier (.+)$/);
    if (match) return ({ en: "Open folder ", de: "Ordner öffnen: ", es: "Abrir carpeta: " }[locale] || "Ouvrir le dossier ") + match[1];
    match = value.match(/^Chargement du dossier « (.*) »…$/);
    if (match) return ({ en: `Loading folder “${match[1]}”…`, de: `Ordner „${match[1]}“ wird geladen…`, es: `Cargando la carpeta «${match[1]}»…` }[locale] || value);
    match = value.match(/^Impossible d’inspecter « (.*) »\. (.*)$/);
    if (match) return ({ en: `Could not inspect “${match[1]}”. ${match[2]}`, de: `„${match[1]}“ konnte nicht geprüft werden. ${match[2]}`, es: `No se pudo inspeccionar «${match[1]}». ${match[2]}` }[locale] || value);
    match = value.match(/^Impossible de lire ce dossier\. (.*)$/);
    if (match) return ({ en: `Could not read this folder. ${match[1]}`, de: `Dieser Ordner kann nicht gelesen werden. ${match[1]}`, es: `No se pudo leer esta carpeta. ${match[1]}` }[locale] || value);
    match = value.match(/^Suggestion : (.+) — « (.*) »\. Confirmez avant d’appliquer\.$/);
    if (match) return ({ en: `Suggestion: ${match[1]} — “${match[2]}”. Confirm before applying.`, de: `Vorschlag: ${match[1]} — „${match[2]}“. Vor dem Anwenden bestätigen.`, es: `Sugerencia: ${match[1]} — «${match[2]}». Confirma antes de aplicarla.` }[locale] || value);
    match = value.match(/^([0-9.,]+) élément(s?)$/);
    if (match) return ({ en: `${match[1]} ${match[2] ? "items" : "item"}`, de: `${match[1]} ${match[2] ? "Elemente" : "Element"}`, es: `${match[1]} ${match[2] ? "elementos" : "elemento"}` }[locale] || value);
    return value;
  }
  function setText(node, value) {
    originalText.set(node, value);
    node.textContent = t(value);
  }
  function translate(root = document) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (!originalText.has(node)) originalText.set(node, node.nodeValue);
      node.nodeValue = t(originalText.get(node));
    }
    const attrs = ["aria-label", "aria-labelledby", "placeholder", "title"];
    for (const el of root.querySelectorAll?.("*") || []) {
      for (const attr of attrs) {
        if (!el.hasAttribute(attr)) continue;
        let saved = originalAttrs.get(el);
        if (!saved) originalAttrs.set(el, saved = {});
        if (!(attr in saved)) saved[attr] = el.getAttribute(attr);
        el.setAttribute(attr, t(saved[attr]));
      }
    }
    document.documentElement.lang = locale;
    const localeControl = /** @type {HTMLSelectElement | null} */ (document.getElementById("ui-locale"));
    if (localeControl) localeControl.value = locale;
  }
  const canonicalLanguage = (value) => {
    const normalized = String(value || "").trim().toLowerCase();
    return aliases[normalized] || normalized;
  };

  function readLanguages(key) {
    try {
      const values = JSON.parse(get(key) || "[]");
      return Array.isArray(values) ? values.map(canonicalLanguage).filter(Boolean) : [];
    } catch { return []; }
  }
  function saveLanguages(key, values) {
    put(key, JSON.stringify([...new Set(values.map(canonicalLanguage).filter(Boolean))]));
  }
  const audioLanguages = () => readLanguages(keys.audio);
  const saveAudioLanguages = (values) => saveLanguages(keys.audio, values);
  const subtitleLanguages = () => readLanguages(keys.subtitles);
  const saveSubtitleLanguages = (values) => saveLanguages(keys.subtitles, values);

  function matchSubtitleLanguage(code, preferred = subtitleLanguages()) {
    const language = canonicalLanguage(code);
    const unknown = !language || /^(und|unk|unknown|zxx|mis)$/.test(language);
    return preferred.includes(unknown ? "und" : language);
  }

  function matchLanguage(code, preferred = audioLanguages()) {
    const normalized = canonicalLanguage(code);
    if (!preferred.length) return true;
    return preferred.includes(normalized || "und");
  }
  function displayLanguages() {
    return new Intl.DisplayNames([locale], { type: "language", fallback: "none" });
  }
  function bindLanguageGroup(id, read, save) {
    document.getElementById(id)?.addEventListener("change", () => {
      /** @type {NodeListOf<HTMLInputElement>} */
      const checked = document.querySelectorAll(`#${id} input:checked`);
      save([...checked].map((input) => input.value));
    });
    const saved = read();
    /** @type {NodeListOf<HTMLInputElement>} */
    const inputs = document.querySelectorAll(`#${id} input`);
    for (const input of inputs) {
      input.checked = saved.includes(canonicalLanguage(input.value));
    }
  }
  function init() {
    translate();
    document.getElementById("ui-locale")?.addEventListener("change", (event) => {
      locale = /** @type {HTMLSelectElement} */ (event.target).value;
      put(keys.locale, locale);
      translate();
      document.dispatchEvent(new CustomEvent("pisteurr:locale", { detail: { locale } }));
    });
    bindLanguageGroup("preferred-languages", audioLanguages, saveAudioLanguages);
    bindLanguageGroup("preferred-subtitle-languages", subtitleLanguages, saveSubtitleLanguages);
  }
  const previewMessages = {
    en: { "Préparer l’extrait de 20 secondes": "Prepare 20-second excerpt", "Préparation de l’extrait…": "Preparing excerpt…", "Extrait prêt. Appuyez sur lecture pour l’écouter.": "Excerpt ready. Press play to listen.", "Le serveur n’a pas renvoyé un extrait audio lisible.": "The server did not return a playable audio excerpt.", "L’extrait audio est vide ou trop volumineux.": "The audio excerpt is empty or too large." },
    de: { "Préparer l’extrait de 20 secondes": "20-Sekunden-Ausschnitt vorbereiten", "Préparation de l’extrait…": "Ausschnitt wird vorbereitet…", "Extrait prêt. Appuyez sur lecture pour l’écouter.": "Ausschnitt bereit. Zum Anhören auf Wiedergabe drücken.", "Le serveur n’a pas renvoyé un extrait audio lisible.": "Der Server hat keinen abspielbaren Audioausschnitt zurückgegeben.", "L’extrait audio est vide ou trop volumineux.": "Der Audioausschnitt ist leer oder zu groß." },
    es: { "Préparer l’extrait de 20 secondes": "Preparar fragmento de 20 segundos", "Préparation de l’extrait…": "Preparando fragmento…", "Extrait prêt. Appuyez sur lecture pour l’écouter.": "Fragmento listo. Pulsa reproducir para escucharlo.", "Le serveur n’a pas renvoyé un extrait audio lisible.": "El servidor no devolvió un fragmento de audio reproducible.", "L’extrait audio est vide ou trop volumineux.": "El fragmento de audio está vacío o es demasiado grande." }
  };
  for (const locale of Object.keys(previewMessages)) Object.assign(messages[locale], previewMessages[locale]);

  const api = { t, setText, translate, get locale() { return locale; }, audioLanguages, saveAudioLanguages, matchLanguage, subtitleLanguages, saveSubtitleLanguages, matchSubtitleLanguage, displayLanguages };
  Object.assign(window, { PisteurrI18n: api });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
  return api;
})();
