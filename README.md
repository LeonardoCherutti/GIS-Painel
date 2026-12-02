# GIS Painel

O catálogo abre o monitoramento nativo de Nova Trento em `#/mon/mon-421150`. Financiamento MAC está em `#/mon/mon-421150/financeiro`, produção hospitalar em `#/mon/mon-421150/hospitalar`, Regionalização e acesso em `#/mon/mon-421150/regional`, Atenção Primária em `#/mon/mon-421150/aps` e Procedimentos da APS em `#/mon/mon-421150/aps-procedimentos`. O menu **Páginas do relatório** liga as seis telas. Os demais estudos usam o visualizador existente. O relatório completo no Power BI continua acessível.

## Executar

Os dados são preparados localmente e ficam fora do Git. Para ativar o painel nativo, execute primeiro o preparo descrito abaixo. Sem o conjunto de dados, o build entrega o catálogo com seus links existentes.

Use Node.js 22 ou superior. Na raiz, execute `npm ci` e `npm run build`. Sirva a pasta `dist` com um servidor estático, por exemplo `python -m http.server 8000 --directory dist`. Use localhost ou HTTPS. O build obtém a extensão Parquet oficial com versão e hash fixados. O navegador recebe os componentes do motor e os dados pela própria origem. O arquivo HTML da raiz continua servindo como catálogo independente quando aberto sem o build.

## Atualizar os dados

Com Python e o pacote `duckdb`, execute `python scripts/preparar_monitoramento.py PASTA_DOS_PARQUETS` para produzir as tabelas de publicação SIA e SIH e o manifesto versionado. O preparo usa registros agregados por competência, CNES e classificação dos procedimentos. O navegador consulta os agregados e a série municipal. Para comparar o recorte SIA com o gabarito correspondente, execute `python scripts/validar_recorte.py CAMINHO/dax_resultado.json`. Gere o build depois da atualização.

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

A raiz do repositório é o destino publicado pelo GitHub Pages. Para atualizar a publicação depois de alterar o código ou os dados, execute `npm run build` e `npm run publish:pages` e envie o commit ao branch `main`. O catálogo editável fica em `catalog.html`; `index.html` é o arquivo gerado para a publicação.


## Disponibilidade de CNES e reprocessamentos

Os painéis não usam números copiados dos prints. Eles consultam somente os Parquets listados em `dados/mon-421150/ativo.json`. Hoje esse pacote contém SIA/SIH e uma tabela agregada de AIHs rejeitadas, mas não contém as séries de capacidade e movimentação do CNES, nem o motivo de rejeição, o identificador individual da AIH ou o desfecho do reprocessamento. Por isso, esses campos são exibidos como indisponíveis, e não preenchidos com valores de exemplo ou zeros presumidos.

Para publicar CNES e o acompanhamento completo de reprocessamentos, inclua as respectivas fontes no preparo e publique os dados em Parquet com um esquema documentado antes de ligá-los às visualizações. A ausência de arquivo, de linha ou de medida é tratada como ausência de dado. Um valor zero só deve ser publicado quando a fonte confirmar zero para aquela competência.
