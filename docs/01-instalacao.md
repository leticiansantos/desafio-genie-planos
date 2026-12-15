# 01 · Instalação passo a passo

Roteiro para instalar o **Desafio Genie ArcelorMittal** (`desafio-genie-planos`) no workspace Azure Databricks da ArcelorMittal Planos. Leva de 1 a 2 horas com os acessos em mãos. Cada item com ☐ é uma conferência.

## 0. Quem precisa estar junto

| Papel | Para quê |
|---|---|
| Admin do workspace Databricks | Criar o app, o Lakebase, o warehouse, os endpoints de modelo (GPT-OSS 120B, Llama 4 Maverick), o Whisper `planos-stt` e dar os acessos. Não há ADI nesta instalação |
| Dono do catálogo `arcelor_planos_desafio_genie` (ou admin do metastore) | Criar `planos_geral`, os schemas de planilhas e de dados e os GRANTs (docs/02) |
| Admin da conta Databricks | Revogar o acesso direto às tabelas de sistema (docs/04) |
| Admin do Entra ID (Cloud Application Administrator) | Consentimento do conector Microsoft 365 (docs/03) |
| TI de colaboração | Destino do canal do Teams para o alerta (docs/05) |

## 1. Pré-requisitos na máquina de quem instala

- Databricks CLI 1.20 ou mais nova, Node 22+ com npm, Python 3, `zip` e `unzip`.
- Para criar o Whisper da transcrição (docs/04): Python 3.10 para criar o venv.
- `databricks auth login --host https://<url do workspace da ArcelorMittal Planos> --profile planos`
- ☐ `databricks current-user me --profile planos` responde com o seu e-mail.

## 2. Habilitar os componentes Databricks (docs/04)

Siga o **Checklist de ativação** de [04-componentes-databricks.md](04-componentes-databricks.md): modelos GPT-OSS 120B e Llama 4 Maverick (hospedados pela Databricks, sem ADI), o endpoint Whisper `planos-stt`, Genie One, Genie Agents, AI Gateway, Lakebase, SQL Warehouse serverless e Databricks Apps.

## 3. Dados e acessos no Unity Catalog (docs/02)

1. Crie as tabelas do "ArcelorMittal em números": rode `planos/planos-geral/planos-geral.sql` no SQL Editor (cria `arcelor_planos_desafio_genie.planos_geral` com as tabelas públicas da ArcelorMittal, ver docs/02).
2. Gere o SQL de acessos com o grupo dos participantes e revise:
   ```bash
   python3 -I scripts/gerar_acessos_planos.py "<grupo dos participantes>" > planos/acessos.sql
   ```
   Troque os `<grupo da área ...>` pelos grupos do Entra ID de cada área (quando as áreas tiverem dados no lake) e rode no SQL Editor.
3. ☐ Os schemas `arcelor_planos_desafio_genie.planilhas_<área>` e `planilhas_outras` foram criados pelo SQL de acessos.
4. ☐ O catálogo `arcelor_planos_desafio_genie` foi confirmado com a ArcelorMittal (nome proposto).

## 4. Agente "ArcelorMittal em números"

```bash
python3 -I scripts/criar_agente_planos.py planos <warehouse_id> arcelor_planos_desafio_genie.planos_geral
```

Guarde o `space_id` impresso e cole em `GENIE_GERAL_SPACE_ID` no `install/planos.env`. A definição do agente está em `planos/agente-planos-em-numeros.json`. ☐ Abra o agente no Genie e faça uma das perguntas de exemplo.

## 5. Conectores MCP e SharePoint (docs/03)

O admin do Entra ID faz o consentimento organizacional em `system.ai.microsoft_365`. ☐ Um usuário de teste conecta e encontra um arquivo do SharePoint.

## 6. Configurar e instalar o app

```bash
cp install/planos.env.exemplo install/planos.env     # preencha os <...> (warehouse, grupo, embaixadores, space_id, destino Teams)
./install.sh install/planos.env
```

O instalador, nesta ordem: cria o schema do programa e usa o agente "ArcelorMittal em números" como Genie do programa (passos 1 e 2), cria o Lakebase (3), gera e publica o app com os escopos de usuário (4), dá as permissões ao app e aos participantes, cria as views filtradas das tabelas de sistema (5) e cria o alerta de prazos (6). No fim mostra a URL do app.

Se `MODEL_STT_TIPO=whisper` e o endpoint definido em `MODEL_STT` não existir, o instalador para e pede que você crie o endpoint antes (docs/04). 
Para só republicar o app depois de uma mudança: `./deploy.sh install/planos.env`.

Variáveis de marca (no `planos.env`, já estão no exemplo): `MARCA_LOGO=planos/marca.png` (o logo da ArcelorMittal, no cabeçalho e no início) e `PREMIO_CAMISETA=planos/premio-camiseta.jpg` (foto do prêmio, versão geral). Não há logo de unidade nem foto da banca nesta versão.

Variáveis de custo e uso consciente (no `planos.env`, já estão no exemplo): `CUSTO_VISIVEL=1` (custo de cada pergunta visível a todos), `MOEDA_PADRAO=BRL` (reais, com o câmbio de Personalização) e `LIMITE_PERGUNTAS_DIA=30` (limite de perguntas por pessoa e dia; embaixadores não têm limite). Os três valem como padrão até os embaixadores salvarem a sua escolha em Personalização.

A view `sys_genie_audit` tem a coluna `genie_space_id` (aba Salas de Genie). Depois de atualizar uma instalação anterior, rode `./install.sh install/planos.env` de novo (é seguro repetir); sem a coluna, a aba mostra o aviso de como corrigir.

Se algum passo pedir um admin (por exemplo "Peça ao admin do metastore para rodar"), o instalador imprime o SQL exato: passe para quem tem o acesso e rode de novo.

## 7. Primeiro acesso

1. Abra a URL do app com um dos `EMBAIXADORES`. Não há wizard: a empresa, a marca, as áreas e a banca do pitch (padrão, sem persona) já vêm de `dados/planos.json` e `planos/`. O cadastro de cada pessoa (nome e área, com a opção "Outra" livre) acontece no Início.
2. Embaixadores → Calendário: confira as datas (Fase 1 até 24/12, Genie Pitch de 05/01 a 27/01/2027).
3. Embaixadores → Equipe: inclua os outros embaixadores.

## 8. Conferência antes de abrir para todos

- ☐ Início: o cadastro pede a área; depois aparecem os 4 passos, o chat do Genie One e o cartão "Quero um workshop para a minha área".
- ☐ Genie One responde a uma pergunta da área com o login da pessoa (e as sugestões aparecem abaixo da resposta).
- ☐ ArcelorMittal em números responde nos modos Chat e Agente, com a fonte em cada resposta (dados do grupo e do Brasil).
- ☐ Meus dados → Minhas planilhas: subir uma planilha, ver as tabelas, perguntar e excluir.
- ☐ Meus dados → SharePoint: aparece o OneDrive, a busca acha um arquivo e "Analisar com o Genie One" funciona.
- ☐ Genie Pitch com o **modo teste** (Calendário → Modo teste + "Preencher para abrir o pitch hoje" → Salvar): gravar um pitch, ver a transcrição, a nota e o resumo em Embaixadores → Pitch. Depois "Voltar às datas da instalação". Confira também se a transcrição (Whisper `planos-stt`) responde em tempo razoável; o primeiro pitch depois de um tempo parado pode demorar mais.
- ☐ Genie Pitch: a banca aparece como "a banca do Genie", com o ícone padrão (sem foto e sem nome de pessoa), o aviso fixo sob o palco (a nota é da banca de IA) e a abertura padrão.
- ☐ Embaixadores → Uso do Genie mostra o uso do mês (pode levar algumas horas para as tabelas de sistema atualizarem).
- ☐ Início: o cartão "Uso consciente" aparece depois do chat, com o custo médio e a data em que o Genie One passa a ser cobrado.
- ☐ Inscrição no Genie Pitch: o bloco "Como vamos medir o ganho" aceita linha de base, meta e validador; Embaixadores → Ganhos mostra o caso.
- ☐ Embaixadores → Salas de Genie lista as salas que o seu login vê, sem alterar nada.
- ☐ Embaixadores → Personalização: valor da hora (R$) e limite de perguntas por dia salvos; uma pessoa comum que passa do limite recebe o aviso no chat.

## Trocar datas, desinstalar, atualizar

- **Datas:** Embaixadores → Calendário (vale em até 1 minuto, sem republicar). Os textos do regulamento e do FAQ mostram as datas oficiais.
- **Atualizar a versão:** baixe o zip novo, copie o seu `install/planos.env` para dentro e rode `./deploy.sh install/planos.env`. O banco (Lakebase) é mantido.
- **Desinstalar:** `./uninstall.sh install/planos.env`.
