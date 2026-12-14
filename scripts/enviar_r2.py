"""Envia os Parquets de um estudo (monitoramento, aps ou mac) para o R2, sem transformar nada.

Uso:
  python scripts/enviar_r2.py 421150 [--dry-run]                       # monitoramento (padrao), exige os 50 parquets
  python scripts/enviar_r2.py --estudo aps 292370 [--dry-run]          # parquets que o modelo le (sem os 5 nao lidos; pula pastas de versao antiga)
  python scripts/enviar_r2.py --estudo mac --todos [--dry-run]         # so powerbi_typed/*.parquet citados em sources.json
  python scripts/enviar_r2.py --estudo sigtap nacional [--dry-run]     # Tabela SIGTAP (nacional): tratados/sigtap/nacional/*.parquet
  --origem PASTA   raiz dos dados tratados (padrao: G:/Meu Drive/TABWIN/Dados-SUS/tratados)

Variaveis de ambiente (nunca no repositorio):
  R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET

Destino: <estudo>/<ibge6>/<versao>/<caminho relativo>.parquet
         <estudo>/<ibge6>/manifest.json  (aponta para a versao atual)
A versao e os 12 primeiros hex do sha256 da lista (arquivo, sha256) -> reenvio sem mudanca nao cria versao nova.
"""
import argparse, hashlib, json, os, re, sys
from datetime import datetime, timezone
from pathlib import Path

RAIZ = "G:/Meu Drive/TABWIN/Dados-SUS/tratados"
TABELAS = """dim_carater dim_cbo dim_competencia dim_complexidade_sia dim_complexidade_sih dim_especialidade_leito
dim_estabelecimento dim_financiamento dim_indicador dim_instrumento dim_municipio dim_municipio_destino dim_municipio_origem
dim_problema dim_procedimento dim_quadrimestre fato_aih_reprocessamento fato_alerta fato_aps_classificacao
fato_aps_cobertura_oficial fato_aps_equipe_pagamento fato_aps_plano fato_aps_producao fato_aps_sigtap fato_aps_suspensao
fato_cnes_equipamento fato_cnes_equipe fato_cnes_estabelecimento fato_cnes_habilitacao fato_cnes_leito fato_cnes_movimento
fato_cnes_mudanca fato_cnes_profissional fato_cnes_resumo fato_cnes_servico fato_fluxo fato_fns_repasse
fato_indicador_mensal fato_indicador_resumo fato_mac_teto_evolucao fato_mac_teto_portaria fato_mac_teto_resumo fato_meta
fato_populacao fato_sia fato_sih fato_sih_detalhe fato_sih_rejeitada fato_sih_servico fato_sisab_validacao""".split()


# APS: arquivos da pasta que o modelo NAO le (auditoria, 07-parquets-por-tela-aps.md, secao 7.1)
APS_NAO_LIDOS = {"dim_competencia", "fato_sih_profissional", "ind_cbo"}
# APS: tabelas que pastas geradas por versoes antigas do pipeline nao tem (incompativeis com o template atual)
APS_OBRIGATORIAS = {"dim_competencia_APS", "fato_cnes_servico"}


def sha256(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for bloco in iter(lambda: f.read(1 << 20), b""):
            h.update(bloco)
    return h.hexdigest()


def municipios(estudo: str, raiz: Path) -> dict:
    """ibge6 -> pasta de origem. aps: <ibge6>/ ; mac: MAC_<ibge6>_<hash>/ ; monitoramento: <ibge6>/ ; sigtap: nacional/ (gerada pelo Pipelines, comum/sigtap.py)."""
    base = raiz / estudo
    if not base.is_dir():
        sys.exit(f"Pasta nao encontrada: {base}")
    achados = {}
    for pasta in sorted(p for p in base.iterdir() if p.is_dir()):
        m = (re.fullmatch(r"MAC_(\d{6})_[0-9a-f]+", pasta.name) if estudo == "mac" else re.fullmatch(r"(nacional)", pasta.name)
             if estudo == "sigtap" else re.fullmatch(r"(\d{6})", pasta.name))
        if not m:
            continue
        if m.group(1) in achados:
            sys.exit(f"Mais de uma pasta para {m.group(1)}: {achados[m.group(1)].name} e {pasta.name}")
        achados[m.group(1)] = pasta
    return achados


def listar(estudo: str, ibge6: str, pasta: Path):
    if estudo == "monitoramento":
        assert len(TABELAS) == 50 and len(set(TABELAS)) == 50
        faltam = [t for t in TABELAS if not (pasta / f"{t}.parquet").is_file()]
        if faltam:
            sys.exit(f"{ibge6}: faltam {len(faltam)} parquets: {', '.join(faltam)}")
        extras = sorted(p.stem for p in pasta.glob("*.parquet") if p.stem not in TABELAS)
        if extras:
            print(f"Aviso: ignorando parquets fora da lista dos 50: {', '.join(extras)}")
        caminhos = [pasta / f"{t}.parquet" for t in TABELAS]
    elif estudo == "mac":
        # O modelo le so powerbi_typed/NNN.parquet; o numero muda por municipio, o mapa nome->arquivo esta em sources.json.
        fontes = json.loads((pasta / "powerbi_typed" / "sources.json").read_text(encoding="utf8"))
        nomes = {}
        for tabela, expressao in fontes.items():
            m = re.search(r"powerbi_typed[\\/]+(\d+\.parquet)", expressao)
            if m:
                nomes[m.group(1)] = tabela
        caminhos = [pasta / "powerbi_typed" / n for n in sorted(nomes)]
        ausentes = [n for n in nomes if not (pasta / "powerbi_typed" / n).is_file()]
        if ausentes:
            sys.exit(f"{ibge6}: sources.json cita arquivos que nao existem: {', '.join(ausentes)}")
        return [{"tabela": nomes[p.name], "arquivo": p.relative_to(pasta).as_posix(), "bytes": p.stat().st_size, "sha256": sha256(p), "_origem": p} for p in caminhos]
    else:  # aps: o nome do arquivo e o nome da tabela; ignora o que o modelo nao le
        caminhos = sorted(p for p in pasta.glob("*.parquet") if p.stem not in APS_NAO_LIDOS)
        if not caminhos:
            sys.exit(f"{ibge6}: nenhum parquet em {pasta}")
    return [{"tabela": p.stem, "arquivo": p.relative_to(pasta).as_posix(), "bytes": p.stat().st_size, "sha256": sha256(p), "_origem": p} for p in caminhos]


def enviar(estudo, ibge6, pasta, dry, s3, bucket):
    arquivos = listar(estudo, ibge6, pasta)
    versao = hashlib.sha256(chr(10).join(f"{x['tabela'] if estudo == 'monitoramento' else x['arquivo']}:{x['sha256']}" for x in arquivos).encode()).hexdigest()[:12]
    prefixo = f"{estudo}/{ibge6}"
    manifesto = {
        "estudo": estudo, "ibge6": ibge6, "versao": versao,
        "gerado_em": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "base": f"{prefixo}/{versao}/",
        "arquivos": [{k: v for k, v in x.items() if k != "_origem"} for x in arquivos],
    }
    total = sum(x["bytes"] for x in arquivos)
    print(f"{estudo}/{ibge6}: {len(arquivos)} parquets, {total/1e6:.1f} MB, versao {versao}")
    if dry:
        return
    from botocore.exceptions import ClientError
    for x in arquivos:
        chave = f"{prefixo}/{versao}/{x['arquivo']}"
        try:  # versao e imutavel: so envia o que falta ou difere em tamanho
            if s3.head_object(Bucket=bucket, Key=chave)["ContentLength"] == x["bytes"]:
                continue
        except ClientError as e:
            if e.response["Error"]["Code"] not in ("404", "NoSuchKey", "NotFound"):
                raise
        s3.upload_file(str(x["_origem"]), bucket, chave,
                       ExtraArgs={"ContentType": "application/octet-stream", "CacheControl": "public, max-age=31536000, immutable"})
        print("  enviado", chave)
    s3.put_object(Bucket=bucket, Key=f"{prefixo}/manifest.json", Body=json.dumps(manifesto, indent=1).encode(),
                  ContentType="application/json", CacheControl="no-cache")
    print(f"manifest.json atualizado -> {prefixo}/manifest.json")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("ibge6", nargs="*")
    ap.add_argument("--estudo", choices=["monitoramento", "aps", "mac", "sigtap"], default="monitoramento")
    ap.add_argument("--todos", action="store_true", help="todos os municipios do estudo")
    ap.add_argument("--origem", default=RAIZ, help="raiz dos dados tratados (contem aps/, mac/, monitoramento/)")
    ap.add_argument("--incluir-incompativeis", action="store_true", help="aps: envia tambem pastas de versao antiga do pipeline")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()

    disponiveis = municipios(a.estudo, Path(a.origem))
    alvo = list(disponiveis) if a.todos else a.ibge6
    if not alvo:
        sys.exit("Informe ibge6 ou --todos. Disponiveis: " + ", ".join(disponiveis))
    ausentes = [m for m in alvo if m not in disponiveis]
    if ausentes:
        sys.exit(f"Sem pasta de {a.estudo} para: {', '.join(ausentes)}")

    s3 = bucket = None
    if not a.dry_run:
        try:
            import boto3
        except ImportError:
            sys.exit("Instale: pip install boto3")
        env = {k: os.environ.get(k) for k in ("R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET")}
        faltando = [k for k, v in env.items() if not v]
        if faltando:
            sys.exit(f"Variaveis de ambiente ausentes: {', '.join(faltando)}")
        s3 = boto3.client("s3", endpoint_url=f"https://{env['R2_ACCOUNT_ID']}.r2.cloudflarestorage.com",
                          aws_access_key_id=env["R2_ACCESS_KEY_ID"], aws_secret_access_key=env["R2_SECRET_ACCESS_KEY"], region_name="auto")
        bucket = env["R2_BUCKET"]
    for ibge6 in alvo:
        if a.estudo == "aps":
            faltam = sorted(t for t in APS_OBRIGATORIAS if not (disponiveis[ibge6] / f"{t}.parquet").is_file())
            if faltam and not a.incluir_incompativeis:
                print(f"aps/{ibge6}: PULADO, pasta de versao antiga do pipeline (falta {', '.join(faltam)}). Regere o estudo ou use --incluir-incompativeis.")
                continue
        enviar(a.estudo, ibge6, disponiveis[ibge6], a.dry_run, s3, bucket)


if __name__ == "__main__":
    main()
