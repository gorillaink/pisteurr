const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const src = fs.readFileSync(path.join(__dirname, '..', 'web', 'app.js'), 'utf8');

// -- Minimal DOM stub ---------------------------------------------------------

class StubText {
  constructor(value) { this.nodeType = 3; this.nodeValue = String(value); }
  get textContent() { return this.nodeValue; }
}

class StubClassList {
  constructor() { this.set = new Set(); }
  add(...names) { for (const name of names) this.set.add(name); }
  remove(name) { this.set.delete(name); }
  contains(name) { return this.set.has(name); }
  toggle(name, force) {
    const next = force === undefined ? !this.set.has(name) : Boolean(force);
    if (next) this.set.add(name); else this.set.delete(name);
    return next;
  }
}

function matchesSelector(el, selector) {
  const classes = [...selector.matchAll(/\.([\w-]+)/g)].map((m) => m[1]);
  const attrs = [...selector.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)];
  for (const name of classes) if (!el.classList.contains(name)) return false;
  for (const [, name, value] of attrs) {
    if (name.startsWith('data-')) {
      const key = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      if (!(key in el.dataset)) return false;
      if (value !== undefined && el.dataset[key] !== value) return false;
    } else if (value === undefined) {
      if (!el.attributes.has(name)) return false;
    } else if (el.attributes.get(name) !== value) {
      return false;
    }
  }
  return true;
}

class StubElement {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.children = [];
    this.attributes = new Map();
    this.dataset = {};
    this.listeners = {};
    this.classList = new StubClassList();
    this.hidden = false;
    this.value = '';
    this.disabled = false;
    this.checked = false;
    this.tabIndex = 0;
    this.title = '';
    this.focused = false;
    this._className = '';
  }
  get className() { return this._className; }
  set className(value) {
    this._className = String(value);
    this.classList.set = new Set(this._className.split(/\s+/).filter(Boolean));
  }
  get textContent() {
    return this.children.map((child) => (child.nodeType === 3 ? child.nodeValue : child.textContent)).join('');
  }
  set textContent(value) {
    this.children = value === '' || value === null || value === undefined ? [] : [new StubText(value)];
  }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = [...nodes]; }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.has(name) ? this.attributes.get(name) : null; }
  removeAttribute(name) { this.attributes.delete(name); }
  hasAttribute(name) { return this.attributes.has(name); }
  addEventListener(type, handler) { (this.listeners[type] ||= []).push(handler); }
  focus() { this.focused = true; }
  querySelectorAll(selector) {
    const found = [];
    const walk = (node) => {
      for (const child of node.children) {
        if (child.nodeType !== 3) {
          if (matchesSelector(child, selector)) found.push(child);
          walk(child);
        }
      }
    };
    walk(this);
    return found;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
}

// -- Sandbox loader -----------------------------------------------------------

const IDS = [
  'search', 'files', 'source-title', 'source-meta', 'tracks', 'output-form',
  'output-controls', 'output-name', 'start', 'job', 'rename-output',
  'job-progress', 'job-percent', 'replacement-dialog', 'file-count',
  'library-status', 'breadcrumbs', 'refresh', 'back', 'summary',
  'output-directory', 'publication-issue', 'settings-toggle', 'settings-panel',
  'settings-close', 'settings-title', 'first-conflict', 'compatibility-warning',
  'focus-first-conflict', 'name-issue', 'audio-outputs', 'chapters', 'excluded',
  'probe-warnings', 'job-title', 'job-message', 'job-announcement',
  'replacement-target', 'ui-locale',
];

function createSandbox({ listing, metadataHandler, probeHandler }) {
  const elements = new Map();
  for (const id of IDS) elements.set(id, new StubElement(id === 'output-form' ? 'form' : 'div'));
  const outputForm = elements.get('output-form');
  // app.js reads outputForm.elements.namedItem("format") at load time (to bind
  // the radios) and inside selectFile (to reset the container). Provide both
  // the iterable and the assignable value used by the RadioNodeList contract.
  outputForm.elements = {
    format: [],
    namedItem: (name) => (name === 'format' ? { value: 'mkv', forEach: () => {} } : null),
  };
  const documentStub = {
    readyState: 'complete',
    getElementById: (id) => elements.get(id) || null,
    createElement: (tag) => new StubElement(tag),
    addEventListener() {},
    querySelectorAll: () => [],
  };
  const calls = [];
  const pendingMetadata = [];
  const fetchStub = (url, options = {}) => {
    calls.push({ url, options });
    if (url.startsWith('/api/files?')) {
      const requested = new URLSearchParams(url.split('?')[1]).get('path') || '';
      const payload = typeof listing === 'function' ? listing(requested) : listing;
      return Promise.resolve({ ok: true, status: 200, json: async () => payload });
    }
    if (url === '/api/files/metadata') {
      const body = JSON.parse(options.body);
      if (metadataHandler) return Promise.resolve(metadataHandler(body, calls));
      return new Promise((resolve, reject) => {
        pendingMetadata.push({ body, resolve, reject });
      });
    }
    if (url.startsWith('/api/probe?')) {
      const result = probeHandler ? probeHandler(url) : {
        path: new URLSearchParams(url.split('?')[1]).get('path'),
        duration: 120, streams: [], chapters: [], warnings: [],
        publication_directory: 'movies', publication_available: true,
      };
      return Promise.resolve({ ok: true, status: 200, json: async () => result });
    }
    return Promise.resolve({ ok: false, status: 404, json: async () => ({ message: 'introuvable' }) });
  };
  const i18n = {
    t: (value) => value,
    setText: (node, value) => { node.textContent = value; },
    locale: 'fr',
    matchLanguage: () => false,
    displayLanguages: () => ({ of: () => null }),
  };
  const sandbox = {
    document: documentStub,
    fetch: fetchStub,
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    PisteurrI18n: i18n,
    URLSearchParams, AbortController, TextEncoder, Intl, console,
    setTimeout, clearTimeout,
  };
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);
  return { sandbox, elements, calls, pendingMetadata };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

async function waitFor(condition, label = 'condition') {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      if (condition()) return;
    } catch {
      // The DOM may not be rendered yet; retry after the next flush.
    }
    await flush();
  }
  assert.fail('timeout en attendant : ' + label);
}

function fileButtons(env) {
  return env.elements.get('files').querySelectorAll('.file[data-path]');
}

function fileButtonFor(env, filePath) {
  const button = fileButtons(env).find((node) => node.dataset.path === filePath);
  assert.ok(button, 'entrée absente pour ' + filePath);
  return button;
}

// -- Tests ---------------------------------------------------------------------

const okJson = (payload) => ({ ok: true, status: 200, json: async () => payload });

test('les fichiers vidéo reçoivent chemin et taille de /api/files/metadata, sans données techniques', async () => {
  const listing = { path: '', directories: ['movies'], files: ['A.mkv', 'B.MOV', 'c.txt'] };
  const env = createSandbox({ listing });
  await waitFor(() => fileButtons(env).length === 3, 'liste des fichiers');
  await waitFor(() => env.pendingMetadata.length === 1, 'requête de métadonnées');
  assert.equal(env.pendingMetadata[0].body.paths.join(','), 'A.mkv,B.MOV');

  const shimmer = fileButtonFor(env, 'A.mkv').querySelector('.shimmer');
  assert.ok(shimmer, 'shimmer absent pendant le chargement');
  assert.equal(shimmer.getAttribute('aria-hidden'), 'true');

  // L’API de métadonnées allégée ne renvoie plus que path et size ; les détails
  // techniques (résolution, codec, plage dynamique) viennent de /api/probe.
  env.pendingMetadata[0].resolve(okJson({ metadata: [
    { path: 'A.mkv', size: 2684354560 }, // 2,50 GiO
    { path: 'B.MOV', size: null },
  ] }));
  await waitFor(() => fileButtonFor(env, 'A.mkv').querySelector('.filemeta').textContent === '2.50 GB', 'ligne résolue A');
  const metaB = fileButtonFor(env, 'B.MOV').querySelector('.filemeta');
  assert.ok(metaB.hidden, 'ligne masquée quand la taille est inconnue');
  assert.equal(fileButtonFor(env, 'A.mkv').querySelector('.shimmer'), null);
  assert.equal(fileButtonFor(env, 'c.txt').querySelector('.filemeta'), null);
  // Aucune donnée technique ne doit transiter par la réponse par lots.
  const rows = env.elements.get('files').querySelectorAll('.filemeta');
  assert.equal(rows.some((node) => /4K|HEVC|Dolby|1080p|AVC/i.test(node.textContent)), false);
});

test('au-delà de 200 fichiers, les demandes sont découpées en lots de 200', async () => {
  const names = Array.from({ length: 250 }, (_, i) => 'film-' + i + '.mkv');
  const env = createSandbox({
    listing: { path: '', directories: [], files: names },
    metadataHandler: () => Promise.resolve(okJson({ metadata: [] })),
  });
  await waitFor(() => fileButtons(env).length === 250, 'liste volumineuse');
  await waitFor(() => env.calls.filter((call) => call.url === '/api/files/metadata').length === 2, 'deux lots');
  const batches = env.calls
    .filter((call) => call.url === '/api/files/metadata')
    .map((call) => JSON.parse(call.options.body).paths);
  assert.equal(batches[0].length, 200);
  assert.equal(batches[1].length, 50);
  assert.equal(batches[0][0], 'film-0.mkv');
  assert.equal(batches[1].at(-1), 'film-249.mkv');
});

test('en cas d’échec de l’API de métadonnées, le shimmer s’arrête', async () => {
  const listing = { path: '', directories: [], files: ['A.mkv'] };
  const env = createSandbox({
    listing,
    metadataHandler: () => Promise.resolve({ ok: false, status: 500, json: async () => ({ message: 'erreur' }) }),
  });
  await waitFor(() => fileButtons(env).length === 1, 'liste');
  await waitFor(() => !fileButtonFor(env, 'A.mkv').querySelector('.shimmer'), 'shimmer retiré');
  const meta = fileButtonFor(env, 'A.mkv').querySelector('.filemeta');
  assert.ok(meta.hidden, 'ligne masquée après échec');
});

test('la sélection d’un fichier appelle /api/probe et affiche les détails dans la barre de propriétés', async () => {
  const listing = { path: '', directories: [], files: ['A.mkv'] };
  const env = createSandbox({
    listing,
    metadataHandler: () => Promise.resolve(okJson({ metadata: [
      { path: 'A.mkv', size: 5368709120 }, // 5,00 GiO
    ] })),
    probeHandler: (url) => ({
      path: new URLSearchParams(url.split('?')[1]).get('path'),
      duration: 120,
      resolution: '4K', codec: 'hevc', dynamic_range: 'Dolby Vision',
      streams: [], chapters: [], warnings: [],
      publication_directory: '', publication_available: true,
    }),
  });
  await waitFor(() => fileButtonFor(env, 'A.mkv').querySelector('.filemeta')?.textContent === '5.00 GB', 'taille résolue');
  const button = fileButtonFor(env, 'A.mkv');
  assert.equal(button.tagName, 'BUTTON');
  assert.equal(button.type, 'button');
  assert.ok(button.listeners.click?.length === 1, 'gestionnaire de clic preserved');
  button.listeners.click[0]();
  await waitFor(() => fileButtonFor(env, 'A.mkv').getAttribute('aria-current') === 'true', 'sélection');
  assert.equal(fileButtonFor(env, 'A.mkv').querySelector('.filename').textContent, 'A.mkv');
  // Les détails techniques ne viennent plus du lot : ils sont sondés à la sélection.
  await waitFor(() => env.calls.some((call) => call.url.startsWith('/api/probe?')), 'sonde de sélection');
  const probeUrl = env.calls.find((call) => call.url.startsWith('/api/probe?')).url;
  assert.equal(new URLSearchParams(probeUrl.split('?')[1]).get('path'), 'A.mkv');
  await waitFor(() => env.elements.get('tracks').querySelectorAll('.badge').length === 3, 'badges techniques');
  const badges = env.elements.get('tracks').querySelectorAll('.badge').map((node) => node.textContent);
  assert.deepEqual(badges, ['4K', 'HEVC', 'Dolby Vision']);
  const bar = env.elements.get('tracks').querySelector('.propsbar');
  assert.equal(bar.hidden, false);
  assert.equal(bar.hasAttribute('aria-busy'), false);
  assert.equal(env.elements.get('source-meta').textContent, 'A.mkv · 2 min');
  assert.equal(env.elements.get('output-name').value, 'A-ACCRA.mkv');
});

test('dans un sous-dossier, les chemins demandés sont préfixés et les non-vidéos gardent leur rendu', async () => {
  const listing = { path: 'movies', directories: [], files: ['film.mkv', 'notes.txt'] };
  const env = createSandbox({
    listing,
    metadataHandler: (body) => Promise.resolve(okJson({
      metadata: body.paths.map((p) => ({ path: p, size: 805306368 })), // 0,75 GiO
    })),
  });
  await waitFor(() => fileButtons(env).length === 2, 'sous-dossier');
  await waitFor(() => env.calls.some((call) => call.url === '/api/files/metadata'), 'requête de métadonnées');
  const sent = JSON.parse(env.calls.find((call) => call.url === '/api/files/metadata').options.body).paths;
  assert.equal(sent.join(','), 'movies/film.mkv');
  await waitFor(() => fileButtonFor(env, 'movies/film.mkv').querySelector('.filemeta')?.textContent === '0.75 GB', 'ligne résolue');
  const note = fileButtonFor(env, 'movies/notes.txt');
  assert.equal(note.querySelector('.filemeta'), null);
  assert.equal(note.querySelector('.filepath').textContent, 'movies/notes.txt');
});

test('une taille absente ou nulle masque la ligne secondaire sans toucher au nom', async () => {
  const listing = { path: '', directories: [], files: ['A.mkv', 'B.mkv'] };
  const env = createSandbox({
    listing,
    metadataHandler: () => Promise.resolve(okJson({ metadata: [
      { path: 'A.mkv' }, // taille inconnue : le champ est absent
      { path: 'B.mkv', size: 0 },
    ] })),
  });
  await waitFor(() => fileButtonFor(env, 'A.mkv').querySelector('.filemeta.resolved')
    && fileButtonFor(env, 'B.mkv').querySelector('.filemeta.resolved'), 'métadonnées résolues');
  const hiddenA = fileButtonFor(env, 'A.mkv').querySelector('.filemeta');
  assert.ok(hiddenA.hidden, 'ligne masquée sans taille');
  assert.equal(hiddenA.textContent, '');
  const hiddenB = fileButtonFor(env, 'B.mkv').querySelector('.filemeta');
  assert.ok(hiddenB.hidden, 'ligne vide masquée');
  assert.equal(fileButtonFor(env, 'A.mkv').querySelector('.filename').textContent, 'A.mkv');
  assert.equal(fileButtonFor(env, 'B.mkv').querySelector('.filename').textContent, 'B.mkv');
});

test('un dossier remplacé ignore la réponse de métadonnées périmée', async () => {
  const listing = (requested) => (requested === 'movies'
    ? { path: 'movies', directories: [], files: ['B.mkv'] }
    : { path: '', directories: ['movies'], files: ['A.mkv'] });
  const env = createSandbox({ listing });
  await waitFor(() => env.pendingMetadata.length === 1, 'requête initiale');
  // Navigation vers « movies » pendant que la première demande est en vol.
  env.sandbox.loadFiles('movies');
  await waitFor(() => fileButtons(env).length === 1 && fileButtons(env)[0].dataset.path === 'movies/B.mkv', 'nouvelle liste');
  await waitFor(() => env.pendingMetadata.length === 2, 'nouvelle requête de métadonnées');
  assert.ok(fileButtonFor(env, 'movies/B.mkv').querySelector('.shimmer'), 'shimmer de la nouvelle liste');
  // La réponse de l’ancien dossier arrive après la nouvelle : elle doit être ignorée.
  env.pendingMetadata[1].resolve(okJson({ metadata: [
    { path: 'movies/B.mkv', size: 4294967296 }, // 4,00 GiO
  ] }));
  await waitFor(() => fileButtonFor(env, 'movies/B.mkv').querySelector('.filemeta')?.textContent === '4.00 GB', 'résolution B');
  env.pendingMetadata[0].resolve(okJson({ metadata: [
    { path: 'A.mkv', size: 1073741824 }, // 1,00 GiO — réponse périmée
  ] }));
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(fileButtonFor(env, 'movies/B.mkv').querySelector('.filemeta').textContent, '4.00 GB');
  assert.equal(env.elements.get('files').querySelectorAll('.filemeta').filter((node) => node.textContent.includes('1.00 GB')).length, 0);
});
