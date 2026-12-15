# Databricks notebook source
# MAGIC %md
# MAGIC # Desafio Genie · teste de rede (egress)
# MAGIC
# MAGIC Confere, **sem instalar nada**, se o serverless deste workspace alcança o que a instalação usa:
# MAGIC Hugging Face (modelo do Whisper), PyPI (pacotes do Whisper e do app), GitHub (Git folder) e as APIs do próprio workspace.
# MAGIC Rode com **Run all** (ou pelo job *Desafio Genie Planos · teste de rede*) e mande o resultado da última célula para a Databricks.

# COMMAND ----------

import json, socket, subprocess, sys, tempfile, time, urllib.request
from databricks.sdk import WorkspaceClient

w = WorkspaceClient()
HOST = w.config.host.rstrip("/")
resultados = []

def registrar(item, ok, detalhe):
    resultados.append({"item": item, "ok": ok, "detalhe": str(detalhe)[:160]})
    print(("OK    " if ok else "FALHA ") + f"{item}: {str(detalhe)[:160]}")

def http(item, url, timeout=15, cabecalhos=None):
    """HTTPS GET with a short timeout; any HTTP answer (even 401/403/404) means the network path is open."""
    ini = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "desafio-genie-teste-rede", **(cabecalhos or {})}), timeout=timeout) as r:
            registrar(item, True, f"HTTP {r.status} em {time.time() - ini:.1f} s")
    except urllib.error.HTTPError as e:
        registrar(item, e.code < 500 or e.code == 503, f"HTTP {e.code} em {time.time() - ini:.1f} s (a rede chegou ao servidor)")
    except Exception as e:
        registrar(item, False, f"{type(e).__name__}: {e}")

# COMMAND ----------

# Public internet used by the install.
http("Hugging Face (página do modelo)", "https://huggingface.co/Systran/faster-whisper-medium/resolve/main/config.json")
# The big file is served from the Hugging Face CDN after a redirect: read only its first KB.
http("Hugging Face (arquivo grande model.bin, pelo CDN)", "https://huggingface.co/Systran/faster-whisper-medium/resolve/main/model.bin", 30, {"Range": "bytes=0-1023"})
http("PyPI (índice)", "https://pypi.org/simple/faster-whisper/")
http("PyPI (arquivos dos pacotes)", "https://files.pythonhosted.org/")
http("GitHub", "https://github.com/")

# COMMAND ----------

# pip as the notebook really uses it (it may go through a mirror or proxy configured by the workspace admin).
with tempfile.TemporaryDirectory() as d:
    r = subprocess.run([sys.executable, "-m", "pip", "download", "--no-deps", "-q", "-d", d, "faster-whisper==1.1.1"],
                       capture_output=True, text=True, timeout=300)
    registrar("pip download faster-whisper (como o notebook Whisper faz)", r.returncode == 0, (r.stderr or r.stdout or "ok").strip().splitlines()[-1] if (r.stderr or r.stdout) else "baixado")

# COMMAND ----------

# The workspace itself (these always go through the Databricks control plane).
for item, caminho in (("API do workspace (usuário atual)", "/api/2.0/preview/scim/v2/Me"),
                      ("Model Serving (lista de endpoints)", "/api/2.0/serving-endpoints"),
                      ("Unity Catalog (catálogos)", "/api/2.1/unity-catalog/catalogs"),
                      ("Lakebase (projetos)", "/api/2.0/postgres/projects"),
                      ("Apps (lista)", "/api/2.0/apps")):
    try:
        w.api_client.do("GET", caminho)
        registrar(item, True, "respondeu")
    except Exception as e:
        registrar(item, False, e)
try:
    socket.getaddrinfo(HOST.replace("https://", ""), 443)
    registrar("DNS do workspace", True, HOST)
except Exception as e:
    registrar("DNS do workspace", False, e)

# COMMAND ----------

ok = sum(r["ok"] for r in resultados)
print(f"\n{ok} de {len(resultados)} itens OK.")
print("Sem Hugging Face: o modelo do Whisper pode ir por um Volume (docs/whisper-sem-internet.md).")
print("Sem PyPI: os pacotes do Whisper precisam ir como .whl no Volume (fale com a Databricks).")
saida = json.dumps({"workspace": HOST, "ok": ok, "total": len(resultados), "resultados": resultados}, ensure_ascii=False)
print("\nResultado para enviar à Databricks:\n" + saida)
dbutils.notebook.exit(saida)
