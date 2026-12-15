# Relato (rascunho, não enviado): "Disconnect" do Genie One não revoga a credencial do conector

**Onde:** workspace FEVM fevm-process-discovery (7474659535953565), 06/12/2026, conector system.ai.google_drive.

**Passos**
1. Genie One → Customizations → Connectors → Google Drive → Connect (OAuth Google concluído).
2. No mesmo lugar, Disconnect. A tela volta a mostrar "Connect".
3. Com o mesmo usuário:
   - `GET /api/2.1/unity-catalog/mcp-services/system.ai.google_drive/user-credentials` → `provisioning_info.state = ACTIVE` (refresh token válido até 2126);
   - `POST /ai-gateway/mcp-services/system.ai.google_drive` com `tools/call google_drive_list_recent` → devolve os arquivos do Drive;
   - uma pergunta nova no Genie One ainda lê arquivos da pasta do Drive.

**Esperado:** Disconnect revoga (ou ao menos desativa) a credencial do usuário, e as chamadas via AI Gateway passam a responder "not connected".

**Observado:** só a tela do Genie One muda; a credencial continua ACTIVE e utilizável por apps e pelo próprio Genie One.

**Impacto:** o usuário acredita que desligou o acesso ao Drive, mas ele continua ativo (governança e confiança). Apps que mostram o status do conector ficam em desacordo com o Genie One.

**Pergunta:** isso é esperado (Disconnect = preferência da tela) ou é um bug? Qual o caminho recomendado para o usuário revogar de vez?
