// Tabela de municípios brasileiros (UF e município) para o cadastro de demandas.
// Vem do R2 como um Parquet único: tools/municipios.parquet (gerado por scripts/gerar_municipios.py), servido pelo Worker em /dados/tools/.
import { parquetReadObjects } from 'hyparquet';

const COLUNAS = ['uf_sigla', 'uf_nome', 'municipio_id', 'municipio_nome'];

// Linhas do Parquet → { opcoes: [[id, nome, UF], …], porId: Map(id → { nome, uf, sigla }) }. Parquet sem as colunas esperadas é erro, não lista vazia.
export async function lerMunicipios(buffer) {
  const linhas = await parquetReadObjects({ file: buffer, columns: COLUNAS });
  if (!linhas.length) throw new Error('a tabela de municípios está vazia');
  for (const c of COLUNAS) if (!(c in linhas[0])) throw new Error('coluna ausente na tabela de municípios: ' + c);
  const porId = new Map(linhas.map(l => [String(l.municipio_id), { nome: l.municipio_nome, uf: l.uf_nome, sigla: l.uf_sigla }]));
  const opcoes = linhas.map(l => [String(l.municipio_id), l.municipio_nome, l.uf_nome]);
  return { opcoes, porId };
}

// Rótulo curto de um município ("Nova Trento/SC"); código fora da tabela aparece como foi salvo.
export const rotuloMunicipio = (porId, id) => { const m = porId?.get(id); return m ? `${m.nome}/${m.sigla}` : id; };

export async function carregarMunicipios(url, signal) {
  let resposta;
  try { resposta = await fetch(url, { signal, cache: 'no-cache' }); } catch (erro) { if (signal?.aborted) throw erro; throw new Error('sem conexão com o servidor'); }
  if (resposta.status === 404) throw new Error('arquivo tools/municipios.parquet não encontrado no R2');
  if (!resposta.ok) throw new Error('HTTP ' + resposta.status);
  return lerMunicipios(await resposta.arrayBuffer());
}
