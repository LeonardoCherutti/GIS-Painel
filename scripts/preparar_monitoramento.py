"""Gera o recorte público do piloto. Uso: python scripts/preparar_monitoramento.py PASTA_PARQUETS"""
import hashlib
import json
import os
import re
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

import duckdb

DESTINO = Path(__file__).resolve().parents[1] / "dados" / "mon-421150"
# Fontes factuais agregadas usadas pelo Painel e por Metas e problemas. As tabelas
# individualizadas de AIH não são copiadas para a publicação estática pública.
FONTES_DASHBOARD = ("dim_competencia", "dim_indicador", "dim_municipio", "dim_problema",
                    "fato_alerta", "fato_indicador_mensal", "fato_indicador_resumo", "fato_meta",
                    "fato_cnes_estabelecimento", "fato_cnes_mudanca", "fato_cnes_leito",
                    "fato_cnes_habilitacao", "fato_cnes_movimento", "fato_cnes_servico")
CONSULTAS = {
    "aps_procedimentos": """
        SELECT s.competencia, s.procedimento AS codigo,
          COALESCE(d.descricao, 'Procedimentos sem código SIGTAP (códigos próprios do e-SUS APS)') AS procedimento,
          COALESCE(d.grupo_desc, 'Sem código SIGTAP') AS grupo,
          COALESCE(d.subgrupo_desc, 'Sem código SIGTAP') AS subgrupo,
          SUM(s.quantidade) AS quantidade, bool_or(s.com_codigo) AS com_codigo
        FROM fato_aps_sigtap s LEFT JOIN dim_procedimento d USING (procedimento)
        GROUP BY 1, 2, 3, 4, 5 ORDER BY 1, 2""",
    "aps_mensal": """
        SELECT competencia,
          MAX(valor) FILTER (WHERE codigo = 'APS_COBERTURA') AS cobertura,
          MAX(valor) FILTER (WHERE codigo = 'APS_COBERTURA_SB') AS saude_bucal,
          MAX(valor) FILTER (WHERE codigo = 'APS_COBERTURA_ACS') AS acs,
          MAX(valor) FILTER (WHERE codigo = 'APS_ATEND_INDIVIDUAIS') AS atendimentos,
          MAX(valor) FILTER (WHERE codigo = 'APS_VISITAS') AS visitas,
          MAX(valor) FILTER (WHERE codigo = 'APS_ATEND_ODONTO') AS odontologia,
          MAX(valor) FILTER (WHERE codigo = 'APS_REPASSE') AS repasse,
          MAX(valor) FILTER (WHERE codigo = 'APS_SISAB_APROVACAO') AS sisab,
          MAX(valor) FILTER (WHERE codigo = 'APS_ICSAP') AS icsap,
          MAX(numerador) FILTER (WHERE codigo = 'APS_SISAB_APROVACAO') AS sisab_aprovados,
          MAX(denominador) FILTER (WHERE codigo = 'APS_SISAB_APROVACAO') AS sisab_enviados,
          MAX(numerador) FILTER (WHERE codigo = 'APS_ICSAP') AS icsap_casos,
          MAX(denominador) FILTER (WHERE codigo = 'APS_ICSAP') AS icsap_internacoes
        FROM fato_indicador_mensal WHERE starts_with(codigo, 'APS_')
        GROUP BY competencia ORDER BY competencia""",
    "aps_profissionais": """
        SELECT competencia, categoria AS nome, SUM(valor) AS atendimentos
        FROM fato_aps_producao WHERE modelo = 'ATENDIMENTO_INDIVIDUAL'
          AND medida = 'QTD_ATENDIMENTOS' AND dimensao = 'categoriaProfissional'
        GROUP BY competencia, categoria ORDER BY competencia, categoria""",
    "aps_equipes": """
        SELECT parcela, componente, teto, credenciado, pago
        FROM fato_aps_equipe_pagamento ORDER BY parcela, componente""",
    "financas_mensal": """
        SELECT competencia,
          MAX(valor) FILTER (WHERE codigo = 'MAC_TETO_MENSAL') AS teto,
          MAX(valor) FILTER (WHERE codigo = 'MAC_PRODUCAO_TOTAL') AS producao,
          MAX(valor) FILTER (WHERE codigo = 'MAC_TETO_UTIL') AS utilizacao,
          MAX(valor) FILTER (WHERE codigo = 'MAC_TETO_UTIL_12M') AS utilizacao_12m,
          MAX(valor) FILTER (WHERE codigo = 'MAC_FNS_REPASSE') AS repasse
        FROM fato_indicador_mensal
        WHERE codigo IN ('MAC_TETO_MENSAL','MAC_PRODUCAO_TOTAL','MAC_TETO_UTIL',
                         'MAC_TETO_UTIL_12M','MAC_FNS_REPASSE')
        GROUP BY competencia ORDER BY competencia""",
    "financas_componentes": """
        SELECT competencia,
          SUM(valor) FILTER (WHERE origem = 'Ambulatorial' AND financiamento = '06') AS amb_mac,
          SUM(valor) FILTER (WHERE origem = 'Hospitalar' AND financiamento = '06') AS hosp_mac,
          SUM(valor) FILTER (WHERE origem = 'Ambulatorial' AND financiamento = '04') AS amb_faec,
          SUM(valor) FILTER (WHERE origem = 'Hospitalar' AND financiamento = '04') AS hosp_faec
        FROM (
          SELECT competencia, 'Ambulatorial' AS origem, financiamento,
                 SUM(valor_aprovado) AS valor FROM fato_sia
          WHERE gestao_municipal AND financiamento IN ('04','06') GROUP BY ALL
          UNION ALL
          SELECT competencia, 'Hospitalar' AS origem, financiamento,
                 SUM(valor_total) AS valor FROM fato_sih
          WHERE gestao_municipal AND NOT longa_permanencia AND financiamento IN ('04','06') GROUP BY ALL
        ) GROUP BY competencia ORDER BY competencia""",
    "financas_teto": """SELECT componente, valor_anual FROM fato_mac_teto_resumo""",
    "financas_evolucao": """SELECT ano, teto_anual FROM fato_mac_teto_evolucao ORDER BY ano""",
    "producao": """
        SELECT f.competencia, f.cnes, COALESCE(e.nome, f.cnes) AS estabelecimento,
               COALESCE(p.grupo_desc, '(Em branco)') AS grupo,
               COALESCE(p.subgrupo_desc, '(Em branco)') AS subgrupo,
               COALESCE(p.descricao, f.procedimento) AS procedimento,
               COALESCE(o.descricao, '(Em branco)') AS ocupacao,
               COALESCE(i.descricao, '(Em branco)') AS instrumento,
               COALESCE(t.descricao, '(Em branco)') AS financiamento,
               COALESCE(x.descricao, '(Em branco)') AS complexidade,
               f.financiamento = '06' AS mac, starts_with(f.procedimento, '09') AS oci,
               SUM(f.valor_aprovado) AS valor, SUM(f.valor_apresentado) AS apresentado,
               SUM(f.qtd_aprovada) AS quantidade
        FROM fato_sia f
        LEFT JOIN dim_estabelecimento e USING (cnes)
        LEFT JOIN dim_procedimento p USING (procedimento)
        LEFT JOIN dim_cbo o USING (cbo)
        LEFT JOIN dim_instrumento i ON i.codigo = f.instrumento
        LEFT JOIN dim_financiamento t ON t.codigo = f.financiamento
        LEFT JOIN dim_complexidade_sia x ON x.codigo = f.complexidade
        WHERE f.gestao_municipal
        GROUP BY ALL ORDER BY ALL""",
    "serie": """
        SELECT competencia, rotulo, ultimos_12_sia, ultimos_12_sih, na_janela_sih
        FROM dim_competencia WHERE na_janela_sia OR na_janela_sih ORDER BY competencia""",
    "hospital": """
        SELECT f.competencia, f.cnes, COALESCE(e.nome, f.cnes) AS estabelecimento,
               f.financiamento AS financiamento_codigo, COALESCE(t.descricao, f.financiamento) AS financiamento,
               f.carater AS carater_codigo, COALESCE(c.descricao, f.carater) AS carater,
               f.especialidade AS especialidade_codigo, COALESCE(s.descricao, f.especialidade) AS especialidade,
               f.procedimento AS procedimento_codigo, COALESCE(p.descricao, f.procedimento) AS procedimento,
               f.financiamento = '06' AS mac,
               f.carater = '01' AND starts_with(f.procedimento, '04') AS cirurgia_eletiva,
               SUM(f.aih) AS aih, SUM(f.valor_total) AS valor,
               SUM(f.dias_permanencia) AS dias, SUM(f.obitos) AS obitos
        FROM fato_sih f
        LEFT JOIN dim_estabelecimento e USING (cnes)
        LEFT JOIN dim_financiamento t ON t.codigo = f.financiamento
        LEFT JOIN dim_carater c ON c.codigo = f.carater
        LEFT JOIN dim_especialidade_leito s ON s.codigo = f.especialidade
        LEFT JOIN dim_procedimento p USING (procedimento)
        WHERE f.gestao_municipal AND NOT f.longa_permanencia
        GROUP BY ALL ORDER BY ALL""",
    "rejeitadas": """
        SELECT competencia, cnes, financiamento AS financiamento_codigo,
               SUM(aih) AS aih, SUM(valor_total) AS valor
        FROM fato_sih_rejeitada WHERE gestao_municipal
        GROUP BY ALL ORDER BY ALL""",
    # Saídas agregadas para o site público: mantêm a granularidade analítica
    # sem exportar número individual de AIH.
    "detalhe_sih": """
        SELECT f.competencia, f.procedimento AS codigo,
               COALESCE(p.descricao, f.procedimento) AS procedimento,
               COALESCE(e.nome, f.cnes) AS estabelecimento,
               f."CID principal" AS cid_principal,
               SUM(f.valor_sp) AS valor_sp, SUM(f.valor_sh) AS valor_sh,
               SUM(f.valor_total) AS valor_total,
               SUM(f.valor_total) / NULLIF(SUM(f.dias_permanencia), 0) AS valor_medio_diaria,
               SUM(f.valor_total) / NULLIF(SUM(f.aih), 0) AS valor_medio_aih,
               SUM(f.dias_permanencia) AS diarias, SUM(f.aih) AS quantidade_aih
        FROM fato_sih_detalhe f
        LEFT JOIN dim_procedimento p USING (procedimento)
        LEFT JOIN dim_estabelecimento e USING (cnes)
        WHERE f.gestao_municipal
        GROUP BY ALL ORDER BY f.competencia, valor_total DESC""",
    "detalhe_servicos": """
        SELECT f.competencia, f.procedimento AS codigo,
               COALESCE(p.descricao, f.procedimento) AS procedimento,
               COALESCE(e.nome, f.cnes) AS estabelecimento,
               COUNT(DISTINCT f."Número da AIH") AS quantidade_aih,
               SUM(f.valor_ato) AS valor_ato, SUM(f.qtd_procedimento) AS quantidade
        FROM fato_sih_servico f
        LEFT JOIN dim_procedimento p USING (procedimento)
        LEFT JOIN dim_estabelecimento e USING (cnes)
        WHERE f.gestao_municipal
        GROUP BY ALL ORDER BY f.competencia, valor_ato DESC""",
    "aih_reprocessamento": """
        SELECT competencia_rejeicao,
               "Mês da rejeição" AS mes_rejeicao,
               "Mês da aprovação" AS mes_aprovacao,
               "Erro" AS erro, "Procedimento realizado" AS procedimento,
               "Situação geral" AS situacao,
               COUNT(DISTINCT "AIH") AS quantidade,
               SUM("Valor rejeitado") AS valor_rejeitado,
               SUM("Valor aprovado") AS valor_aprovado,
               SUM("Diferença") AS diferenca
        FROM fato_aih_reprocessamento WHERE gestao_municipal
        GROUP BY ALL ORDER BY competencia_rejeicao DESC""",
    "fluxo": """
        SELECT f.competencia, f.tipo,
               CASE WHEN starts_with(f.sentido, 'Residente atendido em outro') THEN 'evasao'
                    WHEN starts_with(f.sentido, 'Não residente') THEN 'invasao' ELSE 'local' END AS sentido,
               f.municipio_residencia AS origem_codigo,
               COALESCE(o.rotulo, f.municipio_residencia) AS origem,
               f.municipio_atendimento AS destino_codigo,
               COALESCE(d.rotulo, f.municipio_atendimento) AS destino,
               f.cnes, COALESCE(e.nome, f.cnes) AS hospital,
               SUM(f.quantidade) AS quantidade
        FROM fato_fluxo f
        LEFT JOIN dim_municipio_origem o ON o.ibge6 = f.municipio_residencia
        LEFT JOIN dim_municipio_destino d ON d.ibge6 = f.municipio_atendimento
        LEFT JOIN dim_estabelecimento e USING (cnes)
        WHERE f.tipo IN ('Hospitalar', 'Ambulatorial')
        GROUP BY ALL ORDER BY ALL""",
    "alertas_regional": """
        SELECT competencia, severidade, titulo, mensagem FROM fato_alerta
        WHERE regra = 'A11' AND EXISTS (
          SELECT 1 FROM fato_cnes_estabelecimento c
          WHERE c.competencia = (SELECT MAX(competencia) FROM fato_cnes_estabelecimento)
            AND c.atende_internacao AND c.vinculo_sus)
        ORDER BY competencia DESC""",
}


def preparar(origem):
    fonte = json.loads((origem / "_manifesto.json").read_text(encoding="utf-8-sig"))
    if fonte["municipio"] != "4211504" or fonte["versao_modelo"] != 2:
        raise ValueError("O piloto exige o modelo 2 de Nova Trento.")
    DESTINO.mkdir(parents=True, exist_ok=True)
    with duckdb.connect() as db, TemporaryDirectory(dir=DESTINO) as pasta:
        # O inventário do manifesto é a fonte de verdade. Ler só uma lista
        # parcial aqui deixava tabelas de CNES, metas e detalhes sem view SQL.
        tabelas_manifesto = fonte.get("tabelas", {})
        nomes_manifesto = tabelas_manifesto.keys() if isinstance(tabelas_manifesto, dict) else tabelas_manifesto
        nomes_disponiveis = set()
        for tabela in nomes_manifesto:
            if not re.fullmatch(r"[a-z][a-z0-9_]*", tabela):
                raise ValueError(f"Nome de tabela inválido no manifesto: {tabela}")
            arquivo_fonte = origem / f"{tabela}.parquet"
            if not arquivo_fonte.is_file():
                continue
            db.read_parquet(str(arquivo_fonte)).create_view(tabela)
            nomes_disponiveis.add(tabela)
        arquivos = {}
        for nome, consulta in CONSULTAS.items():
            # Só gera uma tabela derivada quando todas as fontes citadas estão
            # disponíveis. O manifesto resultante representa explicitamente
            # quais visuais podem ser alimentados neste recorte.
            referencias = {m.group(1).lower() for m in re.finditer(
                r"(?:FROM|JOIN)\s+([a-z][a-z0-9_]*)", consulta, re.I)}
            ctes = {m.group(1).lower() for m in re.finditer(
                r"(?:WITH|,)\s*([a-z][a-z0-9_]*)\s+AS\s*\(", consulta, re.I)}
            if any(t not in nomes_disponiveis and t not in ctes for t in referencias):
                continue
            arquivo = Path(pasta) / f"{nome}.parquet"
            db.sql(consulta).write_parquet(str(arquivo), compression="snappy")
            arquivos[nome] = {"arquivo": arquivo.name, "sha256": hashlib.sha256(arquivo.read_bytes()).hexdigest(),
                              "bytes": arquivo.stat().st_size}
        fontes = {}
        for tabela in FONTES_DASHBOARD:
            if tabela not in nomes_disponiveis:
                continue
            arquivo = Path(pasta) / f"fonte_{tabela}.parquet"
            db.sql(f"SELECT * FROM {tabela}").write_parquet(str(arquivo), compression="snappy")
            fontes[tabela] = {"arquivo": arquivo.name, "sha256": hashlib.sha256(arquivo.read_bytes()).hexdigest(),
                              "bytes": arquivo.stat().st_size}
        versao = hashlib.sha256(json.dumps({"tabelas": arquivos, "fontes": fontes}, sort_keys=True).encode()).hexdigest()[:16]
        destino = DESTINO / versao
        if not destino.exists():
            destino.mkdir()
        for arquivo in arquivos.values():
            os.replace(Path(pasta) / arquivo["arquivo"], destino / arquivo["arquivo"])
        for arquivo in fontes.values():
            os.replace(Path(pasta) / arquivo["arquivo"], destino / arquivo["arquivo"])
        manifesto = {"esquema": 2, "estudo": "mon-421150", "versao": versao,
                     "gerado_em": fonte["gerado_em"], "janela_sia": fonte["janelas"]["sia"],
                     "janela_sih": fonte["janelas"]["sih"], "tabelas": arquivos, "fontes": fontes}
        ativo = Path(pasta) / "ativo.json"
        ativo.write_text(json.dumps(manifesto, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        os.replace(ativo, DESTINO / ativo.name)


if __name__ == "__main__":
    preparar(Path(sys.argv[1]))
