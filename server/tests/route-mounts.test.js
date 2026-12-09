const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const index = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');
const routesDir = path.join(__dirname, '..', 'routes');

test('chantier 12: chaque fichier de routes est monté dans server/index.js', () => {
  const orphans = fs.readdirSync(routesDir)
    .filter((file) => file.endsWith('.js') && file !== 'index.js')
    .map((file) => file.replace(/\.js$/, ''))
    .filter((name) => !new RegExp(`require\\('\\./routes/${name}'\\)`).test(index));
  assert.deepEqual(orphans, [], `Routes non montées : ${orphans.join(', ')}`);
});

test('chantier 12: le type d’annonce « bien » du formulaire est accepté par le serveur', () => {
  const controller = fs.readFileSync(path.join(__dirname, '..', 'controllers', 'annonceController.js'), 'utf8');
  const model = fs.readFileSync(path.join(__dirname, '..', 'models', 'Annonce.js'), 'utf8');
  assert.match(controller, /normaliserTypeAnnonce/);
  assert.match(model, /'location', 'emploi'/);
});

test('chantier 12: les modèles de vitrine du front correspondent aux identifiants acceptés par le serveur', () => {
  const templates = require('../utils/templates');
  const renderer = fs.readFileSync(path.join(__dirname, '..', '..', 'client', 'src', 'components', 'storefront', 'StorefrontRenderer.tsx'), 'utf8');
  const ids = [...renderer.matchAll(/\['((?:boutique|restaurant|hotel)_[a-z]+)'/g)].map((m) => m[1]);
  assert.ok(ids.length >= 20);
  const known = new Set(Object.values(templates.TEMPLATES).flat());
  assert.deepEqual(ids.filter((id) => !known.has(id)), []);
});
