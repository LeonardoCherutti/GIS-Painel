// Explicações dos gráficos: aparecem no "i" ao lado do título (mesmo recurso do gráfico de Produtividade).
// Um gráfico com `info` próprio mantém o seu; os demais buscam aqui pelo título. Regras da busca (`explicacaoDoGrafico`):
//  1. chave com todos os títulos do gráfico unidos por " | " (gráficos que alternam quantidade e valor);
//  2. o título atual, sem o sufixo " (quantidade)" / " (valor)";
//  3. o trecho antes de " · " (títulos que levam o tipo de equipe, ex.: "Vínculo e Acompanhamento Territorial · eSF").
// Texto para o usuário do painel: sem nome de tabela, de coluna ou de rotina interna.

const E = {
  // ------------------------------------------------------------------ APS · cobertura e panorama
  'Percentual de cobertura': 'Cobertura populacional publicada pelo Ministério no mês mais recente: atenção primária, saúde bucal e agentes comunitários de saúde. Cada barra é a parte da população coberta pelas equipes cadastradas, limitada a 100%.',
  'Evolução do percentual de cobertura': 'Mesma cobertura publicada pelo Ministério, mês a mês. Ao passar o mouse sobre um ponto aparecem as equipes (ou agentes), as pessoas cobertas e a população usada no cálculo. Quedas indicam perda de equipes ou de agentes cadastrados.',
  'Estrutura etária': 'Pirâmide da população do município por faixa etária e sexo, a partir do Censo 2022 do IBGE: homens à esquerda e mulheres à direita. Os cartões ao lado somam grupos de interesse da Atenção Primária (adultos de 20 a 49 anos, mulheres em idade fértil, crianças menores de 5 anos e idosos).',
  'Estabelecimentos por tipo de unidade': 'Quantidade de estabelecimentos do escopo da Atenção Primária sob gestão municipal, por tipo de unidade, no cadastro CNES mais recente. Ao passar o mouse aparece quantos deles têm alguma fragilidade apontada pelo estudo.',
  'Atendimentos individuais na Atenção Primária': 'Atendimentos individuais registrados no SIAPS em cada mês, somando todas as categorias profissionais. Ao passar o mouse sobre o mês aparece a divisão por tipo de equipe. Meses mais recentes podem ser preliminares.',
  'Equipes: credenciadas, homologadas e pagas': 'Para cada tipo de equipe: credenciadas (credenciamento publicado em portaria), homologadas (habilitadas ao repasse) e pagas (que receberam na parcela de referência do Relatório APS). Pagas abaixo de homologadas indica equipe sem repasse; homologadas abaixo de credenciadas indica portaria de homologação pendente.',
  'Repasse federal da Atenção Primária por parcela': 'Valor efetivamente repassado pelo Ministério da Saúde à Atenção Primária do município em cada parcela de pagamento, somando todos os planos orçamentários, segundo o Relatório APS.',

  // ------------------------------------------------------------------ APS · rede e profissionais
  'Profissionais SUS por ocupação (10 maiores)': 'As 10 ocupações (CBO) com mais profissionais com vínculo SUS nos estabelecimentos do escopo da Atenção Primária, na competência CNES mais recente. Clique numa barra para filtrar a tela por essa ocupação.',
  'Carga horária SUS semanal por ocupação (10 maiores)': 'As 10 ocupações (CBO) com maior soma de carga horária semanal SUS nos estabelecimentos da Atenção Primária, na competência CNES mais recente. Mostra onde está concentrada a capacidade de horas, não o número de pessoas.',
  'Profissionais SUS por estabelecimento (10 maiores)': 'Os 10 estabelecimentos da Atenção Primária com mais profissionais com vínculo SUS no cadastro CNES mais recente. Clique numa barra para filtrar a tela por esse estabelecimento.',
  'Equipes ativas nos estabelecimentos selecionados': 'Equipes ativas no CNES, por tipo, nos estabelecimentos escolhidos nos filtros (todos, quando nenhum está selecionado). Equipe ativa é a que não tem data de desativação até a competência.',

  // ------------------------------------------------------------------ APS · produção
  'Visitas domiciliares por mês': 'Barras: visitas domiciliares registradas no SIAPS em cada mês. Linha: visitas esperadas, calculadas como agentes comunitários pagos na parcela vezes o número de visitas de referência por agente (indicado no subtítulo). Barras abaixo da linha sugerem produção menor que o esperado.',
  'Atendimentos individuais por mês e tipo de equipe': 'Atendimentos individuais registrados no SIAPS por mês, empilhados por tipo de equipe. Permite ver qual equipe sustenta a produção e se alguma deixou de produzir.',
  'Atendimentos odontológicos por mês e tipo de equipe': 'Atendimentos odontológicos individuais registrados no SIAPS por mês, empilhados por tipo de equipe. Permite ver qual equipe de saúde bucal sustenta a produção.',
  'Atividades coletivas por mês e tipo de equipe': 'Atividades coletivas registradas no SIAPS por mês, empilhadas por tipo de equipe.',
  'Qualidade dos dados enviados ao SISAB': 'Cada coluna soma 100% dos registros enviados ao SISAB no mês, dividida pela situação da validação (aprovados e os diferentes motivos de reprovação). O cartão ao lado mostra o percentual de registros aprovados no período.',

  // ------------------------------------------------------------------ APS · procedimentos (SIGTAP)
  'Procedimentos registrados por mês': 'Total de procedimentos registrados na Ficha de Procedimentos da Atenção Primária (SIAPS) em cada mês.',
  'Procedimentos da APS por mês e grupo': 'Procedimentos da Atenção Primária por mês, empilhados por grupo do SIGTAP. Mostra a composição da produção e se algum grupo cresceu ou sumiu.',
  'Procedimentos mais realizados (15)': 'Os 15 procedimentos com maior quantidade realizada no período filtrado, somente os que têm código SIGTAP. Clique numa barra para filtrar a tela pelo procedimento.',
  'Procedimentos da APS por grupo, subgrupo e procedimento': 'Quantidade de procedimentos da Atenção Primária organizada em níveis: grupo, subgrupo e procedimento. Clique num grupo para descer ao subgrupo e ao procedimento; "Subir um nível" volta.',

  // ------------------------------------------------------------------ APS · conformidade (vínculo e qualidade)
  'Vínculo e Acompanhamento Territorial': 'Classificação das equipes (Ótimo, Bom, Suficiente, Regular) no componente Vínculo e Acompanhamento Territorial, por quadrimestre e para o tipo de equipe do título. Cada barra soma 100% das equipes com classificação válida; a dica mostra quantas são.',
  'Vínculo por dimensão': 'Classificação das equipes em cada dimensão do componente de Vínculo, por quadrimestre, para o tipo de equipe do título. Mostra qual dimensão puxa a classificação para baixo.',
  'Qualidade das equipes': 'Classificação das equipes no componente de Qualidade, por quadrimestre, para o tipo de equipe do título. Cada barra soma 100% das equipes com classificação válida.',
  'Qualidade: percentual de equipes Ótimo por indicador (último quadrimestre)': 'Para cada indicador do componente de Qualidade, o percentual de equipes eSF e eAP classificadas como Ótimo no quadrimestre mais recente. Indicadores com barra curta são os que mais limitam o valor recebido.',

  // ------------------------------------------------------------------ APS · fragilidades
  'Fragilidades por tipo': 'Quantidade de fragilidades apontadas pelo estudo, agrupadas por tipo (por exemplo, equipe sem profissional ou sem credenciamento). Fragilidade é um ponto a verificar no cadastro, não afirma irregularidade. Clique numa barra para filtrar a tela.',
  'Equipes sujeitas à suspensão, por motivo e tempo': 'Equipes que o Relatório APS lista como sujeitas à suspensão de repasse, agrupadas pelo motivo e há quantas competências seguidas isso ocorre. Quanto mais competências, mais próxima a suspensão.',
  'Equipes sem financiamento': 'Equipes ativas no CNES que ainda não aparecem como homologadas, ou seja, sem repasse federal, por tipo de equipe. A lista de fragilidades considera ainda o credenciamento e as solicitações de credenciamento pendentes; este gráfico mostra só a diferença entre ativas e homologadas.',
  'Estabelecimentos com mais fragilidades (10 maiores)': 'Os 10 estabelecimentos com mais fragilidades apontadas no cadastro CNES. Clique numa barra para filtrar a tela por esse estabelecimento.',
  'Valor deixado de receber no componente fixo': 'Diferença, em cada parcela, entre o valor cheio do componente fixo e o valor pago, por faixa de classificação das equipes de saúde da família. É o quanto o município deixou de receber por classificação abaixo da faixa máxima.',

  // ------------------------------------------------------------------ APS · componentes
  'Repasse da última parcela por componente': 'Valor da última parcela dividido por componente do pagamento da Atenção Primária (Relatório APS) e, dentro de cada um, por tipo de equipe. Clique num componente para detalhar.',
  'Repasse por componente em cada parcela': 'Valor repassado em cada parcela, empilhado por componente do pagamento da Atenção Primária. Mostra a composição do repasse ao longo do tempo.',
  'Outras fontes federais: emendas, SAMU e vigilância em saúde': 'Repasses do Fundo Nacional de Saúde ao município por mês de competência (valor líquido) de fontes fora do pagamento da Atenção Primária: emendas parlamentares, SAMU e vigilância em saúde.',

  // ------------------------------------------------------------------ CNES (Monitoramento e demais)
  'Profissionais SUS': 'Pessoas distintas com vínculo SUS nos estabelecimentos do município, em cada competência do CNES. Quedas bruscas indicam desligamentos ou atraso na atualização do cadastro.',
  'Médicos SUS e especialistas': 'Médicos com vínculo SUS em cada competência do CNES, separando generalistas e especialistas. Ajuda a ver perda ou ganho de capacidade médica na rede.',
  'Entradas e saídas de profissionais SUS': 'Pessoas que entraram e que saíram do conjunto de estabelecimentos do município de uma competência do CNES para a seguinte. Muitas saídas seguidas sinalizam rotatividade ou cadastro desatualizado.',
  'Carga horária SUS semanal de médicos especialistas': 'Soma da carga horária semanal SUS dos médicos especialistas, por competência do CNES. É a capacidade de horas de especialistas, não o número de pessoas.',
  'Leitos SUS': 'Leitos SUS existentes no município em cada competência do CNES.',
  'Serviços especializados SUS e habilitações': 'Serviços especializados com vínculo SUS e habilitações vigentes do município em cada competência do CNES.',
  'Leitos SUS por especialidade (último mês)': 'Leitos SUS da competência CNES mais recente, divididos por especialidade.',
  'Habilitações vigentes (último mês)': 'Habilitações em vigor na competência CNES mais recente.',

  // ------------------------------------------------------------------ Monitoramento · APS
  'Cobertura publicada (%)': 'Cobertura populacional publicada pelo Ministério para a Atenção Primária, mês a mês, limitada a 100%.',
  'Atendimentos individuais na APS': 'Soma dos atendimentos individuais das categorias profissionais registrados no SIAPS, mês a mês. Meses recentes podem ser preliminares.',
  'Visitas domiciliares e atendimentos odontológicos': 'Visitas domiciliares e atendimentos odontológicos registrados no SIAPS, mês a mês, para acompanhar a produção dos agentes comunitários e das equipes de saúde bucal.',
  'Atendimentos individuais por categoria profissional (12 meses)': 'Atendimentos individuais dos últimos 12 meses divididos por categoria profissional (por exemplo, médico, enfermeiro), para ver quem sustenta a produção.',
  'Equipes: teto, credenciadas e pagas': 'Por tipo de equipe, o teto de equipes do município, quantas estão credenciadas e quantas foram pagas na última parcela do Relatório APS. Distância entre credenciadas e pagas indica equipe sem repasse.',
  'Repasse efetivo da APS': 'Valor efetivamente repassado à Atenção Primária em cada parcela de pagamento, somando todos os planos orçamentários.',
  'Registros aprovados no SISAB (%)': 'Percentual de registros enviados ao SISAB que foram aprovados na validação, em cada mês, considerando todas as fichas. Percentual baixo indica registros perdidos para o cálculo do repasse.',
  'Internações por condições sensíveis à APS (%)': 'Parcela das internações de residentes (exceto obstetrícia) que poderiam ser evitadas por uma boa Atenção Primária. Valor alto e persistente sugere baixa resolutividade da APS.',
  'Produção da APS (códigos SIGTAP)': 'Procedimentos da Atenção Primária dos últimos 12 meses por grupo do SIGTAP; clique num grupo para descer ao subgrupo e ao procedimento.',
  'Procedimentos SIGTAP realizados': 'Quantidade de procedimentos distintos (com código SIGTAP) realizados em cada mês: mede a variedade de práticas ofertadas. Queda brusca pode indicar serviço interrompido ou mudança no registro.',
  'Procedimentos acompanhados': 'Procedimentos de acompanhamento priorizados na Atenção Primária: aferição de pressão arterial e de glicemia (hipertensão e diabetes) e exame citopatológico (rastreamento do câncer do colo do útero).',

  // ------------------------------------------------------------------ MAC · produção ambulatorial
  'Procedimentos ambulatoriais MAC aprovados | Valor aprovado da produção ambulatorial MAC': 'Produção ambulatorial de Média e Alta Complexidade aprovada em cada mês (financiamento MAC, gestão municipal). Alterne entre quantidade de procedimentos e valor aprovado. O último mês do SIA costuma estar incompleto.',
  'Procedimentos aprovados | Valor aprovado': 'Produção ambulatorial MAC aprovada organizada por grupo, subgrupo e procedimento. Clique num grupo para descer de nível; alterne entre quantidade e valor aprovado.',
  'Procedimentos por ocupação | Valor aprovado por ocupação': 'As 15 ocupações (CBO) com mais procedimentos ou maior valor aprovado na produção ambulatorial MAC do período filtrado.',
  'Procedimentos aprovados por estabelecimento (12 meses) | Valor aprovado por estabelecimento (12 meses)': 'Os 10 estabelecimentos de maior produção ambulatorial MAC aprovada nos últimos 12 meses, em quantidade ou em valor.',
  'Instrumento de registro (12 meses) | Valor por instrumento de registro (12 meses)': 'Produção ambulatorial MAC dos últimos 12 meses por instrumento de registro: BPA consolidado, BPA individualizado, APAC e RAAS. Mostra quanto da produção entra por cada tipo de registro.',
  'Procedimentos aprovados por complexidade | Valor aprovado por complexidade': 'Produção ambulatorial aprovada por nível de complexidade (média e alta), mês a mês, com todos os financiamentos sob gestão municipal.',
  'Procedimentos mais frequentes (12 meses) | Procedimentos de maior valor (12 meses)': 'Os 20 procedimentos ambulatoriais com maior quantidade ou maior valor aprovado nos últimos 12 meses.',

  // ------------------------------------------------------------------ MAC · produção hospitalar
  'Internações MAC aprovadas | Valor aprovado das internações MAC': 'Autorizações de Internação Hospitalar (AIH) aprovadas em cada mês (financiamento MAC, gestão municipal). Alterne entre número de internações e valor aprovado.',
  'Procedimentos mais frequentes (12 meses)': 'Os 15 procedimentos principais com mais AIH aprovadas nos últimos 12 meses, sob gestão municipal.',
  'Internações por especialidade (12 meses)': 'Internações aprovadas nos últimos 12 meses por especialidade do leito, sob gestão municipal.',
  'Internações por hospital (12 meses)': 'Os 10 estabelecimentos com mais internações aprovadas nos últimos 12 meses.',
  'Permanência média (dias)': 'Dias de permanência divididos pelo número de AIH aprovadas em cada mês, sem as AIH de longa permanência. Aumento pode indicar casos mais graves ou dificuldade de alta; queda brusca pode ser atraso no envio.',
  'Taxa de mortalidade hospitalar (%)': 'Óbitos divididos pelas AIH aprovadas em cada mês, em percentual. Em municípios pequenos, poucos casos já mudam bastante a taxa.',
  'Cirurgias eletivas': 'Internações de caráter eletivo com procedimento cirúrgico aprovadas em cada mês. Acompanha a capacidade de realizar cirurgias programadas.',
  'Rejeição de AIH (%)': 'AIH rejeitadas divididas pelas AIH apresentadas em cada mês. Percentual alto representa faturamento que não foi pago e precisa de correção.',

  // ------------------------------------------------------------------ MAC · regionalização
  'Evasão e invasão hospitalar (%)': 'Evasão: parcela das internações de residentes feitas fora do município. Invasão: parcela das internações realizadas no município que são de moradores de outros municípios. Evasão alta indica falta de oferta local; invasão alta indica papel de referência regional.',
  'Evasão e invasão ambulatorial (%)': 'Mesma leitura da regionalização hospitalar, para a produção ambulatorial. Considera só BPA individualizado, APAC e RAAS, porque o BPA consolidado não informa a residência do paciente.',
  'Para onde vão os residentes (internações, 12 meses)': 'Municípios que mais internaram moradores do município nos últimos 12 meses: indica de quais referências externas a rede local depende.',
  'De onde vêm os pacientes atendidos (internações, 12 meses)': 'Municípios de residência dos pacientes internados no município nos últimos 12 meses, para ver o alcance regional da rede.',
  'Para onde vão os residentes (ambulatorial, 12 meses)': 'Municípios onde moradores fizeram procedimentos ambulatoriais individualizados nos últimos 12 meses.',
  'Hospitais de referência dos residentes (12 meses)': 'Estabelecimentos de outros municípios que mais internaram moradores do município nos últimos 12 meses.',
  'Saldo de deslocamento hospitalar': 'Internações de não residentes no município menos internações de residentes fora dele, por mês. Saldo positivo indica que o município recebe mais pacientes do que envia, ou seja, é referência.',

  // ------------------------------------------------------------------ MAC · financiamento
  'Produção MAC aprovada e teto MAC mensal': 'Produção ambulatorial e hospitalar aprovada com financiamento MAC, sob gestão municipal, comparada ao teto MAC anual dividido por 12. O último mês do SIA pode estar incompleto.',
  'Utilização do teto MAC no mês (%)': 'Produção MAC aprovada no mês dividida pelo teto mensal. Referência gerencial: abaixo de 80% pode indicar subutilização; acima de 100%, produção acima do teto. Não é parâmetro oficial.',
  'Utilização do teto MAC em 12 meses (%)': 'Produção dos 12 meses terminados no mês dividida pelo teto dos mesmos 12 meses. Menos sensível a atraso de envio do que o índice mensal; só existe quando há 12 meses consecutivos com produção e teto.',
  'Valor aprovado por componente': 'Valor aprovado por componente: MAC ambulatorial e hospitalar (dentro do teto) e FAEC (financiamento próprio, fora do teto).',
  'Evolução do teto MAC': 'Teto financeiro anual da gestão municipal em cada ano, conforme o SISMAC.',
  'Composição do teto vigente': 'Divisão do teto anual vigente entre a parcela sem incentivos e os incentivos incorporados ao teto (valores anuais).',
  'Repasse do FNS à MAC por mês (sem FAEC)': 'Valor líquido repassado pelo Fundo Nacional de Saúde ao grupo de Média e Alta Complexidade (bloco de manutenção), sem ações FAEC. Repasse não é o mesmo que teto.',

  // ------------------------------------------------------------------ MAC · tela de produção ambulatorial/hospitalar (estudo MAC)
  'AIHs': 'Autorizações de Internação Hospitalar do período, aprovadas e rejeitadas. Alterne entre quantidade e valor total; ao passar o mouse aparecem os detalhes de cada período.',
  'Produção ambulatorial': 'Produção ambulatorial aprovada e não aprovada por período. Alterne entre faturamento (valor) e procedimentos realizados (quantidade).',
  'Procedimentos realizados - por gênero': 'Distribuição da produção ambulatorial por sexo do paciente, em quantidade de procedimentos ou em valor faturado.',
  'Origem do cidadão': 'Estado e município de residência dos pacientes atendidos. Clique num estado para descer aos municípios e filtrar a tela.',
  'Ambulatorial por CBO': 'Categorias profissionais (CBO) com mais registros ou maior faturamento ambulatorial no período. Clique numa barra para filtrar a tela.',
  'Ranking quantitativo por procedimento': 'Procedimentos ambulatoriais por quantidade, organizados em grupo, subgrupo e procedimento. Clique para descer de nível e filtrar a tela.',
  'Ranking valorativo por estabelecimento': 'Estabelecimentos ordenados pelo valor faturado, organizados por tipo de unidade e estabelecimento. Clique para detalhar e filtrar a tela.',
  'Valor dos serviços profissionais': 'Honorários dos profissionais (valor de serviços profissionais) das AIH aprovadas, por período.',
  'Valor dos serviços hospitalares': 'Diárias, taxas, materiais, medicamentos e exames simples (valor de serviços hospitalares) das AIH aprovadas, por período.',
  'Procedimentos secundários': 'Procedimentos realizados nas AIH além do principal, organizados em grupo, subgrupo e procedimento. Mostra o que é feito além do motivo principal da internação.',
  'Valor médio de AIH': 'Valor total das AIH dividido pelo número de AIH, por grupo, subgrupo e procedimento. Compara o custo médio de cada tipo de internação.',
  'Média de permanência': 'Dias de permanência divididos pelo número de AIH, por grupo, subgrupo e procedimento. Compara quanto tempo, em média, cada tipo de internação ocupa o leito.',
  'Valor médio mensal das diárias de internação': 'Valor total das AIH dividido pelos dias de permanência, em cada mês do ano. Mostra a sazonalidade do valor da diária.',
  'Decomposição do faturamento': 'Faturamento total (ambulatorial e hospitalar) aberto em níveis: setor, tipo de procedimento, grupo, subgrupo, procedimento e CID sensível à APS. Clique num item para detalhar o próximo nível; mostra valor e percentual do total.',

  // ------------------------------------------------------------------ MAC · cadastro CNES
  'Instalação': 'Estruturas físicas cadastradas nos estabelecimentos do município no CNES, em dois níveis: setor e instalação. Clique num item para detalhar o próximo nível.',
  'Convênios': 'Hospitais do município por convênio e tipo de atendimento prestado, conforme o CNES. Clique num item para detalhar o próximo nível.',
  'Serviços': 'Serviços cadastrados no CNES, organizados em níveis (prestação, município, estabelecimento, serviço e classificação). Clique num item para detalhar o próximo nível.',
  'Serviços e classificações': 'Serviços especializados cadastrados nos estabelecimentos do escopo da Atenção Primária, com suas classificações, conforme o CNES.',
  'Procedimentos principais': 'Procedimentos principais das AIH aprovadas, organizados em grupo, subgrupo e procedimento. Alterne entre quantidade e valor; clique num grupo para descer de nível.',

  // ------------------------------------------------------------------ MAC · comparativo entre estabelecimentos
  'Total de atendimentos': 'Atendimentos ambulatoriais do estabelecimento, organizados em grupo, subgrupo e procedimento, para comparar lado a lado com o outro estabelecimento. Clique para descer de nível.',
  'Total de internações': 'Internações (AIH) do estabelecimento por grupo, subgrupo e procedimento, para comparar lado a lado com o outro estabelecimento. Clique para descer de nível.',
  'Valor médio da diária': 'Valor total das AIH dividido pelos dias de permanência, por grupo, subgrupo e procedimento. A dica mostra o valor do outro estabelecimento para o mesmo item.',
  'História · valor médio da diária': 'Valor médio da diária do estabelecimento mês a mês (por mês de faturamento).',

  // ------------------------------------------------------------------ MAC · taxa de evolução
  'Valor médio das diárias de internação - evolução em relação ao mês anterior (MoM%)': 'Variação percentual do valor médio da diária de cada mês em relação ao mês anterior. A linha tracejada marca variação zero.',
  'Faturamento ambulatorial - evolução em relação ao mês anterior (MoM%)': 'Variação percentual do faturamento ambulatorial de cada mês em relação ao mês anterior. A linha tracejada marca variação zero.',
  'Faturamento hospitalar - evolução em relação ao mês anterior (MoM%)': 'Variação percentual do faturamento hospitalar de cada mês em relação ao mês anterior. A linha tracejada marca variação zero.',
  'Valor médio das diárias de internação - evolução em relação ao ano anterior (YoY%)': 'Variação percentual do valor médio da diária de cada mês contra o mesmo mês do ano anterior. A linha tracejada marca variação zero.',

  // ------------------------------------------------------------------ MAC · reprocessamentos
  'Erros mais frequentes': 'Erros mais comuns entre as AIH rejeitadas com alta nos últimos 6 meses. Atacar os primeiros da lista recupera mais faturamento.',
  'Situação geral do processamento das AIHs': 'Das AIH rejeitadas com alta nos últimos 6 meses, quantas foram reprocessadas e quantas continuam sem reprocessamento (valor ainda não recuperado).',

  // ------------------------------------------------------------------ Metas e problemas
  'Evolução do indicador e meta': 'Série mensal do indicador escolhido, com a meta cadastrada para ele (quando houver). Serve para ver se a meta está sendo atingida e em que ritmo.'
};

const semSufixo = t => String(t || '').replace(/ \((quantidade|valor)\)$/, '');

export function explicacaoDoGrafico(titulos, atual) {
  const lista = (Array.isArray(titulos) ? titulos : [titulos]).filter(Boolean).map(semSufixo);
  const tentativas = [lista.join(' | '), semSufixo(atual), lista[0], String(semSufixo(atual)).split(' · ')[0]];
  for (const chave of tentativas) if (chave && E[chave]) return E[chave];
  return undefined;
}

export const explicacoes = E;
