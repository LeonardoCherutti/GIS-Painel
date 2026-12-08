# Plano de implementação — Painel APS e Pipeline

**Base:** `Panorama das alterações - reunião 2026-12-05.md` (ids A, B, D, E, F, P) e `Nova navegação.md`.
**Repositórios:** `GIS-Painel` (painel) e `Pipelines` (coleta, tratamento e entrega dos Parquets).
**Data:** 07/12/2026. **Dados de referência:** Natal (240810), versão `4a121185643b` no R2.

---

## 0. Descoberta que muda o plano

O relatório de pagamento do Relatório APS que o pipeline **já baixa hoje**
(`financiamento/pagamento?tipoRelatorio=COMPLETO`) traz 242 campos por parcela. O tratamento usa cerca de 40.
Entre os que ficam de fora estão exatamente os que faltavam para o bloco de maior valor da reunião:

| Campo na resposta | Serve a |
|---|---|
| `vlFixoEsf`, `vlFixoEap` | componente **fixo** (capitação ponderada) |
| `vlVinculoEsf`, `vlVinculoEap`, `vlPagamentoEsfrbVinculoAcomp` | componente **vínculo e acompanhamento territorial** |
| `vlQualidadeEsf`, `vlQualidadeEap`, `vlPagamentoQualidadeEmulti`, `vlQualidadeEsb40hBom`, `vlQualidadeEsb40hOtimo` | componente **qualidade** (e, na saúde bucal, **por classificação**) |
| `vlPagamentoIncentivoPopulacional`, `vlPagamentoIncentivoTransicao` | per capita e transição |
| `dsClassificacaoVinculoEsfEap`, `dsClassificacaoQualidadeEsfEap`, `dsClassificacaoQualidadeEmulti`, `dsClassificacaoQualidadeEsb40h` | classificação **do município na parcela** (ex.: BOM) |
| `dsFaixaIndiceEquidadeEsfEap` | estrato de equidade (ex.: ESTRATO 4) |
| `qtEsf25pcPgto`, `qtEsf50pcPgto`, `qtEsf75pcPgto`, `qtEsf100pcPgto` | equipes pagas a 25%, 50%, 75% e 100% |

**Consequências:**

1. **D3 (cofinanciamento em componentes) sai do bloco "sem dado".** Os valores por componente já vêm na resposta.
   Da Andrea continua faltando só a **lista oficial dos seis componentes da portaria**, para nomear e agrupar; os números existem.
2. **D2 (projeção de perdas) deixa de depender inteiramente da tabela da portaria.** As faixas de 25/50/75/100%
   são o mecanismo da perda: equipe paga abaixo de 100% já é dinheiro deixado na mesa, e o valor por equipe sai da
   divisão do componente pelo número de equipes pagas. A tabela da portaria segue necessária para **projetar** o efeito
   de mudar de classificação (quanto a equipe passaria a receber se subisse de regular para bom), não para medir o que se perde hoje.
3. O painel vai precisar de **duas tabelas novas** vindas do pipeline. Elas são a dependência central deste plano:
   `fato_aps_componente` e `fato_aps_classificacao_parcela` (contrato na seção 2.1).

Com isso o placar do panorama muda: dos 12 itens do bloco "parcial ou sem dado", **D2 e D3 passam a ser possíveis**
(D2 em parte), e sobram 10 realmente bloqueados por fonte externa.

---

# Parte 1 — Painel (GIS-Painel)

## 1.1 Nova navegação: de 11 telas para 5

Hoje: `visao-geral`, `cobertura-e-equipes`, `rede-e-profissionais`, `producao-da-aps`, `produtividade`, `cnes`,
`procedimentos-da-aps`, `vinculo-e-qualidade`, `producao-ambulatorial`, `media-e-alta-complexidade`, `fragilidades`
(`dashboard/estudo-aps.jsx`, mapa `PAGINAS_APS`).

| Nova tela | Rota | Abas internas | Vem de |
|---|---|---|---|
| **Panorama municipal** | `panorama` | — | `visao-geral` reescrita: repasses do período, equipes e classificação, produção, **valor em risco** |
| **Equipes e serviços** | `equipes-e-servicos` | Cobertura e equipes · Rede e profissionais · Cadastro CNES | `cobertura-e-equipes` + `rede-e-profissionais` + `cnes` |
| **Financiamento APS** | `financiamento` | Componentes · Conformidade com a portaria · Média e alta complexidade | `vinculo-e-qualidade` + `media-e-alta-complexidade` + novo |
| **Produção e vigilância** | `producao` | Produção da APS · Procedimentos SIGTAP · Produção ambulatorial · Vigilância em Saúde · Assistência Farmacêutica | `producao-da-aps` + `produtividade` + `procedimentos-da-aps` + `producao-ambulatorial` + duas novas |
| **Fragilidades** | `fragilidades` | — | igual ao atual |

**Padrão de abas:** o mesmo de `estudo-mac.jsx` (componente `Abas` + mapa `ABAS_PAGINA`, aba na URL
`#/aps/<id>/<página>/<aba>`), que é o "como na tela do CNES" pedido pela Andrea. Não há componente novo a escrever.

**Decisões que o documento de navegação não fecha** (recomendação entre parênteses):

- **Produtividade** some como tela e vira um gráfico dentro de *Produção da APS* (é o que está escrito). O filtro
  obrigatório de categoria profissional da tela antiga passa a valer só para aquele gráfico.
- **Produção ambulatorial** não aparece na nova navegação. P6 ficou em aberto na reunião; a Andrea quer manter.
  (Recomendo manter como aba de *Produção e vigilância*, que é também onde a ideia de CESB/CEL/prótese do D10 cabe.)
- **Média e alta complexidade** também não aparece. (Recomendo aba de *Financiamento APS*: é teto e repasse, não produção.)
- **Cadastro CNES** fica, filtrado para o escopo da APS (B7/P2: "filtrar, não apagar").

## 1.2 Onda 1 — Reorganização e rótulos (layout, sem dado novo)

| # | Item | Onde | Ids |
|---|---|---|---|
| 1.1 | Criar as 5 rotas e o mapa de abas; redirecionar as rotas antigas para a nova (links salvos não quebram) | `estudo-aps.jsx`, `estudo.jsx` | B10 |
| 1.2 | Mover os componentes existentes para dentro das abas, sem mexer nas análises | `estudo-aps.jsx` | B10 |
| 1.3 | Referência temporal no título de cada bloco ("competência set/26", "parcela nov/26") | `estudo-aps.jsx` | B2 |
| 1.4 | Nota "últimos 12 meses" na produção e sob os números de procedimentos | `estudo-aps.jsx` | B1 |
| 1.5 | Rotular o teto MAC: `389,66 mi = 430,18 mi − PCEP 40,52 mi`, com o componente visível | `estudo-aps.jsx` | A3 |
| 1.6 | eSF e eAP lado a lado nos gráficos de vínculo e qualidade, com o total das 173 equipes no rótulo | `estudo-aps.jsx` | B5, P1 |
| 1.7 | Botão "ver financeiro" nos cartões de classificação, abrindo o modal (conteúdo na onda 3) | `estudo-aps.jsx`, `estudo-ui.jsx` | B9 |
| 1.8 | Filtro "incluir estabelecimentos privados" e separação por natureza jurídica | `modelo-aps.js`, `estudo-aps.jsx` | B6 |
| 1.9 | Tela CNES filtrada para o escopo da APS | `modelo-aps.js` | B7, P2 |

**Situação em 07/12/2026:** itens **1.1 e 1.2 feitos** (5 telas com abas em `GRUPOS_APS`; links antigos levam à aba equivalente;
Produtividade virou gráfico dentro de Produção da APS, com filtros próprios de tipo de equipe e categoria; *Componentes*,
*Vigilância em Saúde* e *Assistência Farmacêutica* entram como telas "em preparação" com o que mostrarão e do que dependem).
Consultas e renderização de todas as páginas conferidas com os Parquets de Natal (`fumaca:aps`); a casca com as abas
ainda precisa ser conferida no navegador.

Itens **1.3 a 1.8 feitos** (07/12/2026): referência temporal nos blocos (cobertura set/2026, parcela nov/2026 com a competência
CNES 09/2026, quadrimestre 2º Quad/26); nota "últimos 12 meses" na produção e nos procedimentos; teto MAC rotulado
(`R$ 389,66 mi = R$ 430,18 mi − PCEP R$ 40,52 mi`); gráficos de vínculo e qualidade com um tipo de equipe por gráfico, eSF e eAP lado
a lado, cada barra com as equipes válidas e o total de 173 (eSF + eAP) na nota; botão "Ver financeiro" com modal em preparação;
filtro de natureza jurídica (administração pública × prestador privado) em Rede e profissionais e em Produção ambulatorial.
**1.9 (CNES filtrado ao escopo da APS) não foi feito**: a aba Cadastro CNES lê os dados do estudo MAC (outro conjunto de Parquets), então
o painel não tem como cruzar com o escopo do estudo APS; precisa da decisão do P2 (Andrea × Leonardo) sobre o que a tela deve mostrar.

## 1.3 Onda 2 — Análises com os dados que já temos

| # | Item | O que fazer | Ids |
|---|---|---|---|
| 2.1 | **Separar os dois relatórios de procedimentos** | Aba *Procedimentos SIGTAP* = `fato_aps_sigtap` (SIAPS, atendimento da APS com código SIGTAP). Aba *Produção ambulatorial* = `fato_sia_mensal` (DATASUS). Nenhum número de uma aba entra na outra, e cada uma declara a fonte | B8 |
| 2.2 | **Produção hospitalar mensal** | Trocar a série que repete 52,2 mi por `fato_sih_mensal` (22 a 27 mi/mês). Antes, achar a origem do 52,2: nenhum mês da base bate com ele | A5 |
| 2.3 | **Teto MAC 2026 na evolução** | Acrescentar o ano vigente de `fato_mac_teto_resumo` à série de `fato_mac_teto_evolucao`, marcado como "vigente" | A4 |
| 2.4 | **Emendas, SAMU e vigilância** | Seção de financiamento com os três grupos de `fato_fns_repasse` (73,4 mi, 7,4 mi e 25,4 mi), por mês e por finalidade | A6, A7, A8, E2 |
| 2.5 | **Tempo de atendimento por categoria** | `REGRA_PRODUTIVIDADE` passa de valor único a mapa por categoria; odontologia com o dobro. Os demais tempos ficam com o valor atual até a diretoria fixá-los | A2 |
| 2.6 | **Variação mês a mês na dica do repasse** | A dica já mostra o valor por plano; acrescentar a diferença contra a parcela anterior, com sinal | B3 |
| 2.7 | **CBO × produção** | Cruzar `fato_cnes_vinculo` (CBO e carga horária) com `fato_sia_mensal` (CBO e procedimento) para achar profissional que produz fora do que a lotação sugere | A9 |
| 2.8 | **SAMU: valor zero** | Mostrar quantidade e valor em colunas separadas e explicar o zero no rodapé (custeio fixo, sem pagamento por procedimento) | P3, F4 |

## 1.4 Onda 3 — Análises que estreiam com as tabelas novas do pipeline

Dependem de `fato_aps_componente` e `fato_aps_classificacao_parcela` (seção 2.1).

| # | Item | O que mostra | Ids |
|---|---|---|---|
| 3.1 | **Financiamento por componente** | Repasse da parcela aberto em fixo, vínculo, qualidade, per capita, saúde bucal e eMulti, com série mensal | D3 |
| 3.2 | **Conformidade com a portaria** | Para cada componente: classificação da parcela, valor recebido e valor de referência; marca o que está abaixo | D3 |
| 3.3 | **Valor em risco** | Equipes pagas a 25%, 50% e 75% × valor da faixa cheia = perda mensal; acumulada no quadrimestre e no ano | D2 |
| 3.4 | **Modal financeiro da classificação** | O botão da onda 1 passa a abrir o valor que a equipe recebe hoje e o que receberia na faixa acima | B9, E1 |
| 3.5 | **Visitas esperadas por ACS pago** | Já feito (ACS pagos × 700). Revisar o alinhamento parcela × competência CNES quando a tela nova entrar | A1 |

**Preparação da interface (feita já na onda 1, com os dados que existem):** cada bloco das ondas 3 e 4 entra com o
componente final no lugar e estado vazio explicativo ("depende da tabela de valores da portaria"), não comentado no
código. Assim a tela fica pronta e a entrada do dado é só trocar a consulta.

## 1.5 Onda 4 — Depende de fonte externa

| Id | Item | Falta |
|---|---|---|
| D2 (parte) | Projeção de subir de classificação | Tabela de valores por classificação da portaria (Andrea) |
| D4 | IMUT/eMulti: ações interprofissionais e metas | Medida não existe no SIAPS público; metas da nota técnica |
| D5 | Tabela complementar do estado | Fonte estadual (Andrea citou um BI do estado) |
| D6 | Arboviroses e dengue | SINAN ou painel municipal |
| D7 | Subfunções do fundo municipal | Prestação de contas do município |
| D8 | TFD: custo e resultado | Despesa municipal; verificar se há procedimento de TFD no SIA |
| D9 | PPI | Deliberações CIB/CIR |
| D10 | CESB, CEL e laboratório de prótese | Faturamento dessas equipes |

---

# Parte 2 — Pipeline (repositório Pipelines)

Estado atual: app Tk único (`app/geral.py`) com quatro geradores (`geradores/aps`, `mac`, `hospitalar`, `monitoramento`),
biblioteca comum (`comum/`) e três estágios de dados (`downloads/`, `bruto/`, `tratados/<gerador>/<estudo>/`).
O fluxo termina em **gerar o PBIP e publicar no Power BI**, que é o que sai.

## 2.1 Extrações novas e correções de coleta

### (a) Componentes e classificação do pagamento — a mudança de maior valor

Nada novo a baixar: a resposta já está na camada bruta (`bruto/relatorioaps_pagamento/<ibge6>/pagamento_completo_*.json`).
Falta tratar. Duas tabelas novas em `geradores/aps/estudo_aps/tratamento/modelo.py`:

```
fato_aps_componente
  parcela, competencia_cnes, componente, tipo_equipe, valor, equipes_pagas,
  faixa_pagamento (25|50|75|100|NA), valor_por_equipe
  → fixo, vínculo e acompanhamento, qualidade, per capita, transição, saúde bucal, eMulti, implantação

fato_aps_classificacao_parcela
  parcela, competencia_cnes, dimensao (vínculo|qualidade|equidade),
  tipo_equipe (eSF/eAP, eMulti, eSB 40h, eSB ch dif.), classificacao, estrato
```

A soma de `fato_aps_componente` por parcela tem de fechar com `fato_aps_plano` do mesmo mês: vira verificação em
`tratamento/qualidade.py`.

### (b) Procedimentos SIGTAP: as 2 competências que faltam (D1)

`fato_aps_sigtap` cobre 202512–202609; a janela pede até 202611.
Causa no código, em `comum/coletores/siaps_sigtap.py`:

- `publicadas()` lê `/api/public/filtros/competencias` e `coletar()` corta a janela em `max(publicadas)`.
  O mês que o SIAPS ainda não listou **nunca** é tentado, e o arquivo nem existe para o tratamento.
- Se esse endpoint falhar, a exceção sobe e a fonte inteira é perdida. **Hoje (07/12) ele responde HTTP 500**,
  e o endpoint de consulta também: não foi possível confirmar pela API qual é o último mês publicado.

Mudanças:

1. `publicadas()` tolera falha (devolve lista vazia e registra aviso) em vez de derrubar a fonte.
2. Sem lista de publicadas, tentar a janela inteira e guardar o que vier com produção, em vez de não tentar nada.
3. `REVISAR` passa de 2 para 3 meses: o SIAPS recebe registro atrasado, e o mês recém-publicado precisa de uma
   segunda passada.
4. Gravar em cada arquivo mensal se o mês constava da lista de publicadas (`publicada: true|false`), e `fato_aps_sigtap`
   ganha a coluna `preliminar`, para o painel marcar o mês parcial em vez de omiti-lo.

### (c) Vigilância em Saúde e Assistência Farmacêutica (telas novas)

Pendente de identificação da fonte. O que se sabe:

- A parte **financeira** da vigilância já existe: grupo "Vigilância em Saúde" em `fato_fns_repasse` (25,4 mi). Isso
  atende A8 e não depende de coleta nova.
- A parte **assistencial** (casos, arboviroses) e a **assistência farmacêutica** não têm coletor. Os candidatos são
  o SIAPS público (seções fora de Práticas Assistenciais), o BNAFAR/e-SUS AF e o SINAN.
- O portal SIAPS é uma aplicação Angular: a lista de endpoints só sai inspecionando as chamadas de rede do navegador.
  Tentativas às cegas na API devolveram 404 nos caminhos plausíveis.

**Encaminhamento:** abrir o portal no navegador, capturar as chamadas das duas seções e só então escrever os coletores
`comum/coletores/vigilancia.py` e `comum/coletores/assistencia_farmaceutica.py`, no mesmo formato dos atuais
(`Contexto`, `ctx.precisa`, `ctx.gravar`). Até lá as duas abas entram com estado vazio (onda 1).

### (d) Valores por classificação da portaria (D2)

Não é fetch: é tabela de referência. Entra como `recursos/referencias/valores_classificacao_aps.json`
(tipo de equipe × dimensão × classificação → R$/equipe/mês, com a portaria e a vigência), lida pelo tratamento e
publicada como `dim_valor_classificacao`. O arquivo só pode ser preenchido com a portaria que a Andrea vai indicar;
até lá o pipeline publica a tabela vazia e o painel mostra o estado vazio.

## 2.2 Remoção do Power BI

**Atenção, um nome enganoso:** `comum/estabelecimentos/powerbi_typed.py` e a pasta `powerbi_typed/` **não são Power BI**:
são o escritor dos Parquets tipados do MAC e do Hospitalar, e o painel os lê por esse caminho
(`scripts/enviar_r2.py` monta o MAC a partir de `powerbi_typed/sources.json`). **Ficam.** Renomear a pasta é mudança
coordenada com o painel, para outro momento.

### Sai (geração e publicação do Power BI)

| Alvo | Observação |
|---|---|
| `comum/powerbi.py` | publicação e captura do link público |
| `comum/estabelecimentos/publicacao.py`, `geradores/aps/estudo_aps/publicacao.py` | idem, por gerador |
| `geradores/aps/estudo_aps/painel/` (gerar, medidas, modelo_semantico, paginas, pbir) | geração do PBIP |
| `geradores/monitoramento/monitor_sus/painel/` | idem |
| `geradores/aps/estudo_aps/estudo.py`, `comum/estabelecimentos/estudos.py`, `geradores/{mac,hospitalar}/estudo_*/estudos.py` | criação da pasta do estudo a partir do template |
| `geradores/*/powerbi/` (templates, recursos, model-open.json) | exceto `templates/data/sources.json` do MAC e do Hospitalar, que o ETL ainda escreve |
| `geradores/*/tools/*powerbi*`, `publicar_*.ps1`, `pbix_model.ps1`, `modelo_pbi.ps1`, `abrir_estudo.ps1`, `reabrir_pbi.ps1`, `gerar_pbix.ps1`, `importar_modelo.ps1`, `capturar_tela.ps1`, `ctrl_clique.ps1`, `digitar.ps1`, `passar_mouse.ps1` | automação da GUI do Desktop |
| `tools/auditar_powerbi.py`, `tools/limpar_conexoes_powerbi.py`, `tools/documentar_migracao_powerbi.py` | ferramentas de auditoria do PBIX |
| `comum/estabelecimentos/ferramentas/audit_powerbi_*.py`, `validate_typed_powerbi.py` | idem |
| `comum/estabelecimentos/analises.py`, `comum/ui/seletor_analises.py` | "Escolher análises" lê as páginas do template |
| `geradores/*/.work/powerbi-bridge/` | ponte com o Desktop (lixo de execução) |
| `comum/ambiente.powerbi_aberto()` | detecção do processo |
| `geradores/*/estudos/`, `powerbi/projects/`, `monitoramentos/` | saídas PBIP/PBIX já geradas |
| `docs/migracao-powerbi/`, `docs/estabelecimentos/{arquitetura,entrega}-powerbi.md` | documentação da migração (manter só o que descreve transformação de dado) |
| Testes: `geradores/{mac,hospitalar}/tests/test_powerbi_pipeline.py`, partes de `test_painel.py`, `test_analises.py`, `test_interface.py`, `test_estudos*.py` | |

### Sai da interface

| Onde | O que |
|---|---|
| `app/geral.py` | selo "DATASUS • CNES • POWER BI" → "DATASUS • CNES • R2" |
| `geradores/aps/estudo_aps/interface.py` | botão **Abrir no Power BI**; caixa **Gerar link público**; botão **Escolher análises** e o resumo; coluna **Link** da tabela com os ícones 🔗/🌐; menu de contexto (publicar, informar/remover link); `abrir_powerbi()`; `ICONE_PUBLICAR`, `ICONE_ABRIR_LINK`, `COLUNA_LINK`; preferência `publicar` |
| `geradores/{mac,hospitalar}/estudo_*/interface.py` (1.860 e 1.652 linhas) | mesmos itens, mais a aba/opções de template |
| `geradores/monitoramento/monitor_sus/interface.py` | idem |
| `geradores/aps/estudo_aps/fluxo.py` | etapa `publicar`, pesos/avisos dela, fluxo "Somente gerar o estudo" e `FLUXOS` reescrito |
| `geradores/*/estudo_*/cli.py`, `monitor_sus/cli.py` | subcomandos `gerar` e `publicar` |

### Fica no lugar

O fluxo passa a ser **coletar → tratar → enviar**:

```
FLUXOS = {
  "completo": "Coletar dados, tratar e enviar ao R2",
  "tratar":   "Usar os dados já coletados: tratar e enviar ao R2",
  "enviar":   "Somente enviar ao R2 (modelo já tratado)",
}
```

A tela "Estudos gerados" vira **"Municípios tratados"**: lê `tratados/<gerador>/<estudo>/_manifesto_modelo.json`
e mostra município, janela, data do tratamento, versão enviada ao R2 e data do envio. Os botões ficam
**Abrir pasta**, **Enviar ao R2** e **Atualizar lista**.

## 2.3 Fluxo de envio ao R2

Novo módulo `comum/r2.py`, portado de `GIS-Painel/scripts/enviar_r2.py` (mesmas regras, para o painel continuar lendo
igual):

- destino `<estudo>/<ibge6>/<versão>/<arquivo>.parquet` e `<estudo>/<ibge6>/manifest.json`;
- versão = 12 primeiros hex do sha256 da lista `(arquivo, sha256)` — reenvio sem mudança não cria versão nova;
- `head_object` antes de subir: só envia o que falta ou difere em tamanho;
- `ContentType: application/octet-stream`, `CacheControl: immutable` nos Parquets e `no-cache` no manifesto;
- APS: ignora os Parquets que o painel não lê (`APS_NAO_LIDOS`) e exige `dim_competencia_{APS,SIA,SIH}`;
  MAC e Hospitalar: só `powerbi_typed/*.parquet` citados em `sources.json`; Monitoramento: as 50 tabelas da lista.

Credenciais por variável de ambiente (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`),
**nunca no repositório**. Se faltarem, a etapa termina com mensagem clara e o tratamento já feito não é perdido.
`boto3` entra em `requirements.txt` e no `bootstrap.ps1`.

Integração:

- `comum/r2.py` com `enviar(estudo, ibge6, pasta, *, dry_run, log)`;
- subcomando `enviar --ibge <ibge7> [--dry-run]` no CLI de cada gerador;
- etapa `Etapa("enviar", "Envio ao R2", ...)` com peso em `PESOS`, substituindo `publicar`;
- na interface: caixa **"Enviar ao R2 ao terminar"** (no lugar de "Gerar link público") e botão **Enviar ao R2**
  na lista de municípios tratados;
- `_manifesto_modelo.json` ganha `r2: {versao, enviado_em, arquivos}` depois do envio, para a lista mostrar o estado.

## 2.4 Ordem no pipeline

**Situação em 07/12/2026: os itens 1 a 6 estão feitos.** O que falta é o item 7 (coletores de vigilância e assistência
farmacêutica, bloqueado pelos endpoints) e o preenchimento de `valores_classificacao_aps.json` quando a portaria chegar.


1. `comum/r2.py` + etapa/subcomando `enviar` + `boto3` (entrega valor sem depender de nada).
2. Remoção do Power BI no gerador **APS** (o menor e o que mais importa agora): cli, fluxo, interface, painel, estudo, publicação, tools.
3. Tratamento novo: `fato_aps_componente` e `fato_aps_classificacao_parcela` + verificação de soma.
4. Correção do `siaps_sigtap` (D1) e `dim_valor_classificacao` vazia.
5. Remoção do Power BI nos geradores **Monitoramento**, **MAC** e **Hospitalar**.
6. Limpeza de `comum/` (powerbi.py, analises.py, seletor_analises.py, ferramentas), docs e testes.
7. Coletores de vigilância e assistência farmacêutica, depois de identificar os endpoints. **Pendente.**

### O que foi entregue no pipeline (07/12/2026)

| Entrega | Onde |
|---|---|
| Envio ao R2, com as mesmas regras do script do painel | `comum/r2.py`; subcomando `enviar --ibge [--dry-run]` nos CLIs do APS e do Monitoramento; botão **Enviar ao R2** e caixa **Enviar ao R2 ao terminar** nas quatro interfaces |
| Decomposição do pagamento por componente, faixa e classificação | `fato_aps_componente`, `fato_aps_faixa_pagamento`, `fato_aps_classificacao_parcela` (em `geradores/aps/estudo_aps/tratamento/modelo.py`), com verificação de soma em `qualidade.py` |
| Correção dos 10 meses do SIGTAP (D1) | `comum/coletores/siaps_sigtap.py` passa a usar a janela do pedido e marca o mês não anunciado como `publicada: false`; `fato_aps_sigtap` ganhou a coluna `preliminar` |
| Power BI fora dos quatro geradores | fluxo **coletar → tratar → enviar**; PBIX/PBIP, publicação, link público, "Escolher análises" e a ponte com o Desktop removidos do código, da interface e dos CLIs |
| Registro dos estudos na pasta tratada | `comum/estabelecimentos/estudos.py` e os `estudos.py` do MAC e do Hospitalar agora leem `tratados/<gerador>/<estudo>/estudo.json`, com a versão enviada ao R2 |
| Monitoramento sem Power BI | `monitoramento.py` gera só o `boletim_<AAAAMM>.html` e o registro; o PBIP/PBIX e o link público saíram |
| Declaração das tabelas novas no painel | `OPCIONAIS_APS` em `dashboard/modelo-aps.js` (views vazias até o pipeline rodar) |

**Nada foi apagado:** todo arquivo de Power BI foi movido para `Pipelines/_powerbi_removido/`, que espelha a estrutura
original (o repositório não tem controle de versão). São ~500 MB, sobretudo templates e PBIX gerados. Apagar a pasta é
decisão sua, depois de confirmar que nada dela é necessário.

**Testes:** raiz 44, APS 102, MAC 18, Monitoramento 18, Hospitalar 46 (1 erro pré-existente:
`test_dynamic_config_contains_only_requested_establishment` precisa do snapshot CNES no Google Drive, que não está
montado nesta máquina; o erro também ocorre com a interface anterior).

---

## 3. Dependências entre as duas partes

```
Pipeline 2.1(a) ──→ Painel onda 3 (componentes, conformidade, valor em risco, modal)
Pipeline 2.1(b) ──→ Painel B1 (12 meses em procedimentos)
Pipeline 2.1(c) ──→ Painel abas Vigilância e Assistência Farmacêutica
Pipeline 2.1(d) ──→ Painel D2 completo (projeção de melhora de classificação)
Pipeline 2.3   ──→ toda publicação de dado novo no painel
```

Painel ondas 1 e 2 não dependem do pipeline: podem andar em paralelo.

## 4. O que precisa de decisão antes de começar

1. **Lista oficial dos seis componentes** da portaria e a **tabela de valores por classificação** (Andrea) — destrava 3.2, 3.3 e 3.4.
2. **Produção ambulatorial e MAC na nova navegação**: manter como abas (recomendado) ou sair.
3. **Tempos de atendimento por categoria** além da odontologia (A2).
4. **Origem do 52,2 mi** da produção hospitalar (A5): nenhum mês de `fato_sih_mensal` bate com esse valor.
5. **Fonte de Vigilância em Saúde e Assistência Farmacêutica** (2.1c).
6. **Significado do PCEP** (F3), para o rótulo de 1.5.


## Decisão de escopo (07/12/2026): MAC fora do Painel APS

O Painel APS e o pipeline do estudo APS deixam de tratar média e alta complexidade.

- **Painel:** removidas a tela Produção ambulatorial (SIA) e tudo que dependia dela (filtros de financiamento, grupo e subgrupo SIA, `fato_sia_mensal`, `dim_financiamento`, `dim_competencia_SIA`). A navegação de Produção e vigilância ficou com Produção da APS, Procedimentos SIGTAP, Vigilância e Assistência Farmacêutica. O estudo MAC segue como está.
- **Pipeline (estudo APS):** saiu a fonte `producao` (SIA/PA), o tratamento de SIA, SIH e teto SISMAC e os indicadores MAC. O código removido está em `Pipelines/_powerbi_removido/_mac_aps/`.
- **Estabelecimentos:** as tabelas CNES do APS (`dim_estabelecimento`, `fato_cnes_equipe`, `fato_cnes_vinculo`, `fato_cnes_equipe_profissional`, `fato_cnes_servico`) trazem só estabelecimentos do escopo APS (SUS, gestão municipal, tipo de unidade da APS). Em Natal: 76 estabelecimentos. O manifesto do modelo mantém a contagem de excluídos por motivo.
- **Efeito no item 1.9 (Cadastro CNES filtrado ao escopo da APS):** resolvido na origem; a aba Cadastro CNES do APS já lê só o escopo APS.


## Andamento (07/12/2026, noite)

Feito, com os dados atuais de Natal: 2.4 (emendas, SAMU e vigilância, na aba Componentes), 2.5 (tempo por categoria: cirurgião dentista com 2 atendimentos/h), 2.6 (variação mês a mês na dica do repasse), 3.1 (Componentes), 3.3 (valor em risco: última parcela e acumulado da janela, com tabela por faixa) e a parte de 3.4 que não depende da portaria (modal "Ver financeiro" com a classificação da parcela e o valor pago no componente).

Obsoletos com a saída do MAC: 2.1 (a aba de produção ambulatorial saiu; Procedimentos SIGTAP lê só `fato_aps_sigtap`), 2.2, 2.3, 2.7 e 2.8.

Ainda dependem de fonte externa: perda projetada e o "valor na faixa acima" do modal (tabela de valores por classificação da portaria), Vigilância em Saúde e Assistência Farmacêutica (endpoints do SIAPS) e a competência CNES nas visitas esperadas (3.5, decisão aberta).

---

## Comparação com os PDFs de referência (07/12/2026, noite)

Fonte: `dev tasks/Ref para analise/Painel APS/` (Águas Lindas de Goiás: apresentação de 73 slides e os PDFs por tela).

**Aplicado com os dados que já temos**
- Panorama: pirâmide etária e faixas (0–4, 20–59, 60+, 80+) com `fato_populacao_faixa_etaria`, que passou a ser enviada ao R2; gráfico "Estabelecimentos por tipo de unidade" no lugar da barra única de situação.
- Cobertura: dica da evolução com agentes/equipes, pessoas cobertas e população.
- Financiamento: cartões do repasse (total, média, maior, menor e última parcela com variação).
- Produção: cartões de visitas (pessoas visitadas, média, pico, média por ACS pago), atendimentos individuais e odontológicos por mês e tipo de equipe, atividades coletivas por mês e tipo de equipe.

**Pendências novas (não estavam no plano)**
| Análise do PDF | O que falta |
|---|---|
| Cobertura município × região × estado × Brasil | Benchmarks do e-Gestor APS (hoje só o município) |
| Contexto social: PIB, IDHM, IVS, densidade, escolarização; dependência exclusiva do SUS; Bolsa Família, PCD/BPC | IBGE Cidades (Censo 2022, área), Atlas/IVS, ANS e CadÚnico: coletores novos |
| Gestão financeira: ASPS %, despesa total, composição corrente × capital, subfunções 2025 × 2026, gasto por habitante | SIOPS/RREO (o plano só cobria subfunções, em D7) |
| Emendas indicadas por tipo (individual, comissão, bancada) | Painel de emendas do CONASEMS; o FNS traz só o que foi transferido |
| Capacidade instalada: estabelecimentos, leitos e profissionais SUS × cadastrados | Estabelecimentos fora do escopo APS e leitos (o pipeline do APS deixou de trazer ambos) |
| Vigilância: mortalidade, óbitos infantis, ICSAP, cobertura vacinal | SIM, SINASC, SI-PNI e SIH (ICSAP); o plano só cobria arboviroses |
| Pessoas atendidas e procedimentos por tipo de equipe; atividades por estratégia | O SIAPS público só traz pessoas e procedimentos por categoria profissional |
| Perda projetada (CVAT e Qualidade) | Os PDFs trazem R$ por classificação da eSF (8.000, 6.000, 4.000, 2.000) e da eAP 30h (4.000, 3.000, 1.000); falta confirmar na portaria e completar eAP 20h, Suficiente da eAP, eSB e eMulti |
| Leitura executiva automática (destaques e alertas) | Regras de texto definidas pela Andrea; precisa dos benchmarks acima para comparar |
