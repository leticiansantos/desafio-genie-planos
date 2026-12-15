#!/usr/bin/env bash
# Gera o kit de instalação PELO WORKSPACE do Desafio Genie ArcelorMittal Planos: uma pasta (o repositório do cliente, para
# Git folder) e o zip (Workspace → Import, quando a rede bloqueia o GitHub). Nada roda na máquina do cliente.
# Uso: scripts/empacotar-kit.sh <pasta de saída> [versao]
#   A pasta de saída é apagada e recriada, menos o .git (pode ser o clone do repositório do cliente).
# Leva o app com o client compilado (client/dist vai commitado: a plataforma só compila o server), os notebooks Instalar e
# Whisper, o bundle, a configuração da ArcelorMittal Planos, os scripts, a documentação e install/planos-cliente.env.
# Mesmas checagens do empacotar-planos.sh (token, e-mail interno, outro cliente, ambiente de teste).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SAIDA="${1:?Informe a pasta de saída}"
VERSAO="${2:-$(date +%Y.%m.%d)}"
NOME="desafio-genie-planos-$VERSAO"
mkdir -p "$SAIDA"; SAIDA="$(cd "$SAIDA" && pwd)"
case "$ROOT/" in "$SAIDA"/*) echo "A pasta de saída não pode ser o repositório nem uma pasta que o contém (ela é apagada)." >&2; exit 1;; esac
[ "$SAIDA" != "/" ] && [ "$SAIDA" != "$HOME" ] || { echo "A pasta de saída não pode ser / nem a sua pasta pessoal (ela é apagada)." >&2; exit 1; }

# Fresh client build from the committed source; a difference from the commit means the client must be committed before delivery.
( cd "$ROOT/app/desafio-genie" && { [ -d node_modules ] || npm ci --no-audit --no-fund >/dev/null; } && npm run typecheck >/dev/null && npm run build >/dev/null )
[ -f "$ROOT/app/desafio-genie/client/dist/index.html" ] || { echo "client/dist/index.html não foi gerado" >&2; exit 1; }
if [ -n "$(git -C "$ROOT" status --porcelain -- app/desafio-genie/client/dist 2>/dev/null)" ]; then
  echo "Aviso: app/desafio-genie/client/dist difere do último commit. Faça commit do client compilado antes de entregar o kit pelo Git folder." >&2
fi

find "$SAIDA" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
rsync -a --exclude node_modules --exclude /desafio-genie/dist --exclude /desafio-genie/.databricks --exclude /desafio-genie/.env \
  --exclude /desafio-genie/tsconfig.tsbuildinfo --exclude '*.log' --exclude .DS_Store --exclude __pycache__ "$ROOT/app/" "$SAIDA/app/"
rsync -a --exclude .DS_Store --exclude __pycache__ --exclude "fontes/*.pdf" --exclude "fontes/*.html" --exclude "*-teste.json" "$ROOT/planos/" "$SAIDA/planos/"
rsync -a --exclude .DS_Store "$ROOT/docs/" "$SAIDA/docs/"
mkdir -p "$SAIDA/dados" "$SAIDA/scripts" "$SAIDA/lembretes" "$SAIDA/install"
cp "$ROOT/dados/gerar_dados.py" "$ROOT/dados/planos.json" "$SAIDA/dados/"; cp -R "$ROOT/dados/setores" "$ROOT/dados/traducoes" "$SAIDA/dados/"
cp "$ROOT"/scripts/{instalador_planos.py,criar_genie.py,criar_agente_planos.py,gerar_acessos_planos.py,run_sql.py,registrar_whisper.py,whisper_model.py} "$SAIDA/scripts/"
cp "$ROOT"/lembretes/*.py "$SAIDA/lembretes/"
cp "$ROOT"/{Instalar.py,Whisper.py,databricks.yml,instalar.sh,install.sh,deploy.sh,uninstall.sh,INSTALL.md,README.md} "$SAIDA/"
cp "$ROOT/install/planos.env.exemplo" "$ROOT/install/planos-cliente.env" "$SAIDA/install/"
printf '.DS_Store\nnode_modules/\n.databricks/\n__pycache__/\ninstall/.estado/\ninstall/planos.env\n' > "$SAIDA/.gitignore"

# Nothing secret, no internal e-mails, no other customer, no filled .env other than the kit's.
if grep -rIl -E "dapi[0-9a-f]{20,}|dose[0-9a-f]{20,}|xox[bpa]-[A-Za-z0-9-]{10,}|sk-[A-Za-z0-9]{20,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}|-----BEGIN" "$SAIDA" --exclude-dir=node_modules --exclude-dir=.git \
   || grep -rIni -E "[a-z0-9._-]+@databricks\.com" "$SAIDA" --exclude-dir=node_modules --exclude-dir=.git | grep -vi "no-reply@databricks.com"; then
  echo "O kit contém token ou e-mail interno nos arquivos acima: corrija antes de entregar." >&2; exit 1
fi
# The ArcelorMittal Planos kit is ArcelorMittal only: no word of the other customers installs (the brand itself stays).
if grep -rIniw -E "nexa|motiva|votorantim|vcimentos|vcsa|cba|scania|motz|ioasys" "$SAIDA" --exclude-dir=node_modules --exclude-dir=.git; then
  echo "O kit cita outro cliente nos arquivos acima: corrija." >&2; exit 1
fi
# The ArcelorMittal Planos package names no AMS-only term: the company is "ArcelorMittal Planos". Bare "Sistemas" is generic in the
# sector files (e.g. "Sistemas de arrecadação"), so only the AMS forms are refused: "ArcelorMittal Sistemas", "Sistemas SAP", any "AMS" (also in group names), "ams_"/"ams-"/"ams." names, and the people of the former install.
if grep -rIn -E "ArcelorMittal Sistemas|Sistemas SAP|AMS|(^|[^A-Za-z])ams([^A-Za-z]|$)|Raquel|Pitella|Piantoni|Raphael Silva" "$SAIDA" --exclude-dir=node_modules --exclude-dir=.git; then echo "O pacote cita termos da ArcelorMittal Sistemas (AMS) nos arquivos acima: corrija." >&2; exit 1; fi
# Nothing of the internal Databricks test workspace nor internal usage numbers either.
if grep -rIni -E "fevm|process_discovery" "$SAIDA" --exclude-dir=node_modules --exclude-dir=.git || grep -q '"uso_demo"' "$SAIDA/dados/planos.json"; then echo "O kit cita o ambiente de teste interno ou números internos nos arquivos acima: corrija." >&2; exit 1; fi
find "$SAIDA/install" -name '*.env' ! -name 'planos-cliente.env' | grep . && { echo "O kit contém .env preenchido: corrija." >&2; exit 1; } || true

TMP="$(mktemp -d)"; rsync -a --exclude .git "$SAIDA/" "$TMP/$NOME/"
rm -f "$ROOT/dist/$NOME.zip"; mkdir -p "$ROOT/dist"
( cd "$TMP" && zip -qr "$ROOT/dist/$NOME.zip" "$NOME" ); rm -rf "$TMP"
echo "Kit: $SAIDA"
echo "Zip: dist/$NOME.zip ($(du -h "$ROOT/dist/$NOME.zip" | cut -f1))"
