# Desafio Genie ArcelorMittal Planos

App Databricks (Databricks Apps + AppKit) do **Desafio Genie** da ArcelorMittal Planos: a jornada "Seus dados", em que cada colaborador encontra os próprios dados no Genie One, pergunta ao agente "ArcelorMittal em números", sobe uma planilha ou usa um arquivo do SharePoint e, no fim, grava um **Genie Pitch** avaliado por uma banca de IA, com a banca de IA padrão (sem persona) no treino.

Este repositório é só da ArcelorMittal Planos. O produto genérico (outras contas) fica em outro repositório e não recebe estas mudanças.

## Fases e datas

| Fase | Datas (padrão) | O que a pessoa faz |
|---|---|---|
| Fase 1 · Seus dados no Genie | até 24/12/2026 | 4 passos: pergunta ao Genie One, pergunta ao ArcelorMittal em números, encontra os próprios dados (área, planilha ou SharePoint) e se inscreve no pitch |
| Intervalo | 25/12 a 04/01 | Treina o pitch (sem nota) |
| Fase 2 · Genie Pitch | 05/01 a 27/01/2027 | Grava o pitch com a tela do Genie One; vale a maior nota |
| Resultado e prêmios | 27/01, prêmios em até 15 dias | Top 200 do ranking: camiseta. Top 10: mochila, garrafa térmica e curso de 4 h, além da camiseta |

Meta do programa: 200 pessoas usando o Genie em dezembro e em janeiro, com 200 inscrições no Genie Pitch na Fase 1 (até 24/12).

As datas mudam sem publicar o app de novo: Embaixadores → Calendário.

## O que tem aqui

| Pasta | Conteúdo |
|---|---|
| `app/desafio-genie` | O app (servidor Express em TypeScript, cliente React, testes) |
| `planos/` | Configuração da ArcelorMittal Planos: áreas e schemas (`areas.json`), marca (logo da ArcelorMittal), foto do prêmio, dados públicos do "ArcelorMittal em números" (`planos-geral/`), definição do agente (`agente-planos-em-numeros.json`) e o gerador da configuração (`gerar_config_planos.py`). O SQL de acessos (`acessos.sql`) é gerado aqui. |
| `dados/` | `planos.json`: nome da empresa, embaixadores (vazio), áreas com a meta de cada uma, canal do Teams e a meta de pessoas |
| `install/` | Modelo do `.env` da instalação: `planos.env.exemplo` |
| `scripts/` | `criar_agente_planos.py`, `gerar_acessos_planos.py`, `empacotar-planos.sh`, `registrar_whisper.py` e `whisper_model.py` (criam o Whisper da transcrição) e os utilitários do instalador |
| `lembretes/` | Alerta diário de prazos (Databricks SQL Alert para o Teams) |
| `docs/` | Documentação da ArcelorMittal Planos (abaixo) |
| `.claude/agents/` | Dois revisores automáticos: UX (`revisor-ux`) e engenharia (`auditor-databricks-app`) |
| `tasks/` | Status da ArcelorMittal Planos, auditoria da versão base e relato do conector |
| `databricks.yml`, `Instalar.py`, `Whisper.py` | Kit de instalação pelo workspace (job "Desafio Genie Planos · instalar" e o Whisper), sem nada na máquina de quem instala |
| `install/planos-cliente.env` | Valores padrão da instalação pelo workspace (catálogo, grupo, Whisper `planos-stt`, modelos) |
| `scripts/instalador_planos.py` | Funções puras do instalador do notebook (SQL de acessos, views do sistema, app.yaml, alerta) |

## Instalar pelo workspace (sem máquina local)

Antes, para saber se o workspace alcança o Hugging Face, o PyPI e o GitHub, rode o job **Desafio Genie Planos · teste de rede** (notebook `TesteRede`, não instala nada).

Use este caminho quando a instalação deve sair de dentro do workspace da ArcelorMittal Planos.

1. **Workspace → Create → Git folder** com a URL deste repositório.
2. Abra o `databricks.yml`, clique em **Deploy** e rode o job **Desafio Genie Planos · instalar** em *Bundle resources* (▶). Campos vazios usam `install/planos-cliente.env`; o que você preencher no job tem prioridade.
3. O notebook `Instalar.py` roda no serverless: cria o schema e o "ArcelorMittal em números", o agente Genie, o Lakebase, o app (com o client compilado, que vai no repositório), as permissões e o alerta de prazos. Se o endpoint `planos-stt` não existir, roda o notebook `Whisper.py`, que registra o Whisper em CPU.
4. No fim, o notebook mostra a URL do app e a lista **Pendências**: o que pede outro admin (GRANTs que o instalador não pode dar, views das tabelas de sistema, EXECUTE no Unity Gateway), com o comando exato.
5. Para atualizar, rode o job de novo: a instalação é idempotente e não apaga os dados das pessoas.

Sem Git (rede bloqueia o GitHub): gere o zip com `scripts/empacotar-kit.sh <pasta> <versao>` e faça Workspace → Import; depois abra o `Instalar` e rode **Run all**.

Os valores padrão são os de `install/planos-cliente.env`. A instalação pelo CLI (`install.sh`) continua igual e está descrita em [INSTALL.md](INSTALL.md).

## Documentação

| # | Documento | Para quem |
|---|---|---|
| 01 | [Instalação passo a passo](docs/01-instalacao.md) | Time de dados da ArcelorMittal e SA |
| 02 | [Dados e acessos](docs/02-dados-e-acessos.md) | Time de dados (catálogo, schemas, GRANTs) |
| 03 | [Conectores MCP e SharePoint](docs/03-conectores-mcp-e-sharepoint.md) | Admin do Microsoft 365 / Entra ID e admin Databricks |
| 04 | [Componentes Databricks](docs/04-componentes-databricks.md) | Modelos hospedados e o Whisper (`planos-stt`), AI Gateway, Genie, Lakebase e a banca do pitch |
| 05 | [Operação dos embaixadores](docs/05-operacao-embaixadores.md) | Embaixadores do programa |
| 06 | [Kit de comunicação (pt e en)](docs/06-comunicacao.md) | Comunicação e embaixadores |
| 07 | [Privacidade e textos aprovados](docs/07-privacidade.md) | Jurídico e embaixadores |

## Funções do app

- **Linha de base e ganho:** a inscrição no Genie Pitch pede indicador, linha de base e meta; o pitch avalia contra esses números; a aba Ganhos mostra o ganho estimado e o custo do warehouse da área.
- **Custo visível e uso consciente:** o custo de cada pergunta aparece para todos (em reais, por padrão), com o cartão "Uso consciente" no início.
- **Limite diário de perguntas** por pessoa (embaixadores não têm limite), com o aviso no chat e a lista de quem bateu no limite.
- **Salas de Genie (somente leitura):** inventário das salas que o embaixador vê, com uso de 30 e 90 dias e sugestão do que revisar ou arquivar.
- **Pedido de workshop:** horas por semana hoje e meta de horas.

Logo: só o logo da ArcelorMittal (`MARCA_LOGO`), no cabeçalho e no início. Não há logo de unidade. A banca do pitch é a banca de IA padrão, sem persona e sem foto. Detalhes e variáveis de instalação: docs/05 e docs/01. Limites da plataforma e modelos: docs/04.

## Pacote para o cliente

```bash
scripts/empacotar-planos.sh 1.0        # gera dist/desafio-genie-planos-1.0.zip
```

Para a instalação pelo workspace (Import do zip, notebook `Instalar`), o kit sai com `scripts/empacotar-kit.sh <pasta> <versao>`, com as mesmas checagens.

O script recusa o pacote se houver token, e-mail interno ou nome de outro cliente. Os PDFs de `planos/planos-geral/fontes/` não entram no zip.

O zip não leva `node_modules`, `.env` preenchido, tokens nem e-mails internos.

## Desenvolvimento

```bash
cd app/desafio-genie && npm ci
npm run typecheck && npm run lint && npx vitest run
./deploy.sh install/planos.env         # republicar depois de uma mudança
```

Origem: repositório criado em 15/12/2026 a partir da versão base do Desafio Genie, adaptado para a ArcelorMittal Planos (sem ADI, banca de IA padrão, sem persona).
