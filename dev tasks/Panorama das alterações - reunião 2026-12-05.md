# Painel APS: panorama das alterações levantadas na reunião de 05/12/2026

**Fonte:** anotações e transcrição do Gemini (`dev tasks/Reunião sobre painel GIS - 2026_12_05 …docx`), 1h18, com Leonardo Cherutti, Andrea Coelho Pieper e Helton de Souza Zeferino.
**Base comparada:** Parquets de Natal publicados no R2 (`aps/240810`, versão `4a121185643b`, gerada em 03/12/2026), mais o código atual do painel (`dashboard/`).
**Como ler:** cada item diz o que foi pedido, o que a base tem hoje e o que falta. Os itens de **Análise** mudam números ou cálculos. Os de **Layout** mudam só apresentação, organização ou texto.

Legenda de status: ✅ temos os dados · 🟡 temos em parte · ❌ falta dado · 🛠 já feito nesta sessão

---

## Resumo

| | Análise | Layout / organização | Total |
|---|---|---|---|
| ✅ Possível com os dados que já temos (seção 1) | 9 (A1–A9) | 10 (B1–B10) | 19 |
| 🟡 / ❌ Parcial ou sem dado (seção 2) | 10 (D1–D10: 3 parciais, 7 sem dado) | 2 (E1–E2, dependem de D) | 12 |
| Fora do painel (ETL, documentação, decisões) (seção 3) | | | 5 (F1–F5) |

Os ids (A1, B2…) são usados nas referências cruzadas e na seção de pendências.

---

## 1. Possíveis com os dados que já temos

### 1A. Análise

| Id | O que foi pedido | O que a base tem | Observação |
|---|---|---|---|
| A1 | **Média esperada de visitas domiciliares** (ACS) na tela Produção, em vez de só a linha de visitas (00:06:54) | `fato_aps_equipe_pagamento`, componente "ACS (direto)": ACS pagos por parcela, 12 meses | 🛠 **Feito** (ACS pagos × 700, linha sobre barras). O CNES (`fato_cnes_vinculo`) é um retrato único de 202610, sem série mensal de ACS. |
| A2 | **Odontologia com o dobro do tempo esperado**; as demais categorias também devem ter tempo próprio (decisão) | `fato_produtividade_vinculo` já separa "Cirurgião dentista" e "Técnico e auxiliar de saúde bucal". A regra hoje é única (`REGRA_PRODUTIVIDADE`, 4 atendimentos/h) | É só tornar o parâmetro **por categoria**. Falta definir os tempos das outras categorias: Helton citou educação física, nutricionista e farmacêutico, e ninguém fixou os valores. |
| A3 | **Teto MAC: divergência 430 mi × 389 mi** e desconto de 40 mi "PCEP" (01:09:09) | `fato_mac_teto_resumo`: Teto MAC R$ 430,18 mi; **PCEP −R$ 40,52 mi**; Teto MAC com PCEP R$ 389,66 mi | A divergência é a mesma conta mostrada em dois pontos da tela, **sem o rótulo de que 389 = 430 − PCEP**. O significado da sigla ainda precisa ser confirmado (tarefa do Helton). |
| A4 | **Teto MAC 2026 não aparece** na evolução (01:11:20) | `fato_mac_teto_evolucao` termina em **2025** (R$ 392,8 mi). O valor anual de 2026 está em `fato_mac_teto_resumo` | Dá para acrescentar 2026 à evolução a partir do resumo, rotulado como "vigente". |
| A5 | **Produção hospitalar mensal repetida (52,2 mi em todos os meses)** (01:14:05) | `fato_sih_mensal` varia de R$ 22 a 27 mi por mês (set/2026 tem só 4,8 mi, mês incompleto) | O código (`modelo-aps.js`, cabeçalho) diz que a série hospitalar "repete o total, igual ao relatório original", ou seja, **reproduz de propósito um defeito do Power BI**. A correção é possível com os dados atuais. O valor de 52,2 mi não bate com nenhum mês da base, então é preciso entender de onde vem antes de trocar. |
| A6 | **Emendas parlamentares** como fonte de recurso (00:26:43, 00:28:42) | `fato_fns_repasse` tem 3 ações "EMENDA – …": APS (estruturação da rede e incremento de custeio) e MAC (incremento de custeio hospitalar e ambulatorial). Somam **R$ 73,4 mi** no período | Dá para montar uma seção "Emendas" por mês e por finalidade. |
| A7 | **Incentivo de custeio do SAMU** (00:28:42) | `fato_fns_repasse`: ação "SAMU 192", **R$ 7,4 mi** | Dá para mostrar o valor mensal fixo de custeio do SAMU. |
| A8 | **Vigilância em saúde, parte financeira** (00:26:43) | `fato_fns_repasse`: grupo "Vigilância em Saúde" (R$ 25,4 mi), com ações de vigilância sanitária, DST/AIDS e hepatites virais e despesas diversas | Cobre só o **repasse federal**. Casos de arboviroses e dengue e as subfunções do fundo municipal estão no bloco 2 (D6, D7). |
| A9 | **Cruzar CBO × produção** (por exemplo, psicólogo na eMulti ou na média complexidade) para reorganizar carga horária e faturar no MAC (00:08:40) | `fato_cnes_vinculo` (CBO, carga horária SUS, CNES) e `fato_sia_mensal` (CBO, CNES, procedimento) | Cruzamento novo, mas os dois lados existem. |

### 1B. Layout / organização

| Id | O que foi pedido | O que a base tem | Observação |
|---|---|---|---|
| B1 | **Observação de "últimos 12 meses"** na Produção e abaixo dos números de procedimentos (decisão) | A tela já usa 12 competências (dez/2025 a nov/2026) | Só texto. Em Procedimentos, ver D1, porque hoje a série tem 10 meses. |
| B2 | **Referência temporal** nas telas, por exemplo "setembro/26" na cobertura (00:00:00) | `fato_aps_cobertura_oficial.competencia`, `fato_aps_equipe_pagamento.parcela/competencia_cnes` | Só rótulo. |
| B3 | **Tooltip do repasse federal mensal**: ao passar o mouse sobre o total, mostrar o que aumentou ou caiu (00:00:00) | `fato_aps_plano`, por parcela e plano | 🛠 Já mostra o valor por plano. Falta a **variação contra o mês anterior** por plano, que é o que o Helton descreveu ("o que aumentou, o que perdeu"). |
| B4 | **Removido**: Era apenas um mal entendido da transcrição da reunião.
| B5 | **ESF e EAP lado a lado** nos gráficos de vínculo e qualidade, como no SIAPS (decisão) | `fato_aps_classificacao_dimensao`, com `tipo_equipe` eSF/eAP e as duas dimensões (cadastro e acompanhamento) | Ver a nota sobre o ponto em aberto no bloco 4 (P1). |
| B6 | **Estabelecimentos privados**: filtro para incluí-los ou não; separar administração pública de prestadores por natureza jurídica (00:18:13) | `dim_estabelecimento.natureza_juridica` e `_desc` (28 naturezas, sem nulos), `tp_gestao`, `gestao_municipal`, `atende_sus`, `no_escopo` | Natal tem 3.228 estabelecimentos, dos quais 116 são órgão público municipal e 72 são sociedades limitadas dentro do escopo. **Não há coluna de "contratualização com o SUS"**, o mais próximo é `atende_sus`. |
| B7 | **Tirar leitos e instalações genéricas** da tela CNES na APS, ou trocar por informação do município (00:11:26) | `fato_cnes_servico`, `dim_estabelecimento` | A tela hoje vem do estudo MAC. Dá para filtrá-la para o escopo da APS. Ver P2 sobre o desencontro entre Andrea e Leonardo. |
| B8 | **Corrigir a tela Procedimentos da APS**, que mistura os relatórios "Procedimentos" do SIAPS, que olha pra produção SIGTAP, com dados do DataSUS, SIA (00:38:58) | `fato_aps_sigtap` (procedimento e quantidade) e `dim_procedimento` | Leonardo reconheceu o erro e pediu revisão. A correção é possível com a base atual. É necessário separa os relatórios de produção ambulatorial do DATASUS e "Procedimentos" do SIAPS. Ambos são registros de procedimentos SIGTAP, mas os do DATASUS é produção ambulatorial, do SIAPS é atendimentos na APS registrados através de códigos de procedimento SIGTAP |
| B9 | **Botão "ver financeiro" com modal** na tela de vínculo e qualidade, ligando à tela de financiamento (decisão, 00:49:24) | Ver D2 | O botão e o modal são layout. O conteúdo depende de D2. |
| B10 | **Nova navegação proposta por Andrea**: Panorama municipal → equipes e serviços → Financiamento APS → produção e vigilância → fragilidades (00:22:07) | `fato_equipe_sem_financiamento` (ativas, credenciadas, homologadas, financiadas) e `fato_aps_equipe_pagamento` cobrem a parte de equipes | Reorganização de telas. O detalhamento está em Nova navegação.md. A parte de "valor em risco" depende de D2. |

---

## 2. Exigem dados que ainda não temos (ou temos só em parte)

### 2A. Análise

| Id | O que foi pedido | O que a base tem | O que falta |
|---|---|---|---|
| D1 | **Procedimentos com 12 meses** (hoje só 10) (00:37:25) | `fato_aps_sigtap` cobre **202512 a 202609** | ❌ Faltam **202610 e 202611**. Leonardo disse que o SIAPS já tem até novembro, então é falha de extração: verificar pipeline de extração e rodar a coleta de novo. |
| D2 | **Projeção de perdas financeiras** por classificação de vínculo e qualidade: perda mensal, por quadrimestre e anual, se a equipe não melhorar (decisão; 00:25:45, 00:47:42) | Contagem de equipes por classificação e quadrimestre (`fato_aps_classificacao*`) e valor pago por componente (`fato_aps_equipe_pagamento`) | ❌ A **tabela de valores por classificação** (R$ por equipe e mês, por tipo de equipe, para ótimo, bom, suficiente e regular), da portaria do cofinanciamento. Sem ela não há como estimar o que a equipe deixa de receber. Falta também a regra de quando o pagamento por resultado passa a valer. |
| D3 | **Cofinanciamento federal em seis componentes** (00:22:07) | `fato_aps_plano` tem **9 planos orçamentários** (por exemplo, "eSF e eAP", saúde bucal, ACS, eMulti, per capita) | 🟡 Os planos **não coincidem** com os seis componentes da portaria. Dentro de "eSF e eAP" não dá para separar fixo, vínculo e qualidade. Faltam a lista dos seis componentes (Andrea) e o mapeamento ou a abertura dos valores. |
| D4 | **IMUT/eMulti**: média de atendimento individual por pessoa e "ações interprofissionais" conforme a nota técnica (00:49:24) | `fato_aps_producao` tem eMulti e atendimento individual | 🟡 As medidas hoje são atendimentos, pessoas atendidas, atividades coletivas, procedimentos e visitas. **Ações interprofissionais** não aparecem como medida, e faltam as metas da nota técnica. |
| D5 | **Tabela complementar do estado** (APS, eletivas, laboratório de prótese, equipes de atenção domiciliar) (00:29:49) | Nada. O FNS é só federal | ❌ Fonte estadual de repasses. Andrea mencionou que existe um BI do estado. Falta definir de onde vem e como é extraído. |
| D6 | **Vigilância: casos de arboviroses e dengue** (00:26:43) | Nada | ❌ Dados epidemiológicos (SINAN ou painel municipal). Helton pediu só para ir anotando, "não precisa agora". |
| D7 | **Subfunções do fundo municipal** (vigilância epidemiológica e sanitária, alimentação e nutrição) (00:27:30) | Nada | ❌ Dado contábil do município (prestação de contas, fundo municipal). |
| D8 | **TFD e custo/resultado**: custo municipal de transporte, hospedagem e alimentação; comparar com o fluxo de residentes (00:33:29) | A tela de regionalização existe. Procedimentos de TFD no SIA **não foram verificados** | ❌ Andrea diz que o TFD quase não é registrado; o custo é despesa municipal e não vem de nenhuma base que temos. |
| D9 | **PPI** (pactuação entre municípios, deliberações CIB/CIR) (00:35:35) | Nada | ❌ Documentos de pactuação estadual. |
| D10 | **Equipes e serviços fora do CNES/SIAPS padrão**, como CESB, CEL e laboratório de prótese, para recuperar receita (00:54:54) | `fato_sia_mensal` por tipo de unidade e procedimento | 🟡 Há produção ambulatorial, mas Leonardo observou que "aqui não tem faturamento" para essas equipes. O cruzamento produção × faturamento citado por Andrea ainda não existe. |

### 2B. Layout dependente de dados que faltam

| Id | Item | Depende de |
|---|---|---|
| E1 | Cenários financeiros interativos na aba **Fragilidades** (botões e modais) | D2 |
| E2 | Seção de **financiamento forte** (Helton: "tem que aparecer"): federal, emendas, SAMU, vigilância, complementar do estado | A6, A7, A8 (temos); D3 e D5 (faltam) |

---

## 3. Fora do painel (ETL, documentação, estratégia)

| Id | Item | Situação |
|---|---|---|
| F1 | **Tirar o Power BI do fluxo** e enviar só os dados limpos de cada município ao banco, para reduzir custo (decisão) | Mudança de arquitetura de ETL, sem efeito na tela. |
| F2 | **Ajustar a nota técnica** para contemplar todas as equipes (tarefa da Andrea) | Documentação. Ela corrigiu na reunião: o vínculo e acompanhamento inclui todas as equipes avaliadas. |
| F3 | **Identificar o significado do PSP PCP** (tarefa do Helton) | Com A3, a base indica o componente PCEP. Falta só a confirmação. |
| F4 | **Analisar a produção do SAMU** em unidades móveis pré-hospitalares (tarefa do Helton) | Ver P3. A base já tem produção dessas unidades. |
| F5 | **Integração com o sistema do parceiro Eric** e replicação em outros municípios (00:29:49) | Decisão futura, depois de a ferramenta estar pronta. |

---

## 4. Pontos a conferir

**P1. ESF e EAP: unificar ou lado a lado?** As anotações registram "lado a lado" como decisão. Na transcrição, Helton pediu um gráfico com o **total de 173 equipes** (150 eSF + 23 eAP) e a separação ao clicar. Andrea disse que gosta de mostrar a comparação, e que a nota técnica considera todas as equipes. A conversa fecha em "lado a lado, como no SIAPS" (00:44:39). Vale confirmar se o total de 173 também deve aparecer. Os dados para isso existem.

**P2. Tela CNES na APS.** Andrea disse "sai, confunde", mas também argumentou que o painel do CNES serve para montar equipes e ampliar o financiamento. Leonardo propôs "sair ou trocar pelas informações que fazem sentido". O resultado é filtrar para o município, não apagar a tela.

**P3. Produção do SAMU.** Helton viu "nada gerado" nas unidades móveis. Em `fato_sia_mensal` há **12 CNES de unidades móveis pré-hospitalares, todos no escopo**, com 326 linhas e **61.518 procedimentos aprovados** de 4 códigos, incluindo o 0301030189 (suporte avançado). O **valor aprovado é zero**. A explicação de Andrea (custeio fixo, sem pagamento por procedimento) combina com isso. O que parecia ausência pode ser valor zerado na tela, não falta de registro. Vale checar a tela com essa hipótese antes de investigar o registro.

**P4. Erro provável nas anotações do Gemini.** O texto diz "valores de 19,81 e 29 reais", e depois cita o código "1981". Na fala, Helton diz "esse mesmo, 1981" e Leonardo diz "aí paga 29". Provavelmente 1981 é o valor R$ 19,81, e não um código SIGTAP. Convém checar no SIGTAP antes de usar.

**P5. Profissionais atualizados "mês a mês".** Leonardo confirmou que o número é atualizado mensalmente. Em `fato_cnes_vinculo` há **uma única competência (202610)**, ou seja, um retrato, não uma série. Nenhuma tela hoje mostra a evolução mensal de profissionais, e a base atual não permite.

**P6. Produção ambulatorial: o que retirar.** Item "não atribuído". Andrea tende a manter ("informação nunca é demais, está numa aba separada"). Helton quer rever o que sai. Falta decidir o escopo, e há ideia de usar a tela para CESB/CEL/laboratório de prótese (D10).

**P7. Cofinanciamento "em seis componentes".** A anotação cita seis; Andrea lista na fala equidade (valores fixos), vínculo e acompanhamento, qualidade, saúde bucal e produção registrada. É preciso a lista oficial da portaria para fechar D3.

---

## 5. O que já foi feito nesta sessão (para não duplicar)

- Visitas domiciliares esperadas (ACS pagos × 700) como linha sobre barras: **A1**.
- Dica do gráfico "Repasse federal por parcela" com valores por plano orçamentário: parte de **B3**.
- Remoção dos dois cards "Técnico de enfermagem" da tela Rede e profissionais.

---

## 6. Sugestão de ordem

1. **Rápidas (só texto e rótulo):** B1, B2, A3, A4.
2. **Correções de erro:** B8, A5, D1 (reextração), P3 (checar SAMU).
3. **Com dados que já temos:** A2, B3, B5, B6, B7, A6, A7, A8.
4. **Dependem de uma definição:** D2 e D3 (valores por classificação e componentes) destravam E1, E2 e B9. Esse é o bloco de maior valor para os gestores e o que mais precisa de insumo da Andrea.
5. **Fonte nova:** D5 a D9. Priorizar D5 (complementar do estado), porque Andrea apontou onde extrair.
