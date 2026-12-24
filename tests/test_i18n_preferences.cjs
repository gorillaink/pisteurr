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

const trackKey = 'pisteurr.track-languages.v1';
const audioKey = 'pisteurr.audio-languages.v1';
const legacyAudioKey = 'pisteurr.audio-languages';
const subtitleKey = 'pisteurr.subtitle-languages.v1';

test('liste absente ou vide, aucune langue n’est présélectionnée', () => {
  for (const seed of [{}, { [trackKey]: '[]' }, { [trackKey]: 'invalide' }]) {
    const { api } = load(seed);
    assert.deepEqual(matches(api, 'fre', 'rus', 'und', ''), [false, false, false, false]);
  }
});

test('la liste normalise les alias et déduplique les langues', () => {
  const { api, store } = load();
  api.savePreferredLanguages(['fr', 'fre', 'en', 'ger', null, '__proto__', 'constructor']);
  assert.equal(store.get(trackKey), '["fra","eng","deu"]');
  assert.deepEqual(matches(api, 'fra', 'fre', 'eng', 'de', 'rus'), [true, true, true, true, false]);
});

test('une langue inconnue correspond à und', () => {
  const { api } = load({ [trackKey]: '["unknown"]' });
  assert.deepEqual(matches(api, null, '', 'und', 'unk', 'unknown', 'zxx', 'mis', 'fre'),
    [true, true, true, true, true, true, true, false]);
});

test('la liste existante la plus prioritaire fait foi, même si elle est vide', () => {
  const legacy = { [audioKey]: '[]', [legacyAudioKey]: '["eng"]', [subtitleKey]: '["fra"]' };
  const migrated = load(legacy).api;
  assert.deepEqual(matches(migrated, 'fra', 'eng'), [false, false]);
  const shared = load({ ...legacy, [trackKey]: '["deu"]' }).api;
  assert.deepEqual(matches(shared, 'de', 'fra', 'eng'), [true, false, false]);
});

test('la reprise essaie les préférences audio historiques avant les sous-titres', () => {
  const legacy = { [audioKey]: 'invalide', [subtitleKey]: '["fre"]' };
  const audio = load({ ...legacy, [legacyAudioKey]: '["en"]' }).api;
  assert.deepEqual(matches(audio, 'eng', 'fra'), [true, false]);
  const subtitles = load({ ...legacy, [legacyAudioKey]: '{}' }).api;
  assert.deepEqual(matches(subtitles, 'eng', 'fra'), [false, true]);
});

test('la locale historique migre et la valeur v1 est prioritaire', () => {
  const migrated = load({ 'pisteurr.ui-locale': 'de' });
  assert.equal(migrated.api.locale, 'de');
  assert.equal(migrated.store.get('pisteurr.ui-locale.v1'), 'de');

  const preferred = load({ 'pisteurr.ui-locale.v1': 'en', 'pisteurr.ui-locale': 'de' });
  assert.equal(preferred.api.locale, 'en');
});

test('les cases reprennent les préférences et la liste commune persiste après rechargement', () => {
  const { store, inputs, handlers } = loadWithPreferenceUi({ [subtitleKey]: '["eng"]' });
  assert.deepEqual(inputs.map(input => input.checked), [true, false, false]);
  inputs[0].checked = false;
  inputs[1].checked = true;
  handlers.change();
  assert.equal(store.get(trackKey), '["fra"]');
  assert.equal(store.get(subtitleKey), '["eng"]');
  const reloaded = load(Object.fromEntries(store)).api;
  assert.deepEqual(matches(reloaded, 'fra', 'eng'), [true, false]);
});
