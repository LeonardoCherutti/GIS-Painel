// Opções fixas das demandas e funções de texto. Os ids são os mesmos validados no Worker (worker/demandas.js).
import { NOMES_PAINEL } from './catalogo.js';

export const TIPOS = [['prospeccao', 'Prospecção'], ['desenvolvimento', 'Desenvolvimento']];
export const MODELOS = Object.entries(NOMES_PAINEL);
export const PRIORIDADES = [['baixa', 'Baixa'], ['media', 'Média'], ['alta', 'Alta']];
export const STATUS = [['a_fazer', 'A fazer'], ['em_andamento', 'Em andamento'], ['aguardando_retorno', 'Aguardando retorno'], ['em_revisao', 'Em revisão'], ['concluida', 'Concluída'], ['cancelada', 'Cancelada']];
export const ENCERRADOS = ['concluida', 'cancelada'];

const rotulo = (lista, id) => lista.find(x => x[0] === id)?.[1] ?? id;
export const rotuloTipo = id => rotulo(TIPOS, id), rotuloPrioridade = id => rotulo(PRIORIDADES, id), rotuloStatus = id => rotulo(STATUS, id), rotuloModelo = id => rotulo(MODELOS, id);
export const estaAberta = d => !ENCERRADOS.includes(d.status);

// "2026-12-30" → "30/12/2026" (sem passar por Date: evita deslocar o dia pelo fuso).
export const dataBr = iso => iso ? iso.slice(0, 10).split('-').reverse().join('/') : '';
export const dataHoraBr = iso => iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';
export const hojeIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const atrasada = d => !!d.prazo && estaAberta(d) && d.prazo < hojeIso();

// Prospecção não tem título digitado: o nome da demanda vem dos modelos e dos municípios ("Estudo APS e MAC · Nova Trento/SC +2").
export function tituloDaDemanda(d, rotuloDoMunicipio) {
  if (d.tipo === 'desenvolvimento') return d.titulo;
  const modelos = d.modelos.map(rotuloModelo), m = d.municipios.map(rotuloDoMunicipio);
  return `Estudo ${modelos.length > 1 ? modelos.slice(0, -1).join(', ') + ' e ' + modelos.at(-1) : modelos[0]} · ${m.slice(0, 2).join(', ')}${m.length > 2 ? ` +${m.length - 2}` : ''}`;
}
