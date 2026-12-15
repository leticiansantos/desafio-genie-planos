#!/usr/bin/env bash
# Instalação guiada do Desafio Genie no workspace de uma empresa (template, sem arquivo de empresa).
# Uso: ./instalar.sh
# Faz algumas perguntas, detecta os modelos disponíveis, grava install/<app>.env e roda o install.sh em modo template.
# A empresa, o setor, as áreas e os embaixadores são configurados depois, no próprio app (wizard do primeiro acesso).
set -euo pipefail
cd "$(dirname "$0")"
py() { python3 -I "$@"; }
perguntar() { local p="$1" d="${2:-}" r; read -r -p "$p${d:+ [$d]}: " r; printf '%s' "${r:-$d}"; }

command -v databricks >/dev/null || { echo "Instale o Databricks CLI 1.20 ou mais novo: https://docs.databricks.com/dev-tools/cli/install" >&2; exit 1; }
command -v npm >/dev/null || { echo "Instale o Node 22 ou mais novo (com npm)." >&2; exit 1; }

echo "Desafio Genie · instalação guiada"
echo
echo "Perfis do Databricks CLI nesta máquina:"
databricks auth profiles 2>/dev/null | awk 'NR>1{print "  " $1}' || true
PROFILE="$(perguntar "Perfil do workspace onde o app vai rodar")"
[ -n "$PROFILE" ] || { echo "Informe um perfil (databricks auth login --host <workspace> --profile <nome>)." >&2; exit 1; }
EU="$(databricks current-user me --profile "$PROFILE" -o json | py -c 'import json,sys; print(json.load(sys.stdin)["userName"])')"
echo "Conectado como $EU"

echo
echo "Warehouses disponíveis:"
databricks warehouses list --profile "$PROFILE" -o json | py -c 'import json,sys
for w in json.load(sys.stdin): print("  " + w["id"] + "  " + w["name"] + "  (" + w.get("state", "") + ")")'
WAREHOUSE_ID="$(perguntar "ID do warehouse (serverless pequeno, com desligamento automático)")"
CATALOG="$(perguntar "Catálogo do Unity Catalog onde você pode criar schema" "main")"
SCHEMA="$(perguntar "Schema do programa" "desafio_genie")"
APP_NAME="$(perguntar "Nome do app (minúsculas e hífen, até 30 caracteres)" "desafio-genie")"
LAKEBASE_PROJECT="$(perguntar "Projeto Lakebase (criado se não existir)" "$APP_NAME")"
PARTICIPANTES_GROUP="$(perguntar "Grupo de participantes no workspace (vazio para compartilhar depois)" "")"
EMBAIXADORES="$(perguntar "E-mail do primeiro embaixador (configura o programa no app)" "$EU")"
HOST_WS="$(databricks auth describe --profile "$PROFILE" -o json | py -c 'import json,sys; print(json.load(sys.stdin)["details"]["host"])')"
WS_AZURE="$(printf '%s' "$HOST_WS" | sed -nE 's#^https?://adb-([0-9]+)\.[0-9]+\.azuredatabricks\.net(/.*)?$#\1#p')"
GENIE_ONE_WORKSPACE_ID="$(perguntar "Id numérico do workspace (o \"o=\" da URL do workspace)" "$WS_AZURE")"
[[ "$GENIE_ONE_WORKSPACE_ID" =~ ^[0-9]+$ ]] || { echo "Informe o id numérico do workspace." >&2; exit 1; }

echo
echo "Modelos de serving neste workspace:"
# Each endpoint is checked by name: the endpoint list leaves out the models hosted by Databricks.
tem() { databricks serving-endpoints get "$1" --profile "$PROFILE" >/dev/null 2>&1; }
primeiro() { for n in "$@"; do tem "$n" && { printf '%s' "$n"; return 0; }; done; return 0; }
MODEL_DEFAULT="$(primeiro databricks-gpt-oss-120b databricks-claude-sonnet-5-5 databricks-claude-sonnet-4-5 databricks-claude-3-7-sonnet)"
MODEL_FAST="$(primeiro databricks-llama-4-maverick databricks-claude-haiku-5-5 databricks-claude-haiku-4-5)"
MODEL_STT=""; MODEL_STT_TIPO=""
if tem planos-stt; then MODEL_STT=planos-stt; MODEL_STT_TIPO=whisper; else MODEL_STT="$(primeiro databricks-gemini-3-5-flash databricks-gemini-2-5-flash)"; fi
if [ -z "$MODEL_STT" ] && tem missoes-stt; then MODEL_STT=missoes-stt; MODEL_STT_TIPO=whisper; fi
MODEL_TTS="$(primeiro pd-tts missoes-tts)"
echo "  banca do pitch: ${MODEL_DEFAULT:-não encontrado}"
echo "  leitura de telas: ${MODEL_FAST:-não encontrado}"
echo "  transcrição: ${MODEL_STT:-não encontrada}${MODEL_STT_TIPO:+ (Whisper)}"
echo "  voz da banca: ${MODEL_TTS:-voz do navegador}"
if [ -z "$MODEL_STT" ]; then
  echo "  Sem transcrição, o Genie Pitch fica bloqueado. Crie o Whisper com scripts/registrar_whisper.py (cerca de 30 minutos)"
  echo "  e rode este instalador de novo (docs/04)."
fi

ENV="install/$APP_NAME.env"
mkdir -p install
cat > "$ENV" <<EOF
# Gerado por instalar.sh em $(date +%d/%m/%Y). Instalação pelo template: a empresa é configurada no app.
PROFILE=$PROFILE
SETUP_MODO=wizard
EMPRESA_JSON=dados/setores/acos-planos.json
APP_NAME=$APP_NAME
CATALOG=$CATALOG
SCHEMA=$SCHEMA
WAREHOUSE_ID=$WAREHOUSE_ID
LAKEBASE_PROJECT=$LAKEBASE_PROJECT
PG_SCHEMA=desafio
PARTICIPANTES_GROUP=$PARTICIPANTES_GROUP
EMBAIXADORES=$EMBAIXADORES
MODEL_DEFAULT=$MODEL_DEFAULT
MODEL_FAST=$MODEL_FAST
MODEL_STT=$MODEL_STT
MODEL_STT_TIPO=$MODEL_STT_TIPO
MODEL_TTS=$MODEL_TTS
GENIE_ONE_WORKSPACE_ID=$GENIE_ONE_WORKSPACE_ID
EOF
echo
echo "Arquivo de instalação: $ENV"
r="$(perguntar "Instalar agora? (s/N)" "N")"
[ "$r" = "s" ] || [ "$r" = "S" ] || { echo "Para instalar depois: ./install.sh $ENV"; exit 0; }
./install.sh "$ENV" --yes
echo
echo "Abra o app com o usuário $EMBAIXADORES para concluir a configuração (empresa, setor, áreas e embaixadores)."
