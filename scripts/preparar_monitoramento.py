"""Gera o recorte público do piloto. Uso: python scripts/preparar_monitoramento.py PASTA_PARQUETS"""
import hashlib
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

import duckdb

DESTINO = Path(__file__).resolve().parents[1] / "dados" / "mon-421150"
TABELAS = ("dim_competencia", "dim_estabelecimento", "dim_procedimento", "fato_sia", "fato_indicador_mensal")
CONSULTAS = {
    "producao": """
        SELECT f.competencia, f.cnes, e.nome AS estabelecimento, p.grupo_desc AS grupo,
               p.subgrupo_desc AS subgrupo, SUM(f.valor_aprovado) AS valor,
               SUM(f.qtd_aprovada) AS quantidade
        FROM fato_sia f
        LEFT JOIN dim_estabelecimento e USING (cnes)
        LEFT JOIN dim_procedimento p USING (procedimento)
        WHERE f.gestao_municipal
        GROUP BY ALL ORDER BY 1, 2, 4, 5""",
    "serie": """
        SELECT c.competencia, c.rotulo, c.ultimos_12_sia,
               SUM(i.valor) AS procedimentos_municipais
        FROM dim_competencia c
        LEFT JOIN fato_indicador_mensal i ON i.competencia = c.competencia AND i.codigo = 'MAC_AMB_QTD'
        WHERE c.na_janela_sia GROUP BY ALL ORDER BY 1""",
}


def preparar(origem):
    fonte = json.loads((origem / "_manifesto.json").read_text(encoding="utf-8-sig"))
    if fonte["municipio"] != "4211504" or fonte["versao_modelo"] != 2:
        raise ValueError("O piloto exige o modelo 2 de Nova Trento.")
    DESTINO.mkdir(parents=True, exist_ok=True)
    with duckdb.connect() as db, TemporaryDirectory(dir=DESTINO) as pasta:
        for tabela in TABELAS:
            db.read_parquet(str(origem / f"{tabela}.parquet")).create_view(tabela)
        arquivos = {}
        for nome, consulta in CONSULTAS.items():
            arquivo = Path(pasta) / f"{nome}.parquet"
            db.sql(consulta).write_parquet(str(arquivo), compression="snappy")
            arquivos[nome] = {"arquivo": arquivo.name, "sha256": hashlib.sha256(arquivo.read_bytes()).hexdigest(),
                              "bytes": arquivo.stat().st_size}
        versao = hashlib.sha256(json.dumps(arquivos, sort_keys=True).encode()).hexdigest()[:16]
        destino = DESTINO / versao
        if not destino.exists():
            destino.mkdir()
        for arquivo in arquivos.values():
            os.replace(Path(pasta) / arquivo["arquivo"], destino / arquivo["arquivo"])
        manifesto = {"esquema": 1, "estudo": "mon-421150", "versao": versao,
                     "gerado_em": fonte["gerado_em"], "janela_sia": fonte["janelas"]["sia"], "tabelas": arquivos}
        ativo = Path(pasta) / "ativo.json"
        ativo.write_text(json.dumps(manifesto, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        os.replace(ativo, DESTINO / ativo.name)


if __name__ == "__main__":
    preparar(Path(sys.argv[1]))
