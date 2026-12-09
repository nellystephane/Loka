const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

for (const [route, ctrl, fn] of [['produitRoutes', 'produitController', 'getMesProduits'], ['platRoutes', 'platController', 'getMesPlats'], ['chambreRoutes', 'chambreController', 'getMesChambres']]) {
  test(`${route}: GET /moi est protégé et déclaré avant les routes dynamiques`, () => {
    const src = read(`routes/${route}.js`);
    const moi = src.indexOf("router.get('/moi', auth,");
    assert.ok(moi > -1, 'route /moi absente');
    const dyn = src.indexOf("router.get('/:id");
    if (dyn > -1) assert.ok(moi < dyn, '/moi doit précéder /:id');
    assert.match(read(`controllers/${ctrl}.js`), new RegExp(`const ${fn} = async`));
    assert.match(read(`controllers/${ctrl}.js`), new RegExp(`${fn}[\\s\\S]*createur: req\\.user\\._id`));
  });
}

test('le client expose liste, modification et suppression du catalogue', () => {
  const svc = fs.readFileSync(path.join(__dirname, '../../client/src/services/catalogue.ts'), 'utf8');
  for (const name of ['listMyCatalog', 'updateCatalogItem', 'deleteCatalogItem', 'createCatalogItem']) assert.match(svc, new RegExp(`export (async function|const) ${name}`));
  const page = fs.readFileSync(path.join(__dirname, '../../client/src/pages/pro/CatalogManager.tsx'), 'utf8');
  assert.match(page, /Supprimer définitivement/);
  const mgr = fs.readFileSync(path.join(__dirname, '../../client/src/pages/pro/BoutiqueCatalogManager.tsx'), 'utf8');
  assert.doesNotMatch(mgr, /window\.prompt/);
});
