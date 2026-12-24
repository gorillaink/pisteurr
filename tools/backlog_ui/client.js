"use strict";

const byId = (id) => document.getElementById(id);
const domainLabels = new Map([
  ["nettoyage", "Nettoyage et publication"],
  ["audio", "Audio et langues"],
  ["exploitation", "Exploitation et recette"],
  ["evolutions", "Évolutions"],
]);
const statusLabels = new Map([
  ["shaping", "Cadrage"],
  ["ready", "Prêt"],
  ["in_progress", "En cours"],
  ["blocked", "Bloqué"],
  ["parked", "En attente"],
  ["done", "Terminé"],
]);

const boardElement = byId("board");
const search = byId("search");
const filter = byId("status-filter");
const storyDialog = byId("story-dialog");
const storyForm = byId("story-form");
const storyFields = byId("story-fields");
const criteriaList = byId("story-criteria-list");
const addStoryCriterion = byId("add-story-criterion");
const clearStoryCriteria = byId("clear-story-criteria");
const refreshStory = byId("refresh-story");
const saveStory = byId("save-story");
const releaseDialog = byId("release-dialog");
const releaseForm = byId("release-form");
const exportDialog = byId("export-dialog");
const exportSelect = byId("export-release");
const exportText = byId("export-text");
let board;
let editingId;
let draggingId;
let highlightedCell;
let exportingStory;
let saving = false;
let loadingBoard = false;
let refreshingStory = false;
let toastTimer;
let draftRevision;
let originalStoryFields;

function element(tag, className = "", label = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (label) node.textContent = label;
  return node;
}

function button(label, className, handler) {
  const node = element("button", className, label);
  node.type = "button";
  node.addEventListener("click", handler);
  return node;
}

function setOptions(select, choices) {
  select.replaceChildren(...choices.map(([value, name]) => new Option(name, value)));
}

function releaseName(id) {
  return board.releases.find((release) => release.id === id)?.name || "";
}

function releaseOptions() {
  return board.releases.map(({ id, name }) => [id, name]);
}

function storyCount(number) {
  return number + (number === 1 ? " story" : " stories");
}

function cleanSearch(text) {
  return text.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

function visibleStories() {
  const query = cleanSearch(search.value.trim());
  return board.stories.filter((story) => {
    const searchText = cleanSearch([story.id, story.title, story.description, story.goal].join(" "));
    return searchText.includes(query) && (!filter.value || filter.value === story.status);
  }).sort((left, right) => left.rank - right.rank);
}

function showToast(message) {
  const node = byId("toast");
  clearTimeout(toastTimer);
  node.textContent = message;
  node.hidden = false;
  toastTimer = setTimeout(() => { node.hidden = true; }, 2800);
}

function showBoardError(message) {
  byId("board-error-text").textContent = message;
  byId("board-error").hidden = !message;
}

function formError(id, message) {
  const node = byId(id);
  node.textContent = message;
  node.hidden = !message;
}

async function requestBoard(options) {
  let response;
  try {
    response = await fetch("/api/board", { cache: "no-store", ...options });
  } catch {
    throw new Error("Impossible de joindre le serveur local.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw Object.assign(new Error(data?.message || "La demande a échoué."), { status: response.status });
  }
  if (typeof data?.revision !== "string" || !Array.isArray(data.stories) || !Array.isArray(data.releases)) {
    throw new Error("Le serveur local a renvoyé un backlog illisible.");
  }
  return data;
}

async function loadBoard({ keepMessage = false } = {}) {
  if (saving || loadingBoard) return false;
  loadingBoard = true;
  boardElement.setAttribute("aria-busy", "true");
  if (!keepMessage) showBoardError("");
  try {
    board = await requestBoard();
    for (const id of ["new-story", "new-release", "open-export", "refresh-board"]) byId(id).disabled = false;
    byId("save-status").textContent = "À jour";
    renderBoard();
    return true;
  } catch (error) {
    byId("save-status").textContent = "Connexion indisponible";
    showBoardError(error.message || "Impossible de charger le backlog.");
    if (!board) boardElement.replaceChildren();
    return false;
  } finally {
    loadingBoard = false;
    boardElement.setAttribute("aria-busy", "false");
  }
}

async function mutate(action, fields, id, revision = board.revision) {
  if (saving || loadingBoard) throw new Error("Une autre opération est en cours.");
  saving = true;
  byId("save-status").textContent = "Enregistrement…";
  try {
    board = await requestBoard({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, fields, id, revision }),
    });
    byId("save-status").textContent = "Enregistré dans le dépôt";
    showBoardError("");
    renderBoard();
  } catch (error) {
    byId("save-status").textContent = "Modification à reprendre";
    throw error;
  } finally {
    saving = false;
  }
}

function endDrag() {
  if (highlightedCell) highlightedCell.classList.remove("drop-target");
  highlightedCell = null;
  draggingId = null;
  boardElement.querySelector(".dragging")?.classList.remove("dragging");
}

function storyCard(story) {
  const card = button("", "story-card", () => openStory(story));
  card.draggable = true;
  card.dataset.storyId = story.id;
  const meta = element("span", "story-card-meta");
  meta.append(
    element("span", "story-id", story.id),
    element("span", "status " + story.status, statusLabels.get(story.status)),
  );
  card.append(meta, element("span", "story-card-title", story.title));
  card.addEventListener("dragstart", (event) => {
    if (saving || loadingBoard) {
      event.preventDefault();
      return;
    }
    draggingId = story.id;
    event.dataTransfer.setData("text/plain", story.id);
    event.dataTransfer.effectAllowed = "move";
    card.classList.add("dragging");
  });
  card.addEventListener("dragend", endDrag);
  return card;
}

function releaseCell(release, domain, stories) {
  const cell = element("div", "cell");
  cell.dataset.release = release.id;
  cell.dataset.domain = domain;
  if (stories.length) {
    cell.append(...stories.map(storyCard));
  } else {
    const add = button("+ Ajouter", "empty-cell", () => openStory({ domain, release: release.id }));
    add.setAttribute("aria-label", "Ajouter une story dans " + domainLabels.get(domain) + ", " + release.name);
    cell.append(add);
  }

  cell.addEventListener("dragover", (event) => {
    if (!draggingId) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (highlightedCell !== cell) {
      highlightedCell?.classList.remove("drop-target");
      highlightedCell = cell;
      cell.classList.add("drop-target");
    }
  });
  cell.addEventListener("dragleave", (event) => {
    if (highlightedCell === cell && !cell.contains(event.relatedTarget)) {
      cell.classList.remove("drop-target");
      highlightedCell = null;
    }
  });
  cell.addEventListener("drop", async (event) => {
    if (!draggingId) return;
    event.preventDefault();
    const id = draggingId;
    endDrag();
    const story = board.stories.find((entry) => entry.id === id);
    if (!story || (story.release === release.id && story.domain === domain)) return;
    try {
      await mutate("move", { domain, release: release.id }, id);
      showToast(id + " déplacé dans " + release.name + ".");
    } catch (error) {
      const refreshed = error.status === 409 && await loadBoard({ keepMessage: true });
      showBoardError(refreshed
        ? "La carte a été actualisée. Tu peux reprendre le déplacement."
        : error.message);
    }
  });

  return cell;
}

function renderBoard() {
  const columns = element("div", "column-headers");
  for (const label of domainLabels.values()) {
    const heading = element("div", "column-heading");
    const mark = element("span", "domain-mark");
    mark.setAttribute("aria-hidden", "true");
    heading.append(mark, element("span", "", label));
    columns.append(heading);
  }

  const stories = visibleStories();
  byId("board-count").textContent = stories.length === board.stories.length
    ? storyCount(stories.length)
    : stories.length + " sur " + storyCount(board.stories.length);

  const sections = board.releases.map((release) => {
    const section = element("section", "release " + release.color);
    const releaseStories = stories.filter((story) => story.release === release.id);
    const header = element("header", "release-header");
    const heading = element("h2", "", release.name);
    heading.id = "release-" + release.id;
    section.setAttribute("aria-labelledby", heading.id);
    const exportButton = button("Exporter", "release-export", () => openExport(release.id));
    exportButton.setAttribute("aria-label", "Exporter " + release.name);
    header.append(heading, element("span", "release-count", storyCount(releaseStories.length)), exportButton);
    const cells = element("div", "release-cells");
    for (const domain of domainLabels.keys()) {
      cells.append(releaseCell(release, domain, releaseStories.filter((story) => story.domain === domain)));
    }
    section.append(header, cells);
    return section;
  });

  boardElement.replaceChildren(columns, ...sections);
}

const detailLabels = new Map([
  ["dependencies", "Dépendances"],
  ["inScope", "Périmètre"],
  ["outOfScope", "Hors périmètre"],
  ["definitionOfDone", "Conditions de clôture"],
  ["sourceRefs", "Références"],
]);

const fieldLabels = new Map([
  ["title", "Titre"],
  ["release", "Release"],
  ["domain", "Domaine"],
  ["status", "État"],
  ["priority", "Priorité"],
  ["description", "User story"],
  ["goal", "Objectif"],
  ["criteria", "Critères d’acceptation"],
  ["evidence", "Preuves de validation"],
]);

function contextFields(story) {
  return [...detailLabels.entries()].filter(([key]) => story[key]?.length);
}

function criterionBox(value = "") {
  const box = element("div", "criterion-box");
  const header = element("div", "criterion-header");
  const label = element("label");
  const input = element("textarea", "criterion-input");
  input.rows = 4;
  input.required = true;
  input.maxLength = 12000;
  input.value = value;
  input.placeholder = "Titre du scénario\n- Given une condition\n- When une action\n- Then le résultat attendu";
  input.setAttribute("aria-describedby", "criteria-help");

  const remove = button("Retirer", "button criterion-remove", () => {
    const adjacent = box.nextElementSibling || box.previousElementSibling;
    box.remove();
    labelCriteria();
    (adjacent?.querySelector("textarea") || addStoryCriterion).focus();
  });
  header.append(label, remove);
  box.append(header, input);
  return box;
}

function labelCriteria() {
  const boxes = [...criteriaList.children];
  for (const [index, box] of boxes.entries()) {
    const number = index + 1;
    const label = box.querySelector("label");
    const input = box.querySelector("textarea");
    const remove = box.querySelector("button");
    input.id = "story-criterion-" + number;
    label.htmlFor = input.id;
    label.textContent = "Critère " + number;
    remove.setAttribute("aria-label", "Retirer le critère " + number);
  }
  clearStoryCriteria.hidden = boxes.length < 2;
}

function populateCriteria(text) {
  const blocks = text ? text.replace(/\r\n?/g, "\n").split("\n\n") : [];
  criteriaList.replaceChildren(...blocks.map(criterionBox));
  labelCriteria();
}

function readStoryFields() {
  const fields = Object.fromEntries(new FormData(storyForm));
  fields.criteria = [...criteriaList.querySelectorAll("textarea")].map((input) => input.value).join("\n\n");
  return fields;
}

function requireEvidenceForDone() {
  storyForm.elements.namedItem("evidence").required = byId("story-status").value === "done";
}

function populateStoryForm(story) {
  setOptions(byId("story-release"), releaseOptions());
  const fields = storyForm.elements;
  fields.namedItem("release").value = story.release || "non-planifie";
  fields.namedItem("domain").value = story.domain || domainLabels.keys().next().value;
  fields.namedItem("status").value = story.status || "shaping";
  fields.namedItem("priority").value = story.priority || "P2";
  fields.namedItem("evidence").value = (story.evidence || []).join("\n");
  for (const name of ["title", "description", "goal"]) {
    fields.namedItem(name).value = story[name] || "";
  }
  populateCriteria(story.criteria || "");
  requireEvidenceForDone();
  const context = byId("story-context");
  const items = contextFields(story);
  context.hidden = !items.length;
  context.open = false;
  byId("story-context-content").replaceChildren(...items.map(([key, label]) => {
    const line = element("p");
    line.append(element("strong", "", label + " · "), story[key].join(" · "));
    return line;
  }));
}

function openStory(story = {}) {
  if (saving || loadingBoard) return;
  editingId = story.id;
  draftRevision = board.revision;
  storyForm.reset();
  formError("story-error", "");
  byId("story-id").textContent = editingId || "";
  byId("story-heading").textContent = editingId ? "Modifier la story" : "Nouvelle story";
  byId("copy-story").textContent = "Copier pour Codex";
  byId("copy-story").hidden = !editingId;
  refreshStory.hidden = true;
  saveStory.disabled = false;
  byId("story-merge").hidden = true;
  byId("story-merge-fields").replaceChildren();
  populateStoryForm(story);
  originalStoryFields = readStoryFields();
  storyDialog.showModal();
  byId("story-title").focus();
}

function mergeDraft(latest, draft) {
  const previous = originalStoryFields;
  populateStoryForm(latest);
  originalStoryFields = readStoryFields();

  const conflicts = [];
  for (const [name, label] of fieldLabels) {
    const savedValue = originalStoryFields[name];
    if (draft[name] === previous[name] || draft[name] === savedValue) continue;
    const field = storyForm.elements.namedItem(name);
    const applyDraft = () => {
      if (name === "criteria") {
        populateCriteria(draft[name]);
        return criteriaList.querySelector("textarea") || addStoryCriterion;
      }
      field.value = draft[name];
      return field;
    };
    if (savedValue === previous[name]) {
      applyDraft();
      continue;
    }

    const item = element("div", "merge-field");
    const displayValue = field?.selectedOptions
      ? [...field.options].find((option) => option.value === draft[name])?.textContent || draft[name]
      : draft[name];
    const reuse = button("Reprendre mon brouillon", "button", () => {
      const updatedField = applyDraft();
      requireEvidenceForDone();
      item.remove();
      byId("story-merge").hidden = !byId("story-merge-fields").childElementCount;
      updatedField.focus();
    });
    reuse.setAttribute("aria-label", "Reprendre mon brouillon pour " + label);
    item.append(element("strong", "", label), element("pre", "", displayValue || "Champ vide"), reuse);
    conflicts.push(item);
  }
  requireEvidenceForDone();

  byId("story-merge-fields").replaceChildren(...conflicts);
  byId("story-merge").hidden = !conflicts.length;
  return conflicts.length;
}

function storyMarkdown(story, level = "#") {
  const lines = [
    level + " " + story.id + " · " + story.title,
    "",
    "- Release : " + releaseName(story.release),
    "- Domaine : " + domainLabels.get(story.domain),
    "- État : " + statusLabels.get(story.status),
  ];
  if (story.priority) lines.push("- Priorité : " + story.priority);
  const section = level + "# ";
  for (const [label, value] of [
    ["User story", story.description],
    ["Objectif", story.goal],
    ["Critères d’acceptation", story.criteria],
    ["Preuves de validation", story.evidence?.map((evidence) => "- " + evidence).join("\n")],
  ]) {
    if (value) lines.push("", section + label, "", value);
  }
  for (const [key, label] of contextFields(story)) {
    lines.push("", section + label, "", ...story[key].map((item) => "- " + item));
  }
  return lines.join("\n");
}

function loadExport() {
  if (exportingStory) {
    exportText.value = storyMarkdown(exportingStory) + "\n";
    return;
  }
  const release = exportSelect.value;
  const releaseList = release ? board.releases.filter((entry) => entry.id === release) : board.releases;
  const lines = ["# Backlog Pisteurr", ""];
  for (const entry of releaseList) {
    const stories = board.stories.filter((story) => story.release === entry.id).sort((a, b) => a.rank - b.rank);
    lines.push("## " + entry.name, "");
    if (stories.length) lines.push(...stories.map((story) => storyMarkdown(story, "###") + "\n"));
    else lines.push("Aucune story.", "");
  }
  exportText.value = lines.join("\n");
}

function openExport(release = "", story = null) {
  exportingStory = story;
  byId("export-scope").hidden = Boolean(story);
  byId("export-feedback").hidden = true;
  setOptions(exportSelect, [["", "Tout le backlog"], ...releaseOptions()]);
  exportSelect.value = release;
  loadExport();
  exportDialog.showModal();
  if (story) {
    exportText.focus();
    exportText.select();
  }
}

async function copyMarkdown(markdown) {
  if (!navigator.clipboard?.writeText) return false;
  try {
    await navigator.clipboard.writeText(markdown);
    return true;
  } catch {
    return false;
  }
}

function downloadMarkdown() {
  const file = new Blob([exportText.value], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(file);
  const link = element("a");
  link.href = url;
  link.download = exportingStory
    ? exportingStory.id + ".md"
    : "pisteurr-" + (exportSelect.value ? cleanSearch(releaseName(exportSelect.value)).replace(/[^a-z0-9.]+/g, "-") : "backlog") + ".md";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

setOptions(byId("story-domain"), [...domainLabels]);
setOptions(byId("story-status"), [...statusLabels]);
for (const [value, label] of statusLabels) filter.append(new Option(label, value));

search.addEventListener("input", () => { if (board) renderBoard(); });
filter.addEventListener("change", () => { if (board) renderBoard(); });
byId("retry").addEventListener("click", () => loadBoard());
byId("refresh-board").addEventListener("click", () => loadBoard());
byId("new-story").addEventListener("click", () => openStory());
byId("open-export").addEventListener("click", () => openExport());
byId("new-release").addEventListener("click", () => {
  if (saving || loadingBoard) return;
  releaseForm.reset();
  formError("release-error", "");
  releaseDialog.showModal();
});
for (const control of document.querySelectorAll("[data-close]")) {
  control.addEventListener("click", () => { if (!saving && !refreshingStory) control.closest("dialog").close(); });
}
for (const dialog of [storyDialog, releaseDialog]) {
  dialog.addEventListener("cancel", (event) => { if (saving || refreshingStory) event.preventDefault(); });
}

byId("story-status").addEventListener("change", requireEvidenceForDone);
clearStoryCriteria.addEventListener("click", () => {
  populateCriteria("");
  addStoryCriterion.focus();
});
addStoryCriterion.addEventListener("click", () => {
  const box = criterionBox();
  criteriaList.append(box);
  labelCriteria();
  box.querySelector("textarea").focus();
});

refreshStory.addEventListener("click", async () => {
  if (refreshingStory || saving) return;
  refreshingStory = true;
  refreshStory.disabled = true;
  byId("copy-story").disabled = true;
  storyFields.inert = true;
  const draft = readStoryFields();
  try {
    if (!await loadBoard()) {
      formError("story-error", "Impossible de charger la dernière version. Ton brouillon est toujours ouvert.");
      return;
    }
    if (editingId) {
      const latest = board.stories.find((story) => story.id === editingId);
      if (!latest) {
        formError("story-error", "Cette fiche est introuvable dans le dépôt. Tu peux copier ton brouillon.");
        return;
      }
      const conflictCount = mergeDraft(latest, draft);
      formError("story-error", conflictCount
        ? "Vérifie les champs modifiés des deux côtés avant d’enregistrer."
        : "La dernière version est chargée avec tes modifications.");
    } else {
      setOptions(byId("story-release"), releaseOptions());
      const release = byId("story-release");
      if ([...release.options].some((option) => option.value === draft.release)) release.value = draft.release;
      else release.value = "non-planifie";
      formError("story-error", "Le backlog a été rechargé. Tu peux vérifier et enregistrer ta nouvelle fiche.");
    }
    draftRevision = board.revision;
    refreshStory.hidden = true;
    saveStory.disabled = false;
  } finally {
    storyFields.inert = false;
    refreshStory.disabled = false;
    byId("copy-story").disabled = false;
    refreshingStory = false;
    if (refreshStory.hidden) {
      if (byId("story-merge").hidden) byId("story-title").focus();
      else byId("story-merge-fields").querySelector("button")?.focus();
    }
  }
});

storyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (saveStory.disabled || saving || loadingBoard) return;
  formError("story-error", "");
  const fields = readStoryFields();
  const id = editingId;
  saveStory.disabled = true;
  byId("copy-story").disabled = true;
  storyFields.inert = true;
  try {
    await mutate(id ? "edit" : "create", fields, id, draftRevision);
    storyDialog.close();
    showToast(id ? id + " enregistré." : "Nouvelle story créée.");
    const savedId = id || "BLI-" + String(board.nextStory - 1).padStart(3, "0");
    const card = boardElement.querySelector('[data-story-id="' + savedId + '"]');
    (card || byId("new-story")).focus();
  } catch (error) {
    if (error.status === 409) {
      formError("story-error", "Le dépôt a changé depuis l’ouverture. Charge la dernière version pour reprendre ton brouillon.");
      refreshStory.hidden = false;
      refreshStory.focus();
    } else {
      formError("story-error", error.message);
    }
  } finally {
    saveStory.disabled = !refreshStory.hidden;
    byId("copy-story").disabled = false;
    storyFields.inert = false;
  }
});

releaseForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submit = releaseForm.querySelector('[type="submit"]');
  if (submit.disabled || saving || loadingBoard) return;
  formError("release-error", "");
  submit.disabled = true;
  try {
    await mutate("release", Object.fromEntries(new FormData(releaseForm)));
    releaseDialog.close();
    showToast("Release créée.");
  } catch (error) {
    if (error.status === 409 && await loadBoard()) {
      formError("release-error", "La carte a été actualisée. Réessaie de créer la release.");
    } else {
      formError("release-error", error.message);
    }
  } finally {
    submit.disabled = false;
  }
});

byId("copy-story").addEventListener("click", async () => {
  const story = board.stories.find((entry) => entry.id === editingId);
  const fields = readStoryFields();
  const draft = { ...story, ...fields, id: editingId, evidence: fields.evidence.split(/\r?\n/).map((line) => line.trim()).filter(Boolean) };
  if (await copyMarkdown(storyMarkdown(draft) + "\n")) {
    const copy = byId("copy-story");
    copy.textContent = "Copié pour Codex";
    setTimeout(() => { copy.textContent = "Copier pour Codex"; }, 1700);
  } else {
    openExport("", draft);
  }
});
exportSelect.addEventListener("change", loadExport);
byId("download").addEventListener("click", downloadMarkdown);
byId("copy-export").addEventListener("click", async () => {
  const feedback = byId("export-feedback");
  feedback.hidden = false;
  if (await copyMarkdown(exportText.value)) {
    feedback.textContent = "Markdown copié.";
  } else {
    exportText.focus();
    exportText.select();
    feedback.textContent = "Le texte est sélectionné. Copie-le avec le raccourci de ton appareil.";
  }
});

loadBoard();
