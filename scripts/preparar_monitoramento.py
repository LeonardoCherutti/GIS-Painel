"""Gera o recorte público do piloto. Uso: python scripts/preparar_monitoramento.py PASTA_PARQUETS"""
import hashlib
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

import duckdb

DESTINO = Path(__file__).resolve().parents[1] / "dados" / "mon-421150"
TABELAS = ("dim_competencia", "dim_estabelecimento", "dim_procedimento", "dim_cbo", "dim_instrumento",
           "dim_financiamento", "dim_complexidade_sia", "fato_sia")
CONSULTAS = {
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
        SELECT competencia, rotulo, ultimos_12_sia FROM dim_competencia
        WHERE na_janela_sia ORDER BY competencia""",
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
        manifesto = {"esquema": 2, "estudo": "mon-421150", "versao": versao,
                     "gerado_em": fonte["gerado_em"], "janela_sia": fonte["janelas"]["sia"], "tabelas": arquivos}
        ativo = Path(pasta) / "ativo.json"
        ativo.write_text(json.dumps(manifesto, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        os.replace(ativo, DESTINO / ativo.name)


if __name__ == "__main__":
    preparar(Path(sys.argv[1]))
