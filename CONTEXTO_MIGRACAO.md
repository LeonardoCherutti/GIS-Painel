# Contexto para a próxima sessão: corrigir o painel Monitoramento e migrar os dados para R2 próprio

Compilado em 02/12/2026, ao fim de uma sessão do Claude Code no repositório `Pipelines`. Este arquivo é passagem de contexto e
pode ser apagado quando o trabalho terminar.

> Nota (10/12/2026): este documento é histórico. A publicação no GitHub Pages por GitHub Actions, prevista aqui, foi abandonada: o painel é publicado como Worker no Cloudflare (`wrangler.jsonc`) e o workflow `pages.yml` foi removido.

> Nota (17/12/2026): as 50 tabelas citadas aqui passaram a 48; `dim_problema` e `fato_meta` saíram, porque metas e problemas agora são cadastrados no painel (ver `README.md`, seção "Metas e problemas do município").

## 1. Objetivo

Reconstruir o painel **Monitoramento** (hoje no Power BI) neste repositório, com React + Apache ECharts + DuckDB-Wasm + Parquet,
**com paridade de resultados com o Power BI**, e:

- ler os **50 Parquets canônicos** do Monitoramento, sem tabelas agregadas próprias;
- hospedar os Parquets num **bucket Cloudflare R2 do usuário**, sem depender do ChatGPT Sites;
- fazer o build e a publicação no **GitHub Pages por GitHub Actions**, sem versionar os arquivos de build.

O código atual foi escrito pelo ChatGPT, que não seguiu a especificação: ver a seção 4.

## 2. Onde está a especificação (somente leitura, no outro repositório)

Raiz: `C:\Users\leona\Documents\GitHub\Pipelines\docs\migracao-powerbi\`. Ordem de leitura:

| Arquivo | Para quê |
|---|---|
| `RELATORIO_TECNICO_MIGRACAO_POWERBI.md` | visão geral, classificação (Confirmado / Inferido / Não identificado / Não aplicável), limitações |
| `especificacao/06-parquets-por-tela.md` | **de quais Parquets cada tela lê** e o que fazer quando faltam ou estão vazios |
| `especificacao/03-monitoramento.md` | cada página: objetivo, visuais, relações do modelo que precisam ser reproduzidas |
| `especificacao/02-dax-para-sql.md` | regras de tradução DAX → SQL (BLANK, DIVIDE, CALCULATE, RANKX, HASONEVALUE, interseção de filtros) |
| `especificacao/01-arquitetura.md` | arquitetura alvo: estado de filtros, interações, estratégia de consulta |
| `medidas_dax.md`, seção "Monitoramento (227 medidas)" | DAX original de cada medida |
| `inventario/monitoramento.md` / `.json` | cada visual (posição, campos, filtros, formatação) e o esquema de cada tabela, na seção "Tabelas, colunas e medidas" |
| `filtros_interacoes.md`, seção Monitoramento | segmentadores, interações editadas, drill |
| `design_system.md` | cores, tipografia, formatos de número |
| `plano_validacao.md` + `validacao/piloto_monitoramento/` | como provar paridade; `casos.py` tem o SQL de referência e `dax_resultado.json` o gabarito tirado do Power BI |

Regras que valem para o trabalho:
- O **Power BI é o gabarito**. O que a especificação marca como "Inferido" é hipótese: confirmar antes de tratar como fato.
- Não inventar campos, medidas nem funcionalidades que o Power BI não tem.
- O piloto de paridade passou **18/18 casos (2.466 valores)** para Nova Trento (421150): `validacao/piloto_monitoramento/resultado.md`.
  Use os mesmos casos como teste de regressão das consultas novas.

## 3. Dados de origem

- O pipeline gera `G:\Meu Drive\TABWIN\Dados-SUS\tratados\monitoramento\<ibge6>\*.parquet`: 50 arquivos por município, o
  conjunto que o Power BI lê (parâmetro `PastaDados`). O drive G: (Google Drive) não estava montado na sessão anterior.
  Confirme o acesso antes de começar.
- Municípios com estudo gerado: **421150** Nova Trento SC (o do piloto), **420600** Governador Celso Ramos SC, **500515** Juti MS.
  421150 é o único com todas as tabelas CNES preenchidas. Juti não tem dados SIGTAP da APS.
- A consulta do Power BI só converte tipos (`Table.TransformColumnTypes`), mas **119 colunas do modelo têm nome diferente da
  coluna do Parquet** (nome de exibição definido na coluna do modelo; ex.: `dim_estabelecimento[Estabelecimento]` ←
  `nome_fantasia`). Medidas e visuais usam o nome do modelo. A correspondência coluna do modelo ← coluna do arquivo está em
  `especificacao/06-parquets-por-tela.md` › "Colunas renomeadas" (corrigido em 03/12/2026: a primeira versão deste arquivo dizia
  que não havia renomeação). Colunas de mês são texto (`competencia` AAAAMM).
- Tabela com 0 linhas é resultado válido (município sem aquele dado), não arquivo faltando.
- Projetos Power BI de referência: `C:\Users\leona\Documents\GitHub\Pipelines\geradores\monitoramento\monitoramentos\<UF - Nome - ibge6>\`
  (PBIX e `.projeto/` em PBIP).

As 50 tabelas: `dim_carater, dim_cbo, dim_competencia, dim_complexidade_sia, dim_complexidade_sih, dim_especialidade_leito,
dim_estabelecimento, dim_financiamento, dim_indicador, dim_instrumento, dim_municipio, dim_municipio_destino, dim_municipio_origem,
dim_problema, dim_procedimento, dim_quadrimestre, fato_aih_reprocessamento, fato_alerta, fato_aps_classificacao,
fato_aps_cobertura_oficial, fato_aps_equipe_pagamento, fato_aps_plano, fato_aps_producao, fato_aps_sigtap, fato_aps_suspensao,
fato_cnes_equipamento, fato_cnes_equipe, fato_cnes_estabelecimento, fato_cnes_habilitacao, fato_cnes_leito, fato_cnes_movimento,
fato_cnes_mudanca, fato_cnes_profissional, fato_cnes_resumo, fato_cnes_servico, fato_fluxo, fato_fns_repasse,
fato_indicador_mensal, fato_indicador_resumo, fato_mac_teto_evolucao, fato_mac_teto_portaria, fato_mac_teto_resumo, fato_meta,
fato_populacao, fato_sia, fato_sih, fato_sih_detalhe, fato_sih_rejeitada, fato_sih_servico, fato_sisab_validacao`.

## 4. Diagnóstico do código atual (commit `c70ce92`)

**Dados:**
- `dados/mon-421150/ativo.json` lista 14 tabelas **agregadas** (`producao`, `hospital`, `serie`, `fluxo`, `rejeitadas`,
  `aps_procedimentos`, `aps_mensal`, `aps_profissionais`, `aps_equipes`, `financas_mensal`, `financas_componentes`,
  `financas_teto`, `financas_evolucao`, `alertas_regional`). Quem as cria é `scripts/preparar_monitoramento.py`, a partir dos
  canônicos.
- Lista também 14 dos 50 canônicos, renomeados `fonte_*`: dim_competencia, dim_indicador, dim_municipio, dim_problema,
  fato_alerta, fato_indicador_mensal, fato_indicador_resumo, fato_meta e 6 `fato_cnes_*`. Faltam, entre outros, `fato_sia`,
  `fato_sih`, `fato_sih_detalhe`, `fato_sih_servico`, `fato_fluxo`, `fato_aih_reprocessamento`, `fato_aps_*`,
  `dim_estabelecimento` e `dim_procedimento`.
- O seletor de mês vem de `serie`, não de `dim_competencia`. O de estabelecimento vem de `producao` e `hospital`.
- Os dados foram preparados em 30/11/2026. O município 421150 está fixo no código e em `scripts/build.mjs`.

**Consultas por tela** (conferido pelo ChatGPT e coerente com o código):
- Só Painel e Metas e problemas usam as tabelas previstas.
- Financiamento MAC, Produção ambulatorial, Produção hospitalar, Regionalização, Atenção Primária, Procedimentos da APS,
  Reprocessamentos e os detalhes SIH/SIA/Reprocessamentos AIH usam os agregados.
- CNES usa parte das tabelas.
- Serviços profissionais não consulta `fato_sih_servico`.
- Início não usa `dim_municipio` nem `fato_indicador_resumo`.
- As regras de negócio no `README.md` foram escritas pelo ChatGPT e não são fonte. A fonte é a especificação da seção 2.

**Erros escondidos:**
- Em `dashboard/data.js`, quando uma tabela falha ao carregar (404 ou hash diferente), ela vai para `tabelasAusentes` sem aviso.
- Toda consulta que usa essa tabela devolve `[]`, e a tela mostra "sem dado". Um erro de carregamento fica igual a um município
  sem dado.

**Build e publicação:**
- Não há workflow do GitHub Actions.
- `npm run build` gera `dist/`, e `npm run publish:pages` copia `dist/` para a raiz, que vai para o commit.
- `bi/` tem 31 MB versionados: 19 versões antigas de `app-*.js` (cerca de 1 MB cada, nunca apagadas), `engine.gz` (o wasm do
  DuckDB, 7 MB) e `worker.js`.
- O ChatGPT enviava esses arquivos pela API do GitHub e eles chegavam truncados. Por isso dividiu o bundle em chunks
  (`c70ce92`): contornou o limite, não corrigiu a causa.
- O README diz que os dados "ficam fora do Git", mas `dados/` está versionado.
- Não há R2 nem ChatGPT Sites referenciados no código. Hoje tudo é servido pelo GitHub Pages.

Código-fonte: `dashboard/` (app.jsx, data.js, modelo.js com as consultas, graficos.jsx, páginas `*.jsx`, style.css), cerca de
2.000 linhas; `catalog-template.html` → `index.html` (o catálogo de estudos); `scripts/`.

## 5. Plano combinado

1. **Dados no R2 próprio.**
   - Bucket do usuário, com o prefixo `monitoramento/<ibge6>/<versão>/<tabela>.parquet` e um manifesto por município, que
     lista os 50 arquivos com hash e tamanho.
   - O acesso de leitura é público (domínio próprio ou `r2.dev`), com CORS liberado para a origem do GitHub Pages e
     cabeçalhos `Range` permitidos.
   - Script de envio local (wrangler, rclone ou boto3 com a API S3 do R2): lê a pasta `tratados/monitoramento/<ibge6>`, copia os
     50 Parquets sem transformar nada e gera o manifesto.
   - As credenciais ficam fora do repositório: variáveis de ambiente ou secrets.
   - Tirar `dados/` do Git.
2. **Município como parâmetro.** O catálogo e o app recebem o ibge6 (ex.: `#/mon/421150`). Nada fixo em 421150.
3. **Reescrever as consultas** de cada tela conforme `06-parquets-por-tela.md`, traduzindo as medidas de `medidas_dax.md` segundo
   `02-dax-para-sql.md`. Reproduzir as relações do modelo, inclusive as que não existem (tabelas sem relação não são filtradas).
   Apagar `preparar_monitoramento.py` e os agregados.
4. **Carregamento honesto.**
   - Arquivo ausente ou com hash errado é erro visível.
   - Tabela com 0 linhas leva ao estado vazio.
   - Avaliar a leitura remota por HTTP range em vez de baixar o arquivo inteiro: os arquivos são pequenos, então medir antes
     de decidir.
5. **Build por GitHub Actions.**
   - O workflow roda `npm ci && npm run build` e publica `dist/` no Pages com `actions/upload-pages-artifact` e
     `actions/deploy-pages`. A fonte do Pages passa a ser "GitHub Actions".
   - Tirar `bi/`, `index.html` gerado e `dist/` do Git.
   - A extensão Parquet fixada (`bi/vendor/parquet.duckdb_extension.wasm`, com hash conferido no build) precisa ficar versionada
     ou ser baixada no build.
6. **Paridade.** Rodar os casos de `validacao/piloto_monitoramento/casos.py` contra as consultas novas (DuckDB em Python
   sobre os mesmos Parquets) e comparar com `dax_resultado.json`. Ampliar os casos para cada tela antes de dar a tela por
   pronta.

## 6. Preferências do usuário

- Respostas em português e curtas. Pergunta simples pede resposta de uma linha, com o caminho completo.
- Commit e push só quando ele pedir.
- Não alterar nada no repositório `Pipelines` a partir desta sessão sem combinar antes. A especificação e os templates
  de lá são a referência.

## Estudos APS e MAC (painéis próprios)

- Rotas: `#/aps/<aps-ibge6>/<pagina>` e `#/mac/<mac-ibge6>/<pagina>`; dados em `aps/<ibge6>/` e `mac/<ibge6>/` do R2.
- Código: `dashboard/modelo-aps.js` e `modelo-mac.js` (consultas SQL, espelham as medidas DAX), `estudo-aps.jsx` e `estudo-mac.jsx` (páginas), `estudo.jsx` (casca, filtros, rotas), `estudo-ui.jsx` (Abas, Hierarquia, Arvore), `estudos.js` (registro).
- Testes: `npm run fumaca:aps` e `npm run fumaca:mac` (consultas + renderização, com Parquets locais).
- Municípios sem dados no R2 (modelo obsoleto) foram removidos do catálogo.
- Divergências deliberadas/fiéis ao Power BI: série hospitalar repetida em "Produção MAC aprovada por mês"; tabela Detalhe SIH em produto cartesiano com o SIA; relação SIH_SP só no sentido SIH→SP; BPA-C ignorado; seleções estritas começam no último período.
