# Estudos — controle de estudos das meninas

App Android que junta num lugar só o que hoje fica espalhado entre a agenda da escola, o app de notas, o portal de avaliações, os cadernos digitais e os grupos de WhatsApp.

## O que tem
- **Início**: um cartão por filha (próxima prova, pendências, matérias abaixo da média), o que vence hoje e amanhã e o que está atrasado.
- **Agenda**: provas, trabalhos, tarefas, eventos e avisos, com filtro por filha.
- **Notas**: tabela por matéria e bimestre, com a média e um alerta em vermelho abaixo da média mínima.
- **Recados**: no WhatsApp, segure a mensagem › Compartilhar › **Estudos**. O app encontra a data, a matéria, o tipo e a filha, e põe na agenda.
- **Escola**: botões que abrem direto os apps e sites da escola.
- **Cópia de segurança**: os dados ficam só no celular. Em ⚙︎ dá para salvar uma cópia (no Google Drive, por exemplo).

## Como sai uma versão nova
Cada envio para `main` faz o GitHub (Actions) compilar o APK e publicar em **Releases** como `v1.N`.
O app consulta a última versão sozinho e mostra, na tela inicial, **"Versão 1.N disponível › Instalar agora"**. A nova versão instala por cima e as anotações continuam.
