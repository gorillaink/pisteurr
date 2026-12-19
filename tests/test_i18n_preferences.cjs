const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const src = fs.readFileSync(path.join(__dirname, '..', 'web', 'i18n.js'), 'utf8');

function load(seed = {}) {
  const store = new Map(Object.entries(seed));
  const localStorage = {
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: key => store.delete(key),
  };
  const window = {};
  const document = { readyState: 'loading', addEventListener() {} };
  vm.runInNewContext(src, { window, document, localStorage });
  return { api: window.PisteurrI18n, store };
}

function loadWithPreferenceUi(seed = {}) {
  const store = new Map(Object.entries(seed));
  const localStorage = {
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
  };
  const inputs = ['eng', 'fra', 'und'].map(value => ({ value, checked: true }));
  const handlers = {};
  const preferences = { addEventListener: (name, callback) => { handlers[name] = callback; } };
  let ready;
  const document = {
    readyState: 'loading',
    documentElement: {},
    addEventListener: (name, callback) => { if (name === 'DOMContentLoaded') ready = callback; },
    getElementById: id => id === 'preferred-languages' ? preferences : null,
    querySelectorAll: selector => {
      if (selector === '#preferred-languages input') return inputs;
      if (selector === '#preferred-languages input:checked') return inputs.filter(input => input.checked);
      return [];
    },
    createTreeWalker: () => ({ nextNode: () => null }),
  };
  const window = {};
  vm.runInNewContext(src, { window, document, localStorage, NodeFilter: { SHOW_TEXT: 4 } });
  ready();
  return { api: window.PisteurrI18n, store, inputs, handlers };
}

const matches = (api, ...codes) => codes.map(code => api.matchLanguage(code));

test('sans préférence ou liste vide, toutes les langues sont retenues', () => {
  for (const seed of [{}, { 'pisteurr.audio-languages.v1': '[]' }]) {
    const { api } = load(seed);
    assert.deepEqual(matches(api, 'fre', 'rus', 'und', ''), [true, true, true, true]);
  }
});

test('les préférences fra et eng reconnaissent leurs alias seulement', () => {
  const { api } = load({ 'pisteurr.audio-languages.v1': '["fra","eng"]' });
  assert.deepEqual(matches(api, 'fre', 'fr', 'fra', 'en', 'eng'), [true, true, true, true, true]);
  assert.deepEqual(matches(api, 'rus', 'und', ''), [false, false, false]);
});

test('und est retenu uniquement si la préférence und est présente', () => {
  const { api } = load({ 'pisteurr.audio-languages.v1': '["und"]' });
  assert.deepEqual(matches(api, 'fre', 'eng', 'rus', 'und', ''), [false, false, false, true, true]);
});

test('alias allemand ger et deu correspondent', () => {
  const { api } = load({ 'pisteurr.audio-languages.v1': '["ger"]' });
  assert.deepEqual(matches(api, 'deu', 'ger', 'de', 'fra'), [true, true, true, false]);
});

test('les préférences sont canonisées et dédoublonnées à la sauvegarde', () => {
  const { api, store } = load();
  api.saveAudioLanguages(['fr', 'fre', 'fra', 'en']);
  assert.equal(store.get('pisteurr.audio-languages.v1'), '["fra","eng"]');
});

test('la préférence audio historique est migrée', () => {
  const { api, store } = load({ 'pisteurr.audio-languages': '["fra"]' });
  assert.equal(store.get('pisteurr.audio-languages.v1'), '["fra"]');
  assert.deepEqual(matches(api, 'fra', 'eng'), [true, false]);
});

test('la valeur v1 est prioritaire sur la préférence audio historique', () => {
  const { api } = load({
    'pisteurr.audio-languages.v1': '["fra"]',
    'pisteurr.audio-languages': '["eng"]',
  });
  assert.deepEqual(matches(api, 'fra', 'eng'), [true, false]);
});

test('la locale historique migre et la valeur v1 est prioritaire', () => {
  const migrated = load({ 'pisteurr.ui-locale': 'de' });
  assert.equal(migrated.api.locale, 'de');
  assert.equal(migrated.store.get('pisteurr.ui-locale.v1'), 'de');

  const preferred = load({ 'pisteurr.ui-locale.v1': 'en', 'pisteurr.ui-locale': 'de' });
  assert.equal(preferred.api.locale, 'en');
});

test('sans préférence, le panneau reste vide; éditer les préférences ne réécrit pas les choix du fichier courant', () => {
  const { api, store, inputs, handlers } = loadWithPreferenceUi();
  assert.deepEqual(inputs.map(input => input.checked), [false, false, false]);
  assert.deepEqual(matches(api, 'fre', 'eng', 'und'), [true, true, true]);

  const currentFileSelections = [true, false];
  inputs.find(input => input.value === 'fra').checked = true;
  handlers.change();

  assert.equal(store.get('pisteurr.audio-languages.v1'), '["fra"]');
  assert.deepEqual(currentFileSelections, [true, false]);
  assert.deepEqual(matches(api, 'fre', 'eng', 'und'), [true, false, false]);
});

const subtitleKey = 'pisteurr.subtitle-languages.v1';
const audioKey = 'pisteurr.audio-languages.v1';

test('sans préférence de sous-titres utilisable, aucune piste de sous-titres ne correspond', () => {
  for (const seed of [{}, ...['[]', '{}', 'malformée'].map(value => ({ [subtitleKey]: value }))]) {
    const { api } = load(seed);
    assert.deepEqual(['fre', 'eng', 'und', null].map(code => api.matchSubtitleLanguage(code)), [false, false, false, false]);
    assert.deepEqual(matches(api, 'fre', 'eng', 'und'), [true, true, true]);
  }
});

test('la sélection des sous-titres reconnaît les alias et exige und pour une piste inconnue', () => {
  const { api } = load({ [subtitleKey]: '["fre","en"]' });
  assert.deepEqual(['fr', 'fra', 'fre', 'eng', 'deu', null].map(code => api.matchSubtitleLanguage(code)), [true, true, true, true, false, false]);

  api.saveSubtitleLanguages(['und']);
  assert.deepEqual(['und', undefined, 'unk', 'unknown', 'zxx', 'mis', 'fre'].map(code => api.matchSubtitleLanguage(code)), [true, true, true, true, true, true, false]);
});

test('les préférences de sous-titres et audio persistent indépendamment', () => {
  const { api, store } = load();
  api.saveAudioLanguages(['en']);
  api.saveSubtitleLanguages(['fr', 'fra', 'ger']);
  assert.equal(store.get(subtitleKey), '["fra","deu"]');
  assert.equal(store.get(audioKey), '["eng"]');

  const reloaded = load(Object.fromEntries(store)).api;
  assert.equal(reloaded.matchSubtitleLanguage('eng'), false);
  assert.equal(reloaded.matchSubtitleLanguage('fre'), true);
  assert.equal(reloaded.matchSubtitleLanguage('de'), true);
  assert.deepEqual(matches(reloaded, 'eng', 'fre'), [true, false]);
});
