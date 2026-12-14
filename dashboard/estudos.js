// Configuração dos estudos que usam o motor genérico (APS e MAC): quais Parquets, como nomear as tabelas no DuckDB e quais consultas rodar.
import { TABELAS_APS, OPCIONAIS_APS, COLUNAS_APS, inicialAPS, consultasAPS, consultasOpcoesAPS } from './modelo-aps.js';
import { TABELAS_SIGTAP } from './sigtap/consultas.js';
import { TABELAS_MAC, OPCIONAIS_MAC, COLUNAS_MAC, inicialMAC, consultasMAC, consultasOpcoesMAC } from './modelo-mac.js';

export const ESTUDOS = {
  aps: {
    tabelas: Object.fromEntries(TABELAS_APS.map(t => [t, t])),
    // Tabelas que podem faltar no município: entram vazias (0 linhas é resultado válido).
    opcionais: Object.fromEntries(Object.entries(OPCIONAIS_APS).map(([nome, vazio]) => [nome, { apelido: nome, vazio }])),
    colunas: COLUNAS_APS, inicial: inicialAPS, consultas: consultasAPS, opcoes: consultasOpcoesAPS
  },
  mac: {
    tabelas: Object.fromEntries(Object.entries(TABELAS_MAC).filter(([nome]) => !(nome in OPCIONAIS_MAC))),
    opcionais: Object.fromEntries(Object.entries(OPCIONAIS_MAC).map(([nome, vazio]) => [nome, { apelido: TABELAS_MAC[nome], vazio }])),
    colunas: Object.fromEntries(Object.entries(COLUNAS_MAC).map(([nome, cols]) => [TABELAS_MAC[nome], cols])),
    inicial: inicialMAC, consultas: consultasMAC, opcoes: consultasOpcoesMAC
  },
  // Tabela SIGTAP (nacional, só a competência vigente): as telas montam as próprias consultas (sigtap/consultas.js).
  sigtap: { tabelas: Object.fromEntries(TABELAS_SIGTAP.map(t => [t, t])), opcionais: {}, colunas: {}, inicial: {}, consultas: {}, opcoes: () => ({}) }
};
