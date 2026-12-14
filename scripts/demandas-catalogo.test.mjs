// Confere o catálogo de telas e gráficos das demandas: ids únicos e válidos, e cada título ainda presente no código do painel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { PAINEIS, nosDeTela, graficosDe, rotuloDoCaminho, rotuloDoGrafico } from '../dashboard/demandas/catalogo.js';

const fontes = readdirSync('dashboard').filter(f => /\.(jsx|js)$/.test(f)).map(f => readFileSync('dashboard/' + f, 'utf8')).join('\n');
const nos = nosDeTela(PAINEIS.map(p => p.id));

test('ids de painel, tela e aba são únicos e seguros', () => {
  const caminhos = nos.map(n => n.caminho);
  assert.equal(new Set(caminhos).size, caminhos.length);
  for (const c of caminhos) assert.match(c, /^[a-z0-9][a-z0-9\-/]{0,118}$/);
});

test('todo título de gráfico existe no código do painel', () => {
  const faltam = [];
  for (const n of nos) for (const g of n.graficos) if (!fontes.includes(g)) faltam.push(`${n.caminho}: ${g}`);
  assert.deepEqual(faltam, []);
});

test('gráficos: tela com abas vale para todas as abas, sem repetir', () => {
  const g = graficosDe(['aps'], ['aps/producao']);
  assert.ok(g.some(x => x.id === 'aps/producao/sigtap|Procedimentos mais realizados (15)'));
  assert.equal(new Set(g.map(x => x.id)).size, g.length);
  assert.deepEqual(graficosDe(['aps'], ['mac/cnes']), []);
  assert.equal(graficosDe(['mac', 'mon'], ['mac/reprocessamentos', 'mon/reprocessamentos']).length, 4);
});

test('rótulos legíveis, com retorno ao id quando o catálogo mudou', () => {
  assert.equal(rotuloDoCaminho('aps/producao/sigtap'), 'APS › Produção e vigilância › Procedimentos SIGTAP');
  assert.equal(rotuloDoCaminho('aps/antiga'), 'aps/antiga');
  assert.equal(rotuloDoGrafico('mac/reprocessamentos|Erros mais frequentes'), 'MAC › Reprocessamentos › Erros mais frequentes');
});

test('folhas e resumo de telas', async () => {
  const { folhasDeTela, resumirTelas } = await import('../dashboard/demandas/catalogo.js');
  const f = folhasDeTela(['aps']);
  assert.ok(f.some(x => x.caminho === 'aps/panorama') && f.some(x => x.caminho === 'aps/producao/sigtap') && !f.some(x => x.caminho === 'aps/producao'));
  assert.deepEqual(resumirTelas(['aps/producao/producao', 'aps/producao/sigtap', 'aps/producao/vigilancia', 'aps/producao/farmacia', 'aps/panorama']),
    ['APS › Panorama municipal', 'APS › Produção e vigilância (todas as abas)']);
  assert.deepEqual(resumirTelas(['aps/producao/sigtap']), ['APS › Produção e vigilância › Procedimentos SIGTAP']);
});
