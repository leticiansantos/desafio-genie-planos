#!/usr/bin/env bash
# Gera o pacote de instalação para a ArcelorMittal Planos: dist/desafio-genie-planos-<versao>.zip
# Uso: scripts/empacotar-planos.sh [versao]   (padrão: a data de hoje)
# Leva o app, a configuração da ArcelorMittal Planos (planos/), os scripts, os modelos de .env e a documentação. Não leva node_modules,
# builds, .env preenchidos, estado de instalação, tokens nem e-mails de pessoas: a checagem no fim recusa o pacote se achar.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VERSAO="${1:-$(date +%Y.%m.%d)}"
NOME="desafio-genie-planos-$VERSAO"
TMP="$(mktemp -d)"; DEST="$TMP/$NOME"
mkdir -p "$DEST" "$ROOT/dist"

( cd "$ROOT/app/desafio-genie" && npm run typecheck >/dev/null )

rsync -a --exclude node_modules --exclude /desafio-genie/dist --exclude /desafio-genie/client/dist --exclude /desafio-genie/.databricks \
  --exclude /desafio-genie/.env --exclude /desafio-genie/tsconfig.tsbuildinfo --exclude '*.log' --exclude .DS_Store "$ROOT/app/" "$DEST/app/"
rsync -a --exclude .DS_Store --exclude __pycache__ --exclude "fontes/*.pdf" --exclude "fontes/*.html" --exclude "*-teste.json" "$ROOT/planos/" "$DEST/planos/"
rsync -a --exclude .DS_Store "$ROOT/docs/" "$DEST/docs/"
mkdir -p "$DEST/dados" "$DEST/scripts" "$DEST/lembretes" "$DEST/install"
cp "$ROOT/dados/gerar_dados.py" "$ROOT/dados/planos.json" "$DEST/dados/"; cp -R "$ROOT/dados/setores" "$ROOT/dados/traducoes" "$DEST/dados/"
cp "$ROOT"/scripts/{criar_genie.py,criar_agente_planos.py,gerar_acessos_planos.py,run_sql.py,registrar_whisper.py,whisper_model.py} "$DEST/scripts/"
cp "$ROOT"/lembretes/*.py "$DEST/lembretes/"
cp "$ROOT"/{instalar.sh,install.sh,deploy.sh,uninstall.sh,INSTALL.md,README.md} "$DEST/"
cp "$ROOT/install/planos.env.exemplo" "$DEST/install/"

# Nothing personal or secret may leave in the package.
if grep -rIl -E "dapi[0-9a-f]{20,}|dose[0-9a-f]{20,}|xox[bpa]-[A-Za-z0-9-]{10,}|sk-[A-Za-z0-9]{20,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}|-----BEGIN" "$DEST" --exclude-dir=node_modules \
   || grep -rIni -E "[a-z0-9._-]+@databricks\.com" "$DEST" --exclude-dir=node_modules | grep -vi "no-reply@databricks.com" ; then
  echo "O pacote contém token ou e-mail interno nos arquivos acima: corrija antes de entregar." >&2; exit 1
fi
# The ArcelorMittal Planos package is ArcelorMittal only: no word of the other customer installs.
if grep -rIniw -E "nexa|motiva|votorantim|vcimentos|vcsa|cba|scania|motz|ioasys" "$DEST" --exclude-dir=node_modules; then echo "O pacote cita outro cliente nos arquivos acima: corrija." >&2; exit 1; fi
# The ArcelorMittal Planos package names no AMS-only term: the company is "ArcelorMittal Planos". Bare "Sistemas" is generic in the
# sector files (e.g. "Sistemas de arrecadação"), so only the AMS forms are refused: "ArcelorMittal Sistemas", "Sistemas SAP", any "AMS" (also in group names), "ams_"/"ams-"/"ams." names, and the people of the former install.
if grep -rIn -E "ArcelorMittal Sistemas|Sistemas SAP|AMS|(^|[^A-Za-z])ams([^A-Za-z]|$)|Raquel|Pitella|Piantoni|Raphael Silva" "$DEST" --exclude-dir=node_modules --exclude-dir=.git; then echo "O pacote cita termos da ArcelorMittal Sistemas (AMS) nos arquivos acima: corrija." >&2; exit 1; fi
# Nothing of the internal Databricks test workspace nor internal usage numbers either.
if grep -rIni -E "fevm|process_discovery" "$DEST" --exclude-dir=node_modules || grep -q '"uso_demo"' "$DEST/dados/planos.json"; then echo "O pacote cita o ambiente de teste interno ou números internos nos arquivos acima: corrija." >&2; exit 1; fi
find "$DEST" -name '*.env' ! -name '*.exemplo' | grep . && { echo "O pacote contém .env preenchido: corrija." >&2; exit 1; } || true
rm -f "$ROOT/dist/$NOME.zip"
( cd "$TMP" && zip -qr "$ROOT/dist/$NOME.zip" "$NOME" )
rm -rf "$TMP"
echo "dist/$NOME.zip ($(du -h "$ROOT/dist/$NOME.zip" | cut -f1))"
