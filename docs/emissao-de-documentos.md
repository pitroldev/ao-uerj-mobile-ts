# Emissão de Documentos

Implementação nativa disponível em **Menu → Acadêmico → Emissão de Documentos**.

## Comportamento

- Consulta os tipos e ações disponibilizados pelo Aluno Online para a conta atual. A lista não é fixa: a [orientação oficial da DEPAAC](https://www.depaac.uerj.br/procedimentos-academicos-e-solicitacoes-digitais) informa que a disponibilidade depende da situação do aluno.
- **Um toque abre:** tocar num documento busca o PDF no portal e abre no [leitor](#o-leitor) do app. Se ele ainda não foi emitido, o mesmo toque emite. O portal reutiliza a via vigente enquanto ela estiver válida.
- **A linha de baixo** diz como o documento está: "Toque para emitir", "Válido até 12/03/2027", "Vence em 9 dias" (a partir de 14 dias), "Venceu em…", "Emitido hoje" ou "Indisponível no momento". O "· no aparelho" marca o que está guardado.
- **Os três pontos** têm o resto:
  - **Compartilhar** abre a lista de apps do celular. Cancelar permite tentar de novo sem outra emissão. A abertura da lista não comprova envio ou salvamento pelo destinatário.
  - **Guardar no aparelho** deixa o PDF cifrado no cofre e abre sem internet. Cabem 5 por conta: o mais antigo sai, com aviso. Um documento vencido não é guardado.
  - **Atualizar** exclui a via do portal e emite outra, com os dados de hoje; a cópia guardada também é trocada. Não aparece quando o portal tem duas versões do mesmo tipo, porque excluir uma não deixa emitir outra.
  - **Excluir** pede confirmação e diz que não dá para desfazer. A cópia guardada sai junto.
- **Guardados no aparelho** lista as cópias de versões que não estão mais no portal, ou todas quando a lista do portal não carregou.
- Antes de excluir, o adaptador consulta a revisão atual e recusa excluir uma versão diferente da selecionada; depois, relê o catálogo para confirmar o resultado. "Atualizar" passa pelas mesmas conferências antes de emitir. Se a via antiga saiu e a nova não veio, o app diz isso, e a linha volta para "Toque para emitir".
- Conforme as instruções do portal, emitir uma nova via também pode remover vias vencidas do mesmo tipo. Nenhuma exclusão de documento real foi feita durante o desenvolvimento.
- O PDF que veio do portal fica na memória da tela: abrir de novo ou compartilhar não faz outro pedido. Ele sai da memória quando o aluno muda de tela ou de conta.
- Uma ação no portal por vez. Sem conexão ou com o portal fora do ar, só abre o que já está no celular; erros permitem nova consulta.

## Integração

`modules/documents` define o modelo e as portas `DocumentsPort`, `DocumentPagesPort`, `DocumentSharingPort` e `SavedDocumentsPort`. A composição liga o adaptador autenticado do Aluno Online, os módulos nativos e o cofre, tanto no desenvolvimento quanto na produção. O app não gera PDFs para substituir os documentos do portal; só a [conta de demonstração](funcionalidades.md#conta-de-demonstração) tem um, "Documento fictício, sem valor".

Protocolo observado no portal em 16/10/2026:

1. Abrir o menu autenticado **Emissão de Documentos** usando a requisição da sessão.
2. Interpretar `formOpcao`, seus campos ocultos e as ações `enviarRequisicao`. O JavaScript do portal não é executado.
3. Consultar novamente o catálogo antes de cada ação e enviar `POST` com `requisicao`, `identificacaoDocumento`, `opcao`, `subOpcaoDocumento` e `_token` no corpo do formulário.
4. Na emissão/reimpressão, interpretar o `iframe` da resposta e baixar o PDF de `/tmp/` na mesma origem oficial e sessão. Validar assinatura `%PDF-`, marcador final `%%EOF`, MIME e limite de 20 MiB, preservando os bytes em base64.

Leituras usam a recuperação de sessão já existente. Solicitações `POST` não são repetidas automaticamente: uma resposta perdida pode ter sido processada pelo portal. O catálogo é atualizado após a tentativa, inclusive em caso de erro. Troca de identidade e cancelamento invalidam resultados pendentes; downloads aguardam qualquer renovação concorrente antes de usar a sessão.

O catálogo usa uma chave de query separada das informações acadêmicas persistidas. PDFs não entram no cache de queries/mutações. Compartilhar cria um arquivo de nome genérico no cache privado Android e concede acesso ao aplicativo escolhido; ele não é removido imediatamente porque o destinatário pode lê-lo após o seletor fechar. A limpeza posterior cabe ao sistema. Credenciais, tokens, identificações e conteúdo dos documentos não são registrados pela funcionalidade.

### O leitor

`src/pages/Documents/reader` mostra as páginas uma embaixo da outra, em pé ou deitado, com pinça e toque duplo para aproximar. Quem desenha as páginas é o módulo nativo `DocumentPages` (`src/specs/NativeDocumentPages.ts`): o PDF entra em base64, e cada página sai em JPEG.

- **Android:** o `PdfRenderer` do sistema, que só lê de um arquivo. O PDF passa por um temporário no cache privado, apagado assim que é aberto.
- **iPhone:** o PDFKit, direto da memória.
- Se o celular não souber mostrar o PDF (com senha ou com defeito, por exemplo), o leitor oferece "Abrir em outro app".

## Diagnóstico autenticado

Use `AO_MATRICULA` e `AO_PASSWORD` no `.env`, sem adicioná-lo ao Git:

```sh
pnpm diagnose:documents
pnpm diagnose:documents --reprint-existing
```

O primeiro comando apenas consulta o catálogo. A opção extra recupera somente um documento existente com validade futura, recusa mudar para uma emissão nova e nunca exclui documentos. A saída contém somente etapas, contagens, tamanho e MIME; nenhum PDF ou HTML autenticado é salvo.

Em 16/10/2026, o diagnóstico inicial com a conta autorizada encontrou **6 tipos disponíveis** e recuperou um PDF vigente de **47.465 bytes**, com MIME e assinatura válidos. Esse comando confirmou o catálogo e a reimpressão. A validação nativa posterior está registrada abaixo.

## Validação

Testes automatizados cobrem parsing do formulário, destino permitido do PDF, transporte binário, renovação de sessão, concorrência, ausência de repetição de mutações, confirmação de exclusão por releitura, troca pela via de hoje, cópias guardadas, páginas do leitor, compartilhamento nativo, navegação privada e estados da interface. As respostas controladas dos testes ficam restritas à suíte de testes; o app usa os serviços reais.

```sh
pnpm type-check
pnpm lint
pnpm test:ci
pnpm test:tooling
```

O fluxo `.maestro/10-documentos.yaml` consulta somente o catálogo da sessão real já autenticada por `scripts/dev/login.cjs`, usando `AO_MATRICULA` e `AO_PASSWORD` do `.env`. Não baixa, emite, compartilha nem exclui documentos. Recursos marcados como indisponíveis são ignorados. Não há capturas explícitas na suíte; relatórios de falhas do Maestro devem permanecer locais, pois podem conter dados pessoais. A obtenção e abertura do PDF são validadas separadamente no Android.

O helper `scripts/qa/android-share-receiver` permite verificar a entrega do arquivo a outro aplicativo local sem envio externo.
