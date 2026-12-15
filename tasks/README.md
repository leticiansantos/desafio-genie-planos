# Tarefas e registros

- `auditoria-2026-12-06.md`: auditoria de UX e de engenharia da versão base (lotes 1 a 3 aplicados). Ela vale para a versão base, não para a configuração da ArcelorMittal Planos.
- `relato-conector-disconnect.md`: relato ao produto sobre o Disconnect do Genie One.

## ArcelorMittal Planos (status em 15/12/2026)

- Repositório criado em 15/12/2026 a partir da versão base do Desafio Genie, com a configuração em `planos/`. Áreas: as do setor aços planos (`planos/areas.json`, gerado por `planos/gerar_config_planos.py`). Sem bloco `banca`: o pitch usa a banca de IA padrão do app (sem persona, sem nome de pessoa e sem foto).
- Marca: só o logo da ArcelorMittal (`planos/marca.png`). Sem logo de unidade. Prêmio: a foto geral da camiseta (`planos/premio-camiseta.jpg`, da versão 6be6917).
- Modelos sem ADI: GPT-OSS 120B (banca e resumo), Llama 4 Maverick (telas, sugestões) e Whisper `planos-stt` (transcrição).
- Pendências:
  - embaixadores: `EMBAIXADORES` e o campo `embaixadores` de `dados/planos.json` estão vazios; preencher na instalação;
  - meta de 200 pessoas (`meta` em `dados/planos.json`) e metas por área (as do setor aços planos): a confirmar com a ArcelorMittal Planos;
  - dados públicos (`planos/planos-geral`): só o grupo e o Brasil, sem tabela sobre a empresa Planos (não há fonte oficial dessa parte); conferir a fonte de cada linha antes de publicar;
  - glossário das áreas e perguntas sugeridas: descrições gerais de cada área, a validar com a ArcelorMittal Planos;
  - nomes dos schemas das áreas (`planilhas_<área>`) são proposta;
  - workshop das áreas ainda não feito: o pedido "Quero um workshop para a minha área" vai para o CSV "Pedidos de workshop das áreas" (aba Embaixadores);
  - prints locais da tela do pitch ainda a fazer.
