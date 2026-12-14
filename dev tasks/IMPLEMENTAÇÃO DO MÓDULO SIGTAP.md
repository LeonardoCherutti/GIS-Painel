# PROJETO: IMPLEMENTAÇÃO DO MÓDULO SIGTAP — PAINEL GIS

## 1. CONTEXTO DO PROJETO

Estamos desenvolvendo uma evolução do Painel GIS, uma plataforma de disponibilização de estudos técnicos, indicadores e ferramentas de análise relacionadas à gestão pública de saúde.

O repositório do projeto é:

`LeonardoCherutti/GIS-Painel`

Branch principal: `main`.

O Painel GIS já possui uma estrutura de navegação, identidade visual, catálogo de estudos, mecanismos de pesquisa e organização dos conteúdos.

O objetivo desta tarefa é incorporar uma nova ferramenta ao Painel GIS: um módulo denominado **SIGTAP**, destinado à consulta, análise e simulação de faturamento de procedimentos do Sistema Único de Saúde.

Esse módulo será inspirado funcionalmente no seguinte sistema:

https://www.portaldofaturamento.com.br/

O sistema de referência deve ser estudado detalhadamente para identificar e reproduzir suas funcionalidades relacionadas à consulta e simulação de faturamento SUS.

IMPORTANTE: não queremos incorporar os módulos de análise de produção hospitalar do Portal do Faturamento. O escopo é exclusivamente o simulador e as ferramentas de consulta relacionadas à Tabela SIGTAP.

O resultado deve ser uma ferramenta nativa do Painel GIS, e não um iframe ou uma simples incorporação do site de referência.

## 2. OBJETIVO PRINCIPAL

Desenvolver um módulo SIGTAP completo, funcional e integrado ao Painel GIS, reproduzindo as funcionalidades de consulta e simulação de faturamento existentes no Portal do Faturamento.

A ferramenta deverá permitir que profissionais de faturamento, gestores hospitalares, equipes técnicas de secretarias municipais de saúde e consultores realizem consultas e simulações envolvendo:

- Procedimentos SIGTAP.
- Valores de remuneração SUS.
- Serviços hospitalares (SH).
- Serviços profissionais (SP).
- Serviços ambulatoriais (SA).
- Órteses, próteses e materiais especiais (OPME).
- Compatibilidade entre procedimentos.
- Compatibilidade com CID-10.
- Compatibilidade com CBO.
- Habilitações.
- Incrementos financeiros.
- Instrumentos de registro (AIH e APAC).
- Regras e atributos complementares.
- Competências da tabela SIGTAP.
- Correspondências entre SIGTAP e TUSS.

A ferramenta deve ser útil tanto para consultas individuais quanto para simulações de composição de pacotes de faturamento.

## 3. ETAPA OBRIGATÓRIA: ANÁLISE DO SISTEMA DE REFERÊNCIA

Antes de implementar qualquer funcionalidade, estude o Portal do Faturamento:

https://www.portaldofaturamento.com.br/

Explore especialmente:

### 3.1. Simulador SIGTAP

https://www.portaldofaturamento.com.br/simulador/

Identifique:

- Como funciona a busca de procedimentos.
- Como funciona a busca por CID.
- Como são apresentados os procedimentos encontrados.
- Como são apresentados os valores.
- Como são identificadas as OPMEs compatíveis.
- Como funciona a seleção de OPMEs.
- Como são calculados os valores dos pacotes.
- Como são diferenciadas as modalidades AIH e APAC.
- Como são apresentadas as quantidades máximas permitidas.
- Como são tratadas as incompatibilidades.

### 3.2. Detalhamento individual de procedimentos

Exemplo:

https://www.portaldofaturamento.com.br/procedimento/0406030014.html

Identifique todos os dados apresentados:

- Código e descrição.
- Competência.
- Complexidade.
- Financiamento.
- Modalidade de atendimento.
- Instrumentos de registro.
- Sexo permitido.
- Idade mínima e máxima.
- Quantidade máxima.
- Média de permanência.
- Valores SH, SP, SH + SP e SA.
- Descrição do procedimento.
- OPMEs compatíveis.
- Procedimentos compatíveis.
- CIDs compatíveis.
- CBOs relacionados.
- Habilitações.
- Incrementos por habilitação.
- Leitos.
- Serviços.
- Atributos complementares.
- Correspondência TUSS.

### 3.3. Navegação pela tabela

https://www.portaldofaturamento.com.br/grupos.html

Analise a navegação por:

- Grupo.
- Subgrupo.
- Forma de organização.
- Procedimentos.

A navegação deverá permitir explorar a tabela mesmo quando o usuário não conhece o código ou o nome exato do procedimento.

### 3.4. Consulta por CID

Investigue o comportamento da busca por CID, especialmente:

- Busca pelo código CID.
- Busca pela descrição.
- Relação entre CID e procedimento.
- Identificação de procedimentos que aceitam determinado CID.
- Identificação de quando o CID pode ser utilizado como diagnóstico principal.

Não presuma que todos os procedimentos possuem restrições de CID. Reproduza a lógica efetivamente existente na tabela SIGTAP.

### 3.5. Limitação importante

Não reproduza:

- Consulta de produção por hospital.
- Ranking de hospitais.
- Valores faturados por estabelecimento.
- AIHs aprovadas ou rejeitadas por hospital.
- Evolução mensal de faturamento hospitalar.
- Indicadores de produção hospitalar.

Esses recursos estão fora do escopo.

Ao finalizar a investigação, documente as funcionalidades identificadas e seus respectivos comportamentos.

## 4. ETAPA OBRIGATÓRIA: ANÁLISE DO PAINEL GIS

Antes de começar a implementação, examine o repositório existente.

Identifique:

1. Estrutura de diretórios.
2. Tecnologias utilizadas.
3. Framework principal.
4. Sistema de roteamento.
5. Componentes compartilhados.
6. Identidade visual.
7. Sistema de navegação.
8. Organização dos estudos e módulos.
9. Mecanismos de responsividade.
10. Estratégia de carregamento de dados.
11. Hospedagem e infraestrutura.
12. Possibilidades de integração de novas funcionalidades.

O módulo SIGTAP deve ser incorporado à estrutura existente, respeitando os padrões arquiteturais e visuais do Painel GIS.

Não crie uma aplicação completamente independente se for possível desenvolver o módulo dentro da arquitetura atual.

Não altere desnecessariamente funcionalidades existentes.

### Diretrizes arquiteturais

Considere os seguintes princípios:

- Modularidade.
- Baixo acoplamento.
- Alta coesão.
- Reutilização de componentes.
- Separação entre apresentação, regras de negócio e acesso aos dados.
- DRY.
- SOLID.
- Clean Code.

A arquitetura planejada para os dashboards próprios do Painel GIS considera React, Apache ECharts, DuckDB-Wasm e arquivos Parquet, com possibilidade de utilização de outros componentes conforme a necessidade.

Não assuma que essas tecnologias precisam ser utilizadas integralmente no módulo SIGTAP. Primeiro verifique a arquitetura efetivamente existente e escolha a solução mais adequada.

O módulo deve compartilhar a identidade visual do Painel GIS, sem parecer um sistema externo.

## 5. ESTRUTURA FUNCIONAL DO MÓDULO SIGTAP

A ferramenta deverá possuir uma navegação própria, organizada em áreas funcionais.

### 5.1. Página inicial do módulo

Criar uma página inicial do SIGTAP contendo:

- Identificação da competência vigente.
- Campo de pesquisa geral.
- Acesso ao simulador de faturamento.
- Acesso à consulta por CID.
- Acesso à navegação por grupos.
- Acesso à consulta de procedimentos.
- Acesso à correspondência TUSS.

A busca geral deverá aceitar:

- Código SIGTAP.
- Nome do procedimento.
- Código CID.
- Descrição do CID.
- Código TUSS.
- Nome da OPME.

Os resultados devem ser organizados por categoria.

### 5.2. Consulta de procedimentos

Implementar um mecanismo de pesquisa com:

- Busca por código.
- Busca por descrição.
- Busca parcial.
- Busca textual.
- Filtros por grupo.
- Filtros por subgrupo.
- Filtros por complexidade.
- Filtros por modalidade.
- Filtros por instrumento de registro.
- Filtros por financiamento.
- Filtro de competência.

Apresentar resultados em tabela ou cards, contendo pelo menos:

- Código.
- Descrição.
- Complexidade.
- Modalidade.
- Instrumento de registro.
- Valor correspondente.

Permitir abrir o detalhamento individual de cada procedimento.

### 5.3. Detalhamento dos procedimentos

Criar uma página individual para cada procedimento.

Organizar as informações em seções:

**Identificação**
- Código SIGTAP.
- Nome.
- Descrição.
- Competência.
- Grupo.
- Subgrupo.
- Forma de organização.

**Valores**
- SH.
- SP.
- Total SH + SP.
- SA.
- Eventuais complementos financeiros disponíveis na base.

**Características**
- Complexidade.
- Financiamento.
- Modalidade.
- Instrumento de registro.
- Sexo.
- Idade mínima.
- Idade máxima.
- Quantidade máxima.
- Média de permanência.
- Pontos.
- Tempo de permanência.

**Compatibilidades**
- OPMEs.
- Procedimentos secundários.
- Procedimentos especiais.
- CIDs.
- CBOs.
- Habilitações.

**Regras complementares**
- Incrementos por habilitação.
- Leitos.
- Serviços.
- Classificações.
- Atributos complementares.
- Restrições aplicáveis.

**Correspondência TUSS**
- Código TUSS.
- Descrição.
- Grau de equivalência.
- Procedimento SIGTAP correspondente.

As informações devem ser organizadas visualmente, evitando uma página excessivamente extensa ou uma tabela única com todos os dados.

Utilize abas, seções expansíveis ou componentes equivalentes quando apropriado.

### 5.4. Simulador de faturamento

Esta é a funcionalidade central do projeto.

Desenvolver um simulador que permita selecionar um procedimento principal e montar um pacote de faturamento.

O usuário deverá:

1. Pesquisar um procedimento principal.
2. Selecionar o procedimento.
3. Escolher o instrumento de registro (AIH ou APAC), quando aplicável.
4. Visualizar as OPMEs compatíveis.
5. Selecionar as OPMEs que deseja incluir.
6. Informar as quantidades.
7. Visualizar os valores individuais.
8. Visualizar o valor total do pacote.

O sistema deverá apresentar:

- Procedimento principal.
- Código SIGTAP.
- Instrumento de registro.
- Valor do procedimento principal.
- Lista de OPMEs selecionadas.
- Código de cada OPME.
- Descrição.
- Quantidade.
- Quantidade máxima permitida.
- Valor unitário.
- Valor total por item.
- Total de OPMEs.
- Total geral do pacote.

Implementar atualização automática dos valores sempre que o usuário alterar a composição do pacote.

#### Regras de cálculo obrigatórias

Para AIH:

- Procedimento principal: SH + SP.
- OPME: SH.

Para APAC:

- Procedimento principal: SA.
- OPME: SA.

O cálculo deverá respeitar as regras de compatibilidade e os valores específicos de cada instrumento.

Não utilizar o mesmo campo de valor para AIH e APAC indiscriminadamente.

Não permitir quantidades superiores aos limites definidos na tabela.

Quando determinada OPME não possuir quantidade máxima definida, respeitar a semântica do dado original, sem presumir um limite inexistente.

Quando houver diferença de valores entre AIH e APAC, apresentar o valor correspondente à modalidade selecionada.

O resultado deve apresentar uma memória de cálculo transparente.

**IMPORTANTE:** não adicionar automaticamente incrementos de habilitação, diárias ou procedimentos secundários ao total do pacote se eles não fizerem parte da regra de cálculo do simulador de referência.

Esses valores podem ser apresentados separadamente como informações complementares.

Também não confundir valor tabelado com valor efetivamente recebido pelo estabelecimento.

### 5.5. Consulta de procedimentos por CID

Criar uma ferramenta independente de pesquisa por CID.

O usuário poderá informar um código ou descrição CID-10.

O sistema deverá apresentar:

- Código CID.
- Descrição.
- Procedimentos que aceitam o CID.
- Código SIGTAP.
- Descrição do procedimento.
- Valor.
- Modalidade.
- Instrumento de registro.
- Indicação de uso como diagnóstico principal ou secundário, conforme a informação existente na tabela.

Permitir clicar em um procedimento para acessar seu detalhamento ou iniciar uma simulação.

### 5.6. Consulta de compatibilidade entre procedimentos

Permitir consultar os procedimentos compatíveis com determinado procedimento principal.

Apresentar:

- Código do procedimento relacionado.
- Descrição.
- Instrumento de registro de origem.
- Instrumento de registro de destino.
- Tipo de compatibilidade.
- Quantidade permitida.

Diferenciar corretamente as regras de AIH e APAC.

### 5.7. Consulta de OPME

Criar uma ferramenta que permita pesquisar OPMEs e identificar:

- Código SIGTAP.
- Descrição.
- Valor.
- Instrumento de registro.
- Procedimentos principais compatíveis.
- Quantidade máxima.
- Modalidade de utilização.

Permitir acessar o procedimento principal a partir da OPME.

### 5.8. Navegação por grupos

Implementar navegação hierárquica pela tabela:

Grupo → Subgrupo → Forma de organização → Procedimento.

Permitir visualizar a quantidade de procedimentos em cada categoria.

Exibir códigos e descrições.

Permitir abrir os procedimentos diretamente a partir da navegação.

### 5.9. Consulta de CBO e habilitações

Implementar consultas das informações relacionadas aos procedimentos:

- CBOs permitidos.
- Habilitações relacionadas.
- Códigos de habilitação.
- Descrições.
- Grupos de habilitação.
- Incrementos financeiros.

Os incrementos deverão ser apresentados de maneira discriminada por componente financeiro (SH, SP e SA), conforme os dados disponíveis.

Não presumir que a habilitação automaticamente gera direito ao incremento: apresentar a regra e suas condições conforme a tabela.

### 5.10. Correspondência TUSS

Implementar uma área de consulta de correspondência entre TUSS e SIGTAP.

Permitir pesquisar por:

- Código TUSS.
- Descrição TUSS.
- Código SIGTAP.
- Descrição SIGTAP.

Apresentar:

- Código TUSS.
- Descrição.
- Código SIGTAP correspondente.
- Descrição.
- Grau de equivalência.
- Observações sobre a correspondência.

Não tratar equivalência entre códigos como garantia de equivalência de faturamento.

## 6. BASE DE DADOS E ATUALIZAÇÃO DO SIGTAP

A qualidade dos dados é fundamental para o funcionamento do módulo.

A ferramenta deverá utilizar os dados oficiais da Tabela Unificada do SIGTAP, disponibilizados pelo DATASUS.

Investigue os arquivos e formatos oficiais disponíveis para download.

Identifique os arquivos necessários para alimentar todas as funcionalidades descritas.

Considere especialmente:

- Procedimentos.
- Valores.
- Compatibilidades.
- OPME.
- CID.
- CBO.
- Habilitações.
- Incrementos.
- Serviços.
- Classificações.
- Leitos.
- Atributos.
- Grupos.
- Subgrupos.
- Formas de organização.

Não construa uma base manual com informações copiadas do Portal do Faturamento.

A fonte primária deverá ser o SIGTAP oficial.

### Estratégia de dados

Proponha uma estrutura de armazenamento eficiente, considerando:

- Importação por competência.
- Histórico de competências.
- Relacionamentos entre tabelas.
- Integridade referencial.
- Consultas rápidas.
- Atualização automatizada.

A arquitetura poderá utilizar Parquet e DuckDB, caso sejam compatíveis com a solução identificada no Painel GIS.

Se necessário, considere um banco relacional para armazenar dados que exijam relacionamentos ou operações transacionais.

Não duplicar informações desnecessariamente.

### Competências

A ferramenta deverá identificar claramente a competência dos dados utilizados.

O usuário deverá conseguir consultar competências anteriores quando os dados estiverem disponíveis.

Não misturar valores de competências diferentes em uma mesma simulação.

Uma simulação deverá sempre utilizar uma competência definida.

A atualização da tabela deverá preservar os dados históricos.

## 7. EXPERIÊNCIA DO USUÁRIO E IDENTIDADE VISUAL

O módulo deverá parecer parte integrante do Painel GIS.

Não reproduzir literalmente a identidade visual do Portal do Faturamento.

Utilizar os componentes, cores, tipografia, espaçamentos, navegação e padrões já existentes no Painel GIS.

A interface deve transmitir:

- Profissionalismo.
- Clareza.
- Precisão.
- Confiabilidade.
- Facilidade de utilização.

Dar atenção especial à experiência de uso do simulador.

A composição do pacote deve ser intuitiva.

Os valores devem ter destaque visual.

As informações técnicas devem ser organizadas de forma hierárquica.

A interface deverá funcionar adequadamente em:

- Desktop.
- Notebook.
- Tablet.
- Smartphone.

Evitar excesso de informações simultâneas.

Utilizar tabelas, cards, abas, filtros, modais e componentes expansíveis conforme a necessidade.

A busca deve ser rápida e apresentar sugestões enquanto o usuário digita.

## 8. REQUISITOS DE QUALIDADE

A implementação deverá observar os seguintes requisitos:

1. Todos os cálculos devem ser realizados com precisão decimal.
2. Não utilizar ponto flutuante de forma que gere erros de arredondamento financeiro.
3. As regras de AIH e APAC devem estar separadas e testáveis.
4. As compatibilidades devem respeitar os dados oficiais.
5. As quantidades máximas devem ser validadas.
6. Os valores devem estar vinculados à competência correta.
7. As consultas devem apresentar a origem dos dados.
8. Os componentes devem ser reutilizáveis.
9. O sistema deve apresentar estados de carregamento, erro e ausência de resultados.
10. A aplicação não deve apresentar informações fictícias como se fossem dados reais.
11. As regras de negócio devem possuir testes automatizados.
12. A navegação deve ser consistente com o restante do Painel GIS.

Criar testes para os cálculos de AIH e APAC, incluindo cenários com múltiplas OPMEs, quantidades máximas, valores diferentes por instrumento e ausência de compatibilidade.

## 9. ESCOPO EXCLUÍDO

Não desenvolver funcionalidades relacionadas à produção hospitalar.

Estão expressamente excluídos:

- Indicadores de produção.
- Consulta de faturamento por hospital.
- Ranking de estabelecimentos.
- Evolução mensal de faturamento.
- Consulta de AIHs aprovadas.
- Consulta de AIHs rejeitadas.
- Motivos de rejeição de AIH.
- Comparação de hospitais.
- Indicadores de desempenho hospitalar.

O módulo deverá concentrar todos os esforços na consulta e simulação de faturamento a partir da Tabela SIGTAP.

## 10. ETAPAS DE EXECUÇÃO

Organize o desenvolvimento nas seguintes etapas.

### ETAPA 1 — Diagnóstico

Estudar o Portal do Faturamento e o repositório do Painel GIS.

Documentar:

- Funcionalidades identificadas.
- Regras de negócio.
- Dados necessários.
- Arquitetura atual.
- Estratégia de integração.
- Eventuais limitações técnicas.

### ETAPA 2 — Arquitetura

Definir:

- Estrutura do módulo.
- Componentes.
- Rotas.
- Modelo de dados.
- Estratégia de importação do SIGTAP.
- Camada de regras de negócio.
- Estratégia de testes.

### ETAPA 3 — Preparação dos dados

Desenvolver o processo de importação e tratamento dos dados oficiais do SIGTAP.

Validar os relacionamentos e a consistência das informações.

### ETAPA 4 — Desenvolvimento funcional

Implementar:

1. Página inicial SIGTAP.
2. Busca geral.
3. Consulta de procedimentos.
4. Detalhamento individual.
5. Simulador AIH/APAC.
6. Consulta por CID.
7. Consulta de OPME.
8. Compatibilidade de procedimentos.
9. Consulta de CBO.
10. Consulta de habilitações e incrementos.
11. Navegação por grupos.
12. Correspondência TUSS.
13. Histórico de competências.

### ETAPA 5 — Testes e validação

Comparar os resultados do módulo com o Portal do Faturamento e com a tabela oficial SIGTAP.

Utilizar procedimentos reais como casos de teste.

Validar especialmente os cálculos de AIH e APAC e a composição dos pacotes com OPME.

### ETAPA 6 — Integração

Integrar o módulo à navegação do Painel GIS.

Garantir que:

- O acesso seja realizado pela estrutura existente.
- A navegação não prejudique o catálogo atual.
- A identidade visual seja preservada.
- As rotas funcionem corretamente.
- O módulo seja responsivo.
- Não ocorram regressões nas funcionalidades existentes.

## 11. CRITÉRIOS DE ACEITAÇÃO

O trabalho será considerado concluído quando:

- O módulo SIGTAP estiver acessível pelo Painel GIS.
- A consulta de procedimentos estiver funcional.
- O detalhamento apresentar as informações relevantes da tabela.
- A consulta por CID funcionar corretamente.
- A consulta de OPME funcionar corretamente.
- O usuário conseguir montar um pacote de faturamento.
- O cálculo de AIH estiver correto.
- O cálculo de APAC estiver correto.
- As quantidades máximas forem respeitadas.
- As compatibilidades forem respeitadas.
- A navegação por grupos estiver funcional.
- As consultas de CBO e habilitações estiverem disponíveis.
- A correspondência TUSS estiver disponível.
- A competência utilizada estiver claramente identificada.
- A ferramenta estiver integrada visualmente ao Painel GIS.
- Nenhuma funcionalidade de produção hospitalar tenha sido incorporada.

## 12. ORIENTAÇÃO FINAL

Não comece a desenvolver antes de compreender a estrutura existente e as regras de negócio do sistema de referência.

Não simplifique o simulador para uma calculadora de valores.

O objetivo é reproduzir a inteligência de consulta e relacionamento da Tabela SIGTAP, permitindo que o usuário compreenda não apenas quanto um procedimento remunera, mas também quais materiais, procedimentos complementares, diagnósticos, profissionais e habilitações estão relacionados a ele.

Priorize a fidelidade funcional, a precisão dos cálculos e a qualidade dos dados.

Sempre que encontrar uma regra que não esteja suficientemente documentada, investigue a fonte oficial antes de implementá-la.

Não invente regras de faturamento.

Não substitua funcionalidades por elementos meramente ilustrativos.

O resultado deve ser um módulo SIGTAP completo, confiável, intuitivo e integrado nativamente ao Painel GIS.