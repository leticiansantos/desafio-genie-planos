# 02 · Dados e acessos

## Catálogo `arcelor_planos_desafio_genie` (nome proposto, a confirmar com a ArcelorMittal)

| Schema | O que tem | Quem lê |
|---|---|---|
| `planos_geral` | "ArcelorMittal em números": tabelas com dados públicos e oficiais da ArcelorMittal Brasil e do grupo (site da ArcelorMittal Brasil e RI do grupo) e o glossário das áreas do setor aços planos | Todos os participantes |
| `planilhas_<área>` (um por área, mais `planilhas_outras`) | Planilhas que cada pessoa sobe no app | Cada pessoa vê só as suas |
| Schemas de dados de cada área (`schemas_dados` em `planos/areas.json`) | Dados do lake da área, quando houver | Só o grupo da área |
| `desafio_genie` (variável `SCHEMA`) | Tabelas do programa criadas pelo instalador (dados de treino, calendário) | App e embaixadores |

**Fontes do `planos_geral`:** arquivos públicos guardados em `planos/planos-geral/fontes/`, com a lista de origem em `planos/planos-geral/fontes.md`:
- Relatório Anual 2025 da ArcelorMittal;
- Fact Book 2025 da ArcelorMittal;
- Relatório de Sustentabilidade 2025 da ArcelorMittal Brasil;
- Earnings Release do 3T26 da ArcelorMittal, com o segmento Brasil;
- Páginas públicas do site da ArcelorMittal Brasil (home, quem somos, nossos negócios e operações), copiadas em 07/12/2026.

O SQL é gerado por `planos/planos-geral/gerar_planos_geral.py <catalogo.schema>` e está em `planos/planos-geral/planos-geral.sql`. Quando sair um resultado novo (por exemplo o 4T26), baixe o arquivo para `planos/planos-geral/fontes/`, atualize a lista em `fontes.md`, gere o SQL de novo e rode no SQL Editor.

A ligação entre área e schemas está em `planos/areas.json` (`schemas_dados` e `schema_planilhas`), gerado por `planos/gerar_config_planos.py`. Os nomes dos schemas de área são proposta a confirmar com a ArcelorMittal. Áreas sem dados no lake usam o "ArcelorMittal em números" e as planilhas.

**Nomes dos schemas de planilha:** o padrão é `planilhas_<área>`, em que o identificador vem do nome da área (minúsculas, sem acento, caracteres que não são letra ou número viram `_`, no máximo 40 caracteres). Áreas sem schema próprio caem em `planilhas_outras`. Confira os nomes reais em `planos/areas.json`.


## Acessos (GRANTs)

Gerados por `scripts/gerar_acessos_planos.py` em `planos/acessos.sql`:

```sql
GRANT USE CATALOG ON CATALOG `arcelor_planos_desafio_genie` TO `<participantes>`;
GRANT USE SCHEMA, SELECT ON SCHEMA `arcelor_planos_desafio_genie`.`planos_geral` TO `<participantes>`;
-- para cada planilhas_<área>:
CREATE SCHEMA IF NOT EXISTS `arcelor_planos_desafio_genie`.`planilhas_<área>`;
GRANT USE SCHEMA, CREATE TABLE, CREATE VOLUME ON SCHEMA `arcelor_planos_desafio_genie`.`planilhas_<área>` TO `<participantes>`;
-- para cada schema de dados de área (quando houver):
GRANT USE SCHEMA, SELECT ON SCHEMA `arcelor_planos_desafio_genie`.`<área>` TO `<grupo da área>`;
```

**Por que as planilhas ficam privadas:** o grupo recebe só CREATE TABLE e CREATE VOLUME, **nunca** SELECT ou READ VOLUME no schema. O app grava com o login da pessoa (OBO), então ela é dona do volume `u_<pessoa>_<código>` e das tabelas que criou, e ninguém mais lê. O código no nome vem do e-mail completo, então pessoas com o mesmo nome em domínios diferentes não se misturam.

**Unity Catalog e o Genie One:** o Genie One e os agentes rodam com o login de quem pergunta. Ninguém vê, pelo app, dado que não veria direto no Databricks.

## Workshops e casos

A ArcelorMittal ainda não fez workshop com as áreas de negócio. Por isso esta instalação não tem casos de workshop: não há a aba "Resultados dos workshops" nem casos para pesquisar.

No lugar, o cartão **"Quero um workshop para a minha área"** (Início e Meus dados) recebe o pedido de cada área. Os pedidos caem no CSV "Interesse na próxima rodada de workshops", na área Embaixadores. Esse CSV alimenta o calendário de workshops de 2027.

## Grupo de participantes e escopos do app

- `PARTICIPANTES_GROUP`: o instalador dá CAN_USE no app, no warehouse e no Genie do programa. Use o grupo das áreas da ArcelorMittal Planos que vão participar.
- Escopos de usuário do app (`user_api_scopes`): `genie`, `ai-gateway`, `sql`, `files`. Na primeira vez, cada pessoa vê a tela de consentimento do app.

## Tabelas de sistema (aba Uso do Genie e Perfis e custo)

O app (service principal) **não recebe nenhum grant em tabela de sistema**. Ele lê quatro views mínimas, criadas pelo instalador no schema `<SCHEMA>_sistema` (por exemplo `desafio_genie_sistema`), que os participantes não leem:

| View | Origem | Para quê | O que expõe |
|---|---|---|---|
| `sys_genie_audit` | `system.access.audit` | Perguntas ao Genie por pessoa e por sala | Só eventos de pergunta ao Genie: data, e-mail, status, sala (`genie_space_id`, lido de `request_params` com `try_element_at`) |
| `sys_query_metricas` | `system.query.history` | Custo por pergunta e por pessoa (tempo das consultas) | Tempos e warehouse, sem o texto do SQL; a pessoa só nas consultas do Genie |
| `sys_billing_uso` | `system.billing.usage` | Quem usou o Genie One e os Genie Agents no mês, e o uso dos warehouses | Só Genie One, Genie Agents e warehouses; a pessoa só no uso do Genie |
| `sys_billing_precos` | `system.billing.list_prices` | Preço de tabela em dólar | Só `USD` |

Todas mantêm os nomes e a estrutura de colunas das tabelas de sistema (com as colunas reduzidas), então as consultas do app só trocam o nome da tabela.

**Filtro de workspace.** As views só trazem linhas de `workspace_id IN (...)`: os ids de `GENIE_USO_WORKSPACES` (só números, separados por vírgula) quando preenchido; senão o `GENIE_ONE_WORKSPACE_ID`. Esse id é obrigatório e numérico (no Azure, se vazio, o instalador o lê do endereço `adb-<id>.<n>.azuredatabricks.net`); sem id válido o instalador para antes de publicar.

**Quem cria as views.** Uma view roda com os privilégios do dono: quem instala precisa ter SELECT em `system.access.audit`, `system.query.history`, `system.billing.usage` e `system.billing.list_prices` (admin do metastore). O app recebe só USE SCHEMA no schema das views e SELECT nas quatro views. Se o instalador não tiver o acesso, ele termina com "Pronto com N pendências" e imprime o SQL exato (CREATE das views e GRANTs) para o admin rodar; depois rode o `install.sh` de novo. Até lá, as abas Uso do Genie, Perfis e custo e Salas de Genie, e o custo por pergunta, ficam sem dados.

**Instalações antigas.** O instalador revoga o SELECT direto que versões anteriores davam ao app nas quatro tabelas de sistema e apaga as views antigas do schema do programa. Se a revogação exigir um admin da conta ou do metastore, ele a lista nas pendências:

```sql
REVOKE SELECT ON TABLE system.access.audit FROM `<service principal do app>`;
REVOKE SELECT ON TABLE system.query.history FROM `<service principal do app>`;
REVOKE SELECT ON TABLE system.billing.usage FROM `<service principal do app>`;
REVOKE SELECT ON TABLE system.billing.list_prices FROM `<service principal do app>`;
```

**Aba Salas de Genie.** A lista de salas usa o login de quem abre a aba (escopo `genie`): cada embaixador vê as salas a que tem acesso. O uso por sala vem de `sys_genie_audit.genie_space_id`; se a instalação não trouxer a chave, a coluna vem vazia e a aba mostra o aviso de uso indisponível. Ponto em aberto: o criador da sala não é lido, porque a view só guarda eventos de pergunta.

Também é preciso CAN MONITOR no warehouse para o custo de cada pergunta (o instalador dá; se não puder, lista nas pendências).

**Pendências do instalador.** Todo GRANT ou permissão que o instalador não conseguir dar (grupo de participantes, embaixadores, service principal do app, alerta de prazos) não interrompe a instalação: aparece no fim, com o comando exato, em "Pronto com N pendências". Passe a lista a quem tem o acesso e rode `./install.sh` de novo; ele é idempotente.

## Recomendações de tabela

Nenhuma otimização (OPTIMIZE ou CLUSTER BY) é necessária: as tabelas do programa são pequenas, e as consultas pesadas são das tabelas de sistema, já filtradas por data e workspace.
