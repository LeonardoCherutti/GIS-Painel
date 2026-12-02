# GIS Painel

O catálogo abre o piloto de produção ambulatorial de Nova Trento em `#/mon/mon-421150`. Os demais estudos usam o visualizador existente. O relatório completo continua acessível dentro da tela piloto.

## Executar

Os dados são preparados localmente e ficam fora do Git. Para ativar o painel nativo, execute primeiro o preparo descrito abaixo. Sem o conjunto de dados, o build entrega o catálogo com seus links existentes.

Use Node.js 22 ou superior. Na raiz, execute `npm ci` e `npm run build`. Sirva a pasta `dist` com um servidor estático, por exemplo `python -m http.server 8000 --directory dist`. Use localhost ou HTTPS. O build obtém a extensão Parquet oficial com versão e hash fixados. O navegador recebe os componentes do motor e os dados pela própria origem. O arquivo HTML da raiz continua servindo como catálogo independente quando aberto sem o build.

## Atualizar os dados

Com Python e o pacote `duckdb`, execute `python scripts/preparar_monitoramento.py PASTA_DOS_PARQUETS` para produzir as duas tabelas de publicação e o manifesto versionado. O preparo usa dados agregados por competência, CNES e classificação dos procedimentos. O navegador recebe os agregados e a série municipal. Para comparar o recorte com o gabarito correspondente, execute `python scripts/validar_recorte.py CAMINHO/dax_resultado.json`. Gere o build depois da atualização. Na homologação de outro período, use o gabarito DAX da mesma extração e atualize o caso da competência sem produção.

## Regras desta tela

- A produção considera os registros do SIA sob gestão municipal na janela informada no manifesto.
- Competência, estabelecimento, grupo e subgrupo afetam a produção. As duas séries MAC usam os registros de financiamento 06 do recorte ativo. Mês, estabelecimento, financiamento, instrumento e seleções entre gráficos recalculam os pontos mensais. Os cartões usam a última competência selecionada ou a última da janela.
- A ausência de valor aparece como travessão. A quantidade de estabelecimentos considera os CNES distintos com registro de produção.
- O detalhamento por grupo abre subgrupos. O detalhamento segue grupo, subgrupo e procedimento. O botão Valores permite consultar e selecionar categorias pelo teclado. O botão de limpar restaura o recorte inicial.

A publicação de produção e a aprovação da mudança são etapas independentes da prévia de homologação.
