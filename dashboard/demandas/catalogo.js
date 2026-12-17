// Catálogo de painéis › telas › abas › gráficos, usado nos campos Tela e Gráfico das demandas de desenvolvimento.
// Espelha a navegação atual (estudo-aps.jsx: GRUPOS_APS, estudo-mac.jsx: PAGINAS_MAC e ABAS_PAGINA, pages-menu.jsx e app.jsx no Monitoramento).
// Ao criar ou renomear tela, aba ou gráfico, atualize aqui; `npm run test:demandas` confere se cada título ainda existe no código.
// Cada nó tem `id` (só letras minúsculas, números e hífen: vai para o R2) e `nome` (o que aparece na tela). Tela sem abas lista os gráficos direto.
// "Gráfico" inclui também os blocos de leitura da tela (cartões, tabelas e árvores) que têm título próprio.

const t = (id, nome, graficos = [], abas) => abas ? { id, nome, abas } : { id, nome, graficos };
const aba = (id, nome, graficos = []) => ({ id, nome, graficos });

export const PAINEIS = [
  { id: 'aps', nome: 'APS', telas: [
    t('panorama', 'Panorama municipal', ['Percentual de cobertura', 'Estabelecimentos por tipo de unidade', 'Atendimentos individuais na Atenção Primária', 'Estrutura etária']),
    t('equipes-e-servicos', 'Equipes e serviços', undefined, [
      aba('cobertura', 'Cobertura e equipes', ['Repasses da Atenção Primária por parcela', 'Evolução do percentual de cobertura', 'Equipes: credenciadas, homologadas e pagas', 'Teto, CNES, pagas e saldo',
        'Solicitações de credenciamento pendentes', 'Repasse da última parcela por plano orçamentário', 'Repasse federal da Atenção Primária por parcela']),
      aba('rede', 'Rede e profissionais', ['Profissionais SUS por ocupação (10 maiores)', 'Carga horária SUS semanal por ocupação (10 maiores)', 'Profissionais SUS por estabelecimento (10 maiores)', 'Equipes ativas nos estabelecimentos selecionados']),
      aba('cnes', 'Cadastro CNES', ['Serviços e classificações'])]),
    t('financiamento', 'Financiamento APS', undefined, [
      aba('componentes', 'Componentes', ['Repasse da última parcela por componente', 'Repasse por componente em cada parcela', 'Outras fontes federais: emendas, SAMU e vigilância em saúde']),
      aba('conformidade', 'Conformidade com a portaria', ['Vínculo e Acompanhamento Territorial', 'Vínculo por dimensão', 'Qualidade das equipes', 'Qualidade: percentual de equipes Ótimo por indicador (último quadrimestre)'])]),
    t('producao', 'Produção e vigilância', undefined, [
      aba('producao', 'Produção da APS', ['Produtividade: Média diária de atendimentos e média diária esperada', 'Visitas domiciliares por mês', 'Atendimentos individuais por mês e tipo de equipe',
        'Atendimentos odontológicos por mês e tipo de equipe', 'Atividades coletivas por mês e tipo de equipe', 'Qualidade dos dados enviados ao SISAB']),
      aba('sigtap', 'Procedimentos SIGTAP', ['Procedimentos registrados por mês', 'Procedimentos da APS por mês e grupo', 'Procedimentos mais realizados (15)', 'Procedimentos da APS por grupo, subgrupo e procedimento']),
      aba('vigilancia', 'Vigilância em Saúde'),
      aba('farmacia', 'Assistência Farmacêutica')]),
    t('fragilidades', 'Fragilidades', ['Fragilidades por tipo', 'Equipes sujeitas à suspensão, por motivo e tempo', 'Equipes sem financiamento', 'Estabelecimentos com mais fragilidades (10 maiores)', 'Valor deixado de receber no componente fixo'])
  ] },
  { id: 'mac', nome: 'MAC', telas: [
    t('cnes', 'CNES', undefined, [
      aba('leitos', 'Leitos', ['Leitos']), aba('instalacoes', 'Instalações', ['Instalação']), aba('convenios', 'Convênios', ['Convênios']), aba('servicos', 'Serviços e classificações', ['Serviços']),
      aba('especialidades', 'Especialidades', ['Especialidades']), aba('habilitacoes', 'Habilitações', ['Habilitações'])]),
    t('faturamento', 'Faturamento', ['Faturamento total', 'Faturamento ambulatorial', 'Faturamento hospitalar']),
    t('defasagem', 'Defasagem do faturamento', ['AIHs']),
    t('producao-ambulatorial', 'Produção Ambulatorial', ['Produção ambulatorial', 'Procedimentos realizados - por gênero', 'Origem do cidadão', 'Ambulatorial por CBO', 'Ranking quantitativo por procedimento', 'Ranking valorativo por estabelecimento']),
    t('internacoes', 'Internações', ['AIHs', 'Valor dos serviços profissionais', 'Valor dos serviços hospitalares', 'Procedimentos principais', 'Ranking valorativo por estabelecimento']),
    t('producao-hospitalar', 'Produção hospitalar', ['Valor dos serviços profissionais', 'Valor dos serviços hospitalares', 'Procedimentos secundários']),
    t('comparativo', 'Comparativo', undefined, [
      aba('amb', 'Ambulatorial', ['Total de atendimentos']), aba('int', 'Internações', ['Total de internações']), aba('diaria', 'Valor médio da diária', ['Valor médio da diária']),
      aba('perm', 'Média de permanência', ['Média de permanência']), aba('evo', 'História', ['História · valor médio da diária'])]),
    t('taxa-de-evolucao', 'Taxa de evolução', undefined, [
      aba('diaria', 'Valor médio da diária (mês a mês)', ['Valor médio das diárias de internação - evolução em relação ao mês anterior (MoM%)']),
      aba('sia', 'Faturamento ambulatorial (mês a mês)', ['Faturamento ambulatorial - evolução em relação ao mês anterior (MoM%)']),
      aba('sih', 'Faturamento hospitalar (mês a mês)', ['Faturamento hospitalar - evolução em relação ao mês anterior (MoM%)']),
      aba('yoy', 'Valor médio da diária (ano a ano)', ['Valor médio das diárias de internação - evolução em relação ao ano anterior (YoY%)'])]),
    t('especialidades', 'Especialidades', ['Decomposição do faturamento', 'Valor médio de AIH', 'Média de permanência', 'Valor médio mensal das diárias de internação']),
    t('reprocessamentos', 'Reprocessamentos', ['Erros mais frequentes', 'Situação geral do processamento das AIHs']),
    t('detalhe', 'Detalhe', undefined, [aba('sih', 'SIH'), aba('sia', 'SIA'), aba('servicos', 'Serviços profissionais'), aba('reprocessamentos-aih', 'Reprocessamentos AIH')])
  ] },
  { id: 'mon', nome: 'Monitoramento', telas: [
    t('painel', 'Painel', ['Alertas da competência', 'Quadro de indicadores']),
    t('metas', 'Metas e problemas', ['Problemas a resolver', 'Metas a atingir', 'Evolução do indicador e meta']),
    t('financeiro', 'Financiamento MAC', ['Produção MAC aprovada e teto MAC mensal', 'Utilização do teto MAC no mês (%)', 'Utilização do teto MAC em 12 meses (%)', 'Valor aprovado por componente',
      'Evolução do teto MAC', 'Composição do teto vigente', 'Repasse do FNS à MAC por mês (sem FAEC)']),
    t('ambulatorial', 'Produção ambulatorial', ['Procedimentos ambulatoriais MAC aprovados', 'Procedimentos aprovados', 'Procedimentos por ocupação', 'Procedimentos aprovados por estabelecimento (12 meses)',
      'Instrumento de registro (12 meses)', 'Procedimentos aprovados por complexidade', 'Procedimentos mais frequentes (12 meses)']),
    t('hospitalar', 'Produção hospitalar', ['Internações MAC aprovadas', 'Internações por especialidade (12 meses)', 'Internações por hospital (12 meses)', 'Permanência média (dias)',
      'Taxa de mortalidade hospitalar (%)', 'Cirurgias eletivas', 'Rejeição de AIH (%)', 'Procedimentos mais frequentes (12 meses)']),
    t('regional', 'Regionalização e acesso', ['Evasão e invasão hospitalar (%)', 'Evasão e invasão ambulatorial (%)', 'Para onde vão os residentes (internações, 12 meses)',
      'De onde vêm os pacientes atendidos (internações, 12 meses)', 'Para onde vão os residentes (ambulatorial, 12 meses)', 'Hospitais de referência dos residentes (12 meses)', 'Saldo de deslocamento hospitalar']),
    t('aps', 'Atenção Primária', ['Cobertura publicada (%)', 'Atendimentos individuais na APS', 'Visitas domiciliares e atendimentos odontológicos', 'Atendimentos individuais por categoria profissional (12 meses)',
      'Equipes: teto, credenciadas e pagas', 'Repasse efetivo da APS', 'Registros aprovados no SISAB (%)', 'Internações por condições sensíveis à APS (%)']),
    t('aps-procedimentos', 'Procedimentos da APS', ['Produção da APS (códigos SIGTAP)', 'Procedimentos SIGTAP realizados', 'Procedimentos da APS por mês e grupo', 'Procedimentos acompanhados']),
    t('cnes', 'CNES', ['O que mudou no CNES', 'Profissionais SUS', 'Médicos SUS e especialistas', 'Entradas e saídas de profissionais SUS', 'Carga horária SUS semanal de médicos especialistas', 'Leitos SUS',
      'Serviços especializados SUS e habilitações', 'Leitos SUS por especialidade (último mês)', 'Habilitações vigentes (último mês)', 'Cruzamentos entre capacidade e produção']),
    t('reprocessamentos', 'Reprocessamentos', ['Erros mais frequentes', 'Situação geral do processamento das AIHs']),
    t('detalhe', 'Detalhe', undefined, [aba('sih', 'SIH'), aba('sia', 'SIA'), aba('servicos', 'Serviços profissionais'), aba('reprocessamentos-aih', 'Reprocessamentos AIH')])
  ] }
];

export const NOMES_PAINEL = { aps: 'APS', mac: 'MAC', mon: 'Monitoramento' };

// Nós selecionáveis (tela e aba) de um conjunto de painéis: [{ caminho, rotulo, nivel, grupo, gruposDoNo }].
// caminho: 'painel/tela' ou 'painel/tela/aba'. Tela com abas continua selecionável (vale a tela inteira).
export function nosDeTela(painelIds) {
  const nos = [];
  for (const p of PAINEIS.filter(x => painelIds.includes(x.id)))
    for (const tela of p.telas) {
      const abas = tela.abas || [];
      nos.push({ caminho: `${p.id}/${tela.id}`, painel: p.id, painelNome: p.nome, nome: tela.nome, nivel: 'tela', graficos: tela.graficos || abas.flatMap(a => a.graficos) });
      for (const a of abas) nos.push({ caminho: `${p.id}/${tela.id}/${a.id}`, painel: p.id, painelNome: p.nome, telaNome: tela.nome, nome: a.nome, nivel: 'aba', graficos: a.graficos });
    }
  return nos;
}

// Texto legível de um caminho salvo ("APS › Produção e vigilância › Procedimentos SIGTAP"); caminho desconhecido (catálogo mudou) aparece como foi salvo.
export function rotuloDoCaminho(caminho) {
  const [pid, tid, aid] = String(caminho).split('/'), p = PAINEIS.find(x => x.id === pid), tela = p?.telas.find(x => x.id === tid), a = tela?.abas?.find(x => x.id === aid);
  if (!p || !tela || (aid && !a)) return caminho;
  return [p.nome, tela.nome, a?.nome].filter(Boolean).join(' › ');
}

// Folhas da navegação (o que de fato abre uma página): cada aba e cada tela sem abas. É o que a demanda guarda em `telas`.
export function folhasDeTela(painelIds) {
  const folhas = [];
  for (const p of PAINEIS.filter(x => painelIds.includes(x.id)))
    for (const tela of p.telas) {
      if (tela.abas) for (const a of tela.abas) folhas.push({ caminho: `${p.id}/${tela.id}/${a.id}`, painel: p.id, painelNome: p.nome, telaNome: tela.nome, nome: a.nome, graficos: a.graficos });
      else folhas.push({ caminho: `${p.id}/${tela.id}`, painel: p.id, painelNome: p.nome, nome: tela.nome, graficos: tela.graficos });
    }
  return folhas;
}

// Gráficos oferecidos para as telas/abas escolhidas: [{ id, titulo, contexto }] na ordem do catálogo. Escolher uma tela com abas vale para todas as abas dela.
// id = 'painel/tela[/aba]|título' (o mesmo título existe em mais de uma tela; o id diz de qual).
export function graficosDe(painelIds, caminhos) {
  const saida = [];
  for (const f of folhasDeTela(painelIds)) {
    if (!caminhos.includes(f.caminho) && !caminhos.includes(f.caminho.split('/').slice(0, 2).join('/'))) continue;
    for (const g of f.graficos) saida.push({ id: `${f.caminho}|${g}`, titulo: g, contexto: rotuloDoCaminho(f.caminho) });
  }
  return saida;
}

// Texto legível de um gráfico salvo ("APS › Produção e vigilância › Procedimentos SIGTAP › Procedimentos mais realizados (15)").
export function rotuloDoGrafico(id) {
  const [caminho, ...resto] = String(id).split('|');
  return `${rotuloDoCaminho(caminho)} › ${resto.join('|')}`;
}

// Lista de telas salvas para exibir: tela com todas as abas escolhidas vira uma linha só ("… (todas as abas)").
export function resumirTelas(caminhos) {
  const saida = [], porTela = new Map();
  for (const c of caminhos) {
    const [pid, tid, aid] = c.split('/'), tela = PAINEIS.find(p => p.id === pid)?.telas.find(x => x.id === tid);
    if (!aid || !tela?.abas) { saida.push(rotuloDoCaminho(c)); continue; }
    const k = `${pid}/${tid}`; porTela.set(k, [...(porTela.get(k) || []), aid]);
  }
  for (const [k, abas] of porTela) {
    const [pid, tid] = k.split('/'), tela = PAINEIS.find(p => p.id === pid).telas.find(x => x.id === tid);
    if (tela.abas.every(a => abas.includes(a.id))) saida.push(`${rotuloDoCaminho(k)} (todas as abas)`);
    else for (const a of abas) saida.push(rotuloDoCaminho(`${k}/${a}`));
  }
  return saida;
}
