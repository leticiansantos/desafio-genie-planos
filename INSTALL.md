# Instalação rápida

**Sem máquina local (pelo workspace):** Workspace → Create → Git folder com a URL deste repositório → abra o `databricks.yml` → **Deploy** → rode o job **Desafio Genie Planos · instalar** (▶ em *Bundle resources*). Detalhes e o zip para quando o GitHub estiver bloqueado: [README.md](README.md#instalar-pelo-workspace-sem-máquina-local). O roteiro abaixo é o da instalação pelo CLI.

1. Leia [docs/04-componentes-databricks.md](docs/04-componentes-databricks.md) e faça o **Checklist de ativação** (modelos GPT-OSS e Llama 4 Maverick sem ADI, Whisper `planos-stt`, Genie One, Genie Agents, Lakebase, Apps).
2. Rode `planos/planos-geral/planos-geral.sql` (ou gere de novo com `planos/planos-geral/gerar_planos_geral.py`) e o SQL de acessos (`scripts/gerar_acessos_planos.py`), como em [docs/02](docs/02-dados-e-acessos.md).
3. Crie o agente: `python3 -I scripts/criar_agente_planos.py planos <warehouse_id> arcelor_planos_desafio_genie.planos_geral`.
4. Faça o consentimento do Microsoft 365 ([docs/03](docs/03-conectores-mcp-e-sharepoint.md)).
5. `cp install/planos.env.exemplo install/planos.env`, preencha e rode `./install.sh install/planos.env`.
6. Siga a conferência de [docs/01-instalacao.md](docs/01-instalacao.md).
