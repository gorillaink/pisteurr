"use strict";

/** @type {(id: string) => HTMLElement | null} */
const byId = (id) => document.getElementById(id);
const search = /** @type {HTMLInputElement | null} */ (byId("search"));
const filesList = byId("files");
const sourceTitle = byId("source-title");
const sourceMeta = byId("source-meta");
const tracksPanel = byId("tracks");
const outputForm = /** @type {HTMLFormElement | null} */ (byId("output-form"));
const outputControls = /** @type {HTMLFieldSetElement | null} */ (byId("output-controls"));
const outputName = /** @type {HTMLInputElement | null} */ (byId("output-name"));
const start = /** @type {HTMLButtonElement | null} */ (byId("start"));
const jobPanel = byId("job");
const renameOutput = byId("rename-output");
const jobProgress = /** @type {HTMLProgressElement | null} */ (byId("job-progress"));
const jobPercent = byId("job-percent");
const replacementDialog = /** @type {HTMLDialogElement | null} */ (byId("replacement-dialog"));
const outputSuffix = "-ACCRA";

const modeNames = { copy: "Copie", aac: "AAC", ac3: "AC-3", opus: "Opus" };
const trackGroups = [
  { type: "video", title: "Vidéo", hint: "Toujours conservée" },
  { type: "audio", title: "Audio", hint: "Choisissez les pistes" },
  { type: "subtitle", title: "Sous-titres", hint: "Facultatifs" },
];
const excludedNames = {
  cover: ["image de couverture", "images de couverture"],
  attachment: ["pièce jointe", "pièces jointes"],
  data: ["piste de données", "pistes de données"],
  other: ["flux auxiliaire", "flux auxiliaires"],
};
let numbers = new Intl.NumberFormat("fr");
const storageKey = "pisteurr.latest-job";

let files = [];
let directories = [];
let currentDirectory = "";
let browseRequest = null;
let chosenPath = null;
let probeRequest = null;
let inspected = null;
let tracks = [];
let container = "mkv";
let submitting = false;
let activeJob = null;
let pendingReplacement = null;

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value) PisteurrI18n.setText(node, value);
  if (className) node.className = className;
  return node;
}

async function request(path, options) {
  const response = await fetch(path, { cache: "no-store", ...options });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    throw Object.assign(new Error(PisteurrI18n.t(result?.message || "Le serveur n’a pas pu répondre à la demande.")), {
      status: response.status,
      code: result?.code,
      output: result?.output,
      replacementToken: result?.replacement_token,
    });
  }
  return result;
}

function basename(path) {
  return path.split("/").at(-1);
}

function languageName(value) {
  if (!value || /^(und|unk|unknown|zxx|mis)$/i.test(value)) return "Langue inconnue";
  try {
    const language = PisteurrI18n.displayLanguages().of(value.replace(/_/g, "-"));
    if (language) return language[0].toLocaleUpperCase(PisteurrI18n.locale) + language.slice(1);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
  }
  return value;
}

function durationLabel(duration) {
  if (!Number.isFinite(duration)) return "Durée inconnue";
  const seconds = Math.floor(duration);
  const parts = [];
  if (seconds >= 3600) parts.push(numbers.format(Math.floor(seconds / 3600)) + " h");
  if (seconds >= 60) parts.push(numbers.format(Math.floor(seconds / 60) % 60) + " min");
  if (seconds % 60 || !parts.length) parts.push(numbers.format(seconds % 60) + " s");
  return parts.join(" ");
}

function showText(node, value) {
  if (node.textContent !== PisteurrI18n.t(value)) PisteurrI18n.setText(node, value);
  node.hidden = !value;
}

function renderFiles() {
  const term = search.value.trim().toLocaleLowerCase(PisteurrI18n.locale);
  const visibleDirectories = directories.filter((name) => name.toLocaleLowerCase(PisteurrI18n.locale).includes(term));
  const visibleFiles = files.filter((name) => name.toLocaleLowerCase(PisteurrI18n.locale).includes(term));
  const buttons = visibleDirectories.map((name) => {
    const path = currentDirectory ? currentDirectory + "/" + name : name;
    const button = element("button", null, "file folder");
    button.type = "button";
    button.setAttribute("aria-label", "Ouvrir le dossier " + name);
    const icon = element("span", "▰", "fileicon");
    icon.setAttribute("aria-hidden", "true");
    const label = element("span");
    label.append(element("span", name, "filename"), element("span", "Dossier", "filepath"));
    button.append(icon, label);
    button.addEventListener("click", () => loadFiles(path));
    return button;
  });
  buttons.push(...visibleFiles.map((name) => {
    const path = currentDirectory ? currentDirectory + "/" + name : name;
    const button = element("button", null, "file");
    button.type = "button";
    if (path === chosenPath) button.setAttribute("aria-current", "true");
    const icon = element("span", "▤", "fileicon");
    icon.setAttribute("aria-hidden", "true");
    const label = element("span");
    label.append(element("span", basename(path), "filename"));
    if (path.includes("/")) label.append(element("span", path, "filepath"));
    button.append(icon, label);
    button.addEventListener("click", () => selectFile(path));
    return button;
  }));
  filesList.replaceChildren(...buttons);
  const count = visibleDirectories.length + visibleFiles.length;
  showText(byId("file-count"), numbers.format(count) + (count === 1 ? " élément" : " éléments"));
  showText(byId("library-status"), count ? "" : directories.length || files.length
    ? "Aucun résultat dans ce dossier."
    : "Ce dossier ne contient aucun dossier ni média MKV, MP4 ou MOV.");
}

function renderBreadcrumbs() {
  const nav = byId("breadcrumbs");
  const parts = currentDirectory ? currentDirectory.split("/") : [];
  const items = [];
  const root = element("button", "Médiathèque", "crumb");
  root.type = "button";
  root.setAttribute("aria-label", "Revenir à la racine de la médiathèque");
  if (!parts.length) root.setAttribute("aria-current", "page");
  root.addEventListener("click", () => loadFiles(""));
  items.push(root);
  let path = "";
  parts.forEach((part, index) => {
    items.push(element("span", "/", "crumb-separator"));
    path = path ? path + "/" + part : part;
    if (index === parts.length - 1) {
      const current = element("span", part, "crumb current");
      current.setAttribute("aria-current", "page");
      current.tabIndex = -1;
      items.push(current);
    } else {
      const button = element("button", part, "crumb");
      button.type = "button";
      const target = path;
      button.addEventListener("click", () => loadFiles(target));
      items.push(button);
    }
  });
  nav.replaceChildren(...items);
}

async function loadFiles(path = currentDirectory) {
  const changed = path !== currentDirectory;
  if (changed) search.value = "";
  browseRequest?.abort();
  const controller = new AbortController();
  browseRequest = controller;
  currentDirectory = path;
  directories = [];
  files = [];
  search.disabled = true;
  renderBreadcrumbs();
  if (changed) /** @type {HTMLElement | null} */ (byId("breadcrumbs")?.querySelector('[aria-current="page"]'))?.focus();
  filesList.replaceChildren();
  showText(byId("file-count"), "");
  const retry = byId("refresh");
  retry.hidden = true;
  showText(byId("library-status"), path ? "Chargement du dossier « " + basename(path) + " »…" : "Chargement de la médiathèque du serveur…");
  try {
    const query = new URLSearchParams({ path });
    const result = await request("/api/files?" + query, { signal: controller.signal });
    if (browseRequest !== controller) return;
    currentDirectory = result.path;
    directories = result.directories;
    files = result.files;
    search.disabled = false;
    if (result.path !== path) renderBreadcrumbs();
    renderFiles();
  } catch (error) {
    if (browseRequest !== controller || controller.signal.aborted) return;
    showText(byId("library-status"), "Impossible de lire ce dossier. " + error.message);
    retry.hidden = false;
  } finally {
    if (browseRequest === controller) browseRequest = null;
  }
}

async function selectFile(path) {
  if (chosenPath === path && (inspected || probeRequest)) {
    sourceTitle.focus();
    return;
  }
  probeRequest?.abort();
  disposeTrackPreviews();
  const controller = new AbortController();
  probeRequest = controller;
  chosenPath = path;
  inspected = null;
  tracks = [];
  renderFiles();

  PisteurrI18n.setText(sourceTitle, basename(path));
  PisteurrI18n.setText(sourceMeta, path + " · Inspection en cours…");
  byId("back").hidden = false;
  byId("summary").hidden = true;
  tracksPanel.replaceChildren();
  outputControls.disabled = true;
  outputName.value = "";
  byId("output-directory").hidden = true;
  byId("publication-issue").hidden = true;
  validate();
  sourceTitle.focus();

  try {
    const result = await request("/api/probe?" + new URLSearchParams({ path }), { signal: controller.signal });
    if (probeRequest !== controller) return;
    inspected = result;
    container = "mkv";
    /** @type {RadioNodeList} */ (outputForm.elements.namedItem("format")).value = container;
    const stem = basename(path).replace(/\.[^.]+$/, "").replace(/(?:-ACCRA)+$/i, "");
    outputName.value = stem + outputSuffix + ".mkv";
    const publicationDirectory = inspected.publication_directory;
    showText(byId("output-directory"), publicationDirectory
      ? PisteurrI18n.t("Destination, à côté de la source :") + " " + publicationDirectory
      : PisteurrI18n.t("Dossier de la source"));
    byId("output-directory").hidden = false;
    showText(byId("publication-issue"), inspected.publication_available
      ? ""
      : PisteurrI18n.t(inspected.publication_error || "Cette source se trouve hors des dossiers configurés pour publication."));
    byId("publication-issue").hidden = Boolean(inspected.publication_available);
    PisteurrI18n.setText(sourceMeta, path + " · " + durationLabel(inspected.duration));
    renderTracks();
    renderSummary();
    outputControls.disabled = false;
    validate();
  } catch (error) {
    if (probeRequest !== controller || controller.signal.aborted) return;
    PisteurrI18n.setText(sourceMeta, "Impossible d’inspecter « " + path + " ». " + error.message);
  } finally {
    if (probeRequest === controller) probeRequest = null;
  }
}

function createTrack(stream) {
  const { type, index, codec, language, title } = stream;
  const isVideo = type === "video";
  const description = isVideo ? "Piste vidéo" : languageName(language);
  const details = [codec, PisteurrI18n.t("Piste") + " " + index, title, isVideo ? "Copie originale" : type === "audio" ? "Conserver l’original (copie)" : null].filter(Boolean).join(" · ");
  const row = element("div", null, "track");
  const info = element("span", null, "trackinfo");
  info.append(element("strong", description), element("span", details));
  const issue = element("p", null, "track-error");
  issue.id = "track-issue-" + index;
  issue.hidden = true;
  const track = { stream, row, issue, description, checkbox: null, variants: [], detection: null, languageConfirmed: false };

  if (isVideo) {
    const icon = element("span", "▣", "fileicon");
    icon.setAttribute("aria-hidden", "true");
    const label = element("div", null, "track-label");
    label.append(icon, info);
    row.append(label);
  } else {
    track.checkbox = element("input");
    track.checkbox.type = "checkbox";
    track.checkbox.checked = type === "audio" ? PisteurrI18n.matchLanguage(language) : false;
    track.checkbox.setAttribute("aria-label", PisteurrI18n.t("Garder la piste") + " " + index + " · " + description + " · " + codec);
    const label = element("label", null, "track-label");
    label.append(track.checkbox, info);
    row.append(label);
    track.checkbox.addEventListener("change", validate);
  }

  if (type === "audio") {
    const variants = element("div", null, "audio-variants");
    variants.append(element("div", "Ajouter une version compatible", "variant-heading"));
    const availableModes = [...new Set([...(stream.choices.mkv || []), ...(stream.choices.mp4 || [])])]
      .filter((mode) => mode !== "copy");
    for (const mode of availableModes) {
      const label = element("label", null, "audio-variant");
      const input = element("input");
      input.type = "checkbox";
      input.setAttribute("aria-label", PisteurrI18n.t("Ajouter une version") + " " + modeNames[mode] + " · " + description);
      const name = element("span", modeNames[mode]);
      const note = element("small", "encodage");
      label.append(input, name, note);
      input.addEventListener("change", validate);
      track.variants.push({ mode, input });
      variants.append(label);
    }
    row.append(variants);

    if (!language || /^(und|unk|unknown|zxx|mis)$/i.test(language)) {
      const assist = element("div", null, "audio-assist");
      assist.append(element("p", "La langue de cette piste n’est pas déclarée. Écoutez un extrait et demandez une suggestion locale. Elle ne modifie pas votre choix avant confirmation.", "help"));
      assist.append(element("p", "Les accents ou les dialogues mêlant plusieurs langues peuvent réduire la fiabilité.", "help"));
      const preparePreview = element("button", "Préparer l’extrait de 20 secondes");
      preparePreview.type = "button";
      const player = element("audio");
      player.controls = true;
      player.preload = "metadata";
      player.hidden = true;
      player.setAttribute("aria-label", PisteurrI18n.t("Écouter un extrait de 20 secondes") + " · " + description);
      const previewStatus = element("p", null, "status");
      previewStatus.hidden = true;
      previewStatus.setAttribute("role", "status");
      track.previewPlayer = player;
      track.previewStatus = previewStatus;
      const previewFailed = () => {
        PisteurrI18n.setText(previewStatus, "Le navigateur n’a pas pu lire cet extrait audio. Réessayez.");
        previewStatus.hidden = false;
        player.hidden = true;
        preparePreview.hidden = false;
        preparePreview.disabled = false;
        if (track.previewUrl) URL.revokeObjectURL(track.previewUrl);
        track.previewUrl = null;
        player.removeAttribute("src");
        player.load();
      };
      player.addEventListener("error", previewFailed);
      player.addEventListener("loadedmetadata", () => {
        if (!Number.isFinite(player.duration) || player.duration <= 0) previewFailed();
      });
      preparePreview.addEventListener("click", async () => {
        preparePreview.disabled = true;
        PisteurrI18n.setText(previewStatus, "Préparation de l’extrait…");
        previewStatus.hidden = false;
        try {
          const query = new URLSearchParams({ path: inspected.path, index: String(index) });
          const response = await fetch("/api/audio-preview?" + query, { cache: "no-store" });
          if (!response.ok) {
            const body = await response.json().catch(() => null);
            throw new Error(body?.message || "Impossible de préparer cet extrait audio.");
          }
          if (!response.headers.get("Content-Type")?.startsWith("audio/mpeg")) throw new Error("Le serveur n’a pas renvoyé un extrait audio lisible.");
          const blob = await response.blob();
          if (!blob.size || blob.size > 2 * 1024 * 1024) throw new Error("L’extrait audio est vide ou trop volumineux.");
          track.previewUrl = URL.createObjectURL(blob);
          if (!tracks.includes(track)) {
            URL.revokeObjectURL(track.previewUrl);
            track.previewUrl = null;
            return;
          }
          player.src = track.previewUrl;
          player.hidden = false;
          player.load();
          PisteurrI18n.setText(previewStatus, "Extrait prêt. Appuyez sur lecture pour l’écouter.");
          preparePreview.hidden = true;
        } catch (error) {
          PisteurrI18n.setText(previewStatus, error.message || "Impossible de préparer cet extrait audio.");
          preparePreview.disabled = false;
        }
      });
      const actions = element("div", null, "actions");
      const detect = element("button", "Détecter la langue sur le serveur");
      detect.type = "button";
      const uncertain = element("button", "Laisser inconnue");
      uncertain.type = "button";
      const result = element("p", null, "status");
      result.hidden = true;
      result.setAttribute("role", "status");
      track.detection = result;
      detect.addEventListener("click", async () => {
        detect.disabled = true;
        showText(result, "Analyse locale en cours…");
        try {
          const suggestion = await request("/api/audio-language?" + new URLSearchParams({ path: inspected.path, index: String(index) }));
          track.suggestedLanguage = suggestion.language;
          track.suggestedText = suggestion.transcript;
          showText(result, "Suggestion : " + languageName(suggestion.language) + " — « " + suggestion.transcript + " ». Confirmez avant d’appliquer.");
          const score = element("span", "Score du modèle (non calibré)");
          const percentage = new Intl.NumberFormat(PisteurrI18n.locale, { maximumFractionDigits: 0 })
            .format(suggestion.confidence * 100);
          score.append(document.createTextNode(": " + percentage + " %"));
          result.append(document.createElement("br"), score);
          const confirm = element("button", "Confirmer la langue");
          confirm.type = "button";
          confirm.addEventListener("click", () => {
            track.stream.language = track.suggestedLanguage;
            track.languageConfirmed = true;
            track.description = languageName(track.suggestedLanguage);
            track.checkbox.checked = PisteurrI18n.matchLanguage(track.suggestedLanguage);
            const strong = info.querySelector("strong");
            if (strong) PisteurrI18n.setText(strong, track.description);
            track.detection.replaceChildren(element("span", "Langue confirmée. La sélection suit vos préférences audio."));
            validate();
          });
          result.append(document.createElement("br"), confirm);
        } catch (error) {
          showText(result, error.message);
        } finally {
          detect.disabled = false;
        }
      });
      uncertain.addEventListener("click", () => showText(result, "La piste reste sélectionnée comme langue inconnue."));
      actions.append(detect, uncertain);
      assist.append(preparePreview, previewStatus, player, actions, result);
      row.append(assist);
    }
  }

  row.append(issue);
  return track;
}

function ordinaryVideo(stream) {
  return stream.type === "video" && !Number(stream.disposition?.attached_pic);
}

function renderTracks() {
  const sections = trackGroups.map(({ type, title, hint }) => {
    const section = element("section", null, "section");
    const heading = element("div", null, "sectiontitle");
    heading.append(element("h3", title), element("span", hint, "small"));
    section.append(heading);
    const matching = inspected.streams.filter((stream) => type === "video" ? ordinaryVideo(stream) : stream.type === type);
    for (const stream of matching) {
      const track = createTrack(stream);
      tracks.push(track);
      section.append(track.row);
    }
    if (!matching.length) section.append(element("p", "Aucune piste.", "small"));
    return section;
  });
  tracksPanel.replaceChildren(...sections);
}

function disposeTrackPreviews() {
  for (const track of tracks) {
    if (!track.previewUrl) continue;
    track.previewPlayer?.pause();
    track.previewPlayer?.removeAttribute("src");
    track.previewPlayer?.load();
    URL.revokeObjectURL(track.previewUrl);
    track.previewUrl = null;
  }
}

function renderSummary() {
  const chapterCount = inspected.chapters.length;
  PisteurrI18n.setText(byId("chapters"), chapterCount ? numbers.format(chapterCount) + (chapterCount === 1 ? " conservé" : " conservés") : "Aucun");
  const counts = { cover: 0, attachment: 0, data: 0, other: 0 };
  for (const stream of inspected.streams) {
    if (ordinaryVideo(stream) || stream.type === "audio" || stream.type === "subtitle") continue;
    const type = stream.type === "video" ? "cover" : stream.type;
    counts[Object.hasOwn(counts, type) ? type : "other"] += 1;
  }
  const descriptions = Object.entries(counts).filter(([, count]) => count).map(([type, count]) => {
    return numbers.format(count) + " " + excludedNames[type][count === 1 ? 0 : 1];
  });
  PisteurrI18n.setText(byId("excluded"), descriptions.join(", ") || "Aucun");
  const warnings = byId("probe-warnings");
  warnings.replaceChildren(...inspected.warnings.map((message) => element("li", message)));
  warnings.hidden = !inspected.warnings.length;
  byId("summary").hidden = false;
  updateAudioSummary();
}

function updateAudioSummary() {
  const count = tracks.reduce((total, track) => {
    if (track.stream.type !== "audio") return total;
    return total + Number(track.checkbox.checked) + track.variants.filter((variant) => variant.input.checked).length;
  }, 0);
  PisteurrI18n.setText(byId("audio-outputs"), numbers.format(count));
}

function updateModeOptions(track, choices) {
  if (track.stream.type !== "audio") return;
  const copyAvailable = choices.includes("copy");
  track.checkbox.disabled = !copyAvailable;
  for (const variant of track.variants) {
    variant.input.disabled = !choices.includes(variant.mode);
    if (variant.input.disabled && variant.input.checked) variant.input.checked = false;
  }
}

function trackIssue(track, choices) {
  const { stream, checkbox } = track;
  const selectedModes = stream.type === "video" ? ["copy"] : stream.type === "audio"
    ? [...(checkbox.checked ? ["copy"] : []), ...track.variants.filter((variant) => variant.input.checked).map((variant) => variant.mode)]
    : checkbox?.checked ? ["copy"] : [];
  const incompatibleMode = selectedModes.find((mode) => !choices.includes(mode));
  if (!incompatibleMode) return "";
  const alternative = container === "mkv" ? "mp4" : "mkv";
  const allowedInAlternative = stream.choices[alternative].length > 0;
  let recovery = "";
  if (stream.type === "audio" && choices.length) {
    recovery = " Modes disponibles · " + choices.map((choice) => modeNames[choice]).join(", ") + ".";
  }
  if (allowedInAlternative) recovery += " Format compatible · " + alternative.toUpperCase() + ".";
  if (checkbox) recovery += " Vous pouvez retirer cette piste.";
  if (!recovery) recovery = " Aucun format de sortie disponible pour cette vidéo.";
  return "Piste " + stream.index + " (" + stream.codec + ") incompatible avec " + container.toUpperCase() + " en mode " + modeNames[incompatibleMode] + "." + recovery;
}

function validate() {
  const suffix = "." + container;
  const name = outputName.value.trim();
  let incompatible = false;
  for (const track of tracks) {
    const choices = track.stream.choices[container];
    updateModeOptions(track, choices);
    const issue = trackIssue(track, choices);
    showText(track.issue, issue);
    for (const control of [track.checkbox, ...track.variants.map((variant) => variant.input)]) {
      if (!control) continue;
      if (issue) control.setAttribute("aria-describedby", track.issue.id);
      else control.removeAttribute("aria-describedby");
    }
    incompatible ||= Boolean(issue);
  }

  const missingVideo = inspected && !tracks.some((track) => track.stream.type === "video");
  const compatibility = missingVideo ? "Aucune piste vidéo à copier." : incompatible ? "Corrigez les incompatibilités indiquées dans les pistes." : "";
  showText(byId("compatibility-status"), compatibility);

  let nameIssue = "";
  if (inspected) {
    const requiredSuffix = outputSuffix + suffix;
    const repeatedSuffix = name.slice(0, -suffix.length).toLowerCase().endsWith(outputSuffix.toLowerCase().repeat(2));
    if (/[\/\\\u0000-\u001f]/u.test(name)
      || !name.toLowerCase().endsWith(requiredSuffix.toLowerCase()) || repeatedSuffix) {
      nameIssue = "Saisissez un nom simple avec le suffixe " + requiredSuffix + ".";
    } else if (new TextEncoder().encode(name).length > 255) {
      nameIssue = "Saisissez un nom de sortie plus court.";
    }
  }
  showText(byId("name-issue"), nameIssue);
  if (nameIssue) outputName.setAttribute("aria-invalid", "true");
  else outputName.removeAttribute("aria-invalid");

  const ready = Boolean(inspected && inspected.publication_available && !compatibility
    && !nameIssue && !submitting && !activeJob);
  if (inspected) updateAudioSummary();
  start.disabled = !ready;
  return ready;
}

function rememberJob(id) {
  try {
    if (id) sessionStorage.setItem(storageKey, id);
    else sessionStorage.removeItem(storageKey);
  } catch {
    // The current page can still follow the job when storage is disabled.
  }
}

function showJob(title, message, { error = false, focus = false, progress = null, running = false } = {}) {
  jobPanel.hidden = false;
  renameOutput.hidden = true;
  jobPanel.dataset.error = String(error);
  showText(byId("job-title"), title);
  showText(byId("job-message"), message);
  jobProgress.hidden = !running;
  if (running && Number.isFinite(progress)) {
    const value = Math.max(0, Math.min(100, Math.round(progress)));
    jobProgress.value = value;
    showText(jobPercent, numbers.format(value) + " %");
  } else {
    jobProgress.removeAttribute("value");
    showText(jobPercent, "");
  }
  if (focus) jobPanel.focus();
}

function showJobError(error, accepted) {
  const collision = error.code === "output_exists";
  const busy = /busy|active|occupied/i.test(error.code || "");
  const title = collision ? "Nom de sortie déjà utilisé" : busy ? "Un traitement est déjà en cours" : accepted ? "Le traitement a échoué" : "Impossible de lancer le traitement";
  const action = collision ? "Modifiez le nom ou relancez pour vérifier la destination." : busy ? "Attendez la fin du traitement avant de réessayer." : "";
  showJob(title, [PisteurrI18n.t(error.message || ""), action && PisteurrI18n.t(action)].filter(Boolean).join(" "), { error: true, focus: true });
  renameOutput.hidden = !collision && error.code !== "output_protected" && error.code !== "output_changed";
}

function updateJob(job, focus = false) {
  if (job.state === "succeeded") {
    activeJob = null;
    showJob("Fichier prêt", job.output, { focus });
  } else if (job.state === "failed") {
    activeJob = null;
    showJobError(job.error || {}, true);
  } else {
    const running = job.state === "running";
    const title = running ? "Traitement en cours" : "Traitement en attente";
    const message = running && !Number.isFinite(job.progress) ? "Progression indéterminée." : "";
    showJob(title, message, { running, focus, progress: job.progress });
  }
  validate();
}

async function pollJob(id) {
  if (activeJob !== id) return;
  let delay = 1000;
  try {
    const job = await request("/api/jobs/" + encodeURIComponent(id));
    if (activeJob !== id) return;
    updateJob(job);
  } catch (error) {
    if (activeJob !== id) return;
    if (error.status === 404) {
      activeJob = null;
      rememberJob(null);
      showJob("Suivi indisponible", "Le serveur ne retrouve plus ce traitement.", { error: true });
      validate();
    } else {
      showJob("Suivi interrompu", "Nouvelle tentative de connexion en cours.", { error: true });
      delay = 2400;
    }
  }
  if (activeJob === id) setTimeout(() => pollJob(id), delay);
}

function currentJobPayload() {
  if (!inspected) return null;
  const payload = {
    path: inspected.path,
    container,
    output: outputName.value.trim(),
    audio: [],
    subtitles: [],
  };
  for (const track of tracks) {
    if (!track.checkbox?.checked) continue;
    if (track.stream.type === "audio") {
      const language = track.languageConfirmed ? track.stream.language : null;
      if (track.checkbox.checked) payload.audio.push({ index: track.stream.index, mode: "copy", language });
      for (const variant of track.variants) {
        if (variant.input.checked) payload.audio.push({ index: track.stream.index, mode: variant.mode, language });
      }
    }
    else payload.subtitles.push(track.stream.index);
  }

  return payload;
}

async function submitJob(payload, replacementToken) {
  submitting = true;
  validate();
  showJob("Envoi de la demande", "", { focus: true });
  try {
    const job = await request("/api/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(replacementToken ? { ...payload, replacement_token: replacementToken } : payload),
    });
    activeJob = job.id;
    rememberJob(job.id);
    updateJob(job);
    if (activeJob) setTimeout(() => pollJob(job.id), 1000);
  } catch (error) {
    if (error.code === "output_exists" && error.replacementToken && error.output) {
      jobPanel.hidden = true;
      if (JSON.stringify(currentJobPayload()) === JSON.stringify(payload)) {
        pendingReplacement = { payload, token: error.replacementToken };
        byId("replacement-target").textContent = inspected.publication_directory + " / " + error.output;
        replacementDialog.returnValue = "";
        replacementDialog.showModal();
      }
    } else {
      showJobError(error, false);
    }
  } finally {
    submitting = false;
    validate();
  }
}

function resumeJob() {
  let id;
  try {
    id = sessionStorage.getItem(storageKey);
  } catch {
    return;
  }
  if (!id) return;
  activeJob = id;
  showJob("Reprise du suivi", "");
  pollJob(id);
}

search.addEventListener("input", renderFiles);
const closeSettings = () => {
  byId("settings-panel").hidden = true;
  byId("settings-toggle").focus();
};
byId("settings-toggle").addEventListener("click", () => {
  const panel = byId("settings-panel");
  panel.hidden = !panel.hidden;
  if (!panel.hidden) byId("settings-title").focus();
});
byId("settings-close").addEventListener("click", closeSettings);
byId("settings-panel").addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !byId("settings-panel").hidden) closeSettings();
});
document.addEventListener("pisteurr:locale", (event) => {
  const detail = /** @type {CustomEvent<{ locale: string }>} */ (event).detail;
  numbers = new Intl.NumberFormat(detail.locale);
  renderFiles();
  if (inspected) {
    for (const track of tracks) {
      track.description = track.stream.type === "video" ? PisteurrI18n.t("Piste vidéo") : languageName(track.stream.language);
      const strong = track.row.querySelector(".trackinfo strong");
      if (strong) PisteurrI18n.setText(strong, track.description);
    }
    renderSummary();
  }
});
byId("refresh").addEventListener("click", () => loadFiles(currentDirectory));
byId("back").addEventListener("click", () => {
  const current = /** @type {HTMLElement | null} */ (filesList?.querySelector('[aria-current="true"]'));
  /** @type {HTMLElement | null} */ (current || search)?.focus();
});
/** @type {RadioNodeList} */ (outputForm.elements.namedItem("format")).forEach((radio) => {
  radio.addEventListener("change", () => {
    const suffix = "." + container;
    container = /** @type {HTMLInputElement} */ (radio).value;
    if (outputName.value.toLowerCase().endsWith(suffix)) {
      outputName.value = outputName.value.slice(0, -suffix.length) + "." + container;
    }
    validate();
  });
});
outputName.addEventListener("input", validate);
renameOutput.addEventListener("click", () => {
  outputName.focus();
  outputName.select();
});
outputForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (validate()) submitJob(currentJobPayload());
});
replacementDialog.addEventListener("close", () => {
  const confirmation = pendingReplacement;
  pendingReplacement = null;
  if (replacementDialog.returnValue === "replace" && confirmation) {
    submitJob(confirmation.payload, confirmation.token);
  } else {
    outputName.focus();
    outputName.select();
  }
});
loadFiles();
resumeJob();
