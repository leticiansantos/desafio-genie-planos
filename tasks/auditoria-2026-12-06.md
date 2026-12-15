# Auditoria do Desafio Genie (06/12/2026)

Auditoria do ramo de cliente da versão base, na jornada "dados", feita pelos agentes `revisor-ux` e `auditor-databricks-app`. Os dois só leram o código: não alteraram nada nem rodaram o app. Conferi por amostra os itens marcados com ✔ direto no código, e todos procedem.

**Esforço:** P é pequeno, M é médio e G é grande.

## Alto
| # | Área | Problema | Onde | Correção | Esforço |
|---|---|---|---|---|---|
| E1 ✔ | Segurança | Uma planilha .xlsx de 20 MB pode se expandir para vários GB ao ser aberta (zip bomb) e derrubar o app | `server/xlsx.ts:26`, `:64-66` | Limitar o tamanho descompactado (`inflateRawSync` com `maxOutputLength` de 50 MB), ignorar células além do limite do Excel e travar em 2 milhões de células | P |
| E2 ✔ | Dados | Planilhas muito longas estouram a pilha ("Erro interno"). A leitura também trava o servidor para todos enquanto processa | `shared/planilhaNormal.ts:125`, `server/planilha.ts:112-230` | Trocar `Math.max(...)` por `reduce`; em seguida, tirar a leitura do fluxo principal (worker) ou baixar o limite | P/M |
| E3 ✔ | Lógica | Uma queda de rede ao enviar a pergunta deixa o chat do Genie One em "trabalhando" para sempre | `client/src/pages/Dados.tsx:203` | Proteger o envio com try/catch, mostrar o erro com "Tentar de novo" e, em `api.ts`, devolver `{ ok:false }` em vez de lançar erro | P |
| E4 ✔ | Lógica | Pitch: trechos de áudio que falham são ignorados (a nota sai sem eles), o microfone fica aberto se a rede cair e a tela pode ficar presa em "avaliando" | `client/src/pages/Pitch.tsx:228-237`, `:175`, `:190` | Checar `r.ok`, avisar quando faltar trecho, fechar o microfone quando houver erro e colocar tempo limite | P |
| E5 ✔ | Performance | Qualquer ação de qualquer pessoa apaga o cache do ranking, que então é recalculado lendo 6 tabelas inteiras. O ranking do pitch não tem cache | `server/missoes.ts:575`, `:215-268`, `:1011` | Deixar o cache expirar sozinho (20 s) e criar o índice `pitch_ranking_ix` | M |
| U1 ✔ | UX | A FAQ diz "até 5" tabelas por planilha, mas o app aceita 10 | `i18n/textos/jornada.ts` (`faq3r`) | "Cada tabela da planilha vira uma tabela no Databricks (até 10 por arquivo)" | P |
| U2 ✔ | UX | Com pop-up bloqueado, o "Conectar" não faz nada ou fica dizendo "na janela que abriu" | `components/Conectores.tsx:41-43`, `MinhasPlanilhas.tsx:177` | Se a janela não abrir, mostrar "O navegador bloqueou a janela de login. Permita pop-ups deste site e clique em Conectar de novo." | P |
| U3 | UX/Jurídico | Consentimento do pitch contraditório (diz que a tela não é gravada, mas guarda a descrição) e uso do resumo sem caixa de aceite | `i18n/textos/pitch.ts` (`passo3a/b`), `InscricaoPitch.tsx:93` | Texto coerente e uma caixa obrigatória na inscrição (validar com o jurídico da versão base) | P |
| U4 | UX/Jurídico | A promessa de que "ninguém" vê a planilha esconde a exceção dos administradores entre parênteses | `jornada.ts` (`faq2r`), `dados.ts` (`planilha.texto`) | "Só você vê a sua planilha. Quem administra o workspace tem acesso técnico, como em qualquer dado corporativo." | P |
| U5 | UX | O quadro de prêmios provavelmente fica apertado no celular | `pages/InicioJornada.tsx:157-185` | Ocupar as 2 colunas no celular (`col-span-2 md:col-span-1`), confirmado com um print em 390 px | P |
| U6 | UX | Jargão e inglês para o participante: "Catálogo → system → ai", "ontologia", "warehouse", "Consulta SQL", "Pages" | textos em `jornada.ts`, `dados.ts`, `pitch.ts` | Trocar pelas frases simples propostas no relatório (ex.: "peça ao time de dados para revogar") | P |

## Médio
- **E6 Segurança:** os CSVs dos embaixadores aceitam células que começam com `=`, `+`, `-` ou `@` (injeção de fórmula), em `genieOne.ts:252` e `:306`, `jornada.ts:346`, `pitch.ts:388`. Usar uma função `celCsv` única. P.
- **E7 Segurança:** mensagens técnicas do Genie e do SQL chegam à tela (`genieOne.ts:84`, `:101-103`, `:123`). A tela deve receber uma mensagem amigável e o detalhe ir só para o log. P.
- **E8 Segurança:** o app tem SELECT amplo em `system.access.audit` e `system.query.history` (`install.sh:197-199`). Avaliar dar acesso só por uma view filtrada. M.
- **E9 Segurança:** volume e tabela da planilha usam só a parte do e-mail antes do @ (`planilha.ts:40` e `:51`), então pessoas homônimas de domínios diferentes colidem. Somar um hash do e-mail completo. P.
- **E10 Dados:** `/api/jornada/andamento` lê tabelas inteiras a cada abertura da aba. Agregar no SQL (`GROUP BY email`). M.
- **E11 Dados:** `/api/minhas-perguntas` calcula os totais do mês só sobre as últimas 200 perguntas (`missoes.ts:805-812`), então quem passa de 200 vê números errados. Calcular os totais no SQL. P.
- **E12 Dados:** `perfis-custo` não tem cache (`usoGenie.ts:282`). Cache de 15 min por mês. P.
- **E13 Dados:** a resposta do Genie One é consultada a cada 2,5 s por até 10 min, e cada consulta grava de novo (`Dados.tsx:179`, `genieOne.ts:173`). Espaçar as consultas aos poucos (backoff) e gravar uma vez só. P.
- **E14 Lógica:** as escritas no calendário antigo das missões usam a data simulada (`missoes.ts:1076`, `:1106`, `:1127`, `:1140`). Devem usar a data real. P.
- **E15 Lógica:** um pitch fica preso em "avaliando" se o app reiniciar (`pitch.ts:305`). Liberar depois de 5 min. P.
- **E16 Lógica:** se a pessoa fechar a aba no modo Agente, a resposta não é gravada (`agente.ts:30`) e ela pode perder o passo 2. M.
- **E17 Lógica:** o setup grava a configuração antes de checar se já há uma em andamento (`missoes.ts:633`). Só se usa no modo wizard. P.
- **U7 UX:** quatro textos em espanhol ficaram em português ("resultados contados" e variações). P.
- **U8 UX:** as datas de Início, Topo e Convite estão escritas direto no texto ("05/01", "27/01", "35 casos") e não acompanham a aba Calendário. Trocar por variáveis. P.
- **U9 UX:** as faixas do ranking são ambíguas e a própria linha da pessoa só se distingue pela cor. Usar "Abaixo desta linha: sem camiseta" e um selo "Você". P.
- **U10 UX:** botões pequenos no celular (chips com cerca de 24 px, "Conectar" h-7) e textos de 10 a 11 px. Usar no mínimo 44 px (`min-h-11`). P.
- **U11 UX:** no celular, os exemplos de pergunta ficam abaixo do chat. Mostrar chips acima do campo. M.
- **U12 UX:** botões desabilitados sem dizer por quê (Perguntar, Enviar da pesquisa, Confirmar inscrição). Mostrar "Falta: …" acima do botão. P.
- **U13 UX:** a inscrição é longa, fica dentro do Início e não tem `label` ligado aos campos. Usar `Label htmlFor`, mostrar o "Falta:" acima do botão e, no celular, abrir em painel próprio. M.
- **U14 UX:** acessibilidade. Faltam `htmlFor` em Cadastro e CadastroCaso e `aria-pressed` nos filtros e nas notas de 0 a 10, e há `aria-label` sem `role`. P.
- **U15 UX:** na Calendário, "Abrir o pitch hoje" parece aplicar na hora (só preenche o formulário), e "Salvar" não pede confirmação. Ajustar o rótulo e pedir confirmação; depois, um modo teste que não conta no ranking. P/M.
- **U16 UX:** "Sair sem avaliar" e "Encerrar pitch" se parecem. Trocar por "Cancelar esta tentativa (não conta)" e "Encerrar e avaliar". P.
- **U17 UX:** "Consumo estimado: alto" na vitrine, sem explicar o que significa para a área. Decisão de produto.

## Baixo (resumo)
- **Engenharia:**
  - interpolação do e-mail no comentário SQL do volume (`planilha.ts:132`);
  - limites contados sem transação (duplo clique);
  - `videos_ocultos` alterado sem atomicidade;
  - mês em UTC em `genieOne.ts:189`;
  - `NULLIF` em `usoGenie.ts:221`;
  - caches por e-mail sem limite (conectores e sessão MCP);
  - `CustoPergunta` busca dados depois de sair da tela;
  - `vivo.current` com StrictMode em `Dados.tsx:170`;
  - contador de "resumos feitos" impreciso;
  - `.gitignore` para `install/*.env`;
  - porta não explícita no `app.yaml` (conferir no log).
- **UX:**
  - "ao lado" vira "abaixo" no celular (Pitch);
  - "Tentar de novo" no erro do painel do Início;
  - aviso de tempo no envio de planilha grande;
  - erro genérico na área dos embaixadores;
  - texto da dúvida no Sobre quando não há embaixadores;
  - legenda dos símbolos "•" e "×" no histórico do pitch;
  - "Outra área" grava um espaço;
  - área como texto livre no CadastroCaso.

## Índices sugeridos (Lakebase)
```sql
CREATE INDEX IF NOT EXISTS pitch_ranking_ix ON <schema>.pitch (email, nota DESC, concluido_em) WHERE modo = 'avaliacao' AND status = 'avaliado' AND nota IS NOT NULL;
CREATE INDEX IF NOT EXISTS planilha_email_ix ON <schema>.planilha (email);
CREATE INDEX IF NOT EXISTS publicacao_email_status_ix ON <schema>.publicacao (email, status);
```

## Proposta de ordem
1. **Lote 1 (P, maior risco):** E1, E2 (reduce), E3, E4, U1, U2, E6, E9.
2. **Lote 2:** E5 e índices, E7, E11, E13, E14, E15, U6, U7, U8, U9, U12.
3. **Lote 3 (decisões e esforço M):**
   - textos jurídicos U3 e U4 (com a versão base) e U17;
   - E8, E10, E16;
   - celular U5, U10, U11 e U13;
   - modo teste do Calendário (U15).

## Aplicado em 06/12/2026 (lote 1 + celular, publicado, sem commit)
- E1 zip bomb (limite de 60 MB por parte descompactada, 2 milhões de células, mensagem amigável) · E2 reduce no lugar do spread · E9 hash do e-mail no volume e na tabela
- E3 chat do Genie One e `post/postJson` sem travar em falha de rede (mensagem "Sem conexão") · E4 pitch: trecho que falha é contado e avisado, microfone fecha se o início falhar, resultado com nova tentativa
- E6 `shared/csv.ts` (celCsv) nos 4 CSVs · U1 FAQ "até 10 por arquivo" (pt/en/es) · U2 pop-up bloqueado (BotaoConectar em 4 lugares)
- Celular (prints de 06/12): quadro de prêmios em 2 colunas, cabeçalho do chat sem quebrar o nome, botões de modo curtos, abas de Meus dados quebram linha, tabelas da resposta com rolagem lateral, faixa de prêmios do Ranking, chips e "Conectar" maiores

## Aplicado em 06/12/2026 (lote 2, publicado, sem commit)
- E5 ranking do pitch com cache de 15 s (limpo ao avaliar ou anular), escritas frequentes (chat, agente, sugestões, conectores, trechos) não limpam mais o cache geral; índices pitch_ranking_ix, planilha_email_ix, publicacao_email_status_ix
- E7 erros do Genie One com mensagem amigável (detalhe só no log) · E11 totais do mês sobre todas as perguntas · E13 consulta ao Genie One espaçada (2,5 s, 4 s, 7 s) e 2 falhas toleradas
- E14 calendário antigo grava com a data real · E15 pitch preso em "avaliando" liberado após 5 min (coluna avaliando_em)
- U6 jargão trocado (revogar, warehouse, ontologia, Consulta SQL, Pages, modelo de fala) · U7 espanhol · U8 datas e "35 casos" vindos das datas e da contagem · U9 faixas do ranking + selo "Você" · U12 "Falta: …" acima dos botões, dica de 3 letras no chat
- Aba "Minhas planilhas" (pt/en/es)

## Aplicado em 06/12/2026 (lote 3, publicado, sem commit)
- Textos jurídicos aprovados: aceite do pitch (não ficam guardados; transcrição e resumo; até 30 dias após o fim; Sair do programa) e privacidade da planilha (FAQ e envio)
- E8 views filtradas no schema do app (sys_genie_audit, sys_query_metricas sem texto do SQL); o app usa as views quando existem. REVOKE direto das tabelas de sistema pede admin da conta (comando impresso pelo install)
- E10 andamento agregado no Postgres (uma linha por pessoa) · E16 resposta do modo Agente gravada mesmo se a aba fechar (até 6 min)
- U15 Calendário: "Preencher para abrir o pitch hoje", confirmação ao salvar, modo teste (pitch oficial vira 'teste', com nota e resumo, fora do ranking e contadores)
- U13 rótulos ligados aos campos da inscrição · U17 "Consumo estimado" explicado (pt/en/es)
- U11 (exemplos perto do campo no celular): coberto pelos exemplos no chat vazio e pelas sugestões abaixo da última resposta
