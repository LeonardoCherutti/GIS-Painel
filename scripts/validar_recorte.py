"""Valida o recorte publicado contra o gabarito DAX da migração de Nova Trento."""
import json
from pathlib import Path
import sys

import duckdb

raiz = Path(__file__).resolve().parents[1] / "dados" / "mon-421150"
manifesto = json.loads((raiz / "ativo.json").read_text())
referencia = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8-sig"))
db = duckdb.connect()
for nome, tabela in manifesto["tabelas"].items():
    db.read_parquet(str(raiz / manifesto["versao"] / tabela["arquivo"])).create_view(nome)


def valores(sql, esperados):
    obtidos = dict(db.sql(sql).fetchall())
    assert obtidos.keys() == esperados.keys(), (obtidos.keys(), esperados.keys())
    for chave, valor in obtidos.items():
        assert abs(valor - esperados[chave]) <= 0.005, (chave, valor, esperados[chave])


def tabela(caso):
    def chave(linha):
        return next(v for k, v in linha.items() if not k.startswith("["))
    return {chave(linha): linha["[v]"] for linha in referencia[caso]}


cartoes = referencia["C01_cartoes"][0]
valores("SELECT 'valor', SUM(valor) FROM producao", {"valor": cartoes["[valor_sia]"]})
janela = "FROM producao JOIN serie USING (competencia) WHERE ultimos_12_sia"
valores("SELECT 'qtd', SUM(quantidade) " + janela, {"qtd": cartoes["[qtd_sia_12]"]})
for caso in ["C02_serie_indicador", "C03_serie_indicador_filtro_estab"]:
    valores("SELECT rotulo, procedimentos_municipais FROM serie WHERE procedimentos_municipais IS NOT NULL", tabela(caso))
valores("SELECT estabelecimento, SUM(valor) " + janela + " GROUP BY 1 HAVING SUM(valor)>0", tabela("C04_top10_estab"))
assert db.sql("SELECT SUM(valor) FROM producao WHERE competencia='202608'").fetchall()[0][0] is None
print("Recorte publicado confere com o gabarito para total, quantidade em 12 meses, série municipal e ranking.")
