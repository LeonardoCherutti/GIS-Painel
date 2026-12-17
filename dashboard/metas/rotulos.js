// Opções fixas de problemas e metas e funções de texto. Os ids são os mesmos validados no Worker (worker/metas.js).
export const SETORES = [['faturamento', 'Faturamento'], ['cnes', 'CNES'], ['gestao', 'Gestão'], ['regulacao', 'Regulação'], ['atencao_primaria', 'Atenção primária'],
  ['media_alta_complexidade', 'Média e alta complexidade'], ['vigilancia', 'Vigilância em saúde'], ['assistencia_farmaceutica', 'Assistência farmacêutica'],
  ['financeiro', 'Financeiro e orçamento'], ['recursos_humanos', 'Recursos humanos'], ['infraestrutura', 'Infraestrutura'], ['outros', 'Outros']];
export const PRIORIDADES = [['alta', 'Alta'], ['media', 'Média'], ['baixa', 'Baixa']];
export const ESTADOS_PROBLEMA = [['aberto', 'Em aberto'], ['em_andamento', 'Em andamento'], ['resolvido', 'Resolvido'], ['cancelado', 'Cancelado']];
export const ESTADOS_META = [['pendente', 'Pendente'], ['em_andamento', 'Em andamento'], ['atingida', 'Atingida'], ['nao_atingida', 'Não atingida']];
export const SENTIDOS = [['maior', 'Subir até o alvo (atingida com valor ≥ alvo)'], ['menor', 'Cair até o alvo (atingida com valor ≤ alvo)']];

const rotulo = (lista, id) => lista.find(x => x[0] === id)?.[1] ?? id;
export const rotuloSetor = id => rotulo(SETORES, id), rotuloPrioridade = id => rotulo(PRIORIDADES, id);
export const rotuloEstadoProblema = id => rotulo(ESTADOS_PROBLEMA, id), rotuloEstadoMeta = id => rotulo(ESTADOS_META, id);
export const ordemPrioridade = id => ({ alta: 0, media: 1, baixa: 2 })[id] ?? 3;

export const ENCERRADOS_PROBLEMA = ['resolvido', 'cancelado'];
export const hojeIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// "2026-12-30" → "30/12/2026" (sem passar por Date: evita deslocar o dia pelo fuso).
export const dataBr = iso => iso ? iso.slice(0, 10).split('-').reverse().join('/') : '';
// "202610" → "10/2026".
export const competenciaBr = c => c ? `${String(c).slice(4)}/${String(c).slice(0, 4)}` : '';
