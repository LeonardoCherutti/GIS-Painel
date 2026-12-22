// Estudos publicados no R2: cada pasta <tipo>/<ibge6>/ com manifest.json é um estudo. O catálogo junta esta lista à sua,
// então um município novo aparece sem editar nem republicar o painel.
import { parquetReadObjects } from 'hyparquet';
import { decompress } from 'fzstd';

// pasta no R2 → tipo no catálogo.
const PASTAS = { aps: 'aps', mac: 'mac', monitoramento: 'mon' };
// Tabela e coluna de onde sai o período do cartão.
const PERIODO = { aps: 'dim_competencia_APS', monitoramento: 'dim_competencia' };

// Os Parquets do estudo vêm em ZSTD, que o hyparquet não abre sozinho.
const lerParquet = async (objeto, colunas) => parquetReadObjects({ file: await objeto.arrayBuffer(), columns: colunas, compressors: { ZSTD: entrada => decompress(entrada) } });

// Cache por instância do Worker; a chave leva a versão dos dados, que muda a cada reenvio.
const periodos = new Map();
let municipios = null;

async function lerMunicipios(env) {
  const objeto = await env.BUCKET.get('tools/municipios.parquet');
  if (!objeto) return new Map();
  if (municipios?.etag !== objeto.httpEtag) {
    const linhas = await lerParquet(objeto, ['ibge6', 'municipio_nome', 'uf_sigla']);
    municipios = { etag: objeto.httpEtag, porId: new Map(linhas.map(l => [String(l.ibge6), l])) };
  }
  return municipios.porId;
}

async function periodoDe(env, pasta, manifesto) {
  const arquivo = (manifesto.arquivos || []).find(a => a.tabela === PERIODO[pasta]);
  if (!arquivo) return null;
  const chave = manifesto.base + arquivo.arquivo;
  if (!periodos.has(chave)) {
    const objeto = await env.BUCKET.get(chave);
    if (!objeto) return null;
    const meses = (await lerParquet(objeto, ['competencia'])).map(l => String(l.competencia)).filter(c => /^\d{6}$/.test(c)).sort();
    periodos.set(chave, meses.length ? `${meses[0]} a ${meses[meses.length - 1]}` : null);
  }
  return periodos.get(chave);
}

async function pastasDe(env, prefixo) {
  const pastas = [];
  let cursor;
  do {
    const r = await env.BUCKET.list({ prefix: prefixo, delimiter: '/', cursor });
    pastas.push(...r.delimitedPrefixes);
    cursor = r.truncated ? r.cursor : undefined;
  } while (cursor);
  return pastas;
}

// Data (AAAA-MM-DD) no horário de Brasília.
const dia = iso => { const t = Date.parse(iso); return Number.isNaN(t) ? null : new Date(t - 3 * 3600e3).toISOString().slice(0, 10); };

export async function listarEstudos(env) {
  const porId = await lerMunicipios(env).catch(erro => { console.error('Tabela de municípios ilegível', erro); return new Map(); });
  const porPasta = await Promise.all(Object.entries(PASTAS).map(async ([pasta, tipo]) => {
    const codigos = (await pastasDe(env, pasta + '/')).map(p => p.slice(pasta.length + 1, -1)).filter(c => /^\d{6}$/.test(c));
    return Promise.all(codigos.map(async ibge => {
      // Um estudo com problema não derruba a lista dos outros.
      try {
        const objeto = await env.BUCKET.get(`${pasta}/${ibge}/manifest.json`);
        if (!objeto) return null; // envio ainda em andamento: o manifesto é o último arquivo a subir
        const manifesto = await objeto.json(), m = porId.get(ibge);
        const titulo = m?.municipio_nome || ibge, uf = m?.uf_sigla || '', data = dia(manifesto.gerado_em);
        const periodo = await periodoDe(env, pasta, manifesto).catch(erro => { console.error('Período ilegível', pasta, ibge, erro); return null; });
        return { tipo, id: `${tipo}-${ibge}`, ibge, titulo, uf, subtitulo: uf ? `${titulo} · ${uf}` : titulo, periodo, gerado: data, publicado: data };
      } catch (erro) {
        console.error('Estudo ilegível', pasta, ibge, erro);
        return null;
      }
    }));
  }));
  return porPasta.flat().filter(Boolean);
}
