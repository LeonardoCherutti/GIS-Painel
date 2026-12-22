# GIS Painel

O catálogo abre o monitoramento nativo de Nova Trento em `#/mon/mon-421150`. Financiamento MAC está em `#/mon/mon-421150/financeiro`, produção hospitalar em `#/mon/mon-421150/hospitalar`, Regionalização e acesso em `#/mon/mon-421150/regional`, Atenção Primária em `#/mon/mon-421150/aps` e Procedimentos da APS em `#/mon/mon-421150/aps-procedimentos`. O menu **Páginas do relatório** liga as seis telas. Os demais estudos usam o visualizador existente. O relatório completo no Power BI continua acessível.

## Executar

Os dados são preparados localmente e ficam fora do Git. Para ativar o painel nativo, execute primeiro o preparo descrito abaixo. Sem o conjunto de dados, o build entrega o catálogo com seus links existentes.

Use Node.js 22 ou superior. Na raiz, execute `npm ci` e `npm run build`. Sirva a pasta `dist` com um servidor estático, por exemplo `python -m http.server 8000 --directory dist`. Use localhost ou HTTPS. O build obtém a extensão Parquet oficial com versão e hash fixados. O navegador recebe os componentes do motor e os dados pela própria origem. O arquivo HTML da raiz continua servindo como catálogo independente quando aberto sem o build.

## Atualizar os dados

Os dados são os 48 Parquets canônicos do Monitoramento, hospedados no R2 (`python scripts/enviar_r2.py <ibge6>` envia a pasta do município e gera o `manifest.json`). O navegador baixa os arquivos, confere tamanho e sha256 e consulta com DuckDB-Wasm. `npm run fumaca` executa as consultas de todas as páginas no DuckDB nativo e `npm run paridade` compara com o gabarito do Power BI.

## Tabela SIGTAP (Ferramentas)

Módulo nativo em `dashboard/sigtap/` (rota `#/sigtap`): busca geral, consulta de procedimentos com filtros, ficha do procedimento,
CID, OPME, compatibilidade, CBO, habilitações e incrementos, TUSS e o simulador de faturamento (AIH: principal = SH+SP e OPME = SH;
APAC: principal = SA e OPME = SA; sem incrementos, diárias nem secundários no total). Os dados são os Parquets de `sigtap/nacional/`
no R2, gerados pelo app Pipelines (*Atualizar SIGTAP*) só com a competência vigente. As regras de cálculo ficam em
`dashboard/sigtap/regras.js` (`npm run test:sigtap`); `npm run fumaca:sigtap -- <pasta dos Parquets>` executa todas as consultas no
DuckDB nativo e confere valores da tabela oficial. Envio manual: `python scripts/enviar_r2.py --estudo sigtap nacional`.

## Metas e problemas do município (Monitoramento)

Tela `#/mon/<município>/metas`: cadastro, edição, exclusão e estado de **problemas** e **metas**, direto no painel (descrição, setor, prioridade e prazo opcional; a meta pode ter um problema relacionado e um indicador do monitoramento). Qualquer pessoa logada vê e altera. O Pipeline não gera nem lê mais nada disso.

- Tudo fica em **um único arquivo por município**: `monitoramento/<ibge6>/metas.json` no R2, na raiz da pasta do município, fora das pastas de versão dos Parquets (a publicação de dados novos não o apaga). Gravado pelo Worker (`/api/metas`, `worker/metas.js`), com gravação condicional ao ETag. Cadastro, edição, exclusão e a atualização do estado das metas reescrevem esse mesmo arquivo; nunca é criado outro. O cadastro só é aceito para município que já tem monitoramento publicado.
- **Inferência do estado**: meta vinculada a um indicador tem o valor atual e o estado calculados pelo painel a partir do último valor do indicador (atingida quando alcança o alvo; não atingida quando o prazo vence sem alcançar; senão, em andamento). Ao abrir a tela, o painel envia os últimos valores e o Worker atualiza o `metas.json` só se algo mudou. Meta sem indicador tem estado manual e só passa sozinha a "não atingida" quando o prazo vence.
- Testes do Worker: `npm run test:metas`.

## Fontes de dados no rodapé

Todas as telas de conteúdo dos três painéis (MAC, APS e Monitoramento) terminam com um botão de informação (só o ícone) que abre o período de abrangência de cada fonte (CNES, Relatórios APS, SIAPS, FNS e DATASUS) e explica a defasagem da competência CNES usada como referência no repasse e na validação da produção. Os períodos são lidos dos Parquets do município; no Monitoramento e na APS o modal também mostra a parcela mais recente e o CNES com que foi calculada. Código em `dashboard/info-fontes.jsx`; ao incluir uma fonte nova num painel, acrescente-a à lista `FONTES` desse arquivo. No MAC, a competência do cadastro CNES (instantâneo único, sem coluna nos Parquets) vem do `manifest.json` do R2, campo `fontes.cnes`, gravado pelo envio do Pipeline (`comum/r2.py`, `fontes_de`); estudos enviados antes disso mostram o aviso para reenviar.

## Demandas (Ferramentas)

Tela `#/demandas` (código em `dashboard/demandas/`): cadastro, edição, visualização e status (A fazer, Em andamento, Aguardando retorno, Em revisão, Concluída, Cancelada) de demandas da equipe, em duas variantes: **Prospecção** (modelo de estudo, municípios, prioridade, prazo e membros) e **Desenvolvimento** (painel, título, tela › aba, gráfico, descrição e prioridade).
Qualquer pessoa logada vê e altera as demandas. Dados no R2 (bucket do painel), em `tools/`:

- `tools/demandas.json`: criado pelo Worker no primeiro cadastro (`/api/demandas`, `worker/demandas.js`). É JSON, e não Parquet: são poucas centenas de registros reescritos a cada alteração e o Worker não grava Parquet. A gravação é condicional ao ETag, para dois cadastros simultâneos não se sobrescreverem.
- `tools/imagens/<demanda>-<n>.webp`: imagens coladas (Ctrl+V) na descrição de demandas de Desenvolvimento, gravadas pelo Worker. O navegador converte para WebP (qualidade 85, lado maior de até 1600 px) e recusa o que passar de 450 KB; o texto cita cada uma como `[Imagem #n]`.
- `tools/municipios.parquet`: lista de UFs e municípios do dropdown. Gere com `python scripts/gerar_municipios.py` (IBGE; saída em `saida-r2/tools/`) e envie manualmente ao R2. Sem o arquivo, o campo Município mostra o erro.
- Nomes dos membros vêm do D1 (`/api/usuarios`, só id e nome).

O catálogo de painéis › telas › abas › gráficos do formulário de Desenvolvimento está em `dashboard/demandas/catalogo.js` e precisa acompanhar a navegação; `npm run test:demandas` acusa título de gráfico que deixou de existir no código.

## Disponibilidade de CNES e reprocessamentos

Os painéis não usam números copiados dos prints. Eles consultam somente os Parquets listados em `dados/mon-421150/ativo.json`. Hoje esse pacote contém SIA/SIH e uma tabela agregada de AIHs rejeitadas, mas não contém as séries de capacidade e movimentação do CNES, nem o motivo de rejeição, o identificador individual da AIH ou o desfecho do reprocessamento. Por isso, esses campos são exibidos como indisponíveis, e não preenchidos com valores de exemplo ou zeros presumidos.

Para publicar CNES e o acompanhamento completo de reprocessamentos, inclua as respectivas fontes no preparo e publique os dados em Parquet com um esquema documentado antes de ligá-los às visualizações. A ausência de arquivo, de linha ou de medida é tratada como ausência de dado. Um valor zero só deve ser publicado quando a fonte confirmar zero para aquela competência.

## Regras desta tela

- A produção considera os registros do SIA sob gestão municipal na janela informada no manifesto.
- Competência, estabelecimento, grupo e subgrupo afetam a produção ambulatorial. A série MAC usa financiamento 06 do recorte ativo. Os filtros e as seleções entre gráficos recalculam os pontos mensais. Os cartões agregam todo o período selecionado ou a janela completa.
- A ausência de valor aparece como travessão. A quantidade de estabelecimentos considera os CNES distintos com registro de produção.
- O detalhamento por grupo abre subgrupos. Os botões **Ver valor** e **Ver quantidade** alternam medidas dentro dos gráficos. O botão de limpar restaura o recorte inicial.
- Na produção hospitalar, internações e valor MAC usam financiamento 06; permanência e mortalidade consideram todas as AIH aprovadas sob gestão municipal. As cirurgias eletivas combinam caráter 01 e procedimento cirúrgico. A rejeição usa AIH rejeitadas sobre apresentadas. Os rankings usam os últimos 12 meses sinalizados na dimensão temporal.
- Em Procedimentos da APS, os seis cartões somam o período selecionado da Ficha de Procedimentos SIAPS; procedimentos distintos contam apenas códigos SIGTAP válidos. O percentual sem SIGTAP é a quantidade sem código dividida pelo total. O gráfico hierárquico permite grupo, subgrupo e procedimento; o seletor de grupo atua na série mensal. A tabela compara a competência mais recente do recorte com o mês calendário anterior e usa uma janela de 12 meses para média e total, inclusive meses sem registros.
- Em Regionalização, evasão = residentes atendidos fora ÷ todos os residentes atendidos; invasão = não residentes atendidos no município ÷ todos os atendidos no município. O saldo hospitalar é a diferença entre entradas de não residentes e saídas de residentes. Os indicadores de todo o período são calculados pelas somas dos numeradores e denominadores, e não pela média dos percentuais mensais.
- Em Financiamento MAC, o teto anual vigente vem do resumo SISMAC, sem somar valores de diferentes competências. A produção, o repasse FNS sem FAEC e o valor FAEC ambulatorial somam as competências selecionadas; sem filtro, cada medida usa seus meses disponíveis (produção até 09/2026, repasse até 10/2026). A utilização mensal e as séries de teto/produção vêm dos indicadores mensais, enquanto os quatro componentes saem dos fatos SIA/SIH sob gestão municipal. A utilização em 12 meses não possui valores calculados no pacote recebido e permanece como “Sem dado”.
- Na Atenção Primária, coberturas publicadas e equipes pagas são retratos da última competência disponível até o mês selecionado, sempre com a competência de referência no cartão. SISAB e ICSAP mostram o último mês sem filtro; com vários meses selecionados, usam a soma dos respectivos numeradores dividida pela soma dos denominadores. As séries de produção e repasse mostram as competências efetivamente publicadas, sem preencher lacunas com zeros. O ranking profissional usa os últimos 12 meses de calendário até a última parcela disponível (11 meses de produção na base atual).
- Os rankings municipais e de hospitais mostram os últimos 12 meses sem filtro e o período escolhido quando há seleção. O alerta de dependência regional é proveniente da regra A11 do pacote de dados, condicionado à presença de estabelecimento que atende internações no CNES. Sua competência aparece no próprio alerta e ele é ocultado quando o filtro não inclui esse mês. Dados de regulação da secretaria ainda não constam no pacote recebido.

A lista de estudos vem do R2 (`/api/estudos`, em `worker/estudos.js`): cada pasta `aps/`, `mac/` ou `monitoramento/<ibge6>/` com `manifest.json` aparece no catálogo sem novo deploy. Os dados fixos de `catalog-template.html` só complementam os cartões.

A publicação do painel é feita no Cloudflare Workers (Worker `gis-painel`, `wrangler.jsonc`): `npm run build` gera `dist/` e `npx wrangler deploy` o publica, junto com o Worker que serve `/dados/` só a quem está logado. Não há mais publicação no GitHub Pages. `dist/`, `bi/` (exceto `bi/vendor`), `dados/` e o `index.html` da raiz não ficam no Git. O catálogo editável fica em `catalog.html`; o `index.html` é gerado pelo build.

A landing institucional é outro Worker (`gis-site`, `wrangler.site.jsonc`). Ela é publicada com `npm run landing:deploy` ou, a cada push no `main` que altere `site/`, pelo workflow `.github/workflows/site.yml`, que exige os secrets `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` no repositório.

## Explicações nos gráficos e nas colunas das tabelas

- **Gráficos:** todo gráfico mostra um "i" ao lado do título com a explicação ao passar o mouse. O texto vem do próprio gráfico (`info`, como no de Produtividade) ou, se não houver, de `dashboard/explicacoes.js`, que busca pelo título (o sufixo "(quantidade)"/"(valor)" e o trecho depois de " · " são ignorados). Gráfico novo: acrescente o título e o texto em `explicacoes.js`.
- **Colunas de tabela:** em `Tabela` (`ui.jsx`), o 4º item de cada coluna (`[campo, título, formatador, dica]`) é a explicação que abre ao passar o mouse pelo título da coluna.
- **Texto para o usuário:** sem nome de tabela, de coluna do banco ou de rotina interna.
- **Espaçamento:** blocos de gráficos e tabelas empilhados ficam a 1 rem um do outro (`.bi-grids + .bi-grids`), e o gráfico ao lado de uma tabela (`.bi-prop-3-1`) tem a mesma altura dela.
