"""Gera a tabela de municipios brasileiros (UF e municipio) usada no cadastro de demandas (tela Demandas).

Fonte: API de localidades do IBGE (https://servicodados.ibge.gov.br/api/v1/localidades/municipios).
Se a API nao responder, usa a copia do repositorio Pipelines (../Pipelines/recursos/referencias/municipios.json),
que nao traz o nome da UF (o script completa com a tabela fixa abaixo).

Uso:
  python scripts/gerar_municipios.py [--saida saida-r2/tools/municipios.parquet]

Saida (um Parquet, snappy): uf_codigo, uf_sigla, uf_nome, municipio_id (IBGE, 7 digitos), ibge6 (6 digitos), municipio_nome.
Ordenado por nome da UF e do municipio. Envie ao R2 em tools/municipios.parquet (bucket do painel).
"""
import argparse, json, sys, urllib.request
from pathlib import Path

import pyarrow as pa
import pyarrow.parquet as pq

URL_IBGE = "https://servicodados.ibge.gov.br/api/v1/localidades/municipios?orderBy=nome"
COPIA = Path(__file__).resolve().parents[2] / "Pipelines" / "recursos" / "referencias" / "municipios.json"
UFS = {  # codigo IBGE da UF -> (sigla, nome)
    11: ("RO", "Rondônia"), 12: ("AC", "Acre"), 13: ("AM", "Amazonas"), 14: ("RR", "Roraima"), 15: ("PA", "Pará"),
    16: ("AP", "Amapá"), 17: ("TO", "Tocantins"), 21: ("MA", "Maranhão"), 22: ("PI", "Piauí"), 23: ("CE", "Ceará"),
    24: ("RN", "Rio Grande do Norte"), 25: ("PB", "Paraíba"), 26: ("PE", "Pernambuco"), 27: ("AL", "Alagoas"),
    28: ("SE", "Sergipe"), 29: ("BA", "Bahia"), 31: ("MG", "Minas Gerais"), 32: ("ES", "Espírito Santo"),
    33: ("RJ", "Rio de Janeiro"), 35: ("SP", "São Paulo"), 41: ("PR", "Paraná"), 42: ("SC", "Santa Catarina"),
    43: ("RS", "Rio Grande do Sul"), 50: ("MS", "Mato Grosso do Sul"), 51: ("MT", "Mato Grosso"), 52: ("GO", "Goiás"),
    53: ("DF", "Distrito Federal"),
}


def do_ibge():
    with urllib.request.urlopen(URL_IBGE, timeout=60) as r:
        bruto = json.load(r)
    return [(str(m["id"]), m["nome"]) for m in bruto]


def da_copia():
    return [(m["id"], m["nome"]) for m in json.loads(COPIA.read_text(encoding="utf8"))]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--saida", default="saida-r2/tools/municipios.parquet")
    a = ap.parse_args()
    try:
        itens = do_ibge()
        origem = "API do IBGE"
    except Exception as erro:  # sem rede ou API fora do ar
        print(f"IBGE indisponivel ({erro}); usando a copia do Pipelines.", file=sys.stderr)
        itens = da_copia()
        origem = "copia do Pipelines"
    linhas = []
    for id7, nome in itens:
        assert len(id7) == 7 and id7.isdigit(), id7
        uf_codigo = int(id7[:2])
        sigla, uf_nome = UFS[uf_codigo]
        linhas.append((uf_nome, nome, uf_codigo, sigla, id7, id7[:6]))
    assert len({l[4] for l in linhas}) == len(linhas), "codigos IBGE repetidos"
    linhas.sort(key=lambda l: (l[0], l[1]))
    cols = list(zip(*linhas))
    tabela = pa.table({
        "uf_codigo": pa.array(cols[2], pa.int16()), "uf_sigla": pa.array(cols[3], pa.string()), "uf_nome": pa.array(cols[0], pa.string()),
        "municipio_id": pa.array(cols[4], pa.string()), "ibge6": pa.array(cols[5], pa.string()), "municipio_nome": pa.array(cols[1], pa.string()),
    })
    destino = Path(a.saida)
    destino.parent.mkdir(parents=True, exist_ok=True)
    pq.write_table(tabela, destino, compression="snappy", row_group_size=8192)
    print(f"{len(linhas)} municipios em {len({l[2] for l in linhas})} UFs ({origem}) -> {destino} ({destino.stat().st_size/1024:.0f} KB)")


if __name__ == "__main__":
    main()
