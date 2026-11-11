"use strict";

const assert = require('assert');
const en = require('../locales/en.js');
const es = require('../locales/es.js');
const i18n = require('../i18n.js');

console.log('Running Socketee i18n Test Suite...\n');

// 1. Dictionary completeness & parity test
console.log('1. Testing Locale Key Parity (en vs es)...');
const enKeys = Object.keys(en).sort();
const esKeys = Object.keys(es).sort();

assert.strictEqual(enKeys.length > 0, true, 'English dictionary must have keys');
assert.strictEqual(esKeys.length > 0, true, 'Spanish dictionary must have keys');

const missingInEs = enKeys.filter(k => es[k] === undefined);
const missingInEn = esKeys.filter(k => en[k] === undefined);

if (missingInEs.length > 0) {
  console.error('FAIL: Missing translation keys in Spanish (es.js):', missingInEs);
  process.exit(1);
}
if (missingInEn.length > 0) {
  console.error('FAIL: Missing translation keys in English (en.js):', missingInEn);
  process.exit(1);
}

// Verify no empty strings
for (const key of enKeys) {
  assert.strictEqual(typeof en[key], 'string', `en['${key}'] must be a string`);
  assert.strictEqual(en[key].length > 0, true, `en['${key}'] must not be empty`);
  assert.strictEqual(typeof es[key], 'string', `es['${key}'] must be a string`);
  assert.strictEqual(es[key].length > 0, true, `es['${key}'] must not be empty`);
}
console.log(`   ✔ All ${enKeys.length} keys match perfectly between English and Spanish`);

// 2. Testing i18n translation engine & language switching
console.log('2. Testing Translation Engine & Language Switching...');
i18n.setLanguage('en');
assert.strictEqual(i18n.getLanguage(), 'en');
assert.strictEqual(i18n.t('tabs.newTab'), '+ New Tab');
assert.strictEqual(i18n.t('status.connected'), 'Connected');

i18n.setLanguage('es');
assert.strictEqual(i18n.getLanguage(), 'es');
assert.strictEqual(i18n.t('tabs.newTab'), '+ Nueva pestaña');
assert.strictEqual(i18n.t('status.connected'), 'Conectado');
console.log('   ✔ Translations switch correctly between languages');

// 3. Testing Parameter Interpolation
console.log('3. Testing Parameter Interpolation...');
i18n.setLanguage('en');
assert.strictEqual(i18n.t('tabs.defaultTabName', { n: 3 }), 'Tab 3');
assert.strictEqual(i18n.t('tabs.copySuffix', { name: 'Tab 1' }), 'Tab 1 (Copy)');
assert.strictEqual(i18n.t('history.countBadge', { count: 1 }), '1 item');
assert.strictEqual(i18n.t('history.countBadge', { count: 5 }), '5 items');

i18n.setLanguage('es');
assert.strictEqual(i18n.t('tabs.defaultTabName', { n: 3 }), 'Pestaña 3');
assert.strictEqual(i18n.t('tabs.copySuffix', { name: 'Pestaña 1' }), 'Pestaña 1 (Copia)');
assert.strictEqual(i18n.t('history.countBadge', { count: 1 }), '1 elemento');
assert.strictEqual(i18n.t('history.countBadge', { count: 5 }), '5 elementos');
console.log('   ✔ Parameter interpolation and pluralization work properly in both languages');

// 4. Testing Fallback mechanism
console.log('4. Testing Fallback Mechanism...');
i18n.setLanguage('es');
// Temporary simulate a key missing in es
const originalEsVal = es['header.saveAllTabs'];
delete es['header.saveAllTabs'];
assert.strictEqual(i18n.t('header.saveAllTabs'), '💾 Save All Tabs', 'Should fallback to English translation');
es['header.saveAllTabs'] = originalEsVal;

// Non-existent key should return the key name
assert.strictEqual(i18n.t('non.existent.key'), 'non.existent.key');
console.log('   ✔ Fallback to English and key name fallback passed');

// 5. Testing Change Listeners
console.log('5. Testing Language Change Listeners...');
let notifiedLang = null;
i18n.onLanguageChange((lang) => {
  notifiedLang = lang;
});
i18n.setLanguage('en');
assert.strictEqual(notifiedLang, 'en');
i18n.setLanguage('es');
assert.strictEqual(notifiedLang, 'es');
console.log('   ✔ Language change callbacks triggered accurately');

// 6. Testing Dynamic Registration of New Languages
console.log('6. Testing Extensibility (Adding a new language)...');
const fr = {
  'tabs.newTab': '+ Nouvel onglet',
  'status.connected': 'Connecté'
};
i18n.registerLanguage('fr', 'Français', '🇫🇷', fr);
const langs = i18n.getLanguages();
assert.strictEqual(langs.some(l => l.code === 'fr'), true, 'French should be registered in languages list');

i18n.setLanguage('fr');
assert.strictEqual(i18n.t('tabs.newTab'), '+ Nouvel onglet');
// Fallback for key not in fr:
assert.strictEqual(i18n.t('header.about'), 'About', 'Should fallback to English for missing key in French');
console.log('   ✔ Registering new language dynamically works seamlessly');

// Reset to default
i18n.setLanguage('en');

console.log('\n======================================');
console.log('🎉 ALL i18n TESTS PASSED SUCCESSFULLY!');
console.log('======================================\n');
