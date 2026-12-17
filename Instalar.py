# Databricks notebook source
# MAGIC %md
# MAGIC # Desafio Genie ArcelorMittal Planos · instalação
# MAGIC
# MAGIC Instala o app **neste workspace**, sem nada na sua máquina. Há dois jeitos de rodar:
# MAGIC
# MAGIC | Como o kit chegou | O que fazer |
# MAGIC |---|---|
# MAGIC | **Git folder** | Abra o `databricks.yml`, clique em **Deploy** e rode o job **Desafio Genie Planos · instalar** (▶ em *Bundle resources*). |
# MAGIC | **Zip importado** (Workspace → Import) | Preencha os campos no topo deste notebook, conecte em **Serverless** e clique em **Run all**. |
# MAGIC
# MAGIC Campos vazios usam `install/planos-cliente.env`. Pode rodar de novo quando quiser: a instalação atualiza o que existe e não
# MAGIC apaga os dados das pessoas (ficam no Lakebase).
# MAGIC
# MAGIC **Quem roda** precisa criar schema no catálogo, criar app, projeto Lakebase e endpoint de serving, e dar permissões no
# MAGIC warehouse (normalmente um admin do workspace). O que pede outro admin aparece no fim, com o comando exato.
# MAGIC Detalhes: `docs/01-instalacao.md`, `docs/02-dados-e-acessos.md` e `docs/04-componentes-databricks.md`.

# COMMAND ----------

CAMPOS = [
    ("CATALOG", "Catálogo (precisa existir)"),
    ("SCHEMA", "Schema do programa"),
    ("WAREHOUSE_ID", "ID do SQL warehouse serverless"),
    ("APP_NAME", "Nome do app"),
    ("LAKEBASE_PROJECT", "Projeto Lakebase"),
    ("PARTICIPANTES_GROUP", "Grupo de participantes (users = todos)"),
    ("EMBAIXADORES", "E-mails dos embaixadores (vírgula)"),
    ("GENIE_ONE_WORKSPACE_ID", "ID numérico do workspace (vazio = este workspace)"),
    ("DESTINO_ALERTA", "Alerta de prazos: dest:<id> do Teams (opcional)"),
    ("GENIE_GERAL_SPACE_ID", "Agente ArcelorMittal em números (vazio = cria)"),
    ("STT_PASTA_MODELO", "Pasta do modelo Whisper num Volume, sem internet (vazio = baixa do Hugging Face)"),
]
for nome, rotulo in CAMPOS:
    dbutils.widgets.text(nome, "", rotulo)

# COMMAND ----------

import json, os, re, shutil, subprocess, sys, tempfile, time
from databricks.sdk import WorkspaceClient

w = WorkspaceClient()
NB = dbutils.notebook.entry_point.getDbutils().notebook().getContext().notebookPath().get()
ROOT = "/Workspace" + os.path.dirname(NB)
sys.path.insert(0, f"{ROOT}/scripts")
import importlib, instalador_planos as ia
importlib.reload(ia)

EU = w.current_user.me().user_name
HOST = w.config.host.rstrip("/")
WORKSPACE_ID = str(w.get_workspace_id())
ENV = ia.ler_env(f"{ROOT}/install/planos-cliente.env")

def cfg(nome, padrao=""):
    v = dbutils.widgets.get(nome).strip() if nome in dict(CAMPOS) else ""
    return v or ENV.get(nome, "").strip() or padrao

def api(metodo, caminho, corpo=None, query=None):
    return w.api_client.do(metodo, caminho, body=corpo, query=query) or {}

def existe(caminho, query=None):
    try:
        return api("GET", caminho, query=query)
    except Exception as e:
        if any(s in str(e).lower() for s in ("does not exist", "not found", "404")):
            return None
        raise

def esperar(f, ok, falha=lambda r: False, minutos=20, rotulo=""):
    fim = time.time() + minutos * 60
    while True:
        r = f()
        if ok(r):
            return r
        if falha(r) or time.time() > fim:
            raise RuntimeError(f"{rotulo}: {json.dumps(r)[:1500]}")
        time.sleep(10)

ler = lambda rel: open(f"{ROOT}/{rel}", encoding="utf-8").read()
CATALOG = cfg("CATALOG", ia.CATALOGO_KIT)
SCHEMA = cfg("SCHEMA", "desafio_genie")
FQ, FQS = f"{CATALOG}.{SCHEMA}", f"{CATALOG}.{SCHEMA}_sistema"
APP_NAME = cfg("APP_NAME", "desafio-genie-planos")
LAKEBASE_PROJECT = cfg("LAKEBASE_PROJECT", APP_NAME)
PG_SCHEMA = ENV.get("PG_SCHEMA") or "desafio"
GRUPO = cfg("PARTICIPANTES_GROUP", "users")
EMBAIXADORES = cfg("EMBAIXADORES")
DESTINO_ALERTA = cfg("DESTINO_ALERTA")
# The Genie One workspace: GENIE_ONE_WORKSPACE_ID (the "o=" of the URL), else this workspace.
GENIE_ONE_WORKSPACE_ID = ia.id_workspace(cfg("GENIE_ONE_WORKSPACE_ID"), HOST) or WORKSPACE_ID
GENIE_USO_WORKSPACES = re.sub(r"\s", "", ENV.get("GENIE_USO_WORKSPACES") or "")
# The system views read only these workspaces (install.sh: GENIE_USO_WORKSPACES, or the Genie One workspace alone).
WS_VIEWS = GENIE_USO_WORKSPACES or GENIE_ONE_WORKSPACE_ID
CHAT = (ENV.get("CHAT_DADOS") or "").strip() == "1"
JORNADA = (ENV.get("JORNADA") or "dados").strip()
AREAS = json.loads(ia.trocar_catalogo(ler(ENV.get("AREAS_JSON") or "planos/areas.json"), CATALOG))
VC_GERAL = AREAS["catalogo_geral"]
ERROS = ia.validar_config(ENV, GENIE_ONE_WORKSPACE_ID, GENIE_USO_WORKSPACES)
if ERROS:
    raise RuntimeError("Configuração inválida (corrija em install/planos-cliente.env):\n- " + "\n- ".join(ERROS))

WAREHOUSE_ID = cfg("WAREHOUSE_ID")
if not WAREHOUSE_ID:
    whs = sorted(api("GET", "/api/2.0/sql/warehouses").get("warehouses", []), key=lambda x: (not x.get("enable_serverless_compute"), x.get("name", "")))
    assert whs, "Nenhum SQL warehouse neste workspace: crie um serverless pequeno e informe o ID."
    WAREHOUSE_ID = whs[0]["id"]

# Models (docs/04): GPT-OSS 120B for the panel, Llama 4 Maverick for the screens, Whisper for speech. No ADI in this install.
# Each endpoint is checked by name: the endpoint list may leave out the models hosted by Databricks.
EPS = {}
def endpoint(nome):
    if nome and nome not in EPS:
        EPS[nome] = existe(f"/api/2.0/serving-endpoints/{nome}")
    return EPS.get(nome) if nome else None
MODELOS = {k: (ENV.get(v) or "").strip() for k, v in ia.MODELOS.items()}
STT_TIPO = (ENV.get("MODEL_STT_TIPO") or "").strip()
FALTAM = [f"{ia.MODELOS[k]}={MODELOS[k]}" for k in ("default", "fast", "tts") if MODELOS[k] and not endpoint(MODELOS[k])]
if FALTAM:
    raise RuntimeError("Endpoint de modelo que não existe neste workspace (ou o perfil não o enxerga): " + ", ".join(FALTAM)
                       + ". Corrija o nome em install/planos-cliente.env ou deixe vazio para desligar essa parte do app.")

PENDENTE = []
print(f"Workspace: {HOST} (id {WORKSPACE_ID}; Genie One: {GENIE_ONE_WORKSPACE_ID})")
print(f"Destino: {FQ} · app {APP_NAME} · Lakebase {LAKEBASE_PROJECT} · warehouse {WAREHOUSE_ID}")
print(f"Grupo: {GRUPO} · embaixadores: {EMBAIXADORES or '—'}")
print("Modelos: " + ", ".join(f"{k}={v or '—'}" for k, v in MODELOS.items()))

# COMMAND ----------

def sql(stmts, rotulo="SQL", tolerante=False):
    for i, s in enumerate(stmts, 1):
        r = api("POST", "/api/2.0/sql/statements/", {"statement": s, "warehouse_id": WAREHOUSE_ID, "wait_timeout": "50s", "on_wait_timeout": "CONTINUE"})
        while r.get("status", {}).get("state") in ("PENDING", "RUNNING"):
            time.sleep(3)
            r = api("GET", f"/api/2.0/sql/statements/{r['statement_id']}")
        st = r.get("status", {})
        if st.get("state") != "SUCCEEDED":
            msg = f"[{rotulo} {i}/{len(stmts)}] falhou: {json.dumps(st.get('error', st))[:800]}\n{s[:300]}"
            if tolerante:
                print(msg)
                return False
            raise RuntimeError(msg)
    print(f"{rotulo}: {len(stmts)} comando(s) ok")
    return True

def sql_cada(stmts, rotulo="SQL"):
    """Runs each statement on its own and returns the ones that failed: a GRANT on the catalog that only its owner can give
    (USE CATALOG) must not block the schema GRANTs after it, which the installer can give as the schemas' owner."""
    falhas = [s for s in stmts if not sql([s], rotulo, tolerante=True)]
    if not falhas:
        print(f"{rotulo}: {len(stmts)} comando(s) ok")
    return falhas

def executar(statement, parametros=None):
    """Runs one statement and waits for its result; raises when it does not succeed."""
    corpo = {"statement": statement, "warehouse_id": WAREHOUSE_ID, "wait_timeout": "50s", "on_wait_timeout": "CONTINUE"}
    if parametros:
        corpo["parameters"] = parametros
    r = api("POST", "/api/2.0/sql/statements/", corpo)
    while r.get("status", {}).get("state") in ("PENDING", "RUNNING"):
        time.sleep(3)
        r = api("GET", f"/api/2.0/sql/statements/{r['statement_id']}")
    st = r.get("status", {})
    if st.get("state") != "SUCCEEDED":
        raise RuntimeError(f"Estado da instalação: o comando falhou: {json.dumps(st.get('error', st))[:800]}\n{statement[:200]}")
    return r

def estado_get(item):
    # An empty answer must mean "not stored yet", never "the query did not finish": a wrong "" would create a duplicate agent or alert.
    r = executar(f"SELECT valor FROM {FQ}.instalacao_estado WHERE item = :item", [{"name": "item", "value": item}])
    linhas = r.get("result", {}).get("data_array") or []
    return linhas[0][0] if linhas else ""

def estado_set(item, valor):
    executar(f"MERGE INTO {FQ}.instalacao_estado t USING (SELECT :item AS item, :valor AS valor) s ON t.item = s.item "
             "WHEN MATCHED THEN UPDATE SET valor = s.valor WHEN NOT MATCHED THEN INSERT *",
             [{"name": "item", "value": item}, {"name": "valor", "value": valor}])

# COMMAND ----------

print("== 1. Schema do programa e dados do ArcelorMittal em números")
OUT = tempfile.mkdtemp()
# Only missoes.json is used (the app's missions and quizzes): tabelas.sql is not run in the "Seus dados" journey.
subprocess.run([sys.executable, "-I", f"{ROOT}/dados/gerar_dados.py", f"{ROOT}/{ENV.get('EMPRESA_JSON') or 'dados/planos.json'}", OUT, FQ],
               check=True, capture_output=True, text=True)
sql([f"CREATE SCHEMA IF NOT EXISTS {FQ} COMMENT 'Desafio Genie: tabelas do programa'",
     f"CREATE TABLE IF NOT EXISTS {FQ}.instalacao (item STRING, valor STRING) COMMENT 'Desafio Genie ArcelorMittal'",
     f"CREATE TABLE IF NOT EXISTS {FQ}.instalacao_estado (item STRING, valor STRING) COMMENT 'Desafio Genie: ids da instalação (agente, alerta)'"], "Schema")
# Public data of ArcelorMittal (results, Fact Book, sustainability report) and the areas glossary, in <catalog>.planos_geral.
sql(ia.dividir_sql(ia.trocar_catalogo(ler("planos/planos-geral/planos-geral.sql"), CATALOG)), "ArcelorMittal em números")

# COMMAND ----------

print("== 2. Agente ArcelorMittal em números (Genie do programa)")
espaco, titulo, desc = ia.montar_agente(json.loads(ler("planos/agente-planos-em-numeros.json")), VC_GERAL)
SPACE_ID = cfg("GENIE_GERAL_SPACE_ID") or estado_get("space_id")
if SPACE_ID and existe(f"/api/2.0/genie/spaces/{SPACE_ID}"):
    # The title is not sent on update (renaming fails when another space has the same title in the folder).
    api("PATCH", f"/api/2.0/genie/spaces/{SPACE_ID}", {"serialized_space": espaco, "description": desc})
else:
    SPACE_ID = api("POST", "/api/2.0/genie/spaces", {"warehouse_id": WAREHOUSE_ID, "serialized_space": espaco, "title": titulo, "description": desc})["space_id"]
estado_set("space_id", SPACE_ID)
print(f"space_id={SPACE_ID} ({titulo})")

# COMMAND ----------

print("== 3. Acessos dos participantes no Unity Catalog")
UC_GRUPO = ia.grupo_uc(GRUPO)
agora, por_area = ia.sql_acessos(UC_GRUPO, AREAS)
falhas = sql_cada(agora, f"ArcelorMittal em números e planilhas ({UC_GRUPO})")
if falhas:
    PENDENTE.append("Dono do catálogo (ArcelorMittal em números e planilhas):\n  " + ";\n  ".join(falhas) + ";")
if por_area:
    PENDENTE.append("Time de dados (dados de cada área para o grupo da área no Entra ID, docs/02):\n  " + ";\n  ".join(por_area) + ";")
# The system.ai models the app calls with each person's login need EXECUTE for the group (Unity Gateway screen, docs/04).
STT_GATEWAY = MODELOS["stt"] if STT_TIPO == "gateway" else ""
modelos_ug = [m for m in ((ENV.get("MODELO_SUGESTOES") or "").strip(), STT_GATEWAY) if m.startswith("system.ai.")]
if CHAT:
    modelos_ug = ["system.ai.genie_one_mcp", "system.ai.microsoft_365"] + modelos_ug
if modelos_ug:
    PENDENTE.append(f"Admin do workspace, na tela do Unity Gateway (docs/04): liberar ao grupo {UC_GRUPO} o uso (EXECUTE) de "
                    + ", ".join(dict.fromkeys(modelos_ug)) + "; consentimento do Microsoft 365 no Entra ID (docs/03).")

# COMMAND ----------

print(f"== 4. Transcrição do Genie Pitch ({'Unity Gateway: ' + STT_GATEWAY if STT_GATEWAY else 'Whisper em CPU'})")
if STT_GATEWAY:
    # gateway: a system.ai model through the Unity Gateway, with each person's token (no serving endpoint bound to the app).
    try:
        api("POST", "/ai-gateway/mlflow/v1/chat/completions", {"model": STT_GATEWAY, "max_tokens": 200, "messages": [{"role": "user", "content": "Responda só: ok"}]},
            query={"o": GENIE_ONE_WORKSPACE_ID})
        print(f"{STT_GATEWAY} responde pelo Unity Gateway (testado com o seu login).")
    except Exception as e:
        PENDENTE.append(f"Quem instala: {STT_GATEWAY} não respondeu pelo Unity Gateway com o seu login ({str(e)[:200]}). Confira o modelo e o Unity Gateway (docs/04); sem ele o Genie Pitch fica sem transcrição.")
    MODELOS["stt"] = ""
elif MODELOS["stt"] and not endpoint(MODELOS["stt"]):
    if STT_TIPO == "whisper":
        try:
            r = json.loads(dbutils.notebook.run("./Whisper", 3600, {"CATALOG": CATALOG, "SCHEMA": SCHEMA, "ENDPOINT": MODELOS["stt"], "PASTA_MODELO": cfg("STT_PASTA_MODELO")}))
            print(f"Endpoint {r['endpoint']} criado ({r['modelo']} v{r['versao']}); fica pronto em 10 a 30 minutos, em segundo plano.")
        except Exception as e:
            print(f"Aviso: não foi possível criar o endpoint {MODELOS['stt']}: {str(e)[:400]}")
            PENDENTE.append(f"Quem instala: rodar o notebook Whisper (CATALOG={CATALOG}, SCHEMA={SCHEMA}) e depois este de novo; até lá o Genie Pitch fica sem transcrição. "
                            "Sem internet para o Hugging Face: suba o modelo num Volume e preencha STT_PASTA_MODELO no job (docs/whisper-sem-internet.md).")
            MODELOS["stt"] = ""
    else:
        PENDENTE.append(f"Quem instala: o endpoint de transcrição {MODELOS['stt']} não existe neste workspace; crie-o ou troque MODEL_STT em install/planos-cliente.env.")
        MODELOS["stt"] = ""
elif MODELOS["stt"]:
    st = endpoint(MODELOS["stt"]).get("state", {})
    print(f"Endpoint {MODELOS['stt']}: {st.get('ready')} ({st.get('config_update')})")
else:
    PENDENTE.append("Quem instala: MODEL_STT vazio: o Genie Pitch fica sem transcrição (defina MODEL_STT em install/planos-cliente.env).")

# COMMAND ----------

print("== 5. Lakebase")
proj = existe(f"/api/2.0/postgres/projects/{LAKEBASE_PROJECT}")
if proj and proj.get("delete_time"):
    raise RuntimeError(f"O projeto Lakebase {LAKEBASE_PROJECT} foi apagado e ainda está na lixeira (7 dias). Recupere-o ou use outro LAKEBASE_PROJECT.")
if not proj:
    api("POST", "/api/2.0/postgres/projects", {}, query={"project_id": LAKEBASE_PROJECT})
branches = lambda: [b["name"] for b in api("GET", f"/api/2.0/postgres/projects/{LAKEBASE_PROJECT}/branches").get("branches", []) if b["name"].endswith("/production")]
BRANCH = esperar(branches, ok=bool, minutos=15, rotulo="Lakebase sem o branch production")[0]
dbs = api("GET", f"/api/2.0/postgres/{BRANCH}/databases").get("databases", [])
if ENV.get("LAKEBASE_DATABASE"):
    DATABASE = ENV["LAKEBASE_DATABASE"]
elif len(dbs) == 1:
    DATABASE = dbs[0]["name"]
else:
    raise RuntimeError(f"O branch {BRANCH} tem {len(dbs)} bancos: informe LAKEBASE_DATABASE em install/planos-cliente.env.")
print(f"{BRANCH} · {DATABASE}")

# COMMAND ----------

print("== 6. App")
APP_SRC = f"{ROOT}/app/desafio-genie"
assert os.path.exists(f"{APP_SRC}/client/dist/index.html"), "O kit não tem o app compilado (app/desafio-genie/client/dist): o repositório precisa ter o client compilado commitado (ver README)."
# The stage is rebuilt on each run, so a file removed from the repository does not stay in the app.
STAGE = f"/Workspace/Users/{EU}/.desafio-genie/{APP_NAME}/app"
shutil.rmtree(STAGE, ignore_errors=True)
shutil.copytree(APP_SRC, STAGE, ignore=shutil.ignore_patterns("node_modules", ".databricks", ".env", "databricks.yml", "*.tsbuildinfo"))
shutil.rmtree(f"{STAGE}/dist", ignore_errors=True)  # server build output, rebuilt by the platform
shutil.copy(f"{OUT}/missoes.json", f"{STAGE}/config/missoes.json")
# Company configuration that travels with the app (same files as install.sh): areas (with the catalog swapped), brand and prize picture.
open(f"{STAGE}/config/areas.json", "w", encoding="utf-8").write(ia.trocar_catalogo(ler(ENV.get("AREAS_JSON") or "planos/areas.json"), CATALOG))

def arquivo_do_kit(origem):
    """Path inside the kit (relative to ROOT) or an absolute path; a missing file stops the install."""
    arq = origem if origem.startswith("/") else f"{ROOT}/{origem}"
    if not os.path.exists(arq):
        raise RuntimeError(f"Arquivo não encontrado: {arq}")
    return arq

def copiar_cfg(origem, destino):
    if origem:
        shutil.copy(arquivo_do_kit(origem), f"{STAGE}/config/{destino}")

logo = ENV.get("MARCA_LOGO") or ""
copiar_cfg(logo, "marca-logo.png" if logo.lower().endswith(".png") else "marca-logo.svg")
copiar_cfg(ENV.get("PROGRAMA_IMAGEM"), "programa.png")
copiar_cfg(ENV.get("PREMIO_CAMISETA"), "premio-camiseta.jpg")
# "Internal videos" of the Learn page: the company's learning links and their banner (optional).
copiar_cfg(ENV.get("APRENDA_INTERNO_JSON"), "aprenda-interno.json")
copiar_cfg(ENV.get("APRENDA_INTERNO_IMAGEM"), "aprenda-interno.png")
if ENV.get("CASOS_JSON"):
    # "Seus casos" (only with CHAT_DADOS=1): the company's workshop catalog comes from CASOS_JSON, outside the repository.
    casos = json.loads(ia.trocar_catalogo(open(arquivo_do_kit(ENV["CASOS_JSON"]), encoding="utf-8").read(), CATALOG))
    assert casos.get("casos") and casos.get("workshops"), "casos.json sem casos ou workshops"
    open(f"{STAGE}/config/casos.json", "w", encoding="utf-8").write(json.dumps(casos, ensure_ascii=False, indent=1))
print(f"Config: {len(AREAS['areas'])} áreas, marca e prêmio")

# Models that the app binds to: a transcription through the Unity Gateway binds no endpoint (the app sends the person's token).
MODELOS_APP = dict(MODELOS)
app = existe(f"/api/2.0/apps/{APP_NAME}")
# Binding the warehouse to the app needs CAN_MANAGE on it (the platform grants CAN_USE to the app's service principal).
try:
    api("GET", f"/api/2.0/permissions/sql/warehouses/{WAREHOUSE_ID}")
    WAREHOUSE_RECURSO = True
except Exception:
    WAREHOUSE_RECURSO = False
    print(f"Aviso: sem CAN_MANAGE no warehouse {WAREHOUSE_ID}: o app recebe o warehouse só como variável; o CAN_USE do app fica nas pendências.")
c = {"space": SPACE_ID, "host": HOST, "warehouse_id": WAREHOUSE_ID, "uc_schema": FQ, "uc_schema_sistema": FQS, "pg": PG_SCHEMA,
     "emb": EMBAIXADORES, "grupo": GRUPO, "app_url": (app or {}).get("url", ""), "modelos": MODELOS_APP,
     "stt_tipo": STT_TIPO if MODELOS_APP["stt"] else "", "stt_gateway": STT_GATEWAY, "chat_dados": CHAT,
     "jornada": JORNADA, "dados_abas": ENV.get("DADOS_ABAS") or "", "marca_cor": ENV.get("MARCA_COR") or "",
     "genie_geral_space_id": SPACE_ID, "modelo_sugestoes": ENV.get("MODELO_SUGESTOES") or "",
     "limite_perguntas_dia": ENV.get("LIMITE_PERGUNTAS_DIA", ""),
     "fase1_fim": ENV.get("FASE1_FIM", ""), "fase2_inicio": ENV.get("FASE2_INICIO", ""), "fase2_fim": ENV.get("FASE2_FIM", ""),
     "stt_concorrencia": ENV.get("STT_CONCORRENCIA", ""), "genie_one_workspace_id": GENIE_ONE_WORKSPACE_ID,
     "genie_uso_workspaces": GENIE_USO_WORKSPACES, "genie_uso_demo": "", "simulacao_pontua": "", "pg_copiar_de": "",
     "setup_modo": ENV.get("SETUP_MODO", ""), "postgres_branch": BRANCH, "postgres_database": DATABASE,
     "warehouse_recurso": WAREHOUSE_RECURSO}
ESCOPOS = ia.escopos_app(CHAT, JORNADA, bool(STT_GATEWAY))
corpo = {"name": APP_NAME, "description": "Desafio Genie ArcelorMittal Planos: jornada Seus dados e Genie Pitch",
         "resources": ia.preparar_app(STAGE, c), "user_api_scopes": ESCOPOS}
if app:
    api("PATCH", f"/api/2.0/apps/{APP_NAME}", corpo)
else:
    api("POST", "/api/2.0/apps", corpo)
estado_app = lambda: api("GET", f"/api/2.0/apps/{APP_NAME}")
app = esperar(estado_app, ok=lambda r: r.get("compute_status", {}).get("state") in ("ACTIVE", "STOPPED"),
              falha=lambda r: r.get("compute_status", {}).get("state") == "ERROR", rotulo="Computação do app")
if app["compute_status"]["state"] == "STOPPED":
    api("POST", f"/api/2.0/apps/{APP_NAME}/start")
    app = esperar(estado_app, ok=lambda r: r.get("compute_status", {}).get("state") == "ACTIVE", rotulo="Início do app")
SP = app.get("service_principal_client_id", "")
if not WAREHOUSE_RECURSO:
    PENDENTE.append(f"Admin do warehouse {WAREHOUSE_ID} (quem tem CAN_MANAGE nele): dar CAN_USE ao app (service principal {SP}). "
                    f"Pela CLI: databricks warehouses update-permissions {WAREHOUSE_ID} --json "
                    + "'" + json.dumps({"access_control_list": [{"service_principal_name": SP, "permission_level": "CAN_USE"}]}) + "'"
                    + f". Ou na tela: SQL Warehouses → o warehouse → Permissions → adicionar o service principal do app {APP_NAME} com Can use. "
                    "Até lá, as consultas que o app faz com a identidade dele (mapa de dados, planilhas, contagens de uso) falham.")
APP_URL = app.get("url", "")
if not c["app_url"] and APP_URL:
    # First install: the URL exists only after the app is created, so app.yaml is written again with it.
    c["app_url"] = APP_URL
    ia.preparar_app(STAGE, c)
# Files just written through /Workspace take a moment to show up in the workspace API, which the deployment reads.
visivel = lambda: all(existe("/api/2.0/workspace/get-status", query={"path": f"{STAGE[len('/Workspace'):]}/{f}"})
                      for f in ("app.yaml", "package.json", "client/dist/index.html", "config/areas.json"))
esperar(visivel, ok=bool, minutos=3, rotulo="Arquivos do app ainda não visíveis no workspace")
for tentativa in (1, 2):
    dep = api("POST", f"/api/2.0/apps/{APP_NAME}/deployments", {"source_code_path": STAGE, "mode": "SNAPSHOT"})
    dep = esperar(lambda: api("GET", f"/api/2.0/apps/{APP_NAME}/deployments/{dep['deployment_id']}"),
                  ok=lambda r: r.get("status", {}).get("state") in ("SUCCEEDED", "FAILED", "CANCELLED"), rotulo="Deploy do app")
    if dep["status"]["state"] == "SUCCEEDED":
        break
    # The platform sometimes starts the build before the files are readable: one retry is enough.
    if tentativa == 2 or "No command to run" not in dep["status"].get("message", ""):
        raise RuntimeError(f"Deploy do app falhou: {dep['status'].get('message', '')[:1500]}")
    time.sleep(30)
APP_URL = app.get("url", "") or APP_URL
print(f"App: {APP_URL}")

# COMMAND ----------

print("== 7. Permissões")
q = lambda nome: f"`{nome}`"
GRANTS_SP = [f"GRANT USE CATALOG ON CATALOG {CATALOG} TO {q(SP)}", f"GRANT USE SCHEMA ON SCHEMA {FQ} TO {q(SP)}"]
falhas = sql_cada(GRANTS_SP, "App no schema do programa")
if falhas:
    PENDENTE.append("Dono do catálogo (o app lê o schema do programa):\n  " + ";\n  ".join(falhas) + ";")
# Least privilege: the app reads only two minimal views of the system tables (these workspaces only), in a schema apart from
# the participants' one. The app gets no grant on any system table. The views run with their owner's privileges, so whoever
# creates them needs SELECT on the system tables (a metastore admin); a direct grant left by an older install is revoked.
CRIAR_VIEWS, GRANTS_VIEWS = ia.sql_views_sistema(FQ, FQS, SP, WS_VIEWS)
if sql(CRIAR_VIEWS, "Views mínimas do sistema", tolerante=True) and sql(GRANTS_VIEWS, "App nas views do sistema", tolerante=True):
    print(f"App: lê só as 2 views mínimas de {FQS} (sem acesso a tabelas de sistema)")
    if not sql(ia.sql_revogar_sistema(SP), "Sem acesso direto a tabelas de sistema", tolerante=True):
        PENDENTE.append("Admin da conta ou do metastore (revogar acesso direto antigo do app às tabelas de sistema):\n  " + ";\n  ".join(ia.sql_revogar_sistema(SP)) + ";")
else:
    PENDENTE.append("Admin do metastore (quem tem SELECT em system.access.audit e system.billing.usage). "
                    "As abas Uso do Genie e Perfis ficam sem dados até as views existirem; o app não recebe acesso direto a tabelas de sistema:\n  "
                    + ";\n  ".join(CRIAR_VIEWS + GRANTS_VIEWS) + ";")

def acl(objeto, principal, nivel, rotulo):
    try:
        api("PATCH", f"/api/2.0/permissions/{objeto}", {"access_control_list": [{**principal, "permission_level": nivel}]})
    except Exception as e:
        PENDENTE.append(f"Admin do workspace: dar {nivel} em {objeto} para {rotulo} (confira se o grupo ou usuário existe no workspace). Motivo: {str(e)[:150]}")

if GRUPO:
    GRUPO_UC = [f"GRANT USE CATALOG ON CATALOG {CATALOG} TO {q(UC_GRUPO)}", f"GRANT USE SCHEMA, SELECT ON SCHEMA {FQ} TO {q(UC_GRUPO)}"]
    falhas = sql_cada(GRUPO_UC, f"Grupo {UC_GRUPO} no schema do programa")
    if falhas:
        PENDENTE.append(f"Dono do catálogo (o grupo {UC_GRUPO} não lê o schema do programa):\n  " + ";\n  ".join(falhas) + ";")
    acl(f"apps/{APP_NAME}", {"group_name": GRUPO}, "CAN_USE", GRUPO)
    acl(f"genie/{SPACE_ID}", {"group_name": GRUPO}, "CAN_RUN", GRUPO)
    acl(f"warehouses/{WAREHOUSE_ID}", {"group_name": GRUPO}, "CAN_USE", GRUPO)
    print(f"Grupo {GRUPO}: app (CAN USE), ArcelorMittal em números (CAN RUN), warehouse (CAN USE); {UC_GRUPO}: SELECT no schema do programa")
# The fixed ambassadors manage the app and use the Genie and the warehouse it uses (CAN MANAGE on the app).
for e in [x.strip() for x in EMBAIXADORES.split(",") if x.strip()]:
    acl(f"apps/{APP_NAME}", {"user_name": e}, "CAN_MANAGE", f"embaixador {e}")
    acl(f"genie/{SPACE_ID}", {"user_name": e}, "CAN_RUN", f"embaixador {e}")
    acl(f"warehouses/{WAREHOUSE_ID}", {"user_name": e}, "CAN_USE", f"embaixador {e}")
    print(f"Embaixador {e}: app (CAN MANAGE), ArcelorMittal em números e warehouse")

# COMMAND ----------

print("== 8. Alerta de prazos")
ALERTA = estado_get("alert_id")
if DESTINO_ALERTA and not ALERTA:
    datas = [ENV.get("FASE1_FIM") or "2026-12-24", ENV.get("FASE2_INICIO") or "2027-01-05", ENV.get("FASE2_FIM") or "2027-01-27"]
    try:
        ALERTA = api("POST", "/api/2.0/alerts", ia.montar_alerta_jornada(WAREHOUSE_ID, APP_URL, DESTINO_ALERTA, *datas)).get("id", "")
        if ALERTA:
            estado_set("alert_id", ALERTA)
    except Exception as e:
        PENDENTE.append(f"Quem instala: o alerta de prazos não foi criado (confira DESTINO_ALERTA={DESTINO_ALERTA} e o usuário). Motivo: {str(e)[:200]}. Rode de novo: ele cria só o que falta.")
print(f"Alerta: {ALERTA or 'não configurado'}")

# COMMAND ----------

resumo = f"Pronto. App: {APP_URL}"
if PENDENTE:
    resumo += f"\n\nPendências ({len(PENDENTE)}): peça a quem tem o acesso e rode esta instalação de novo (ela é idempotente)."
    resumo += "\n- " + "\n- ".join(PENDENTE)
print(resumo)
dbutils.notebook.exit(json.dumps({"app_url": APP_URL, "space_id": SPACE_ID, "pendente": PENDENTE}, ensure_ascii=False))
