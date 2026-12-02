# Design system do GIS Painel

Guia para novas telas do catálogo e dos dashboards. A implementação existente é a referência executável. Consulte index.html para os tokens, a estrutura global e o tema, dashboard/style.css para componentes do BI, dashboard/app.jsx para composição e filtros e dashboard/graficos.jsx para gráficos. Reutilize essas regras antes de criar estilos novos.

## Identidade e tema

- Fonte Inter, com fallbacks system-ui, -apple-system, Segoe UI e sans-serif. Indicadores usam algarismos tabulares.
- Marca em assets/gis-cor.webp no tema claro e assets/gis-branco.webp no escuro. Favicon em assets/favicon.ico. A marca do cabeçalho mede 145 px de largura e usa object-fit: contain.
- O botão global alterna o atributo data-theme no elemento html e persiste a escolha sob a chave gis-tema no localStorage. Sem preferência salva, prevalece o tema do sistema.
- O visual usa superfícies claras ou azul-petróleo escuro, bordas discretas, cantos arredondados e acento turquesa.

## Tokens de cor

Use as variáveis semânticas de index.html em vez de fixar cores por componente.

| Token | Claro | Escuro | Uso |
| --- | --- | --- | --- |
| --bg | #f6f8fa | #0c1519 | Fundo da página |
| --surface | #ffffff | #121f25 | Cards, menus e modal |
| --surface-2 | #f1f5f7 | #182a31 | Superfície secundária |
| --ink | #0f1f26 | #eaf2f5 | Texto principal |
| --ink-2 | #4b5d66 | #9db0b9 | Texto secundário e eixos |
| --ink-3 | #8696a0 | #657983 | Metadados |
| --line | #e3e9ed | #223540 | Bordas |
| --accent | #0e8fa3 | #45b0c0 | Ações e foco |
| --accent-soft | #e3f4f7 | #12303a | Seleções e fundos suaves |
| --c-aps | #0e8fa3 | #45b0c0 | Categoria APS |
| --c-mac | #6d5bd0 | #9a8cf0 | Categoria MAC |
| --c-hosp | #e0795b | #f09a7e | Estabelecimentos |
| --c-mon | #2b72c8 | #6aa8f0 | Monitoramento |
| --c-alerta | #c8343f | #f07a82 | Alertas |

Também existem --accent-2, --shadow e --shadow-h. O raio padrão --radius é 18 px. Consulte os valores diretamente no CSS antes de alterar tokens.

## Layout

- O cabeçalho global é fixo no topo durante a rolagem e exibe marca à esquerda, navegação e botão de tema à direita. Header e dashboard começam a 24 px da borda da janela no desktop. Abaixo de 640 px, --page-gutter passa a 16 px.
- O catálogo limita o conteúdo principal a 1560 px, com recuo interno dado por --page-gutter. O dashboard ocupa toda a largura disponível. Seu main não tem padding e a seção .bi aplica --page-gutter uma vez. Evite padding duplicado ou centralizar o cabeçalho em telas largas.
- No catálogo, .grade1 compõe categorias e .grade2 compõe estudos. Ambas usam vão de 18 px. Os cards .card têm raio --radius, padding de 24 px, borda --line, sombra --shadow e elevação suave no hover.
- No dashboard, .bi-heading traz título e contexto. .bi-cards organiza indicadores e .bi-grids organiza análises em duas colunas iguais com vão de 1 rem. .bi-full ocupa as duas colunas. Abaixo de 760 px, gráficos passam a uma coluna.
- Use títulos informativos. Inclua subtítulo quando precisar esclarecer recorte, unidade ou método. Evite texto decorativo.

## Componentes do dashboard

| Elemento | Aparência e comportamento |
| --- | --- |
| Indicador | Cinco cards .bi-box na produção ambulatorial e seis .bi-cards-six na hospitalar, com três colunas em telas intermediárias e duas no celular. Todos têm borda superior de 3 px na cor --accent. Label de .78 rem e metadado de .75 rem. Os números exibem o período selecionado, ou a janela completa. |
| Gráfico | .bi-chart é um .bi-box com título, subtítulo opcional, ação de alternância e área flexível. Use bi-line, bi-deep, bi-middle, bi-complex e bi-last conforme a densidade. |
| Botão | .btn usa --surface, borda --line, raio de 10 px, texto de 13.5 px e peso 600. .btn.pri usa --accent com texto branco. O foco de teclado recebe contorno --accent. |
| Filtro | Um ícone de funil abre mini modal ancorado à direita. Os campos seguem a fonte: Mês, Estabelecimento, Financiamento e Instrumento de registro no SIA; Mês, Hospital, Financiamento, Especialidade e Caráter no SIH. Se houver seleção, chips removíveis e Remover filtros surgem fora do modal. Escape e clique fora fecham o modal. |
| Busca e categorias | .busca usa borda e foco em --accent. .chip é uma pílula cujo estado é comunicado por aria-pressed. |

## Gráficos e interação

- ECharts usa a paleta definida em dashboard/graficos.jsx. Texto, divisões e cores de categorias devem ler os tokens CSS do tema. Recalcule as cores ao alternar data-theme.
- A série temporal usa linha suavizada com smooth de 0.3, marcadores circulares preenchidos, valores junto aos pontos, área inferior com opacidade de .09 e eixo Y oculto. Preserve a ordem cronológica e o valor exato no tooltip.
- Barras horizontais são ordenadas pela medida escolhida, com categoria à esquerda e rótulo ao fim da barra. Colunas empilhadas mostram o total acima quando couber e categorias no tooltip. Rosca mostra legenda e percentuais.
- O botão do gráfico indica a ação seguinte. Use Ver valor quando a medida atual for quantidade e Ver quantidade quando for faturamento. A troca acontece no gráfico e reordena os rankings pela medida escolhida. Formate números em pt-BR e moeda em BRL.
- Filtros e seleções nos gráficos atualizam as análises do mesmo recorte. Os indicadores agregam todo o período selecionado. Sem competência escolhida, usam toda a janela. Calcule taxas a partir das somas do período.
- Na produção hospitalar, o gráfico temporal principal alterna internações MAC e faturamento MAC. Permanência, mortalidade e rejeição mantêm suas unidades fixas. Cirurgias eletivas usam colunas simples. A seleção da especialidade, hospital, procedimento ou competência filtra os indicadores e as análises.
- Na Regionalização, cinco indicadores mostram o recorte selecionado, dois gráficos de linhas comparam evasão (vermelho) e invasão (azul), quatro rankings de barras mostram destinos, origens e hospitais de referência, e colunas exibem o saldo mensal. O único filtro do modal é Mês. As séries percentuais têm unidade fixa, sem botão para alternar faturamento.
- Em Financiamento MAC, mantenha cinco indicadores no topo (com valores monetários em uma linha), o gráfico de produção e teto em largura total, dois gráficos de utilização lado a lado, componentes em largura total, evolução e composição lado a lado, e repasses FNS em largura total. O filtro do mini modal é Mês. Séries monetárias e percentuais têm unidade fixa; lacunas da fonte não viram zero. Teto anual é estoque vigente, enquanto produção e repasse são fluxos somados no período. Identifique “Sem dado” quando faltar o cálculo de 12 meses.
- Na Atenção Primária, use seis indicadores no topo, dois gráficos temporais em largura total (cobertura e atendimentos), seguidos de três pares: visitas/odontologia e categorias profissionais; equipes e repasse; SISAB e ICSAP. O filtro do mini modal é Mês. Cobertura e equipes são retratos da última publicação até o recorte, com a competência explicitada; taxas de SISAB e ICSAP de múltiplos meses são calculadas por numeradores e denominadores agregados. Não transforme ausência de publicação em zero.
- Em Procedimentos da APS, use seis indicadores, dois gráficos lado a lado (hierarquia de grupo/subgrupo/procedimento e variedade de códigos SIGTAP), duas séries temporais em largura total (grupo selecionável e procedimentos acompanhados) e uma tabela comparativa em largura total. A tabela deve permitir ordenar colunas e rolar na própria área. O seletor de grupo afeta só sua série; o filtro de Mês do mini modal recalcula cartões e gráficos. Identifique a janela de dados da fonte, sem reutilizar valores de screenshots de outro município.
- Alertas já calculados na fonte podem aparecer em uma faixa .bi-insight entre indicadores e gráficos. Mostre a severidade e a competência a que se referem. Não aplique regras de risco novas sem critério documentado e não apresente dados de regulação quando ainda não foram informados.
- Medidas hospitalares: internações e valor MAC usam financiamento 06; permanência soma dias e divide pelas AIH aprovadas, sem longa permanência; mortalidade divide óbitos pelas AIH aprovadas; cirurgias eletivas usam caráter 01 e procedimento iniciado por 04; rejeição divide AIH rejeitadas pela soma das aprovadas e rejeitadas. Os rankings usam a marca ultimos_12_sih da dimensão temporal.
- Animações de entrada são curtas. As transições dos dados duram aproximadamente 700 a 850 ms e não devem reiniciar por medições repetidas de tamanho. Respeite prefers-reduced-motion.

## Responsividade e acessibilidade

Mantenha rótulos legíveis, foco visível, navegação por teclado e nomes acessíveis nos botões de ícone. Os controles recolhíveis expõem aria-expanded. Os cards de indicadores se adaptam à largura. No celular, a grade de gráficos vira uma coluna. Séries temporais extensas rolam horizontalmente dentro do card. Gráficos de barras com muitas categorias mantêm cerca de 36 px por item e rolam verticalmente dentro do card. Valide tema claro, escuro, desktop, móvel, dados ausentes e filtros.

## Instrução para outra IA

> Implemente a nova tela no repositório GIS-Painel seguindo DESIGN_SYSTEM.md. Reutilize a estrutura e os tokens de index.html, dashboard/style.css, dashboard/app.jsx e dashboard/graficos.jsx. Preserve marca, cabeçalho, botão de tema, recuos, cards, mini modal de filtros, animações e comportamento responsivo. Adapte os indicadores, gráficos, dados e interações da nova tela. Confira temas claro e escuro, desktop e móvel, filtros e valores antes de entregar.
