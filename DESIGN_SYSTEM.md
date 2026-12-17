# Design system do GIS Painel

Guia para novas telas do catálogo e dos dashboards. A implementação é a referência executável:

- **Tokens, tema e estrutura global:** `catalog-template.html` (o `index.html` é gerado pelo build; não edite).
- **Estilo dos dashboards:** `dashboard/style.css`.
- **Gráficos:** `dashboard/graficos.jsx`. Componentes de interface: `dashboard/ui.jsx`. Telas: `dashboard/app.jsx`, `paginas-*.jsx`, `cnes.jsx`, `metas.jsx`, `reprocessamentos.jsx`, `detalhe.jsx`.

**Regra de conteúdo:** o Power BI é o gabarito. Toda tela, gráfico, medida e filtro novo precisa existir no relatório de origem. Não invente alternância de medida, alerta, legenda de referência nem regra de risco que o relatório não tenha. Textos de cartões de indicador vêm prontos de `fato_indicador_resumo.valor_texto`, sem reformatar.

## Identidade e tema

- Fonte Inter, com fallbacks system-ui, -apple-system, Segoe UI e sans-serif. Indicadores usam algarismos tabulares.
- Marca em `assets/gis-cor.webp` no tema claro e `assets/gis-branco.webp` no escuro. Favicon em `assets/favicon.ico`. A marca do cabeçalho mede 145 px de largura e usa `object-fit: contain`.
- O botão global alterna `data-theme` no elemento `html` e persiste a escolha em `localStorage` sob a chave `gis-tema`. Sem preferência salva, prevalece o tema do sistema.
- Superfícies claras ou azul-petróleo escuro, bordas discretas, cantos arredondados e acento turquesa.

## Tokens de cor

Use sempre as variáveis semânticas; nunca fixe cor por componente. O CSS pode usar `var(--token)`; não use `light-dark()` com hexadecimais soltos.

| Token | Claro | Escuro | Uso |
| --- | --- | --- | --- |
| --bg | #f6f8fa | #0c1519 | Fundo da página |
| --surface | #ffffff | #121f25 | Cards, menus e modal |
| --surface-2 | #f1f5f7 | #182a31 | Superfície secundária |
| --ink | #0f1f26 | #eaf2f5 | Texto principal |
| --ink-2 | #4b5d66 | #9db0b9 | Texto secundário e eixos |
| --ink-3 | #8696a0 | #657983 | Metadados |
| --line | #e3e9ed | #223540 | Bordas |
| --accent | #17aea6 | #17aea6 | Ações e foco |
| --accent-soft | #e1f5f4 | #0f2f30 | Seleções e fundos suaves |
| --c-aps | #17aea6 | #17aea6 | Categoria APS |
| --c-mac | #6d5bd0 | #9a8cf0 | Categoria MAC |
| --c-hosp | #e0795b | #f09a7e | Estabelecimentos |
| --c-mon | #2b72c8 | #6aa8f0 | Monitoramento |
| --c-alerta | #c8343f | #f07a82 | Alerta, crítico, não atingido, queda ruim |
| --ok | #18794f | #75d4a4 | Estado positivo (meta atingida, melhora) |
| --warn | #946800 | #f0cb67 | Atenção, em risco |

Também existem `--accent-2`, `--shadow` e `--shadow-h`. Raio padrão `--radius`: 18 px. Margem lateral `--page-gutter`: 24 px. Para criar um token, defina-o nos três blocos de `catalog-template.html` (`:root`, `prefers-color-scheme: dark` e `[data-theme="dark"]`).

## Layout

- Cabeçalho global fixo no topo, com marca à esquerda, navegação e botão de tema à direita.
- O catálogo limita o conteúdo a 1560 px. O dashboard ocupa toda a largura; a seção `.bi` aplica `--page-gutter`.
- Catálogo: `.grade1` (categorias) e `.grade2` (estudos), vão de 18 px. Cards `.card` com raio `--radius`, padding de 24 px, borda `--line` e sombra `--shadow`.
- Dashboard: `.bi-heading` (eyebrow, título e contexto "município · UF | período"), `.bi-cards` (indicadores), `.bi-grids` (duas colunas iguais, vão de 1 rem). `.bi-full` ocupa as duas colunas. Abaixo de 760 px tudo vira uma coluna.
- Títulos informativos; subtítulo só quando esclarece recorte, unidade ou método. Sem texto decorativo.
- Cada tela termina com `.bi-credit` (fonte dos dados e "Elaboração e metodologia: GIS – Gestão Inteligente em Saúde LTDA."), seguido do botão `.bi-info-botao` (só ícone) que abre o modal de períodos das fontes e da defasagem da competência CNES (`dashboard/info-fontes.jsx`).

## Componentes

| Elemento | Aparência e comportamento |
| --- | --- |
| Cartão de indicador | `Cartoes` (`ui.jsx`) renderiza `.bi-box` com rótulo e texto. Borda superior de 3 px na cor da categoria. `.bi-cards-six` para seis cartões (três colunas em telas médias, duas no celular). Valor ausente aparece como "(Em branco)", igual ao Power BI. |
| Gráfico | `Grafico` (`graficos.jsx`): `.bi-chart` é um `.bi-box` com título, subtítulo opcional e área flexível. Classes de altura: `bi-line`, `bi-deep`, `bi-middle`, `bi-complex`, `bi-last`; de largura: `bi-pair` e `bi-full`. |
| Tabela | `Tabela` (`ui.jsx`) dentro de `.bi-table-scroll`. Nulo aparece em branco. Sem registros: `.bi-panel-empty` com texto específico. |
| Segmentadores | `Seletor` e `Menu` (`ui.jsx`): seleção múltipla, vazio = "Todos". Mês único de reprocessamento usa botões `.btn` com `aria-pressed`. Segmentador local de um gráfico usa `.bi-chart-filter` e só afeta esse gráfico. |
| Filtro da tela | Botão `.bi-abrir-filtros` com **apenas o ícone de funil** (sem texto; o nome acessível vem de `aria-label` e `title`). Abre `.bi-filtros`, mini modal à direita, com os segmentadores da página; chips `.bi-chips` removem filtros. A lista de campos de cada página fica em `filtrosPagina` (`app.jsx`) e deve espelhar os segmentadores do Power BI. |
| Botão | `.btn`: `--surface`, borda `--line`, raio 10 px, texto 13,5 px, peso 600. `.btn.pri` usa `--accent` com texto branco. Foco de teclado com contorno `--accent`. |
| Status em texto | Classes `bi-variacao-*`, `bi-meta-*`, `bi-sev-*`, `bi-cnes-attention` usam `--ok`, `--warn`, `--c-alerta`. |

## Gráficos (ECharts)

Cores e texto são lidos dos tokens CSS e recalculados ao alternar `data-theme`. A paleta categórica fica em `graficos.jsx` (`paleta`); cores com significado (alerta, ok, categoria) vêm dos tokens.

`<Grafico>` aceita:

| Prop | Função |
| --- | --- |
| `titulos` | Lista de títulos; com `alternavel` ativo, o segundo título aparece quando a medida é valor. Nas telas do Monitoramento use `alternavel={false}` e um só título. |
| `subtitulo` | Esclarece recorte, unidade ou método. |
| `tipo` | Ver tabela abaixo. Padrão: barras horizontais. |
| `itens` | Linhas `{ id, nome, qtd, valor, … }`. Os campos extras dependem do tipo. |
| `inicial` | Medida exibida (`qtd` ou `valor`). |
| `unidadeFixa` | `moeda`, `taxa`, `dias` ou vazio: força a unidade (valores de linha usam `qtd` com unidade fixa). |
| `limite` | Top-N no cliente com DENSE_RANK (empates ficam juntos), como no relatório. |
| `selecionar(item)` | Clique no gráfico: filtro cruzado. |
| `voltar` | Função de drill-up exibida no gráfico (hierarquia Grupo › Subgrupo › Procedimento). |
| `controle` | Elemento colocado no cabeçalho do gráfico (segmentador local). |
| `mensagemVazia` | Texto do estado vazio. |
| `classe` | Classes de largura e altura. |

| `tipo` | Forma | Campos esperados em `itens` |
| --- | --- | --- |
| *(padrão)* | Barras horizontais ordenadas pela medida, rótulo ao fim da barra | `nome`, `qtd` ou `valor` |
| `linha` / `linha-alerta` | Linha suavizada (0,3), pontos preenchidos, valor junto ao ponto, área a 9%, eixo Y oculto | `id`, `nome`, `qtd` |
| `colunas-simples` | Colunas de uma série | `id`, `nome`, `qtd` |
| `duas-linhas` | Evasão e invasão | `evasao`, `invasao` |
| `saldo` | Colunas positivas e negativas | `qtd` |
| `rosca` | Participação por categoria | `nome`, `qtd` |
| `colunas` | Empilhadas por mês e categoria, total acima | `mes`, `nome`, `valor` |
| `teto-linhas` / `componentes` | Produção × teto; componentes MAC e FAEC | `producao`, `teto`; `amb_mac`, `hosp_mac`, `amb_faec`, `hosp_faec` |
| `meta-linhas` | Valor do indicador e meta | `valor`, `meta` |
| `aps-cobertura`, `aps-visitas`, `aps-equipes`, `aps-grupos`, `aps-acompanhados` | Séries específicas da APS | `cobertura`/`saudeBucal`/`acs`; `visitas`/`odontologia`; `teto`/`credenciado`/`pago`; `grupo`, `qtd`; `pressao`/`glicemia`/`citopatologico` |
| `cnes-medicos`, `cnes-servicos`, `cnes-fluxos` | Séries específicas do CNES | `qtdMedicos`/`qtdEspecialistas`; `qtdServicos`/`qtdHabilitacoes`; `entradas`/`saidas` |

Para um tipo novo, acrescente o ramo em `opcoes()` e registre o tipo em `dadosDaMedida()` e na lista de tipos de linha, para que a ordenação cronológica seja preservada.

Regras de aparência:
- Séries temporais mantêm ordem cronológica e mostram o mês no eixo.
- Tooltip mostra categoria e valor formatado (`fmt`: `moeda`, `moeda0`, `taxa`, `taxaPublicada`, `dias`).
- Animações curtas (700 a 850 ms nas transições de dados), sem reiniciar por remedição de tamanho. Respeite `prefers-reduced-motion`.

## Como ligar uma tela a dados

1. Escreva as consultas em `dashboard/modelo.js` sobre as tabelas canônicas, seguindo as relações do modelo semântico: segmentadores só filtram tabelas ligadas à dimensão. Sem relação, sem filtro.
2. Registre a função em `porPagina` e os segmentadores em `filtrosPagina` (`app.jsx`).
3. Crie o componente da tela com `Cartoes`, `Grafico` e `Tabela`. Cartão de indicador = `MAX(valor_texto)` por código em `fato_indicador_resumo`.
4. Rode `npm run fumaca` (todas as consultas executam) e `npm run paridade` (compara com o gabarito do Power BI).
5. Tabela com 0 linhas é estado vazio; arquivo ausente ou hash divergente é erro visível, nunca "sem dado".

## Responsividade e acessibilidade

Rótulos legíveis, foco visível, navegação por teclado e nomes acessíveis nos botões de ícone. Controles recolhíveis expõem `aria-expanded`. Os cartões se reorganizam em 3 colunas (até 1200 px) e 2 (até 1020 px e no celular). Gráficos e tabelas redimensionam com o contêiner.

## Instrução para outra IA

> Implemente a nova tela no repositório GIS-Painel seguindo `DESIGN_SYSTEM.md`. Reutilize os tokens de `catalog-template.html` e os componentes de `dashboard/ui.jsx` e `dashboard/graficos.jsx`. Não crie cores, medidas ou funcionalidades que o relatório do Power BI não tenha. Preserve o tema claro e escuro, a acessibilidade e o comportamento responsivo, e valide as consultas com `npm run fumaca` e `npm run paridade`.
