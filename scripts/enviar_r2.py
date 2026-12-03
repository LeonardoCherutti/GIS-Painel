"""Envia os 50 Parquets canonicos de um municipio para o R2, sem transformar nada.

Uso:
  python scripts/enviar_r2.py 421150 [--dry-run] [--origem PASTA]

Variaveis de ambiente (nunca no repositorio):
  R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET

Destino: monitoramento/<ibge6>/<versao>/<tabela>.parquet
         monitoramento/<ibge6>/manifest.json  (aponta para a versao atual)
A versao e os 12 primeiros hex do sha256 da lista (tabela, sha256) -> reenvio sem mudanca nao cria versao nova.
"""
import argparse, hashlib, json, os, sys
from datetime import datetime, timezone
from pathlib import Path

ORIGEM = r"G:\Meu Drive\TABWIN\Dados-SUS\tratados\monitoramento"
TABELAS = """dim_carater dim_cbo dim_competencia dim_complexidade_sia dim_complexidade_sih dim_especialidade_leito
dim_estabelecimento dim_financiamento dim_indicador dim_instrumento dim_municipio dim_municipio_destino dim_municipio_origem
dim_problema dim_procedimento dim_quadrimestre fato_aih_reprocessamento fato_alerta fato_aps_classificacao
fato_aps_cobertura_oficial fato_aps_equipe_pagamento fato_aps_plano fato_aps_producao fato_aps_sigtap fato_aps_suspensao
fato_cnes_equipamento fato_cnes_equipe fato_cnes_estabelecimento fato_cnes_habilitacao fato_cnes_leito fato_cnes_movimento
fato_cnes_mudanca fato_cnes_profissional fato_cnes_resumo fato_cnes_servico fato_fluxo fato_fns_repasse
fato_indicador_mensal fato_indicador_resumo fato_mac_teto_evolucao fato_mac_teto_portaria fato_mac_teto_resumo fato_meta
fato_populacao fato_sia fato_sih fato_sih_detalhe fato_sih_rejeitada fato_sih_servico fato_sisab_validacao""".split()


def sha256(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for bloco in iter(lambda: f.read(1 << 20), b""):
            h.update(bloco)
    return h.hexdigest()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("ibge6")
    ap.add_argument("--origem", default=ORIGEM)
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()

    pasta = Path(a.origem) / a.ibge6
    if not pasta.is_dir():
        sys.exit(f"Pasta nao encontrada: {pasta}")
    assert len(TABELAS) == 50 and len(set(TABELAS)) == 50
    faltam = [t for t in TABELAS if not (pasta / f"{t}.parquet").is_file()]
    extras = sorted(p.stem for p in pasta.glob("*.parquet") if p.stem not in TABELAS)
    if faltam:
        sys.exit(f"Faltam {len(faltam)} parquets: {', '.join(faltam)}")
    if extras:
        print(f"Aviso: ignorando parquets fora da lista dos 50: {', '.join(extras)}")

    arquivos = []
    for t in TABELAS:
        p = pasta / f"{t}.parquet"
        arquivos.append({"tabela": t, "arquivo": p.name, "bytes": p.stat().st_size, "sha256": sha256(p)})
    versao = hashlib.sha256("\n".join(f"{x['tabela']}:{x['sha256']}" for x in arquivos).encode()).hexdigest()[:12]
    prefixo = f"monitoramento/{a.ibge6}"
    manifesto = {
        "ibge6": a.ibge6,
        "versao": versao,
        "gerado_em": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "base": f"{prefixo}/{versao}/",
        "arquivos": arquivos,
    }
    total = sum(x["bytes"] for x in arquivos)
    print(f"{a.ibge6}: 50 parquets, {total/1e6:.1f} MB, versao {versao}")

    if a.dry_run:
        print(json.dumps(manifesto, indent=1)[:600], "...")
        return

    try:
        import boto3
        from botocore.exceptions import ClientError
    except ImportError:
        sys.exit("Instale: pip install boto3")
    env = {k: os.environ.get(k) for k in ("R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET")}
    ausentes = [k for k, v in env.items() if not v]
    if ausentes:
        sys.exit(f"Variaveis de ambiente ausentes: {', '.join(ausentes)}")
    s3 = boto3.client(
        "s3",
        endpoint_url=f"https://{env['R2_ACCOUNT_ID']}.r2.cloudflarestorage.com",
        aws_access_key_id=env["R2_ACCESS_KEY_ID"],
        aws_secret_access_key=env["R2_SECRET_ACCESS_KEY"],
        region_name="auto",
    )
    bucket = env["R2_BUCKET"]

    for x in arquivos:
        chave = f"{prefixo}/{versao}/{x['arquivo']}"
        try:  # versao e imutavel: so envia o que falta ou difere em tamanho
            if s3.head_object(Bucket=bucket, Key=chave)["ContentLength"] == x["bytes"]:
                continue
        except ClientError as e:
            if e.response["Error"]["Code"] not in ("404", "NoSuchKey", "NotFound"):
                raise
        s3.upload_file(
            str(pasta / x["arquivo"]), bucket, chave,
            ExtraArgs={"ContentType": "application/octet-stream", "CacheControl": "public, max-age=31536000, immutable"},
        )
        print("  enviado", chave)

    s3.put_object(
        Bucket=bucket, Key=f"{prefixo}/manifest.json",
        Body=json.dumps(manifesto, indent=1).encode(),
        ContentType="application/json", CacheControl="no-cache",
    )
    print(f"manifest.json atualizado -> {prefixo}/manifest.json")


if __name__ == "__main__":
    main()
