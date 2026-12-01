// Testes do motor. Rodar com: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const CCU = require(join(root, 'js', 'engine.js'));
const pack = (f) => JSON.parse(readFileSync(join(root, 'packs', f), 'utf8'));

test('lev calcula distância de edição', () => {
  assert.equal(CCU.lev('reembolso', 'reembolso'), 0);
  assert.equal(CCU.lev('reembolso', 'reenbolso'), 1);
  assert.equal(CCU.lev('', 'abc'), 3);
});

test('fuzzyMatch tolera erro de digitação e acento', () => {
  assert.ok(CCU.fuzzyMatch('Reembolso aprovado no cartão', 'reenbolso cartao'));
  assert.ok(CCU.fuzzyMatch('Cobrança duplicada confirmada', 'cobranca duplicda'));
  assert.ok(!CCU.fuzzyMatch('Troca de tamanho', 'reembolso'));
});

test('detectVars acha variáveis e ignora a do atendente', () => {
  const v = CCU.detectVars('Olá [Nome], sou [SEU NOME]. Pedido [NÚMERO DO PEDIDO] e [Nome] de novo.');
  assert.deepEqual(v, ['Nome', 'NÚMERO DO PEDIDO']);
  assert.equal(CCU.fillVars('Oi [Nome]', { Nome: 'Rita' }), 'Oi Rita');
  assert.equal(CCU.fillVars('Oi [Nome]', { Nome: '  ' }), 'Oi [Nome]');
});

test('personalize troca nome do atendente e concordância', () => {
  const r = CCU.personalize('Obrigado! Sou [SEU NOME].', { name: 'Ana', gender: 'F' });
  assert.equal(r, 'Obrigada! Sou Ana.');
});

test('Páscoa e feriados nacionais', () => {
  assert.equal(CCU.iso(CCU.easter(2026)), '2026-04-05');
  assert.equal(CCU.iso(CCU.easter(2027)), '2027-03-28');
  const h = CCU.holidaysBR(2026);
  assert.equal(h['2026-04-03'], 'Sexta-feira Santa');
  assert.equal(h['2026-02-16'], 'Carnaval');
  assert.equal(h['2026-06-04'], 'Corpus Christi');
  assert.equal(h['2026-11-20'], 'Dia Nacional de Zumbi e da Consciência Negra');
  assert.ok(!CCU.holidaysBR(2026, false)['2026-02-16']);
});

test('addBusinessDays pula fim de semana e feriado', () => {
  // Quinta 19/11/2026 + 1 dia útil: sexta 20/11 é feriado → segunda 23/11
  const r = CCU.addBusinessDays(new Date(2026, 10, 19), 1, true);
  assert.equal(CCU.iso(r.data), '2026-11-23');
  assert.equal(r.feriados[0].data, '2026-11-20');
  // Dias corridos não pulam nada
  assert.equal(CCU.iso(CCU.addBusinessDays(new Date(2026, 10, 19), 7, false).data), '2026-11-26');
});

test('todos os pacotes incluídos são válidos', () => {
  for (const f of readdirSync(join(root, 'packs')).filter((x) => x.endsWith('.json'))) {
    const v = CCU.validatePack(pack(f));
    assert.deepEqual(v.erros, [], f);
  }
});

test('validatePack recusa pacote quebrado', () => {
  assert.ok(CCU.validatePack(null).erros.length);
  assert.ok(CCU.validatePack({ pack: 'X Y', modelos: [] }).erros.length);
  const v = CCU.validatePack({ pack: 'ok', modelos: [{ id: 'a', texto: 'x' }, { id: 'a', texto: 'y' }], revisor: [{ id: 'r', padrao: '(' }] });
  assert.ok(v.erros.some((e) => e.includes('repetido')));
  assert.ok(v.erros.some((e) => e.includes('inválida')));
});

test('mergePacks sobrescreve por id e respeita "remover"', () => {
  const a = { pack: 'a', modelos: [{ id: 'm1', texto: 'A' }, { id: 'm2', texto: 'B' }] };
  const b = { pack: 'b', modelos: [{ id: 'm1', texto: 'A2' }], remover: ['m2'] };
  const c = CCU.mergePacks([a, b]);
  assert.equal(c.modelos.length, 1);
  assert.equal(c.modelos[0].texto, 'A2');
  assert.equal(c.modelos[0]._pack, 'b');
});

function analyzer(lang) {
  const cat = CCU.mergePacks([pack('geral.json'), pack('exemplo-cajuina.json')]);
  const names = Object.fromEntries(cat.categorias.map((c) => [c.id, CCU.L(c.nome, lang)]));
  const items = cat.modelos.filter((m) => CCU.hasLang(m.texto, lang) && m.canal !== 'telefone').map((m) => ({
    id: m.id, categoria: m.categoria, categoriaNome: names[m.categoria] || '', titulo: CCU.L(m.titulo, lang), texto: CCU.L(m.texto, lang), tags: m.tags || []
  }));
  const meta = Object.fromEntries(cat.categorias.filter((c) => c.meta).map((c) => [c.id, 1]));
  return new CCU.Analyzer({ lang, items, synonyms: cat.sinonimos[lang] || {}, phrases: cat.frases, metaCats: meta });
}

test('analisador acerta o tema em conversas típicas (PT)', () => {
  const an = analyzer('pt');
  const casos = [
    ['comprei faz 12 dias e até agora nada, o rastreio está parado', 'atraso'],
    ['quero meu dinheiro de volta, cadê o estorno?', 'reembolso'],
    ['fui cobrado duas vezes no cartão', 'cobranca'],
    ['o liquidificador veio quebrado e não liga', 'defeito'],
    ['diz que foi entregue mas eu não recebi nada', 'nao-recebido'],
    ['quero apagar meus dados da loja', 'lgpd'],
    ['o tênis ficou apertado, quero trocar o número', 'cj-trocas'],
    ['meu cupom deu erro na hora de pagar', 'cj-cupom']
  ];
  for (const [txt, esperado] of casos) assert.equal(an.analyze(txt).topCategory, esperado, txt);
});

test('analisador funciona em ES e EN', () => {
  assert.equal(analyzer('es').analyze('me cobraron dos veces, cobro indebido').topCategory, 'cobranca');
  assert.equal(analyzer('en').analyze('I was charged twice for the same order').topCategory, 'cobranca');
  assert.equal(analyzer('en').analyze('where is my order? tracking has not moved').topCategory, 'atraso');
});

test('moodSignals detecta cliente irritado', () => {
  assert.ok(CCU.moodSignals('Isso é um ABSURDO, vou no procon!!', 'pt').upset);
  assert.ok(!CCU.moodSignals('Oi, tudo bem? Queria saber do meu pedido.', 'pt').upset);
});

test('revisor aponta riscos e dá nota', () => {
  const rules = CCU.compileRules(pack('geral.json').revisor);
  const r = CCU.review('Prezado cliente, calma! Vou estar verificando e com certeza chega em breve. Protocolo [PROTOCOLO].', rules, 'pt');
  const ids = r.issues.map((i) => i.id);
  for (const id of ['core-vars', 'rv-calma', 'rv-gerund', 'rv-prometer', 'rv-vago', 'rv-prezado']) assert.ok(ids.includes(id), id);
  assert.ok(r.nota < 40);
  const ok = CCU.review('Olá, Rita! Já aprovei o reembolso de R$ 89,90. Ele volta para o cartão até 12/12.', rules, 'pt');
  assert.equal(ok.issues.length, 0);
  assert.equal(ok.nota, 100);
});

test('modelos do pack geral têm PT, ES e EN', () => {
  for (const m of pack('geral.json').modelos) {
    for (const l of ['pt', 'es', 'en']) assert.ok(CCU.hasLang(m.texto, l), `${m.id} sem ${l}`);
  }
});
