#!/usr/bin/env bash
# Instala ou atualiza o app Desafio Genie num workspace. Uso: ./install.sh install/<empresa>.env [--yes]
# Idempotente: pode rodar de novo para atualizar dados, Genie, app e permissões.
# SO_APP=1 ./install.sh ... republica só o app (pula dados e Genie; usa o space_id já instalado).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
ENV_FILE="${1:?Informe o arquivo install/<empresa>.env}"
YES="${2:-}"
# shellcheck disable=SC1090
source "$ENV_FILE"
: "${PROFILE:?PROFILE vazio}" "${CATALOG:?CATALOG vazio}" "${SCHEMA:?SCHEMA vazio}" "${WAREHOUSE_ID:?WAREHOUSE_ID vazio}"
: "${APP_NAME:?APP_NAME vazio}" "${LAKEBASE_PROJECT:?LAKEBASE_PROJECT vazio}" "${EMPRESA_JSON:?EMPRESA_JSON vazio}"
PG_SCHEMA="${PG_SCHEMA:-missoes}"
FQ="$CATALOG.$SCHEMA"
# The filtered system views live apart: participants get SELECT on the program schema, never on these views.
FQS="${FQ}_sistema"
STATE_DIR="$ROOT/install/.estado"; mkdir -p "$STATE_DIR"
STATE="$STATE_DIR/$(basename "$ENV_FILE" .env).json"
db() { databricks "$@" --profile "$PROFILE"; }
# What the installer could not do (no privilege, user missing...): collected and listed at the end with the exact commands.
PENDENTE=()
pend() { PENDENTE+=("$1"); }
py() { python3 -I "$@"; }
state_get() { [ -f "$STATE" ] && py -c 'import json,sys; print(json.load(open(sys.argv[1])).get(sys.argv[2],""))' "$STATE" "$1" || true; }
state_set() { py -c 'import json,sys,os; p=sys.argv[1]; d=json.load(open(p)) if os.path.exists(p) else {}; d[sys.argv[2]]=sys.argv[3]; json.dump(d,open(p,"w"),indent=1)' "$STATE" "$1" "$2"; }

HOST="$(db auth describe -o json | py -c 'import json,sys; print(json.load(sys.stdin)["details"]["host"].rstrip("/"))')"
echo "Workspace: $HOST"
echo "Empresa: $(py -c 'import json,sys; print(json.load(open(sys.argv[1]))["empresa"])' "$ROOT/$EMPRESA_JSON")"
echo "Destino: $FQ · app $APP_NAME · Lakebase $LAKEBASE_PROJECT · grupo ${PARTICIPANTES_GROUP:-(nenhum)}"
# Workspace ids of the system views: GENIE_ONE_WORKSPACE_ID (numeric; on Azure it can come from the host adb-<id>.<n>.azuredatabricks.net)
# and, when set, GENIE_USO_WORKSPACES (numbers separated by commas). The views only expose rows of these workspaces.
GENIE_ONE_WORKSPACE_ID="$(printf '%s' "${GENIE_ONE_WORKSPACE_ID:-}" | tr -d ' ')"
[ -n "$GENIE_ONE_WORKSPACE_ID" ] || GENIE_ONE_WORKSPACE_ID="$(printf '%s' "$HOST" | sed -nE 's#^https?://adb-([0-9]+)\.[0-9]+\.azuredatabricks\.net(/.*)?$#\1#p')"
[[ "$GENIE_ONE_WORKSPACE_ID" =~ ^[0-9]+$ ]] || { echo "GENIE_ONE_WORKSPACE_ID precisa ser o id numérico do workspace (o \"o=\" da URL); recebido: '${GENIE_ONE_WORKSPACE_ID}'. Preencha no arquivo da instalação." >&2; exit 1; }
GENIE_USO_WORKSPACES="$(printf '%s' "${GENIE_USO_WORKSPACES:-}" | tr -d ' ')"
{ [ -z "$GENIE_USO_WORKSPACES" ] || [[ "$GENIE_USO_WORKSPACES" =~ ^[0-9]+(,[0-9]+)*$ ]]; } || { echo "GENIE_USO_WORKSPACES deve ter só ids numéricos separados por vírgula; recebido: '$GENIE_USO_WORKSPACES'." >&2; exit 1; }
WS_VIEWS="${GENIE_USO_WORKSPACES:-$GENIE_ONE_WORKSPACE_ID}"
# Values that go to the app: wrong ones stop here, before the (slow) build and the deploy.
# Journey dates (AAAA-MM-DD, real calendar days); daily question limit: integer 0 to 1000 (0 = no limit); STT concurrency: 1 to 8 (empty = 2).
for v in FASE1_FIM FASE2_INICIO FASE2_FIM; do
  [ -z "${!v:-}" ] || { [[ "${!v}" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] && py -c 'import sys,datetime; datetime.date.fromisoformat(sys.argv[1])' "${!v}" 2>/dev/null; } || { echo "$v deve ser uma data AAAA-MM-DD (recebido: ${!v})." >&2; exit 1; }
done
if [ -n "${LIMITE_PERGUNTAS_DIA:-}" ] && ! { [[ "$LIMITE_PERGUNTAS_DIA" =~ ^[0-9]{1,4}$ ]] && [ "$((10#$LIMITE_PERGUNTAS_DIA))" -le 1000 ]; }; then
  echo "LIMITE_PERGUNTAS_DIA deve ser um inteiro de 0 a 1000 (recebido: $LIMITE_PERGUNTAS_DIA)." >&2; exit 1
fi
if [ -n "${STT_CONCORRENCIA:-}" ] && ! { [[ "$STT_CONCORRENCIA" =~ ^[1-8]$ ]]; }; then
  echo "STT_CONCORRENCIA deve ser um inteiro de 1 a 8 (recebido: $STT_CONCORRENCIA); vazio usa 2." >&2; exit 1
fi
if [ "$YES" != "--yes" ]; then read -r -p "Continuar? [s/N] " r; [ "$r" = "s" ] || exit 1; fi
# Speech to text of the pitch: "gateway" (a system.ai model through the Unity Gateway, with each person's token: no serving endpoint) or "whisper"
# (served in the workspace, must exist before the bundle points to it); empty = a serving endpoint named in MODEL_STT.
case "${MODEL_STT_TIPO:-}" in ""|whisper) ;; gateway)
  [[ "${MODEL_STT:-}" =~ ^system\.ai\.[A-Za-z0-9._-]+$ ]] || { echo "Com MODEL_STT_TIPO=gateway, MODEL_STT deve ser um modelo do Unity Gateway (system.ai.<modelo>, por exemplo system.ai.gemini-3-5-flash); recebido: '${MODEL_STT:-}'." >&2; exit 1; } ;;
  *) echo "MODEL_STT_TIPO deve ser gateway, whisper ou vazio (recebido: $MODEL_STT_TIPO)." >&2; exit 1 ;;
esac
if [ "${MODEL_STT_TIPO:-}" = "whisper" ] && [ -n "${MODEL_STT:-}" ] && ! db serving-endpoints get "$MODEL_STT" >/dev/null 2>&1; then
  echo "O endpoint de transcrição $MODEL_STT não existe neste workspace. Crie-o uma vez com scripts/registrar_whisper.py (ver docs/04-componentes-databricks.md) ou deixe MODEL_STT vazio." >&2
  exit 1
fi
# Each model endpoint is checked by name (the endpoint list leaves out the models hosted by Databricks); a wrong name would only fail inside the deploy.
for v in MODEL_DEFAULT MODEL_FAST MODEL_TTS; do
  n="$(printf '%s' "${!v:-}" | tr -d ' ')"
  [ -z "$n" ] || db serving-endpoints get "$n" >/dev/null 2>&1 || { echo "$v=$n: o endpoint não existe neste workspace (ou o perfil não o enxerga). Corrija o nome no arquivo da instalação ou deixe vazio para desligar essa parte do app." >&2; exit 1; }
done

OUT="$(mktemp -d)"
py "$ROOT/dados/gerar_dados.py" "$ROOT/$EMPRESA_JSON" "$OUT" "$FQ" >/dev/null
if [ "${SO_APP:-}" = "1" ]; then
SPACE_ID="$(state_get space_id)"; : "${SPACE_ID:?SO_APP=1 precisa de uma instalação completa antes (space_id no estado)}"
echo "== 1 e 2. Dados e Genie: mantidos (space_id=$SPACE_ID)"
else
echo "== 1. Schema do programa"
printf "CREATE SCHEMA IF NOT EXISTS %s COMMENT 'Desafio Genie: tabelas do programa';\n" "$FQ" > "$OUT/schema.sql"
py "$ROOT/scripts/run_sql.py" "$PROFILE" "$WAREHOUSE_ID" "$OUT/schema.sql"
if [ "${JORNADA:-}" = "dados" ]; then
  # Company install: no synthetic plant. The schema only keeps the program tables (calendar, views); the program Genie is the
  # "ArcelorMittal em números" agent over the public company data (GENIE_GERAL_SPACE_ID).
  printf "CREATE TABLE IF NOT EXISTS %s.instalacao (item STRING, valor STRING) COMMENT 'Desafio Genie ArcelorMittal';\n" "$FQ" > "$OUT/instalacao.sql"
  py "$ROOT/scripts/run_sql.py" "$PROFILE" "$WAREHOUSE_ID" "$OUT/instalacao.sql" | tail -1
elif [ "${SETUP_MODO:-}" = "wizard" ]; then
  # Template install: the industry tables are created by the app (its service principal owns them) when the wizard ends.
  printf "CREATE TABLE IF NOT EXISTS %s.instalacao (item STRING, valor STRING) COMMENT 'Desafio Genie: instalação pelo template, configuração no app';\nINSERT INTO %s.instalacao SELECT 'situacao', 'aguardando a configuração no app' WHERE NOT EXISTS (SELECT 1 FROM %s.instalacao);\n" "$FQ" "$FQ" "$FQ" > "$OUT/instalacao.sql"
  py "$ROOT/scripts/run_sql.py" "$PROFILE" "$WAREHOUSE_ID" "$OUT/instalacao.sql" | tail -1
  export GENIE_MINIMO=1
else
  py "$ROOT/scripts/run_sql.py" "$PROFILE" "$WAREHOUSE_ID" "$OUT/tabelas.sql" | tail -1
fi

echo "== 2. Genie do programa"
if [ "${JORNADA:-}" = "dados" ]; then
  : "${GENIE_GERAL_SPACE_ID:?Crie o agente ArcelorMittal em números (scripts/criar_agente_planos.py) e preencha GENIE_GERAL_SPACE_ID}"
  SPACE_ID="$GENIE_GERAL_SPACE_ID"; state_set space_id "$SPACE_ID"; echo "space_id=$SPACE_ID (ArcelorMittal em números)"
else
EMP_CURTA="$(py -c 'import json,sys; print(json.load(open(sys.argv[1]))["empresa_curta"])' "$ROOT/$EMPRESA_JSON")"
SPACE_ID="$(state_get space_id)"
export OPERACAO_DESC="$(py -c 'import json,sys; print(json.load(open(sys.argv[1])).get("usina",{}).get("descricao","usina siderúrgica"))' "$ROOT/$EMPRESA_JSON")"
export OPERACAO_ROTULO="$(py -c 'import json,sys; print(json.load(open(sys.argv[1])).get("usina",{}).get("rotulo","usina fictícia"))' "$ROOT/$EMPRESA_JSON")"
export VOC_JSON="$OUT/vocabulario.json"
SPACE_ID="$(py "$ROOT/scripts/criar_genie.py" "$PROFILE" "$WAREHOUSE_ID" "$FQ" "$EMP_CURTA" ${SPACE_ID:+"$SPACE_ID"})"
state_set space_id "$SPACE_ID"; echo "space_id=$SPACE_ID"
fi
fi

echo "== 3. Lakebase"
if ! PROJ="$(db postgres get-project "projects/$LAKEBASE_PROJECT" -o json 2>/dev/null)"; then db postgres create-project "$LAKEBASE_PROJECT" >/dev/null
elif [ -n "$(printf '%s' "$PROJ" | py -c 'import json,sys; print(json.load(sys.stdin).get("delete_time",""))')" ]; then
  # An uninstalled project stays in the trash for 7 days under the same name.
  echo "O projeto Lakebase $LAKEBASE_PROJECT foi apagado e ainda está na lixeira. Recupere com" >&2
  echo "  databricks postgres undelete-project projects/$LAKEBASE_PROJECT --profile $PROFILE" >&2
  echo "ou use outro LAKEBASE_PROJECT no arquivo de instalação." >&2; exit 1
fi
# Never guess: without the production branch, or with more than one database, stop and ask the admin.
BRANCH="$(db postgres list-branches "projects/$LAKEBASE_PROJECT" -o json | py -c 'import json,sys; b=[x["name"] for x in json.load(sys.stdin) if x["name"].endswith("/production")]; print(b[0] if b else "")')"
[ -n "$BRANCH" ] || { echo "O projeto Lakebase $LAKEBASE_PROJECT não tem o branch production. Crie ou ajuste antes de instalar." >&2; exit 1; }
DATABASE="${LAKEBASE_DATABASE:-$(db postgres list-databases "$BRANCH" -o json | py -c 'import json,sys; d=json.load(sys.stdin); print(d[0]["name"] if len(d) == 1 else "")')}"
[ -n "$DATABASE" ] || { echo "O branch $BRANCH tem mais de um banco: informe LAKEBASE_DATABASE no arquivo de instalação." >&2; exit 1; }
echo "$BRANCH · $DATABASE"

echo "== 4. App"
# O client é compilado aqui e vai pronto: o proxy npm da plataforma não tem todos os pacotes só do client
# (mesmo padrão do Process Discovery). O .env local nunca sai da máquina.
APP_SRC="$ROOT/app/desafio-genie"
( cd "$APP_SRC" && npm ci --no-audit --no-fund >/dev/null && npm run typecheck >/dev/null && npm run build >/dev/null )
[ -f "$APP_SRC/client/dist/index.html" ] || { echo "client/dist/index.html não foi gerado" >&2; exit 1; }
STAGE="$(mktemp -d)/app"
rsync -a --exclude node_modules --exclude /dist --exclude /.databricks --exclude /.env "$APP_SRC/" "$STAGE/"
cp "$OUT/missoes.json" "$STAGE/config/missoes.json"
# "Seus dados" journey (JORNADA=dados): the company areas and, optionally, the brand logo travel with the install (files outside the repository).
copiar_cfg() { [ -n "$1" ] || return 0; case "$1" in /*) A="$1" ;; *) A="$ROOT/$1" ;; esac; [ -f "$A" ] || { echo "Arquivo não encontrado: $A" >&2; exit 1; }; cp "$A" "$STAGE/config/$2"; echo "Config: $2 de $(basename "$A")"; }
copiar_cfg "${AREAS_JSON:-}" areas.json
case "${MARCA_LOGO:-}" in *.png|*.PNG) copiar_cfg "$MARCA_LOGO" marca-logo.png ;; *) copiar_cfg "${MARCA_LOGO:-}" marca-logo.svg ;; esac
# Picture of the company program shown on the home page and About (optional).
copiar_cfg "${PROGRAMA_IMAGEM:-}" programa.png
copiar_cfg "${PREMIO_CAMISETA:-}" premio-camiseta.jpg
# "Seus casos" (only with CHAT_DADOS=1): the company's workshop case catalog stays outside the repository and comes from CASOS_JSON.
if [ -n "${CASOS_JSON:-}" ]; then
  case "$CASOS_JSON" in /*) CASOS_ARQ="$CASOS_JSON" ;; *) CASOS_ARQ="$ROOT/$CASOS_JSON" ;; esac
  [ -f "$CASOS_ARQ" ] || { echo "CASOS_JSON não encontrado: $CASOS_ARQ" >&2; exit 1; }
  py -c 'import json,sys; d=json.load(open(sys.argv[1], encoding="utf-8")); assert d.get("casos") and d.get("workshops"), "casos.json sem casos ou workshops"' "$CASOS_ARQ"
  cp "$CASOS_ARQ" "$STAGE/config/casos.json"; echo "Casos: $(py -c 'import json,sys; print(len(json.load(open(sys.argv[1], encoding="utf-8"))["casos"]))' "$CASOS_ARQ") casos de $(basename "$CASOS_ARQ")"
fi
GENIE_USO_DEMO="${GENIE_USO_DEMO:-}" GENIE_USO_WORKSPACES="${GENIE_USO_WORKSPACES:-}" WAREHOUSE_ID="$WAREHOUSE_ID" UC_SCHEMA="$FQ" UC_SCHEMA_SISTEMA="$FQS" APP_URL_ANTERIOR="$(state_get app_url)" SIMULACAO_PONTUA="${SIMULACAO_PONTUA:-}" MODEL_DEFAULT="${MODEL_DEFAULT:-}" MODEL_FAST="${MODEL_FAST:-}" PG_COPIAR_DE="${PG_COPIAR_DE:-}" SETUP_MODO="${SETUP_MODO:-}" PARTICIPANTES_GROUP="${PARTICIPANTES_GROUP:-}" MODEL_STT="${MODEL_STT:-}" MODEL_STT_TIPO="${MODEL_STT_TIPO:-}" MODEL_TTS="${MODEL_TTS:-}" CHAT_DADOS="${CHAT_DADOS:-}" DADOS_ABAS="${DADOS_ABAS:-}" JORNADA="${JORNADA:-}" MARCA_COR="${MARCA_COR:-}" GENIE_GERAL_SPACE_ID="${GENIE_GERAL_SPACE_ID:-}" MODELO_SUGESTOES="${MODELO_SUGESTOES:-}" GENIE_ONE_WORKSPACE_ID="${GENIE_ONE_WORKSPACE_ID:-}" CUSTO_VISIVEL="${CUSTO_VISIVEL:-}" MOEDA_PADRAO="${MOEDA_PADRAO:-}" LIMITE_PERGUNTAS_DIA="${LIMITE_PERGUNTAS_DIA:-}" FASE1_FIM="${FASE1_FIM:-}" FASE2_INICIO="${FASE2_INICIO:-}" FASE2_FIM="${FASE2_FIM:-}" STT_CONCORRENCIA="${STT_CONCORRENCIA:-}" \
py - "$STAGE" "$APP_NAME" "$HOST" "$BRANCH" "$DATABASE" "$SPACE_ID" "$PG_SCHEMA" "${EMBAIXADORES:-}" <<'PYEOF'
import sys, re, json, os
stage, app, host, branch, database, space, pg, emb = sys.argv[1:9]
url = os.environ.get('APP_URL_ANTERIOR', ''); sim = '1' if os.environ.get('SIMULACAO_PONTUA') == '1' else ''
pk = json.load(open(f"{stage}/package.json", encoding="utf-8"))
for dep in ("@fontsource-variable/dm-sans",):  # só do client, já compilado em client/dist
    pk["dependencies"].pop(dep, None)
pk["scripts"]["build"] = "npm run build:server"
json.dump(pk, open(f"{stage}/package.json", "w", encoding="utf-8"), indent=2)
assert "client/dist/**" in open(f"{stage}/databricks.yml", encoding="utf-8").read(), "databricks.yml precisa de sync.include client/dist/**"
y = open(f"{stage}/databricks.yml", encoding="utf-8").read()
y = re.sub(r'(?m)^  name: .*$', f'  name: {app}', y, count=1)
y = re.sub(r'(?m)^      name: ".*"$', f'      name: "{app}"', y, count=1)
y = re.sub(r'(?m)^      host: .*$', f'      host: {host}', y)
y = re.sub(r'(?m)^      postgres_branch: .*$', f'      postgres_branch: {branch}', y)
y = re.sub(r'(?m)^      postgres_database: .*$', f'      postgres_database: {database}', y)
y = y.replace("__WAREHOUSE_ID__", os.environ["WAREHOUSE_ID"])
# Model endpoints of the pitch: written when set, block removed when empty (the app then disables that part).
modelos = {"default": "MODEL_DEFAULT", "fast": "MODEL_FAST", "stt": "MODEL_STT", "tts": "MODEL_TTS"}
env_modelos = ""
envname = {"default": "DATABRICKS_SERVING_ENDPOINT_NAME", "fast": "DATABRICKS_SERVING_ENDPOINT_FAST", "stt": "DATABRICKS_SERVING_ENDPOINT_STT", "tts": "DATABRICKS_SERVING_ENDPOINT_TTS"}
stt_gateway = os.environ.get("MODEL_STT_TIPO", "").strip() == "gateway" and os.environ.get("MODEL_STT", "").strip()
for k, var in modelos.items():
    nome = os.environ.get(var, "").strip()
    if k == "stt" and stt_gateway:
        # Unity Gateway: no serving endpoint resource for the app; the app calls the model with the person's token (ai-gateway scope).
        y = re.sub(r"[ \t]*# >>> model:stt.*?# <<< model:stt[^\n]*\n", "", y, flags=re.S)
        env_modelos += f"  - name: DATABRICKS_SERVING_ENDPOINT_STT_TIPO\n    value: \"gateway\"\n  - name: STT_GATEWAY_MODELO\n    value: \"{nome}\"\n"
    elif nome:
        y = y.replace(f"__{var}__", nome)
        env_modelos += f"  - name: {envname[k]}\n    valueFrom: model-{k}\n"
        if k == "stt" and os.environ.get("MODEL_STT_TIPO", "").strip():
            env_modelos += f"  - name: DATABRICKS_SERVING_ENDPOINT_STT_TIPO\n    value: \"{os.environ['MODEL_STT_TIPO'].strip()}\"\n"
    else:
        y = re.sub(rf"[ \t]*# >>> model:{k}.*?# <<< model:{k}[^\n]*\n", "", y, flags=re.S)
if os.environ.get("STT_CONCORRENCIA", "").strip():
    env_modelos += f"  - name: STT_CONCORRENCIA\n    value: \"{os.environ['STT_CONCORRENCIA'].strip()}\"\n"
assert "__MODEL_" not in y, "modelo sem nome no databricks.yml"
# Experiment "Pergunte aos seus dados" (CHAT_DADOS=1): Genie One MCP (ai-gateway) and the data map (sql), both with the person's login.
chat_dados = os.environ.get("CHAT_DADOS") == "1"
if stt_gateway and not chat_dados:
    assert "      user_api_scopes:\n        - genie\n" in y, "databricks.yml sem user_api_scopes genie"
    y = y.replace("      user_api_scopes:\n        - genie\n", "      user_api_scopes:\n        - genie\n        - ai-gateway\n", 1)
if chat_dados:
    assert "      user_api_scopes:\n        - genie\n" in y, "databricks.yml sem user_api_scopes genie"
    y = y.replace("      user_api_scopes:\n        - genie\n", "      user_api_scopes:\n        - genie\n        - ai-gateway\n        - sql\n" + ("        - files\n" if os.environ.get("JORNADA") == "dados" else ""), 1)
    env_modelos += "  - name: CHAT_DADOS\n    value: \"1\"\n"
    for var in ("JORNADA", "MARCA_COR", "GENIE_GERAL_SPACE_ID", "MODELO_SUGESTOES", "CUSTO_VISIVEL", "MOEDA_PADRAO", "LIMITE_PERGUNTAS_DIA", "FASE1_FIM", "FASE2_INICIO", "FASE2_FIM"):
        if os.environ.get(var, "").strip():
            env_modelos += f"  - name: {var}\n    value: \"" + os.environ[var].strip() + "\"\n"
    if os.environ.get("DADOS_ABAS", "").strip():
        env_modelos += "  - name: DADOS_ABAS\n    value: \"" + os.environ["DADOS_ABAS"].strip() + "\"\n"
# The workspace id goes to the app whenever it calls the Unity Gateway (Genie One MCP or the pitch transcription with ?o=<id>).
if chat_dados or stt_gateway:
    env_modelos += "  - name: GENIE_ONE_WORKSPACE_ID\n    value: \"" + os.environ.get("GENIE_ONE_WORKSPACE_ID", "") + "\"\n"
open(f"{stage}/databricks.yml", "w", encoding="utf-8").write(y)
a = f"""command: ['npm', 'run', 'start']
env:
  - name: DATABRICKS_GENIE_SPACE_ID
    value: {space}
  - name: LAKEBASE_ENDPOINT
    valueFrom: postgres
  - name: PG_SCHEMA
    value: {pg}
  - name: PG_COPIAR_DE
    value: "{os.environ.get('PG_COPIAR_DE', '')}"
  - name: SETUP_MODO
    value: "{os.environ.get('SETUP_MODO', '')}"
  - name: PARTICIPANTES_GROUP
    value: "{os.environ.get('PARTICIPANTES_GROUP', '')}"
  - name: EMBAIXADORES
    value: "{emb}"
  - name: GENIE_ONE_URL
    value: {host}/one
  - name: APP_URL
    value: "{url}"
  - name: SIMULACAO_PONTUA
    value: "{sim}"
  - name: DATABRICKS_WAREHOUSE_ID
    valueFrom: sql-warehouse
  - name: UC_SCHEMA
    value: {os.environ['UC_SCHEMA']}
  - name: UC_SCHEMA_SISTEMA
    value: {os.environ['UC_SCHEMA_SISTEMA']}
  - name: GENIE_USO_WORKSPACES
    value: "{os.environ.get('GENIE_USO_WORKSPACES', '')}"
  - name: GENIE_USO_DEMO
    value: "{'1' if os.environ.get('GENIE_USO_DEMO') == '1' else ''}"
""" + env_modelos
open(f"{stage}/app.yaml", "w", encoding="utf-8").write(a)
PYEOF
( cd "$STAGE" && npm install --package-lock-only --no-audit --no-fund >/dev/null && db bundle deploy ${FORCE_LOCK:+--force-lock} >/dev/null && db bundle run app >/dev/null )
APP_URL="$(db apps get "$APP_NAME" -o json | py -c 'import json,sys; print(json.load(sys.stdin)["url"])')"
state_set app_url "$APP_URL"; echo "App: $APP_URL"

echo "== 5. Permissões"
# The app's service principal updates the mission calendar in Unity Catalog when ambassadors change dates.
SP_ID="$(db apps get "$APP_NAME" -o json | py -c 'import json,sys; print(json.load(sys.stdin).get("service_principal_client_id",""))')"
if [ -n "$SP_ID" ]; then
  if [ "${SETUP_MODO:-}" = "wizard" ]; then
    # The wizard creates and replaces the industry tables: the app gets every privilege on the schema and manages the program Genie.
    printf "GRANT USE CATALOG ON CATALOG %s TO \`%s\`;\nGRANT ALL PRIVILEGES ON SCHEMA %s TO \`%s\`;\n" "$CATALOG" "$SP_ID" "$FQ" "$SP_ID" > "$OUT/grants_app.sql"
    db api patch "/api/2.0/permissions/genie/$SPACE_ID" --json "{\"access_control_list\":[{\"service_principal_name\":\"$SP_ID\",\"permission_level\":\"CAN_MANAGE\"}]}" >/dev/null \
      && echo "App: gerencia o Genie do programa (CAN MANAGE)" \
      || pend "Admin do workspace: dar CAN_MANAGE ao app (service principal $SP_ID) no Genie $SPACE_ID; sem isso o wizard não atualiza o Genie do programa."
    DESC_APP="cria as tabelas do setor em $FQ (wizard)"
  elif [ "${JORNADA:-}" = "dados" ]; then
    # "Seus dados" install: there is no mission calendar table in the program schema, so no MODIFY on it.
    printf "GRANT USE CATALOG ON CATALOG %s TO \`%s\`;\nGRANT USE SCHEMA ON SCHEMA %s TO \`%s\`;\n" "$CATALOG" "$SP_ID" "$FQ" "$SP_ID" > "$OUT/grants_app.sql"
    DESC_APP="usa o schema $FQ"
  else
    printf "GRANT USE CATALOG ON CATALOG %s TO \`%s\`;\nGRANT USE SCHEMA ON SCHEMA %s TO \`%s\`;\nGRANT SELECT, MODIFY ON TABLE %s.calendario_missoes TO \`%s\`;\n" "$CATALOG" "$SP_ID" "$FQ" "$SP_ID" "$FQ" "$SP_ID" > "$OUT/grants_app.sql"
    DESC_APP="pode atualizar $FQ.calendario_missoes"
  fi
  if py "$ROOT/scripts/run_sql.py" "$PROFILE" "$WAREHOUSE_ID" "$OUT/grants_app.sql" >/dev/null; then echo "App: $DESC_APP"
  else pend "Dono do catálogo (o app não consegue usar o schema do programa):
$(cat "$OUT/grants_app.sql")"; fi
  # "Esta pergunta" card: the app reads the Genie queries each person runs on the warehouse (Query History API needs CAN MONITOR).
  db api patch "/api/2.0/permissions/warehouses/$WAREHOUSE_ID" --json "{\"access_control_list\":[{\"service_principal_name\":\"$SP_ID\",\"permission_level\":\"CAN_MONITOR\"}]}" >/dev/null \
    && echo "App: vê as consultas do Genie no warehouse (CAN MONITOR), para o custo de cada pergunta" \
    || pend "Admin do workspace: dar CAN_MONITOR ao app (service principal $SP_ID) no warehouse $WAREHOUSE_ID; sem isso o custo de cada pergunta fica indisponível."
  # Least privilege: the app reads only four minimal views of the system tables (these workspaces only; Genie question events, query
  # metrics without the SQL text, Genie and warehouse usage, USD list prices), in a schema apart from the participants' one. The app
  # gets no grant on any system table. The views run with their owner's privileges, so whoever creates them needs SELECT on the
  # system tables (a metastore admin). They keep the column structure of the system tables, so the app queries only swap the name.
  cat > "$OUT/views_criar.sql" <<SQL
CREATE SCHEMA IF NOT EXISTS $FQS COMMENT 'Desafio Genie: views mínimas das tabelas de sistema, lidas só pelo app (nunca pelos participantes)';
CREATE OR REPLACE VIEW $FQS.sys_genie_audit COMMENT 'Desafio Genie: só as perguntas ao Genie nestes workspaces (quem, quando, sala, status)' AS
  SELECT event_date, event_time, workspace_id, action_name, named_struct('status_code', response.status_code) AS response,
    named_struct('email', user_identity.email) AS user_identity, try_element_at(request_params, 'space_id') AS genie_space_id
  FROM system.access.audit WHERE workspace_id IN ($WS_VIEWS)
  AND action_name IN ('genieStartConversationMessage', 'genieCreateConversationMessage', 'createConversationMessage', 'regenerateConversationMessage', 'createGenieChatResponse');
CREATE OR REPLACE VIEW $FQS.sys_query_metricas COMMENT 'Desafio Genie: tempo das consultas nos warehouses destes workspaces, sem o texto do SQL (a pessoa só nas consultas do Genie)' AS
  SELECT statement_id, start_time, workspace_id, named_struct('warehouse_id', compute.warehouse_id) AS compute,
    CASE WHEN (query_source.genie_space_id IS NOT NULL OR client_application IN ('DatabricksGenie', 'Databricks SQL Genie Space')) THEN executed_by END AS executed_by,
    total_duration_ms, named_struct('genie_space_id', query_source.genie_space_id) AS query_source, client_application
  FROM system.query.history WHERE workspace_id IN ($WS_VIEWS) AND compute.warehouse_id IS NOT NULL;
CREATE OR REPLACE VIEW $FQS.sys_billing_uso COMMENT 'Desafio Genie: uso do Genie One e dos Genie Agents (por pessoa) e dos warehouses destes workspaces' AS
  SELECT usage_date, usage_start_time, workspace_id, billing_origin_product, sku_name, usage_quantity,
    named_struct('run_as', CASE WHEN billing_origin_product = 'GENIE' THEN identity_metadata.run_as END) AS identity_metadata,
    named_struct('warehouse_id', usage_metadata.warehouse_id, 'genie', named_struct('surface', usage_metadata.genie.surface, 'channel', usage_metadata.genie.channel)) AS usage_metadata
  FROM system.billing.usage WHERE workspace_id IN ($WS_VIEWS)
  AND ((billing_origin_product = 'GENIE' AND usage_metadata.genie.surface IN ('GENIE_ONE', 'GENIE_AGENTS')) OR usage_metadata.warehouse_id IS NOT NULL);
CREATE OR REPLACE VIEW $FQS.sys_billing_precos COMMENT 'Desafio Genie: preços de tabela em dólar (públicos)' AS
  SELECT sku_name, currency_code, named_struct('default', pricing.default) AS pricing, price_start_time, price_end_time
  FROM system.billing.list_prices WHERE currency_code = 'USD';
DROP VIEW IF EXISTS $FQ.sys_genie_audit;
DROP VIEW IF EXISTS $FQ.sys_query_metricas;
SQL
  cat > "$OUT/views_grants.sql" <<SQL
GRANT USE SCHEMA ON SCHEMA $FQS TO \`$SP_ID\`;
GRANT SELECT ON VIEW $FQS.sys_genie_audit TO \`$SP_ID\`;
GRANT SELECT ON VIEW $FQS.sys_query_metricas TO \`$SP_ID\`;
GRANT SELECT ON VIEW $FQS.sys_billing_uso TO \`$SP_ID\`;
GRANT SELECT ON VIEW $FQS.sys_billing_precos TO \`$SP_ID\`;
SQL
  if py "$ROOT/scripts/run_sql.py" "$PROFILE" "$WAREHOUSE_ID" "$OUT/views_criar.sql" >/dev/null && py "$ROOT/scripts/run_sql.py" "$PROFILE" "$WAREHOUSE_ID" "$OUT/views_grants.sql" >/dev/null; then
    echo "App: lê só as 4 views mínimas de $FQS (sem acesso a tabelas de sistema)"
    # A direct SELECT left by an older install is revoked only after the views exist (tolerant: it asks for a metastore admin when the installer is not one).
    printf "REVOKE SELECT ON TABLE system.access.audit FROM \`%s\`;\nREVOKE SELECT ON TABLE system.query.history FROM \`%s\`;\nREVOKE SELECT ON TABLE system.billing.usage FROM \`%s\`;\nREVOKE SELECT ON TABLE system.billing.list_prices FROM \`%s\`;\n" "$SP_ID" "$SP_ID" "$SP_ID" "$SP_ID" > "$OUT/revoke_sistema.sql"
    py "$ROOT/scripts/run_sql.py" "$PROFILE" "$WAREHOUSE_ID" "$OUT/revoke_sistema.sql" >/dev/null \
      || pend "Admin da conta ou do metastore (revogar acesso direto antigo do app às tabelas de sistema):
$(cat "$OUT/revoke_sistema.sql")"
  else
    pend "Admin do metastore (quem tem SELECT em system.access.audit, system.query.history, system.billing.usage e system.billing.list_prices). As abas Uso do Genie e Perfis e custo e o custo por pergunta ficam sem dados até as views existirem; o app não recebe acesso direto a tabelas de sistema:
$(cat "$OUT/views_criar.sql" "$OUT/views_grants.sql")
Depois de criar as views, revogar o acesso direto antigo do app (se existir):
REVOKE SELECT ON TABLE system.access.audit FROM \`$SP_ID\`;
REVOKE SELECT ON TABLE system.query.history FROM \`$SP_ID\`;
REVOKE SELECT ON TABLE system.billing.usage FROM \`$SP_ID\`;
REVOKE SELECT ON TABLE system.billing.list_prices FROM \`$SP_ID\`;"
  fi
else
  pend "Não achei o service principal do app $APP_NAME: confira o app e rode ./install.sh de novo para conceder os acessos dele."
fi
# Transcription through the Unity Gateway: test it with the installer's own login; the participants need EXECUTE on the model.
if [ "${MODEL_STT_TIPO:-}" = "gateway" ] && [ -n "${MODEL_STT:-}" ]; then
  if db api post "/ai-gateway/mlflow/v1/chat/completions?o=$GENIE_ONE_WORKSPACE_ID" --json "{\"model\":\"$MODEL_STT\",\"max_tokens\":200,\"messages\":[{\"role\":\"user\",\"content\":\"Responda só: ok\"}]}" >/dev/null 2>&1; then
    echo "Transcrição: $MODEL_STT responde pelo Unity Gateway (testado com o seu login)"
  else
    pend "Quem instala: $MODEL_STT não respondeu pelo Unity Gateway com o seu login. Confira se o modelo existe neste workspace e se o Unity Gateway está habilitado (docs/04); sem ele o Genie Pitch fica sem transcrição."
  fi
  GRUPO_STT="${PARTICIPANTES_GROUP:-account users}"; [ "$GRUPO_STT" = "users" ] && GRUPO_STT="account users"  # UC name of the workspace "users" group
  pend "Admin do workspace, na tela do Unity Gateway (docs/04): liberar ao grupo $GRUPO_STT o uso (EXECUTE) de $MODEL_STT (transcrição do pitch). Sem isso os participantes não conseguem gravar o pitch."
fi
# ACL of the workspace (genie, warehouse, app): a failure becomes a pending item with the exact change, never stops the install.
acl() { # <objeto> <nivel> <group_name|user_name> <principal>
  db api patch "/api/2.0/permissions/$1" --json "{\"access_control_list\":[{\"$3\":\"$4\",\"permission_level\":\"$2\"}]}" >/dev/null \
    || { pend "Admin do workspace: dar $2 em $1 para $4 (confira se o grupo ou usuário existe no workspace)."; return 0; }
}
if [ -n "${PARTICIPANTES_GROUP:-}" ]; then
  printf "GRANT USE CATALOG ON CATALOG %s TO \`%s\`;\nGRANT USE SCHEMA, SELECT ON SCHEMA %s TO \`%s\`;\n" "$CATALOG" "$PARTICIPANTES_GROUP" "$FQ" "$PARTICIPANTES_GROUP" > "$OUT/grants.sql"
  py "$ROOT/scripts/run_sql.py" "$PROFILE" "$WAREHOUSE_ID" "$OUT/grants.sql" >/dev/null \
    || pend "Dono do catálogo (o grupo $PARTICIPANTES_GROUP não lê o schema do programa):
$(cat "$OUT/grants.sql")"
  acl "genie/$SPACE_ID" CAN_RUN group_name "$PARTICIPANTES_GROUP"
  acl "warehouses/$WAREHOUSE_ID" CAN_USE group_name "$PARTICIPANTES_GROUP"
  acl "apps/$APP_NAME" CAN_USE group_name "$PARTICIPANTES_GROUP"
  echo "Grupo $PARTICIPANTES_GROUP: app (CAN USE), Genie (CAN RUN), warehouse (CAN USE), SELECT no schema (o que falhou está nas pendências)"
else
  echo "Sem PARTICIPANTES_GROUP: compartilhe o app, o Genie e o warehouse manualmente."
fi
# The fixed ambassadors always get the app (and the Genie and warehouse it uses), with or without the group.
for e in $(printf '%s' "${EMBAIXADORES:-}" | tr ',' ' '); do
  acl "apps/$APP_NAME" CAN_USE user_name "$e"
  acl "genie/$SPACE_ID" CAN_RUN user_name "$e"
  acl "warehouses/$WAREHOUSE_ID" CAN_USE user_name "$e"
  echo "Embaixador $e: app, Genie e warehouse (o que falhou está nas pendências)"
done

echo "== 6. Lembrete"
if [ -n "${DESTINO_ALERTA:-}" ] && [ -z "$(state_get alert_id)" ]; then
  if [ "${JORNADA:-}" = "dados" ]; then
    ALERT_CMD=("$ROOT/lembretes/criar_alerta_jornada.py" "$PROFILE" "$WAREHOUSE_ID" "$APP_URL" "$DESTINO_ALERTA" "${FASE1_FIM:-2026-12-24}" "${FASE2_INICIO:-2027-01-05}" "${FASE2_FIM:-2027-01-27}")
  else
    ALERT_CMD=("$ROOT/lembretes/criar_alerta.py" "$PROFILE" "$WAREHOUSE_ID" "$FQ" "$APP_URL" "$DESTINO_ALERTA")
  fi
  # A failure here (invalid destination, no permission) is a pending item: the install is otherwise complete.
  if ALERT_ID="$(py "${ALERT_CMD[@]}")" && [ -n "$ALERT_ID" ]; then state_set alert_id "$ALERT_ID"; echo "alerta=$ALERT_ID"
  else pend "Quem instala: o alerta de prazos não foi criado (confira DESTINO_ALERTA=$DESTINO_ALERTA e o perfil). Corrija e rode ./install.sh de novo: ele cria só o que falta."; fi
else
  echo "Alerta: $( [ -n "$(state_get alert_id)" ] && echo "já existe ($(state_get alert_id))" || echo "não configurado")"
fi
rm -rf "$OUT"
if [ "${#PENDENTE[@]}" -eq 0 ]; then
  echo "Pronto. App: $APP_URL"
else
  echo "Pronto com ${#PENDENTE[@]} pendência(s). App: $APP_URL" >&2
  echo "== Pendências (peça a quem tem o acesso; depois rode ./install.sh de novo, ele é idempotente)" >&2
  n=0; for x in "${PENDENTE[@]}"; do n=$((n + 1)); printf '%s) %s\n' "$n" "$x" >&2; done
fi
