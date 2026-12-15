# 07 · Privacidade e textos aprovados

**Nota de origem:** estes textos são o modelo de privacidade aprovado pelo jurídico em 07/12/2026 para o Desafio Genie, adaptado para a ArcelorMittal (troca do nome da empresa e remoção do que não se aplica, como os casos de workshop). Antes da publicação, precisam ser validados pelo jurídico e pelo time de privacidade da ArcelorMittal. Estão no app em português e inglês (`app/desafio-genie/client/src/i18n/textos/`). Qualquer mudança nesses textos precisa de nova aprovação.

## Prazo de guarda

Os dados do programa (cadastro, perguntas registradas, transcrições, avaliações e resumos dos pitches) ficam **até 30 dias após o fim do programa**. "Sair do programa" (menu da pessoa, no topo do app) apaga na hora tudo o que o app guarda da pessoa (cadastro, perguntas, pitches, avaliações, resumos e o registro das planilhas). As tabelas e os arquivos das planilhas ficam no Databricks da ArcelorMittal, no espaço privado da pessoa: para apagá-los, use antes Meus dados → Minhas planilhas → Excluir (ou o time de dados apaga o volume `u_<pessoa>`).

## Aceite do Genie Pitch (caixa de seleção antes de gravar)

> Entendo e concordo que, durante o pitch, o áudio e a tela compartilhada **não ficam guardados**. Ficam guardados no programa: a transcrição e um resumo do que eu disser e uma descrição em texto das telas que eu mostrar. Os embaixadores do programa na ArcelorMittal podem conferir as notas para organizar os próximos passos de workshops com a Databricks. Esses dados ficam até 30 dias após o fim do programa, e eu posso pedir a exclusão a qualquer momento em "Sair do programa".

Observação: o modelo aprovado dizia "um resumo do que eu disser". Ficou "a transcrição e um resumo" porque o app guarda a transcrição completa, que os embaixadores leem na aba Pitch. Se a ArcelorMittal preferir guardar só o resumo, o app precisa passar a apagar a transcrição depois de gerar o resumo.

## Uso do resumo do pitch (inscrição)

> Ao se inscrever, você concorda que a ArcelorMittal e a Databricks usem o resumo do seu pitch oficial para combinar próximos passos com você (treinamentos e projetos). Treinos não geram resumo.

## Privacidade da planilha

**FAQ ("Quem vê a minha planilha?")**

> Só você, pelo app e pelo Genie One. Ela fica num espaço seu no Databricks da ArcelorMittal, que as pessoas da sua área e das outras áreas não conseguem abrir. Como em qualquer sistema corporativo, a equipe que administra a plataforma de dados da ArcelorMittal tem acesso técnico a esse espaço para manter o serviço funcionando. Você pode apagar a planilha e as tabelas quando quiser, em Meus dados → Minhas planilhas → Excluir.

**Tela de envio**

> A planilha vai, com o seu login, para um espaço só seu no Databricks da ArcelorMittal e vira uma tabela que o Genie One consegue ler. Pessoas da sua área e de outras áreas não têm acesso a ela; só a equipe que administra a plataforma tem acesso técnico. Não suba dados pessoais de terceiros (CPF, salário, saúde) sem autorização da sua área.

## O que o app guarda e onde

| Dado | Onde | Quem vê |
|---|---|---|
| Cadastro (nome, área, camiseta e unidade da inscrição) | Lakebase do app | A pessoa e os embaixadores |
| Perguntas ao Genie One e ao ArcelorMittal em números (texto da pergunta, tabelas usadas, se usou o SharePoint) | Lakebase do app | A pessoa (histórico) e os embaixadores (aba Perguntas) |
| Planilhas e tabelas criadas | Volume e tabelas em `arcelor_planos_desafio_genie.planilhas_<área>` | Só a pessoa (e o acesso técnico da administração da plataforma) |
| Arquivos do SharePoint | Não são copiados: o Genie One lê no lugar, com o login da pessoa | Quem já tem acesso no SharePoint |
| Pedido de workshop para a área | CSV "Interesse na próxima rodada de workshops" (aba Embaixadores) | Os embaixadores (o download é só para embaixadores) |
| Pitch: áudio e tela | Não ficam guardados | Ninguém |
| Pitch: transcrição, descrição das telas, avaliação, resumo | Lakebase do app | A pessoa (a própria avaliação) e os embaixadores |
