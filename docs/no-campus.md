# No campus: Companhia agora e Agora no campus

As duas funções entre alunos do grupo "No campus" do menu. Só existem onde o app entra como aluno identificado (ver [Dados e armazenamento](dados-e-armazenamento.md#identificação-do-aluno)): no Android instalado pela Play, com a Play Integrity, e no iPhone, com o App Attest. No simulador e num app de fora da loja, elas não aparecem no menu. No iPhone, dependem ainda da configuração do servidor (ver [iOS](ios.md#estado-atual)).

> [!IMPORTANT]
> Escreva como um calouro falaria. Na faculdade, “chamada” é a lista de presença. Na Companhia agora, use “pedido”, “grupo” e “saída”. Veja o [guia de contribuição](../CONTRIBUTING.md#textos-do-app).

## Companhia agora

### Voltar junto

O primeiro teste é a saída do campus Maracanã. **Topo ir junto** serve tanto para quem chega primeiro quanto para quem encontra um pedido compatível. Não há formulário de criação, anfitrião nem lista de pessoas esperando.

1. O Início sugere a saída quando a última aula termina a partir das 17h. O convite aparece de 30 minutos antes até 40 minutos depois do fim da aula. A grade é lida no aparelho.
2. A sugestão começa dez minutos depois da última aula, arredondada para cima em múltiplos de cinco minutos. **Ajustar** oferece também o próximo horário, 15 minutos depois. Quem termina às 22h10 vê 22h20 e 22h35. Conforme os prazos passam, a tela avança as opções sem inscrever ninguém.
3. O trecho sugerido sai de dentro do **Portão 1** até a **Estação Maracanã**. Metrô e trem ficam juntos. Em **Ajustar → Trocar** há também o **Portão 5**, até o ponto de ônibus da Rua São Francisco Xavier. O mapa mostra pontos de referência. O app não calcula a travessia nem acompanha ninguém por GPS.
4. O botão usa o primeiro nome da conta ou o apelido já escolhido. É possível editá-lo em **Ajustar**. Só é preciso digitar quando falta um nome válido. O aceite independe da permissão de avisos.
5. Sem outra pessoa, o pedido fica privado até cinco minutos antes da saída. Dá para **Desfazer pedido** ou trocar horário, trecho ou nome. A alteração só substitui o pedido ao salvar. Se o grupo se formar nesse intervalo, a tela mostra a combinação já feita.
6. Uma segunda conta no mesmo trecho e horário forma o grupo, com até oito pessoas. Só os participantes veem os primeiros nomes, o sinal comum e os recados prontos. O sinal é uma frase curta, como “Lua cheia” ou “Pipa no céu”, em texto grande. O servidor escolhe entre 25 frases ao formar o grupo e evita repetir as que estão em uso no mesmo portão. Se todas estiverem ocupadas, acrescenta um número. A frase ajuda a reconhecer o grupo e não comprova identidade. Se restar só uma pessoa, o encontro termina.
7. Para a saída das 22h20, o prazo termina às 22h15. Sem par, o app informa que o grupo não se formou. A próxima tentativa exige outro aceite.
8. **Encontrou alguém do grupo?** aparece para quem marcou chegada quando pelo menos duas pessoas fizeram isso. Dez minutos depois do horário, os nomes e o sinal somem da tela. Quem ainda não respondeu vê o portão, o horário e o destino da saída e pode responder ou pular a pergunta. A resposta é privada. Denúncias seguem para a moderação. Bloquear outra pessoa retira quem bloqueou e impede novos grupos entre as duas contas.

**Hoje não** dispensa o convite no aparelho até o fim do dia. O motivo é opcional. A Companhia continua disponível no menu, inclusive sem aula. Fora da janela da grade, as saídas seguem os minutos 05, 20, 35 e 50 de cada hora, dentro do mesmo dia.

### Avisos e compatibilidade

- A tela em primeiro plano consulta o próprio pedido de oito em oito segundos enquanto houver espera ou grupo formado. No Android, **Me avise se o grupo se formar** liga o WorkManager para verificar o pedido em segundo plano, inclusive no fechamento. No iPhone, o servidor usa o APNs se estiver configurado. O aviso é genérico e pode atrasar.
- Nas preferências de notificações, **Lembretes da volta em grupo** controla os lembretes locais de um grupo já formado. Eles saem dez minutos antes da partida e, se ainda não houve resposta, dez minutos depois.
- O app abre grupos de volta ainda válidos de uma instalação anterior. O fluxo de almoço saiu de Companhia. As versões antigas continuam com a API anterior, sem acesso aos pedidos privados. Os avisos sobre o bandejão continuam no Agora no campus.
- Na conta de demonstração, um colega fictício entra depois de alguns segundos. Nada é publicado no servidor.

### Como avaliar a mudança

No painel de Companhia, acompanhe convites exibidos, ajustes, recusas, falhas, pedidos, pedidos com companhia, grupos formados, esperas expiradas e encontros confirmados. A confirmação de um grupo exige dois “sim” de contas diferentes. Não conte recados, chegadas ou um único “sim” como confirmação.

Compare a fração de pedidos com companhia e a fração de grupos com duas confirmações. Interprete os números por período, junto com o total de respostas e os motivos opcionais. Os totais diários não ligam uma exibição a um pedido individual. Há pedidos vindos do menu e uma troca de horário conta como novo pedido. Uma ausência de resposta não comprova desencontro.

Veja o [contrato no servidor](../server/README.md#companhia-agora), as regras em `src/modules/companion/domain/departure.ts` e as telas em `src/features/Companion` e `src/pages/Companion`.

## Agora no campus

Avisos curtos dos próprios alunos sobre o campus, como um Waze feito por todo mundo (sem rotas): elevadores, fila do bandejão, luz e ar, internet, banheiros e acesso (portão, rampa, sala trancada). Quem está no lugar avisa em dois toques; quem passa por ali confirma ("Continua"), diz que acabou ou agradece ("Valeu"). Tudo some sozinho.

- **Dois toques, sem texto livre:** o que é e como está.
  - O lugar vem da grade, no aparelho (a aula de agora ou a próxima, em até 40 minutos): o andar ou a sala da aula.
  - O elevador é sempre o hall do bloco C, onde ficam os 10 elevadores do Pavilhão, e o bandejão é o RU. "Outro lugar" escolhe o bloco e o andar, a sala ou o portão.
  - Sem foto, sem nome de ninguém, sem crime ou segurança (para isso, os canais oficiais).
- **Novo até alguém confirmar:** o aviso nasce "novo" (tracejado no mapa) e passa a valer para todos com a confirmação de outro aluno, ou direto se quem avisou tem nível 3 ou mais.
  - Cada "Continua" empurra o fim; três "Acabou" encerram antes, e o "Já resolveu" de quem avisou encerra na hora.
  - Um aviso igual a um que já vale vira a confirmação dele; uma situação nova no mesmo lugar (a fila que cresceu) encerra a anterior.
- **"Ainda está lá?" sem GPS:** a tela e o Início perguntam do aviso do caminho do aluno, pela grade: os elevadores para quem tem aula do 3º andar para cima, o mesmo andar ou a mesma sala. "Não vou passar por lá" dispensa até o fim do dia.
- **Pontos e nível na conta, sem placar:**
  - avisar (+10, nos 5 primeiros avisos do dia), o aviso confirmado (+5), responder (+3, nas 10 primeiras respostas do dia) e cada valeu (+1); três "Não é verdade" tiram o aviso do ar e 15 pontos de quem avisou;
  - níveis: Chegando, Na área, Olho no campus, Guia do campus e Lenda do Pavilhão;
  - "Você ajudou" mostra o nível, a semana (quantas vezes alguém viu um aviso do aluno), os avisos de hoje e as conquistas. Ninguém vê os pontos de ninguém.
- **Comunidade:** o campus somado, sem ninguém: a semana e o mês (o atual e o anterior), com os problemas que mais se repetem (só avisos confirmados) e "Compartilhar o resumo" em texto, para o CA e o DCE levarem números à administração.
- **No Início, sempre à vista:** quando o aluno deve estar no campus (de 1 hora antes da primeira aula a 30 minutos depois da última), o "ainda está lá?", respondido ali mesmo, ou até dois avisos confirmados; sem aviso, uma linha só, "Nada no seu caminho", com "Avisar".
  - Fora desse horário, ou sem resposta do servidor, a linha diz para que serve, sem consultar nada.
  - Na primeira vez, uma apresentação curta ("Conhecer" ou "Agora não") toma o lugar da linha. A seção entra em "Personalizar o Início".
- **No celular, com o app fechado:** avisa "ainda está lá?" de um aviso confirmado no caminho (até 3 por dia, uma vez por aviso), o aviso do aluno confirmado, quantos agradeceram quando ele acaba e o nível novo. Liga depois da primeira visita à tela; a chave fica em Notificações. Nada entra no portal: as salas da grade ficam guardadas na preferência `campus-now` da conta (o logout apaga).
  - **No Android:** a tarefa do WorkManager no modo `campus`, a cada 15 minutos e fora das 22h às 7h, só busca a lista quando há aula por perto ou um aviso do aluno em aberto, e avisa no canal "Agora no campus".
  - **No iPhone:** o iOS não acorda o app a cada 15 minutos, então o aparelho se registra no servidor com o token de push (`CampusPush`, `/v2/campus-now/push`), de novo a cada abertura. Os avisos do próprio aviso e o nível novo chegam por push do servidor, com os mesmos textos. Para o "ainda está lá?", o servidor manda um push silencioso enquanto há aviso confirmado (no máximo um a cada 30 minutos, das 7h às 22h), e o iPhone abre a rodada `campus` só com a pergunta (`ownAlerts: false`), conferindo a grade no aparelho; a grade não vai ao servidor. É melhor esforço: o iOS segura os silenciosos com pouca bateria ou depois de o aluno fechar o app no seletor de apps.
  - **Com a tela bloqueada:** a conta salva fica no Keychain, que só abre desbloqueado; a rodada do iPhone acha a conta por uma cópia do escopo (um id aleatório) nas preferências do aparelho, apagada na saída, e a sessão de aluno no cofre.
  - A chave só aparece no iPhone quando o servidor diz que manda push (a chave da Apple na VM), perguntado uma vez por abertura e só para quem já abriu o Agora no campus. Ver [iOS](ios.md#push-do-servidor).
- **Carga:** com mais de 10 mil alunos, a lista anda a cada 30 s só com a tela na frente e a cada minuto no Início; "quantos viram" vai em lotes de até 50, uma vez por aviso. O aviso remoto desliga tudo com `disabledFeatures: ["campus"]` (ver [Aviso remoto](aviso-remoto.md#disabledfeatures)).
- **Código:** domínio e casos de uso em `src/modules/campus-now`, adaptador em `src/adapters/outbound/private-api/campusNow.ts`, telas em `src/pages/CampusNow` e o bloco do Início em `src/features/CampusNow`. A API e a moderação estão no [README do servidor](../server/README.md#agora-no-campus).
