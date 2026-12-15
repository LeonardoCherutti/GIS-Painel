// Acesso aos dados do módulo SIGTAP: as consultas SQL (DuckDB-Wasm) sobre os Parquets da Tabela Unificada.
// Os Parquets são gerados pelo Pipelines (comum/sigtap.py) a partir do ZIP oficial do DATASUS e da planilha TUSS x SIGTAP da ANS,
// e lidos do R2 em sigtap/nacional/. Nomes de tabela e coluna são os do DATASUS (tb_*, rl_*), em minúsculas.
// Valores (vl_sh, vl_sp, vl_sa) em centavos; percentuais de incremento em centésimos de ponto; idades em meses.
import { consulta } from '../sql.js';
import { INSTRUMENTOS } from './regras.js';

export const TABELAS_SIGTAP = [
  'sigtap_versao', 'tb_grupo', 'tb_sub_grupo', 'tb_forma_organizacao', 'tb_procedimento', 'tb_descricao', 'tb_financiamento', 'tb_rubrica',
  'tb_modalidade', 'tb_registro', 'tb_cid', 'tb_ocupacao', 'tb_habilitacao', 'tb_grupo_habilitacao', 'tb_tipo_leito', 'tb_servico',
  'tb_servico_classificacao', 'tb_detalhe', 'tb_descricao_detalhe', 'tb_regra_condicionada', 'rl_procedimento_cid', 'rl_procedimento_compativel',
  'rl_excecao_compatibilidade', 'rl_procedimento_detalhe', 'rl_procedimento_habilitacao', 'rl_procedimento_incremento', 'rl_procedimento_leito',
  'rl_procedimento_modalidade', 'rl_procedimento_ocupacao', 'rl_procedimento_registro', 'rl_procedimento_regra_cond', 'rl_procedimento_servico',
  'tuss_sigtap'
];

const LIMITE_SUGESTOES = 8;
// Busca textual sem acento e sem caixa: cada palavra precisa aparecer (em qualquer ordem).
const normalizar = t => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
export const palavras = texto => normalizar(texto).split(/\s+/).filter(Boolean).slice(0, 8);
function contem(expressao, texto) {
  const ps = palavras(texto);
  return { sql: ps.length ? ps.map(() => `strip_accents(lower(${expressao})) LIKE ?`).join(' AND ') : 'TRUE', valores: ps.map(p => '%' + p + '%') };
}
const digitos = t => String(t ?? '').replace(/\D/g, '');

// Procedimento com a hierarquia e os nomes das tabelas de domínio. registros e modalidades vêm como texto ("03,06"), para não
// depender da conversão de listas do Arrow.
const PROCEDIMENTO = `
  SELECT p.*, g.no_grupo, s.no_sub_grupo, f.no_forma_organizacao, fi.no_financiamento, ru.no_rubrica,
    substr(p.co_procedimento,1,2) AS co_grupo, substr(p.co_procedimento,1,4) AS co_sub_grupo, substr(p.co_procedimento,1,6) AS co_forma,
    (SELECT string_agg(r.co_registro, ',' ORDER BY r.co_registro) FROM rl_procedimento_registro r WHERE r.co_procedimento = p.co_procedimento) AS registros,
    (SELECT string_agg(t.no_registro, ', ' ORDER BY t.co_registro) FROM rl_procedimento_registro r JOIN tb_registro t ON t.co_registro = r.co_registro
      WHERE r.co_procedimento = p.co_procedimento) AS instrumentos,
    (SELECT string_agg(m.co_modalidade, ',' ORDER BY m.co_modalidade) FROM rl_procedimento_modalidade m WHERE m.co_procedimento = p.co_procedimento) AS cod_modalidades,
    (SELECT string_agg(t.no_modalidade, ', ' ORDER BY t.co_modalidade) FROM rl_procedimento_modalidade m JOIN tb_modalidade t ON t.co_modalidade = m.co_modalidade
      WHERE m.co_procedimento = p.co_procedimento) AS modalidades
  FROM tb_procedimento p
  LEFT JOIN tb_grupo g ON g.co_grupo = substr(p.co_procedimento,1,2)
  LEFT JOIN tb_sub_grupo s ON s.co_grupo = substr(p.co_procedimento,1,2) AND s.co_sub_grupo = substr(p.co_procedimento,3,2)
  LEFT JOIN tb_forma_organizacao f ON f.co_grupo = substr(p.co_procedimento,1,2) AND f.co_sub_grupo = substr(p.co_procedimento,3,2)
    AND f.co_forma_organizacao = substr(p.co_procedimento,5,2)
  LEFT JOIN tb_financiamento fi ON fi.co_financiamento = p.co_financiamento
  LEFT JOIN tb_rubrica ru ON ru.co_rubrica = p.co_rubrica`;
// Colunas da lista de procedimentos (tabelas de resultado).
const COLUNAS_LISTA = `co_procedimento, no_procedimento, tp_complexidade, vl_sh, vl_sp, vl_sa, registros, instrumentos, modalidades, no_financiamento, co_financiamento`;

export const versao = () => consulta('SELECT * FROM sigtap_versao');

// Opções dos filtros da consulta de procedimentos (todas da tabela vigente).
export const opcoes = () => ({
  grupos: consulta(`SELECT co_grupo AS id, co_grupo || ' ' || no_grupo AS texto FROM tb_grupo ORDER BY 1`),
  subgrupos: consulta(`SELECT co_grupo || co_sub_grupo AS id, co_grupo || '.' || co_sub_grupo || ' ' || no_sub_grupo AS texto, co_grupo AS tipo FROM tb_sub_grupo ORDER BY 1`),
  formas: consulta(`SELECT co_grupo || co_sub_grupo || co_forma_organizacao AS id, co_grupo || '.' || co_sub_grupo || '.' || co_forma_organizacao || ' ' || no_forma_organizacao AS texto,
    co_grupo || co_sub_grupo AS tipo FROM tb_forma_organizacao ORDER BY 1`),
  financiamentos: consulta(`SELECT co_financiamento AS id, no_financiamento AS texto FROM tb_financiamento ORDER BY 1`),
  modalidades: consulta(`SELECT co_modalidade AS id, no_modalidade AS texto FROM tb_modalidade ORDER BY 1`),
  registros: consulta(`SELECT co_registro AS id, no_registro AS texto FROM tb_registro ORDER BY 1`)
});

// ---------------------------------------------------------------- busca geral (página inicial)
export function buscaGeral(texto) {
  const d = digitos(texto), nome = contem('no_procedimento', texto), q = String(texto ?? '').trim();
  const porCodigo = d.length >= 2 && /^[\d.\-\s]+$/.test(q);
  const cid = q.replace('.', '').toUpperCase();
  const cidNome = contem('no_cid', texto), tussNome = contem('no_tuss', texto);
  return {
    procedimentos: consulta(`SELECT co_procedimento, no_procedimento, vl_sh, vl_sp, vl_sa FROM tb_procedimento
      WHERE substr(co_procedimento,1,2) <> '07' AND (${porCodigo ? 'co_procedimento LIKE ?' : nome.sql})
      ORDER BY no_procedimento LIMIT ${LIMITE_SUGESTOES}`, porCodigo ? [d + '%'] : nome.valores),
    opmes: consulta(`SELECT co_procedimento, no_procedimento, vl_sh, vl_sa FROM tb_procedimento
      WHERE substr(co_procedimento,1,2) = '07' AND (${porCodigo ? 'co_procedimento LIKE ?' : nome.sql})
      ORDER BY no_procedimento LIMIT ${LIMITE_SUGESTOES}`, porCodigo ? [d + '%'] : nome.valores),
    cids: consulta(`SELECT co_cid, no_cid, (SELECT count(DISTINCT co_procedimento) FROM rl_procedimento_cid r WHERE r.co_cid = c.co_cid) AS procedimentos
      FROM tb_cid c WHERE co_cid LIKE ? OR (${cidNome.sql}) ORDER BY co_cid LIMIT ${LIMITE_SUGESTOES}`, [cid + '%', ...cidNome.valores]),
    tuss: consulta(`SELECT co_tuss, any_value(no_tuss) AS no_tuss, count(co_procedimento) AS correspondencias FROM tuss_sigtap
      WHERE ${porCodigo ? 'co_tuss LIKE ?' : tussNome.sql} GROUP BY co_tuss ORDER BY co_tuss LIMIT ${LIMITE_SUGESTOES}`, porCodigo ? [d + '%'] : tussNome.valores)
  };
}

// ---------------------------------------------------------------- consulta de procedimentos
// filtros: { texto, grupo, subgrupo, forma, complexidade, modalidade, registro, financiamento } (cada um vazio = todos)
export function procedimentos(f) {
  const termos = [], valores = [];
  const q = String(f.texto ?? '').trim(), d = digitos(q);
  if (q) {
    if (/^[\d.\-\s]+$/.test(q) && d.length) { termos.push('co_procedimento LIKE ?'); valores.push(d + '%'); }
    else { const c = contem("no_procedimento || ' ' || co_procedimento", q); termos.push('(' + c.sql + ')'); valores.push(...c.valores); }
  }
  if (f.forma) { termos.push('co_forma = ?'); valores.push(f.forma); }
  else if (f.subgrupo) { termos.push('co_sub_grupo = ?'); valores.push(f.subgrupo); }
  else if (f.grupo) { termos.push('co_grupo = ?'); valores.push(f.grupo); }
  if (f.complexidade) { termos.push('tp_complexidade = ?'); valores.push(f.complexidade); }
  if (f.financiamento) { termos.push('co_financiamento = ?'); valores.push(f.financiamento); }
  if (f.modalidade) { termos.push("(',' || cod_modalidades || ',') LIKE ?"); valores.push('%,' + f.modalidade + ',%'); }
  if (f.registro) { termos.push("(',' || registros || ',') LIKE ?"); valores.push('%,' + f.registro + ',%'); }
  return { lista: consulta(`SELECT ${COLUNAS_LISTA} FROM (${PROCEDIMENTO}) ${termos.length ? 'WHERE ' + termos.join(' AND ') : ''} ORDER BY co_procedimento`, valores) };
}

// ---------------------------------------------------------------- detalhamento de um procedimento
export function procedimento(codigo) {
  const c = [codigo];
  return {
    base: consulta(`SELECT * FROM (${PROCEDIMENTO}) WHERE co_procedimento = ?`, c),
    descricao: consulta('SELECT ds_procedimento FROM tb_descricao WHERE co_procedimento = ?', c),
    cids: consulta(`SELECT r.co_cid, c.no_cid, r.st_principal FROM rl_procedimento_cid r LEFT JOIN tb_cid c ON c.co_cid = r.co_cid
      WHERE r.co_procedimento = ? ORDER BY r.co_cid`, c),
    ocupacoes: consulta(`SELECT r.co_ocupacao, o.no_ocupacao FROM rl_procedimento_ocupacao r LEFT JOIN tb_ocupacao o ON o.co_ocupacao = r.co_ocupacao
      WHERE r.co_procedimento = ? ORDER BY r.co_ocupacao`, c),
    habilitacoes: consulta(`SELECT r.co_habilitacao, h.no_habilitacao, r.nu_grupo_habilitacao, g.no_grupo_habilitacao, g.ds_grupo_habilitacao
      FROM rl_procedimento_habilitacao r LEFT JOIN tb_habilitacao h ON h.co_habilitacao = r.co_habilitacao
      LEFT JOIN tb_grupo_habilitacao g ON g.nu_grupo_habilitacao = r.nu_grupo_habilitacao
      WHERE r.co_procedimento = ? ORDER BY r.co_habilitacao, r.nu_grupo_habilitacao`, c),
    incrementos: consulta(`SELECT r.co_habilitacao, h.no_habilitacao, r.vl_percentual_sh, r.vl_percentual_sp, r.vl_percentual_sa
      FROM rl_procedimento_incremento r LEFT JOIN tb_habilitacao h ON h.co_habilitacao = r.co_habilitacao WHERE r.co_procedimento = ? ORDER BY r.co_habilitacao`, c),
    leitos: consulta(`SELECT r.co_tipo_leito, t.no_tipo_leito FROM rl_procedimento_leito r LEFT JOIN tb_tipo_leito t ON t.co_tipo_leito = r.co_tipo_leito
      WHERE r.co_procedimento = ? ORDER BY 1`, c),
    servicos: consulta(`SELECT r.co_servico, s.no_servico, r.co_classificacao, sc.no_classificacao FROM rl_procedimento_servico r
      LEFT JOIN tb_servico s ON s.co_servico = r.co_servico
      LEFT JOIN tb_servico_classificacao sc ON sc.co_servico = r.co_servico AND sc.co_classificacao = r.co_classificacao
      WHERE r.co_procedimento = ? ORDER BY 1, 3`, c),
    atributos: consulta(`SELECT r.co_detalhe, d.no_detalhe, dd.ds_detalhe FROM rl_procedimento_detalhe r LEFT JOIN tb_detalhe d ON d.co_detalhe = r.co_detalhe
      LEFT JOIN tb_descricao_detalhe dd ON dd.co_detalhe = r.co_detalhe WHERE r.co_procedimento = ? ORDER BY 1`, c),
    regras: consulta(`SELECT r.co_regra_condicionada, t.no_regra_condicionada, t.ds_regra_condicionada FROM rl_procedimento_regra_cond r
      LEFT JOIN tb_regra_condicionada t ON t.co_regra_condicionada = r.co_regra_condicionada WHERE r.co_procedimento = ? ORDER BY 1`, c),
    compativeis: compativeis(codigo),
    tuss: consulta(`SELECT co_tuss, no_tuss, grau_equivalencia, grau_observacao, status, no_procedimento_mapeado FROM tuss_sigtap
      WHERE co_procedimento = ? ORDER BY grau_equivalencia NULLS LAST, co_tuss`, c),
    // Onde ele aparece como compatível de outro procedimento (ex.: uma OPME e os procedimentos principais que a aceitam).
    usadoEm: consulta(`SELECT r.co_procedimento_principal AS co_procedimento, p.no_procedimento, r.co_registro_principal, rp.no_registro AS no_registro_principal,
        r.co_registro_compativel, rc.no_registro AS no_registro_compativel, r.tp_compatibilidade, r.qt_permitida, p.vl_sh, p.vl_sp, p.vl_sa
      FROM rl_procedimento_compativel r JOIN tb_procedimento p ON p.co_procedimento = r.co_procedimento_principal
      LEFT JOIN tb_registro rp ON rp.co_registro = r.co_registro_principal LEFT JOIN tb_registro rc ON rc.co_registro = r.co_registro_compativel
      WHERE r.co_procedimento_compativel = ? ORDER BY r.co_procedimento_principal, r.co_registro_principal`, c)
  };
}

// Compatibilidades em que o procedimento é o principal, com os dois instrumentos de registro e a quantidade permitida.
export const compativeis = codigo => consulta(`
  SELECT r.co_procedimento_compativel AS co_procedimento, p.no_procedimento, r.co_registro_principal, rp.no_registro AS no_registro_principal,
    r.co_registro_compativel, rc.no_registro AS no_registro_compativel, r.tp_compatibilidade, r.qt_permitida,
    p.vl_sh, p.vl_sp, p.vl_sa, p.qt_maxima_execucao, substr(r.co_procedimento_compativel,1,2) = '07' AS opme
  FROM rl_procedimento_compativel r JOIN tb_procedimento p ON p.co_procedimento = r.co_procedimento_compativel
  LEFT JOIN tb_registro rp ON rp.co_registro = r.co_registro_principal LEFT JOIN tb_registro rc ON rc.co_registro = r.co_registro_compativel
  WHERE r.co_procedimento_principal = ? ORDER BY r.co_registro_principal, r.tp_compatibilidade, r.co_procedimento_compativel`, [codigo]);

// ---------------------------------------------------------------- simulador
// Procedimentos que podem ser principais em AIH ou APAC, com a contagem de OPMEs compatíveis em cada instrumento.
export function simuladorBusca(texto) {
  const q = String(texto ?? '').trim(), d = digitos(q), porCodigo = /^[\d.\-\s]+$/.test(q) && d.length > 0;
  const nome = contem('p.no_procedimento', q);
  return { lista: consulta(`
    SELECT p.co_procedimento, p.no_procedimento, p.vl_sh, p.vl_sp, p.vl_sa,
      bool_or(r.co_registro = '${INSTRUMENTOS.AIH.registroPrincipal}') AS aih, bool_or(r.co_registro = '${INSTRUMENTOS.APAC.registroPrincipal}') AS apac,
      (SELECT count(DISTINCT c.co_procedimento_compativel) FROM rl_procedimento_compativel c WHERE c.co_procedimento_principal = p.co_procedimento
        AND substr(c.co_procedimento_compativel,1,2) = '07' AND c.co_registro_principal IN ('03','06')) AS opmes
    FROM tb_procedimento p JOIN rl_procedimento_registro r ON r.co_procedimento = p.co_procedimento AND r.co_registro IN ('03','06')
    WHERE ${q ? (porCodigo ? 'p.co_procedimento LIKE ?' : nome.sql) : 'TRUE'}
    GROUP BY ALL ORDER BY opmes DESC, p.no_procedimento LIMIT 40`, q ? (porCodigo ? [d + '%'] : nome.valores) : []) };
}

// Tudo o que o simulador precisa de um procedimento principal: valores, instrumentos, OPMEs por instrumento,
// pares excludentes entre essas OPMEs, exceções e requisitos (tipo 5 entre OPMEs).
export function simulador(codigo) {
  const c = [codigo];
  const opmesDoPrincipal = `SELECT co_procedimento_compativel FROM rl_procedimento_compativel WHERE co_procedimento_principal = ? AND substr(co_procedimento_compativel,1,2) = '07'`;
  return {
    base: consulta(`SELECT * FROM (${PROCEDIMENTO}) WHERE co_procedimento = ?`, c),
    opmes: consulta(`
      SELECT CASE r.co_registro_principal WHEN '03' THEN 'AIH' WHEN '06' THEN 'APAC' END AS instrumento, r.co_registro_compativel,
        o.co_procedimento, o.no_procedimento, o.vl_sh, o.vl_sa, o.qt_maxima_execucao, r.qt_permitida, r.tp_compatibilidade
      FROM rl_procedimento_compativel r JOIN tb_procedimento o ON o.co_procedimento = r.co_procedimento_compativel
      WHERE r.co_procedimento_principal = ? AND substr(r.co_procedimento_compativel,1,2) = '07'
        AND ((r.co_registro_principal = '03' AND r.co_registro_compativel = '04') OR (r.co_registro_principal = '06' AND r.co_registro_compativel = '07'))
        AND r.tp_compatibilidade IN ('1','5')
      ORDER BY o.no_procedimento`, c),
    // Pares de itens que se excluem (tipo 2), com o registro de cada lado: o par só vale no instrumento do registro (04 AIH, 07 APAC).
    excludentes: consulta(`
      SELECT co_procedimento_principal AS a, co_procedimento_compativel AS b, co_registro_principal AS registro FROM rl_procedimento_compativel
      WHERE tp_compatibilidade = '2' AND co_registro_principal = co_registro_compativel AND co_registro_principal IN ('04','07')
        AND co_procedimento_principal IN (${opmesDoPrincipal}) AND co_procedimento_compativel IN (${opmesDoPrincipal})`, [codigo, codigo]),
    // Procedimentos secundários (AIH: registros 03 e 05) e especiais não-OPME (AIH: 04, como diárias); APAC: registro 07 fora do grupo 07.
    secundarios: consulta(`
      SELECT CASE r.co_registro_principal WHEN '03' THEN 'AIH' WHEN '06' THEN 'APAC' END AS instrumento, min(r.co_registro_compativel) AS registro,
        o.co_procedimento, o.no_procedimento, o.vl_sh, o.vl_sp, o.vl_sa, o.qt_maxima_execucao, max(r.qt_permitida) AS qt_permitida, min(r.tp_compatibilidade) AS tp_compatibilidade
      FROM rl_procedimento_compativel r JOIN tb_procedimento o ON o.co_procedimento = r.co_procedimento_compativel
      WHERE r.co_procedimento_principal = ? AND substr(r.co_procedimento_compativel,1,2) <> '07' AND r.tp_compatibilidade IN ('1','3','4','5')
        AND ((r.co_registro_principal = '03' AND r.co_registro_compativel IN ('03','04','05')) OR (r.co_registro_principal = '06' AND r.co_registro_compativel = '07'))
      GROUP BY ALL ORDER BY o.no_procedimento`, c),
    excludentesSec: consulta(`
      WITH sec AS (SELECT DISTINCT co_procedimento_compativel AS c FROM rl_procedimento_compativel WHERE co_procedimento_principal = ? AND substr(co_procedimento_compativel,1,2) <> '07'
        AND tp_compatibilidade IN ('1','3','4','5') AND ((co_registro_principal = '03' AND co_registro_compativel IN ('03','04','05')) OR (co_registro_principal = '06' AND co_registro_compativel = '07')))
      SELECT DISTINCT co_procedimento_principal AS a, co_procedimento_compativel AS b, co_registro_principal AS registro FROM rl_procedimento_compativel
      WHERE tp_compatibilidade = '2' AND co_registro_principal IN ('03','04','05','07') AND co_registro_compativel IN ('03','04','05','07')
        AND co_procedimento_principal IN (SELECT c FROM sec) AND co_procedimento_compativel IN (SELECT c FROM sec)`, c),
    excecoes: consulta(`SELECT * FROM rl_excecao_compatibilidade WHERE co_procedimento_restricao = ?`, c),
    requisitos: consulta(`
      SELECT co_procedimento_principal AS de, co_procedimento_compativel AS para, co_registro_principal AS registro FROM rl_procedimento_compativel
      WHERE tp_compatibilidade = '5' AND co_registro_principal = co_registro_compativel AND co_registro_principal IN ('04','07')
        AND co_procedimento_principal IN (${opmesDoPrincipal})`, c),
    incrementos: procedimento(codigo).incrementos
  };
}

// ---------------------------------------------------------------- CID
export function cidBusca(texto) {
  const q = String(texto ?? '').trim(), cod = q.replace('.', '').toUpperCase(), nome = contem('c.no_cid', q);
  return { lista: consulta(`SELECT c.co_cid, c.no_cid, count(DISTINCT r.co_procedimento) AS procedimentos,
      count(DISTINCT r.co_procedimento) FILTER (WHERE r.st_principal = 'S') AS como_principal
    FROM tb_cid c LEFT JOIN rl_procedimento_cid r ON r.co_cid = c.co_cid
    WHERE ${q ? `(c.co_cid LIKE ? OR (${nome.sql}))` : 'FALSE'} GROUP BY c.co_cid, c.no_cid ORDER BY (c.co_cid LIKE ?) DESC, c.co_cid LIMIT 60`,
    q ? [cod + '%', ...nome.valores, cod + '%'] : [cod + '%']) };
}
export function cid(codigo) {
  return {
    base: consulta('SELECT * FROM tb_cid WHERE co_cid = ?', [codigo]),
    procedimentos: consulta(`SELECT r.st_principal, x.co_procedimento, x.no_procedimento, x.vl_sh, x.vl_sp, x.vl_sa, x.instrumentos, x.registros, x.modalidades, x.tp_complexidade
      FROM rl_procedimento_cid r JOIN (${PROCEDIMENTO}) x ON x.co_procedimento = r.co_procedimento WHERE r.co_cid = ? ORDER BY x.co_procedimento`, [codigo])
  };
}

// ---------------------------------------------------------------- OPME
export function opmeBusca(texto) {
  const q = String(texto ?? '').trim(), d = digitos(q), porCodigo = /^[\d.\-\s]+$/.test(q) && d.length > 0, nome = contem('o.no_procedimento', q);
  return { lista: consulta(`SELECT o.co_procedimento, o.no_procedimento, o.vl_sh, o.vl_sa, o.qt_maxima_execucao, f.no_forma_organizacao,
      (SELECT count(DISTINCT r.co_procedimento_principal) FROM rl_procedimento_compativel r WHERE r.co_procedimento_compativel = o.co_procedimento
        AND r.co_registro_principal IN ('03','06')) AS principais,
      (SELECT string_agg(t.no_registro, ', ' ORDER BY t.co_registro) FROM rl_procedimento_registro x JOIN tb_registro t ON t.co_registro = x.co_registro
        WHERE x.co_procedimento = o.co_procedimento) AS instrumentos
    FROM tb_procedimento o LEFT JOIN tb_forma_organizacao f ON f.co_grupo = '07' AND f.co_sub_grupo = substr(o.co_procedimento,3,2) AND f.co_forma_organizacao = substr(o.co_procedimento,5,2)
    WHERE substr(o.co_procedimento,1,2) = '07' AND ${q ? (porCodigo ? 'o.co_procedimento LIKE ?' : nome.sql) : 'TRUE'}
    ORDER BY o.co_procedimento`, q ? (porCodigo ? [d + '%'] : nome.valores) : []) };
}

// ---------------------------------------------------------------- CBO e habilitações
export function ocupacaoBusca(texto) {
  const q = String(texto ?? '').trim(), nome = contem('o.no_ocupacao', q), cod = q.toUpperCase();
  return { lista: consulta(`SELECT o.co_ocupacao, o.no_ocupacao, count(r.co_procedimento) AS procedimentos FROM tb_ocupacao o
    LEFT JOIN rl_procedimento_ocupacao r ON r.co_ocupacao = o.co_ocupacao
    WHERE ${q ? `(o.co_ocupacao LIKE ? OR (${nome.sql}))` : 'TRUE'} GROUP BY ALL ORDER BY o.co_ocupacao LIMIT 200`, q ? [cod + '%', ...nome.valores] : []) };
}
export const procedimentosDaOcupacao = codigo => ({
  base: consulta('SELECT * FROM tb_ocupacao WHERE co_ocupacao = ?', [codigo]),
  procedimentos: consulta(`SELECT ${COLUNAS_LISTA} FROM (${PROCEDIMENTO}) WHERE co_procedimento IN (SELECT co_procedimento FROM rl_procedimento_ocupacao WHERE co_ocupacao = ?)
    ORDER BY co_procedimento`, [codigo])
});
export function habilitacaoBusca(texto) {
  const q = String(texto ?? '').trim(), nome = contem('h.no_habilitacao', q);
  return { lista: consulta(`SELECT h.co_habilitacao, h.no_habilitacao,
      (SELECT count(DISTINCT co_procedimento) FROM rl_procedimento_habilitacao r WHERE r.co_habilitacao = h.co_habilitacao) AS procedimentos,
      (SELECT count(DISTINCT co_procedimento) FROM rl_procedimento_incremento r WHERE r.co_habilitacao = h.co_habilitacao) AS incrementos
    FROM tb_habilitacao h WHERE ${q ? `(h.co_habilitacao LIKE ? OR (${nome.sql}))` : 'TRUE'} ORDER BY h.co_habilitacao`,
    q ? [digitos(q) + '%', ...nome.valores] : []) };
}
export const habilitacao = codigo => ({
  base: consulta('SELECT * FROM tb_habilitacao WHERE co_habilitacao = ?', [codigo]),
  procedimentos: consulta(`SELECT r.nu_grupo_habilitacao, g.no_grupo_habilitacao, g.ds_grupo_habilitacao, x.co_procedimento, x.no_procedimento, x.vl_sh, x.vl_sp, x.vl_sa, x.instrumentos
    FROM rl_procedimento_habilitacao r JOIN (${PROCEDIMENTO}) x ON x.co_procedimento = r.co_procedimento
    LEFT JOIN tb_grupo_habilitacao g ON g.nu_grupo_habilitacao = r.nu_grupo_habilitacao WHERE r.co_habilitacao = ? ORDER BY x.co_procedimento, r.nu_grupo_habilitacao`, [codigo]),
  incrementos: consulta(`SELECT r.co_procedimento, p.no_procedimento, r.vl_percentual_sh, r.vl_percentual_sp, r.vl_percentual_sa, p.vl_sh, p.vl_sp, p.vl_sa
    FROM rl_procedimento_incremento r JOIN tb_procedimento p ON p.co_procedimento = r.co_procedimento WHERE r.co_habilitacao = ? ORDER BY 1`, [codigo])
});

// ---------------------------------------------------------------- navegação por grupos
export const grupos = () => ({
  arvore: consulta(`SELECT substr(co_procedimento,1,2) AS g, substr(co_procedimento,3,2) AS s, substr(co_procedimento,5,2) AS f, count(*) AS n
    FROM tb_procedimento GROUP BY ALL ORDER BY ALL`),
  nomes: consulta(`SELECT 'g' AS nivel, co_grupo AS id, no_grupo AS nome FROM tb_grupo
    UNION ALL SELECT 's', co_grupo || co_sub_grupo, no_sub_grupo FROM tb_sub_grupo
    UNION ALL SELECT 'f', co_grupo || co_sub_grupo || co_forma_organizacao, no_forma_organizacao FROM tb_forma_organizacao`)
});
export const procedimentosDaForma = forma => ({
  lista: consulta(`SELECT ${COLUNAS_LISTA} FROM (${PROCEDIMENTO}) WHERE co_forma = ? ORDER BY co_procedimento`, [forma])
});

// ---------------------------------------------------------------- TUSS
export function tussBusca(texto) {
  const q = String(texto ?? '').trim(), d = digitos(q), porCodigo = /^[\d.\-\s]+$/.test(q) && d.length > 0;
  const nome = contem("coalesce(t.no_tuss,'') || ' ' || coalesce(p.no_procedimento, t.no_procedimento_mapeado, '')", q);
  return { lista: consulta(`SELECT t.co_tuss, t.no_tuss, t.co_procedimento, coalesce(p.no_procedimento, t.no_procedimento_mapeado) AS no_procedimento,
      p.co_procedimento IS NOT NULL AS vigente, t.grau_equivalencia, t.grau_observacao, t.status
    FROM tuss_sigtap t LEFT JOIN tb_procedimento p ON p.co_procedimento = t.co_procedimento
    WHERE ${q ? (porCodigo ? '(t.co_tuss LIKE ? OR t.co_procedimento LIKE ?)' : nome.sql) : 'TRUE'}
    ORDER BY t.co_tuss, t.co_procedimento LIMIT 2000`, q ? (porCodigo ? [d + '%', d + '%'] : nome.valores) : []) };
}
