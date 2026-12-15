# 05 · Operação dos embaixadores

A aba **Embaixadores** só aparece para quem está na lista de embaixadores. Esta versão não traz embaixadores fixos: a variável `EMBAIXADORES` (em `install/planos-cliente.env` ou no job) e o campo `embaixadores` de `dados/planos.json` ficam vazios. Preencha na instalação, com os e-mails separados por vírgula. Outros podem ser incluídos depois no próprio app, pela aba Equipe.

## Abas

| Grupo | Aba | Para quê |
|---|---|---|
| Acompanhar | Desafio Seus dados | Os 4 passos por área, inscrições, pitches avaliados, resultados contados, interesse na próxima rodada de workshops, CSVs e "Avisar quem está atrasado" |
| | Participantes | Cada pessoa, os passos feitos, o tema do pitch e o número de perguntas |
| | Uso do Genie | Quem usou o Genie no mês (meta de pessoas ativas, histórico, quem usa e não está no programa) e quem atingiu o limite de perguntas hoje |
| | Perfis e custo | Ocasional, regular e intenso; custo de warehouse por pessoa; projeção |
| | Ganhos | Cada caso do Genie Pitch: indicador, linha de base, meta, ganho estimado e R$ por mês; totais por área com o custo do warehouse |
| | Salas de Genie | Salas que o seu login vê, com o uso nos últimos 30 e 90 dias e a classificação (manter, revisar, candidata a arquivar). Só leitura |
| Conteúdo | Perguntas | Todas as perguntas da jornada (Genie One, ArcelorMittal em números Chat e Agente) e o que cada resposta usou |
| | Pitch | Ranking, transcrição, avaliação, **resumo de cada pitch** (problema, resultado, valor, maturidade, oportunidade, próximo passo), painel de treinamentos e projetos pedidos, anulação |
| | Vídeos | Vídeos da área Aprenda: ocultar, adicionar e **ordenar** com as setas |
| Configurar | Calendário | Datas da jornada e **modo teste** |
| | Equipe | Incluir e remover embaixadores |
| | Personalização | Logo, cor e recado no topo do Início; custo e moeda; câmbio; valor da hora (R$); limite de perguntas por pessoa e dia |

## Calendário e modo teste

- As datas valem para todo mundo em até 1 minuto, sem republicar o app. O app pede confirmação antes de salvar.
- **Modo teste:** pitches oficiais gravados com ele ligado recebem nota e resumo, mas ficam **fora do ranking e dos contadores** (aparecem como "Teste (fora do ranking)").
- Para testar o pitch antes de 05/01: ligue o modo teste, clique em "Preencher para abrir o pitch hoje", salve, grave e, no fim, "Voltar às datas da instalação" (desliga o modo teste junto).
- O regulamento, o FAQ e o alerta do Teams continuam com as datas oficiais.

## Avisos de prazo

**Automático (Teams):** o alerta diário (9h, America/Sao_Paulo) posta no canal do programa (`Genie Planos`) nos dias:

| Dia | Aviso |
|---|---|
| 21/12 | Faltam 3 dias para a Fase 1 fechar |
| 24/12 | Último dia da Fase 1 |
| 05/01 | O Genie Pitch abriu |
| 22/01 | Faltam 5 dias para o pitch fechar |
| 27/01 | Último dia do pitch e resultado |

Para criar: a TI cria o destino Microsoft Teams no Databricks; ponha o id em `DESTINO_ALERTA=dest:<id>` e rode `./install.sh install/planos.env` (ou `python3 lembretes/criar_alerta_jornada.py <perfil> <warehouse> <url do app> dest:<id>`).

**Direto:** Desafio Seus dados → "Avisar quem está atrasado": copia os e-mails de quem não terminou a Fase 1 ou não se inscreveu, e um texto pronto para o chat do Teams.

## Pedidos de workshop

O cartão "Quero um workshop para a minha área" (Início e Meus dados) registra o interesse de cada área. Os pedidos vão para o CSV "Interesse na próxima rodada de workshops", na área Embaixadores. Use esse CSV para montar o calendário de workshops de 2027 com a Databricks.

## Pitches

- Vale a maior nota de cada pessoa. Empate: quem chegou primeiro.
- O resumo de cada pitch oficial é gerado pela mesma IA da banca logo depois da avaliação. "Gerar resumos que faltam" completa os antigos.
- "Resumo dos pitches (CSV)": nome, e-mail, área, nota, caso, problema, resultado, dados, ferramentas, valor, maturidade, oportunidade e próximo passo, para o contato depois do programa e o plano de treinamentos e projetos de 2027.
- Anular: abra o pitch, escreva o motivo (a pessoa vê) e anule. Vale a próxima maior nota.

## CSVs

Todos têm nome e e-mail e só embaixadores baixam (o servidor recusa os demais). As células são protegidas contra fórmulas no Excel.

## Linha de base e ganho (Genie Pitch)

- Na inscrição, o bloco opcional "Como vamos medir o ganho" pede o indicador, a unidade (horas por semana, reais por mês, percentual ou outra), a linha de base de hoje, e a meta. Sem linha de base, o app avisa que o pitch pontua menos: sem nenhum número, a nota do critério de resultado fica em até 50.
- O pitch avaliado recebe esses números como contexto. O resumo de cada pitch traz `ganho_estimado` (valor, unidade e de onde saiu a estimativa), que aparece no CSV de resumos.
- **Ganhos:** o ganho estimado vem do último pitch avaliado com resumo. Para virar R$ por mês, horas por semana usam o valor da hora de Personalização (semanas por mês: 52 / 12) e reais por mês valem como estão. Percentual e outra não viram R$.
- O custo da área é o warehouse do mês (o mesmo cálculo da aba Perfis e custo), em reais pelo câmbio, até hoje: enquanto o dia 28 não chegou, o mês aparece como parcial. "Ganho estimado por R$ 1 de warehouse no mês" só aparece quando há ganho em R$ e custo lido, e considera todas as perguntas da área. O preço do Genie não entra nessa conta. A leitura do custo fica em cache por 15 minutos.
- Pedido de workshop: horas por semana hoje e meta de horas entram no CSV "Interesse na próxima rodada de workshops".

## Uso consciente e limite de perguntas

- Todos veem o custo de cada pergunta (`CUSTO_VISIVEL`, em reais com `MOEDA_PADRAO=BRL`). Personalização muda isso para todo o programa.
- O início mostra o custo médio de uma pergunta no mês, lembra que o warehouse já é cobrado e que o Genie One passa a ser cobrado em fevereiro de 2027, dá três dicas para perguntas boas e leva a "Minhas perguntas", com o custo de cada uma.
- **Limite diário:** `LIMITE_PERGUNTAS_DIA` (padrão 30; 0 = sem limite) vale por pessoa e por dia, para as perguntas ao Genie One e ao agente "em números". Embaixadores não têm limite. Quem chega ao limite recebe um aviso e a tentativa não é enviada ao Genie, então não custa nada. Embaixadores veem em "Uso do Genie" quem bateu no limite hoje.
- O limite cobre só as perguntas feitas pelo app. Os demais controles ficam na plataforma (docs/04, "Limites e budget").

## Salas de Genie

- A lista traz as salas que o seu login vê, com perguntas e pessoas nos últimos 30 e 90 dias e a data do último uso.
- Classificação: **manter** (uso nos últimos 60 dias); **revisar** (sem uso há mais de 60 dias); **candidata a arquivar** (sem uso em 90 dias, ou nome com teste, cópia, v1, v2, old ou antigo e sem uso há 60 dias). É uma sugestão para o dono da sala decidir.
- A tela não altera nem apaga nenhuma sala. Baixe o CSV para levar a lista para a equipe que cuida de cada sala.
- Se a tela avisar que o uso não pôde ser lido, veja docs/02 (view sys_genie_audit com a coluna genie_space_id).

## Revisores automáticos

Em `.claude/agents/` há dois revisores para usar com o Claude Code: `revisor-ux` (Product Designer e UX) e `auditor-databricks-app` (engenharia, dados e segurança). A auditoria de 06/12/2026 é da versão base e está em `tasks/auditoria-2026-12-06.md`.
