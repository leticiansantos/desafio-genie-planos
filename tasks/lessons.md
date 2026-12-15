
## 03/12/2026 · Correções pedidas no teste da jornada

- **Elemento que ainda não existe:** um botão que decide o destino na hora de desenhar a tela ("o chat existe?") erra quando o alvo é desenhado depois dele. Regra: resolver o destino no clique.
- **Limite que tranca a pessoa:** a missão só conclui com o quiz certo, então o limite de 3 tentativas impedia concluir. Regra: nenhum limite pode impedir de concluir uma etapa obrigatória; testar o caminho do erro, não só o do acerto.
- **Data simulada:** o contexto carrega o /api/me uma vez, e trocar só o endereço não recarrega os dados. Regra: mudança de data simulada recarrega a página, com botão de confirmar (o seletor nativo dispara change a cada dígito).
- **Testar como a pessoa testa:** errar de propósito, voltar, trocar a data. Incluir esses caminhos no roteiro de verificação.
