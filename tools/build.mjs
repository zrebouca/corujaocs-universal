// Gera packs/packs.js (pacotes embutidos) e dist/corujaocs-universal.html (arquivo único).
// Uso: node tools/build.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const CCU = require(join(root, 'js', 'engine.js'));

// Ordem importa: pacotes posteriores sobrescrevem ids iguais.
const ORDER = ['geral.json', 'cdc.json', 'exemplo-cajuina.json'];

const packs = ORDER.map((f) => {
  const obj = JSON.parse(readFileSync(join(root, 'packs', f), 'utf8'));
  const { erros, avisos } = CCU.validatePack(obj);
  if (erros.length) {
    console.error(`✗ ${f}:\n  - ${erros.join('\n  - ')}`);
    process.exit(1);
  }
  avisos.forEach((a) => console.warn(`! ${f}: ${a}`));
  console.log(`✓ ${f}: ${(obj.modelos || []).length} modelos, ${(obj.revisor || []).length} regras, ${(obj.prazos || []).length} prazos, ${(obj.arvores || []).length} árvores, ${(obj.leis || []).length} artigos`);
  return obj;
});

const bundle = '/* Gerado por tools/build.mjs a partir de packs/*.json. Não edite à mão. */\n' +
  'window.CCU_BUILTIN_PACKS = ' + JSON.stringify(packs) + ';\n';
writeFileSync(join(root, 'packs', 'packs.js'), bundle, 'utf8');
console.log('✓ packs/packs.js');

// Arquivo único: embute CSS e scripts no index.html
let html = readFileSync(join(root, 'index.html'), 'utf8');
const css = readFileSync(join(root, 'css', 'app.css'), 'utf8');
html = html.replace('<link rel="stylesheet" href="css/app.css">', () => `<style>\n${css}\n</style>`);
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, src) => {
  const code = src === 'packs/packs.js' ? bundle : readFileSync(join(root, src), 'utf8');
  return `<script>\n${code.replace(/<\/script/gi, '<\\/script')}\n</script>`;
});
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist', 'corujaocs-universal.html'), html, 'utf8');
console.log(`✓ dist/corujaocs-universal.html (${(Buffer.byteLength(html) / 1024).toFixed(0)} KB)`);
