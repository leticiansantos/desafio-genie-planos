"""Pieces of the Desafio Genie ArcelorMittal Planos installation used by the Instalar notebook (inside the Databricks
workspace, nothing on the installer's machine). Pure functions: no CLI, no network, no tokens.

Same rules as install.sh (the local path), written once here for the notebook. Where the notebook differs from install.sh
it is on purpose and listed in docs/01-instalacao.md (Instalar pelo workspace).
"""
import json
import os
import re
from datetime import date, timedelta

MODELOS = {"default": "MODEL_DEFAULT", "fast": "MODEL_FAST", "stt": "MODEL_STT", "tts": "MODEL_TTS"}
ENV_MODELO = {"default": "DATABRICKS_SERVING_ENDPOINT_NAME", "fast": "DATABRICKS_SERVING_ENDPOINT_FAST",
              "stt": "DATABRICKS_SERVING_ENDPOINT_STT", "tts": "DATABRICKS_SERVING_ENDPOINT_TTS"}
# Client-only dependency: the platform's npm proxy does not have every client package, and the client is compiled in client/dist.
PACOTE_SO_CLIENTE = "@fontsource-variable/dm-sans"
# Catalog of the Planos files (planos/areas.json, planos/planos-geral/planos-geral.sql, planos/agente-planos-em-numeros.json). Another catalog replaces it.
CATALOGO_KIT = "arcelor_planos_desafio_genie"
ACOES_GENIE_AUDIT = ("'genieStartConversationMessage', 'genieCreateConversationMessage', 'createConversationMessage', "
                     "'regenerateConversationMessage', 'createGenieChatResponse'")


def grupo_uc(grupo):
    """Unity Catalog does not accept the workspace-local "users" group: its UC equivalent is "account users"."""
    return "account users" if grupo == "users" else grupo


def dividir_sql(texto):
    """Statements of a .sql file, separated by ';' at the end of a line (same rule as scripts/run_sql.py)."""
    return [s.strip().rstrip(";") for s in texto.split(";\n") if s.strip() and not all(l.strip().startswith("--") for l in s.strip().splitlines())]


def ler_env(caminho):
    """Reads an install/<nome>.env file (KEY=value lines, # comments) into a dict."""
    d = {}
    if not os.path.exists(caminho):
        return d
    for linha in open(caminho, encoding="utf-8"):
        linha = linha.strip()
        if linha and not linha.startswith("#") and "=" in linha:
            k, v = linha.split("=", 1)
            d[k.strip()] = v.split(" #")[0].strip().strip('"')
    return d


def trocar_catalogo(texto, catalogo):
    """The Planos files name the catalog arcelor_planos_desafio_genie; another catalog (a test workspace) replaces it everywhere."""
    return texto if catalogo == CATALOGO_KIT else re.sub(rf"\b{CATALOGO_KIT}\.", f"{catalogo}.", texto)


def montar_agente(definicao, fq):
    """(serialized_space, title, description) of the "ArcelorMittal em números" Genie space over fq (catalog.planos_geral)."""
    espaco = json.loads(json.dumps(definicao["serialized_space"], ensure_ascii=False).replace("{FQ}", fq))
    espaco.get("data_sources", {}).get("tables", []).sort(key=lambda t: t.get("identifier", ""))
    return json.dumps(espaco, ensure_ascii=False), definicao["title"], definicao["description"]


def id_workspace(valor, host=""):
    """Numeric id of the workspace (the "o=" of the URL). Empty: read from an Azure host adb-<id>.<n>.azuredatabricks.net."""
    v = re.sub(r"\s", "", str(valor or ""))
    if not v:
        m = re.match(r"^https?://adb-([0-9]+)\.[0-9]+\.azuredatabricks\.net(/.*)?$", str(host or "").rstrip("/"))
        v = m.group(1) if m else ""
    return v


def validar_config(env, workspace_id="", uso_workspaces=""):
    """Values that go to the app or to the warehouse: wrong ones stop the install before the slow steps. Returns the messages."""
    erros = []
    for v in ("FASE1_FIM", "FASE2_INICIO", "FASE2_FIM"):
        x = (env.get(v) or "").strip()
        if x and not _data_valida(x):
            erros.append(f"{v} deve ser uma data AAAA-MM-DD (recebido: {x}).")
    lim = (env.get("LIMITE_PERGUNTAS_DIA") or "").strip()
    if lim and not (re.fullmatch(r"[0-9]{1,4}", lim) and int(lim) <= 1000):
        erros.append(f"LIMITE_PERGUNTAS_DIA deve ser um inteiro de 0 a 1000 (recebido: {lim}).")
    conc = (env.get("STT_CONCORRENCIA") or "").strip()
    if conc and not re.fullmatch(r"[1-8]", conc):
        erros.append(f"STT_CONCORRENCIA deve ser um inteiro de 1 a 8 (recebido: {conc}); vazio usa 2.")
    tipo = (env.get("MODEL_STT_TIPO") or "").strip()
    stt = (env.get("MODEL_STT") or "").strip()
    if tipo not in ("", "whisper", "gateway"):
        erros.append(f"MODEL_STT_TIPO deve ser gateway, whisper ou vazio (recebido: {tipo}).")
    if tipo == "gateway" and not re.fullmatch(r"system\.ai\.[A-Za-z0-9._-]+", stt):
        erros.append(f"Com MODEL_STT_TIPO=gateway, MODEL_STT deve ser um modelo do Unity Gateway (system.ai.<modelo>); recebido: '{stt}'.")
    if not re.fullmatch(r"[0-9]+", str(workspace_id or "").strip()):
        erros.append(f"GENIE_ONE_WORKSPACE_ID precisa ser o id numérico do workspace; recebido: '{workspace_id}'.")
    uso = re.sub(r"\s", "", str(uso_workspaces or ""))
    if uso and not re.fullmatch(r"[0-9]+(,[0-9]+)*", uso):
        erros.append(f"GENIE_USO_WORKSPACES deve ter só ids numéricos separados por vírgula; recebido: '{uso}'.")
    return erros


def _data_valida(x):
    if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", x):
        return False
    try:
        date.fromisoformat(x)
        return True
    except ValueError:
        return False


def escopos_app(chat_dados, jornada, stt_gateway):
    """User authorization scopes of the app (same as install.sh): Genie always; with CHAT_DADOS=1 the Unity Gateway, the
    SQL (data map) and, in the "Seus dados" journey, the files (SharePoint and spreadsheets). Gateway transcription alone needs ai-gateway."""
    escopos = ["genie"]
    if chat_dados:
        escopos += ["ai-gateway", "sql"] + (["files"] if jornada == "dados" else [])
    elif stt_gateway:
        escopos.append("ai-gateway")
    return escopos


def sql_acessos(grupo, areas):
    """UC grants of the participants (same rules as scripts/gerar_acessos_planos.py).

    Returns (agora, pendente): `agora` runs with the installer's login; `pendente` needs the data team, because each
    area's data goes to that area's Entra ID group, which only the company knows.
    """
    cita = lambda fq: ".".join(f"`{p}`" for p in fq.split("."))
    cat = areas["catalogo_geral"].split(".")[0]
    agora = [f"GRANT USE CATALOG ON CATALOG {cita(cat)} TO `{grupo}`",
             f"GRANT USE SCHEMA, SELECT ON SCHEMA {cita(areas['catalogo_geral'])} TO `{grupo}`"]
    planilhas = sorted({x["schema_planilhas"] for x in areas["areas"] if x.get("schema_planilhas")}
                       | ({areas["schema_planilhas_padrao"]} if areas.get("schema_planilhas_padrao") else set()))
    for s in planilhas:
        # Private spreadsheets: create table and volume, no SELECT nor READ VOLUME on the schema (each person owns only theirs).
        agora.append(f"CREATE SCHEMA IF NOT EXISTS {cita(s)} COMMENT 'Desafio Genie: planilhas privadas dos participantes (cada pessoa vê só as suas).'")
        agora.append(f"GRANT USE SCHEMA, CREATE TABLE, CREATE VOLUME ON SCHEMA {cita(s)} TO `{grupo}`")
    pendente = [f"GRANT USE SCHEMA, SELECT ON SCHEMA {cita(s)} TO `<grupo da área {x['nome']}>`"
                for x in areas["areas"] for s in (x.get("schemas_dados") or [])]
    return agora, pendente


def _ws_lista(workspace_ids):
    ids = workspace_ids.split(",") if isinstance(workspace_ids, str) else list(workspace_ids)
    ids = [str(int(str(x).strip())) for x in ids if str(x).strip()]
    if not ids:
        raise ValueError("sql_views_sistema: informe ao menos um id de workspace")
    return ", ".join(ids)


def sql_views_sistema(fq, fqs, sp, workspace_ids):
    """Minimal views of the system tables, in a schema of their own that participants cannot read (least privilege).

    Only these workspaces, only the rows and columns the app reads (the same SQL as install.sh): Genie question events
    (audit), query metrics without the SQL text (and the person only on Genie queries), Genie usage and warehouse usage
    (billing) and the USD list prices. The app gets SELECT on these views and no grant on any system table. Whoever creates
    them needs SELECT on the system tables (a metastore admin): the views run with their owner's privileges.
    Returns (create, grants): the CREATE statements and the grants to the app's service principal.
    """
    ws = _ws_lista(workspace_ids)
    criar = [
        f"CREATE SCHEMA IF NOT EXISTS {fqs} COMMENT 'Desafio Genie: views mínimas das tabelas de sistema, lidas só pelo app (nunca pelos participantes)'",
        f"CREATE OR REPLACE VIEW {fqs}.sys_genie_audit COMMENT 'Desafio Genie: só as perguntas ao Genie nestes workspaces (quem, quando, sala, status)' AS "
        "SELECT event_date, event_time, workspace_id, action_name, named_struct('status_code', response.status_code) AS response, "
        "named_struct('email', user_identity.email) AS user_identity, try_element_at(request_params, 'space_id') AS genie_space_id "
        f"FROM system.access.audit WHERE workspace_id IN ({ws}) AND action_name IN ({ACOES_GENIE_AUDIT})",
        f"CREATE OR REPLACE VIEW {fqs}.sys_query_metricas COMMENT 'Desafio Genie: tempo das consultas nos warehouses destes workspaces, sem o texto do SQL (a pessoa só nas consultas do Genie)' AS "
        "SELECT statement_id, start_time, workspace_id, named_struct('warehouse_id', compute.warehouse_id) AS compute, "
        "CASE WHEN (query_source.genie_space_id IS NOT NULL OR client_application IN ('DatabricksGenie', 'Databricks SQL Genie Space')) THEN executed_by END AS executed_by, "
        "total_duration_ms, named_struct('genie_space_id', query_source.genie_space_id) AS query_source, client_application "
        f"FROM system.query.history WHERE workspace_id IN ({ws}) AND compute.warehouse_id IS NOT NULL",
        f"CREATE OR REPLACE VIEW {fqs}.sys_billing_uso COMMENT 'Desafio Genie: uso do Genie One e dos Genie Agents (por pessoa) e dos warehouses destes workspaces' AS "
        "SELECT usage_date, usage_start_time, workspace_id, billing_origin_product, sku_name, usage_quantity, "
        "named_struct('run_as', CASE WHEN billing_origin_product = 'GENIE' THEN identity_metadata.run_as END) AS identity_metadata, "
        "named_struct('warehouse_id', usage_metadata.warehouse_id, 'genie', named_struct('surface', usage_metadata.genie.surface, 'channel', usage_metadata.genie.channel)) AS usage_metadata "
        f"FROM system.billing.usage WHERE workspace_id IN ({ws}) "
        "AND ((billing_origin_product = 'GENIE' AND usage_metadata.genie.surface IN ('GENIE_ONE', 'GENIE_AGENTS')) OR usage_metadata.warehouse_id IS NOT NULL)",
        f"CREATE OR REPLACE VIEW {fqs}.sys_billing_precos COMMENT 'Desafio Genie: preços de tabela em dólar (públicos)' AS "
        "SELECT sku_name, currency_code, named_struct('default', pricing.default) AS pricing, price_start_time, price_end_time "
        "FROM system.billing.list_prices WHERE currency_code = 'USD'",
        f"DROP VIEW IF EXISTS {fq}.sys_genie_audit",
        f"DROP VIEW IF EXISTS {fq}.sys_query_metricas",
    ]
    grants = [f"GRANT USE SCHEMA ON SCHEMA {fqs} TO `{sp}`"] + [
        f"GRANT SELECT ON VIEW {fqs}.{v} TO `{sp}`" for v in ("sys_genie_audit", "sys_query_metricas", "sys_billing_uso", "sys_billing_precos")]
    return criar, grants


def sql_revogar_sistema(sp):
    """Direct grants on system tables left by older installs: revoked after the views exist (needs a metastore admin)."""
    return [f"REVOKE SELECT ON TABLE system.{t} FROM `{sp}`" for t in ("access.audit", "query.history", "billing.usage", "billing.list_prices")]


def montar_alerta_jornada(wh, app_url, destino, f1="2026-12-24", f2i="2027-01-05", f2f="2027-01-27"):
    """Body of the daily deadline alert of the "Seus dados" journey (same texts as lembretes/criar_alerta_jornada.py)."""
    d = date.fromisoformat
    br = lambda x: x.strftime("%d/%m")
    avisos = [
        (d(f1) - timedelta(days=3), f"Faltam 3 dias para a Fase 1 do Desafio Genie fechar ({br(d(f1))}): faça os 4 passos e inscreva-se no Genie Pitch."),
        (d(f1), "Hoje é o último dia da Fase 1 do Desafio Genie: termine os 4 passos e garanta a sua inscrição no Genie Pitch."),
        (d(f2i), f"O Genie Pitch abriu hoje e vai até {br(d(f2f))}: grave o seu pitch com os seus dados. A maior nota é a que conta."),
        (d(f2f) - timedelta(days=5), f"Faltam 5 dias para o Genie Pitch fechar ({br(d(f2f))}): grave ou melhore o seu pitch."),
        (d(f2f), "Hoje é o último dia do Genie Pitch: grave o seu pitch até a meia-noite. O resultado sai hoje no app e os prêmios chegam em até 15 dias."),
    ]
    esc = lambda s: s.replace("'", "''")
    valores = ", ".join(f"(DATE'{dia.isoformat()}', '{esc(txt)}')" for dia, txt in avisos)
    q = (f"SELECT COUNT(*) AS avisos_hoje, MAX(aviso) AS aviso FROM (VALUES {valores}) AS t(dia, aviso) "
         f"WHERE dia = to_date(from_utc_timestamp(current_timestamp(), 'America/Sao_Paulo'))")
    sub = {"destination_id": destino[5:]} if destino.startswith("dest:") else {"user_email": destino}
    evaluation = {"source": {"name": "avisos_hoje", "aggregation": "MAX"}, "comparison_operator": "GREATER_THAN",
                  "threshold": {"value": {"double_value": 0}}, "empty_result_state": "OK",
                  "notification": {"subscriptions": [sub], "notify_on_ok": False}}
    schedule = {"quartz_cron_schedule": "0 0 9 * * ?", "timezone_id": "America/Sao_Paulo", "pause_status": "UNPAUSED"}
    return {"display_name": "Desafio Genie · prazos da jornada", "query_text": q, "warehouse_id": wh, "evaluation": evaluation,
            "schedule": schedule, "custom_summary": "Desafio Genie: aviso de prazo",
            "custom_description": "{{QUERY_RESULT_TABLE}}\n\n" + f"Entre no app Desafio Genie: {app_url}"}


def modelos_app(c):
    """Serving endpoints bound to the app (name -> endpoint). The gateway transcription is not an endpoint: it is excluded."""
    m = {k: str((c.get("modelos") or {}).get(k) or "").strip() for k in MODELOS}
    return {k: v for k, v in m.items() if v and not (k == "stt" and c.get("stt_gateway"))}


def recursos_app(c):
    """Resources of the app (Apps API format), as databricks.yml declares them: Lakebase, warehouse and the serving endpoints."""
    g = lambda k: str(c.get(k) or "").strip()
    recursos = [{"name": "postgres", "postgres": {"branch": g("postgres_branch"), "database": g("postgres_database"), "permission": "CAN_CONNECT_AND_CREATE"}},
                {"name": "sql-warehouse", "sql_warehouse": {"id": g("warehouse_id"), "permission": "CAN_USE"}}]
    for k, nome in modelos_app(c).items():
        recursos.append({"name": f"model-{k}", "serving_endpoint": {"name": nome, "permission": "CAN_QUERY"}})
    return recursos


def env_app(c):
    """app.yaml of the app (same variables and order of meaning as install.sh). Every value is quoted, so a '#' colour stays a value."""
    g = lambda k: str(c.get(k) or "").strip()
    v = lambda nome, valor: f'  - name: {nome}\n    value: "{valor}"\n'
    chat = bool(c.get("chat_dados"))
    gateway = g("stt_gateway")
    m = modelos_app(c)
    extra = ""
    for k in MODELOS:
        if k in m:
            extra += f"  - name: {ENV_MODELO[k]}\n    valueFrom: model-{k}\n"
            if k == "stt" and g("stt_tipo"):
                extra += v("DATABRICKS_SERVING_ENDPOINT_STT_TIPO", g("stt_tipo"))
    if gateway:
        extra += v("DATABRICKS_SERVING_ENDPOINT_STT_TIPO", "gateway") + v("STT_GATEWAY_MODELO", gateway)
    if g("stt_concorrencia"):
        extra += v("STT_CONCORRENCIA", g("stt_concorrencia"))
    if chat:
        extra += v("CHAT_DADOS", "1")
        for nome, chave in (("JORNADA", "jornada"), ("MARCA_COR", "marca_cor"), ("GENIE_GERAL_SPACE_ID", "genie_geral_space_id"),
                            ("MODELO_SUGESTOES", "modelo_sugestoes"), ("CUSTO_VISIVEL", "custo_visivel"), ("MOEDA_PADRAO", "moeda_padrao"),
                            ("LIMITE_PERGUNTAS_DIA", "limite_perguntas_dia"), ("FASE1_FIM", "fase1_fim"), ("FASE2_INICIO", "fase2_inicio"),
                            ("FASE2_FIM", "fase2_fim")):
            if g(chave):
                extra += v(nome, g(chave))
        if g("dados_abas"):
            extra += v("DADOS_ABAS", g("dados_abas"))
    if chat or gateway:
        extra += v("GENIE_ONE_WORKSPACE_ID", g("genie_one_workspace_id"))
    return ("command: ['npm', 'run', 'start']\nenv:\n"
            + f"  - name: DATABRICKS_GENIE_SPACE_ID\n    value: \"{g('space')}\"\n"
            + "  - name: LAKEBASE_ENDPOINT\n    valueFrom: postgres\n"
            + f"  - name: PG_SCHEMA\n    value: \"{g('pg')}\"\n"
            + v("PG_COPIAR_DE", g("pg_copiar_de")) + v("SETUP_MODO", g("setup_modo"))
            + v("PARTICIPANTES_GROUP", g("grupo")) + v("EMBAIXADORES", g("emb"))
            + f"  - name: GENIE_ONE_URL\n    value: \"{g('host')}/one\"\n"
            + v("APP_URL", g("app_url")) + v("SIMULACAO_PONTUA", g("simulacao_pontua"))
            + "  - name: DATABRICKS_WAREHOUSE_ID\n    valueFrom: sql-warehouse\n"
            + f"  - name: UC_SCHEMA\n    value: \"{g('uc_schema')}\"\n  - name: UC_SCHEMA_SISTEMA\n    value: \"{g('uc_schema_sistema')}\"\n"
            + v("GENIE_USO_WORKSPACES", g("genie_uso_workspaces")) + v("GENIE_USO_DEMO", g("genie_uso_demo"))
            + extra)


def preparar_app(stage, c):
    """Prepares the staged app source in `stage` and returns the app resources (Apps API format).

    Writes package.json (server-only build: the client goes compiled in client/dist), prunes the client-only dependency from
    package-lock.json too (so `npm ci` on the platform stays in sync), and writes app.yaml. Idempotent: it can run again
    once the app URL is known.
    """
    pk_path = f"{stage}/package.json"
    pk = json.load(open(pk_path, encoding="utf-8"))
    pk.get("dependencies", {}).pop(PACOTE_SO_CLIENTE, None)
    pk["scripts"]["build"] = "npm run build:server"
    open(pk_path, "w", encoding="utf-8").write(json.dumps(pk, ensure_ascii=False, indent=2) + "\n")
    lock_path = f"{stage}/package-lock.json"
    if os.path.exists(lock_path):
        lk = json.load(open(lock_path, encoding="utf-8"))
        pacotes = lk.get("packages", {})
        pacotes.get("", {}).get("dependencies", {}).pop(PACOTE_SO_CLIENTE, None)
        pacotes.pop(f"node_modules/{PACOTE_SO_CLIENTE}", None)
        open(lock_path, "w", encoding="utf-8").write(json.dumps(lk, ensure_ascii=False, indent=2) + "\n")
    open(f"{stage}/app.yaml", "w", encoding="utf-8").write(env_app(c))
    return recursos_app(c)
