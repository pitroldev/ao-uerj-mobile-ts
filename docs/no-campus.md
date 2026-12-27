# No campus: Companhia agora e Agora no campus

As duas funções entre alunos do menu. A Companhia agora é da volta do Maracanã; o Agora no campus vale no Maracanã e em São Gonçalo. O que cada aluno vê depende do [campus dele](#o-campus-do-aluno). Só existem onde o app entra como aluno identificado (ver [Dados e armazenamento](dados-e-armazenamento.md#identificação-do-aluno)): no Android instalado pela Play, com a Play Integrity, e no iPhone, com o App Attest. No simulador e num app de fora da loja, elas não aparecem no menu. No iPhone, dependem ainda da configuração do servidor (ver [iOS](ios.md#estado-atual)).

> [!IMPORTANT]
> Escreva como um calouro falaria. Na faculdade, “chamada” é a lista de presença. Na Companhia agora, use “pedido”, “grupo” e “saída”. Veja o [guia de contribuição](../CONTRIBUTING.md#textos-do-app).

## O campus do aluno

O app mostra o que é do campus de cada um, e a pessoa confirma qual é. O código fica em `src/modules/campus`.

- **O palpite.** Sai do código das disciplinas da grade, que já está no aparelho: `FFP` é São Gonçalo, `FEBF` é Duque de Caxias, `FAT` é Resende. A lista completa está em `domain/campus.ts` e veio do ementário público. Cabo Frio usa as siglas do Maracanã com outro número de departamento (`IBRAG17` é lá, `IBRAG07` é no Maracanã). Vale o campus com mais disciplinas. O app não usa a localização nem consulta o portal outra vez.
- **A pergunta.** Na primeira vez que a grade carrega, uma folha pergunta "Você estuda em São Gonçalo?". "Outro campus" abre a lista. Com empate ou sem disciplinas, a lista abre direto, sem nada marcado.
- **Sem resposta.** Quem fecha a folha fica com o palpite. Sem palpite, o Início não mostra nada de campus nenhum, e o app pergunta quando a grade der um.
- **As novidades.** A folha "Funcionalidades exclusivas" abre depois da pergunta e só lista o que existe no campus da pessoa (`campuses`, em `src/features/AppInfoModal/info.ts`).
- **Trocar.** O campus fica no menu, abaixo da matrícula. O app nunca troca sozinho: se o período inteiro (duas disciplinas ou mais) for em outro lugar, ele pergunta de novo, uma vez por campus recusado.
- **Aula em outro campus.** O local que o portal escreve vale mais que o código da disciplina. O cartão da aula diz onde é ("FFP · São Gonçalo"), e o mapa abre no campus da aula. De São Gonçalo, só leva ao mapa a sala que diz o bloco ou que uma página da UERJ cita com ele.

| Campus                                                 | No Início                                            | No menu                                                             |
| ------------------------------------------------------ | ---------------------------------------------------- | ------------------------------------------------------------------- |
| Maracanã (com Vila Isabel e Fonseca Teles)             | Companhia agora e Agora no campus                    | Tudo em "No campus"                                                 |
| São Gonçalo                                            | Os avisos de lá, só quando há                        | Agora no campus e Mapa em "No campus"; a Companhia em "No Maracanã" |
| Zona Oeste e Nova Friburgo                             | O horário do [bandejão](aviso-remoto.md#restaurants) | O que só existe no Maracanã fica em "No Maracanã"                   |
| Resende, Duque de Caxias, Cabo Frio, Petrópolis e Lapa | Nada de campus                                       | O que só existe no Maracanã fica em "No Maracanã"                   |

Quem é de outro campus e tem aula no Maracanã vê a Companhia e os avisos de lá nesses dias, sem a apresentação nem a linha de quando não há avisos.

O Mapa existe para o Maracanã e para São Gonçalo. Ele abre no campus do aluno, e o filtro no topo troca entre os dois. Quem é de um campus sem mapa vê o do Maracanã.

> [!NOTE]
> Só entra aqui o que a UERJ publica ou o que alguém de lá confirmou. Sem o horário do bandejão, o app não mostra bandejão: não estima nem pergunta ao aluno.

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

Quem está no campus informa a situação do bandejão, dos elevadores, da energia, do Wi-Fi, dos banheiros e dos portões. Não há texto livre, fotos ou nomes. Para questões de segurança, use os canais oficiais da UERJ.

- **Avisar em um toque.** O bandejão aceita “Sem fila”, “Pequena”, “Grande” e “Fechado”. Para os elevadores do hall do bloco C há fila de aproximadamente 5 minutos, de 10 minutos ou mais e todos parados. “Avisar” também reúne os incidentes de falta de luz, Wi-Fi fora do ar, banheiro sem água ou interditado e portão fechado. O bloco e o andar podem vir da grade. O aluno pode corrigir o local.
- **Conferir a informação.** Um relato novo precisa de outro aluno para confirmar. Quem alcançou o nível 3 pode publicar direto, exceto ao mudar uma situação já confirmada. Nesse caso, a anterior permanece visível até a confirmação da mudança. Tocar na mesma situação confirma o relato existente. O autor pode desfazer seu relato pendente.
- **Distinguir situações.** Sem relatos recentes não se pressupõe que esteja tudo bem. A data da publicação e a última confirmação aparecem separadas nos detalhes. Problemas distintos no mesmo banheiro podem coexistir. Cada “Continua” estende o prazo daquele aviso. Três “Acabou” de alunos diferentes ou “Já resolveu” do autor encerram o aviso antes do prazo.
- **Pedir uma atualização.** Sem confirmação da fila nos últimos 10 minutos, o aluno pode fazer um pedido por 15 minutos. Quem está por perto vê a quantidade de pessoas aguardando. Uma confirmação independente encerra o pedido. É possível cancelar ou agradecer a quem avisou.
- **Acompanhar uma mudança.** Um alerta vale 30 minutos e dispara uma vez quando a fila diminuir, os elevadores voltarem, o portão reabrir ou a luz voltar. O fim do prazo, a moderação ou a retirada pelo autor não sinalizam melhora. A tela “Alertas” mostra prazos, cancelamentos e resultados recentes.
- **Medir a espera.** Marque “Entrei na fila” e depois “Fui atendido”. A medição é opcional e pode ser cancelada ou retirada. O servidor considera esperas de 1 a 90 minutos e só divulga uma faixa com pelo menos três medições nos últimos 30 minutos. O histórico por dia da semana e refeição usa as quatro semanas anteriores, em intervalos de 15 minutos com ao menos três registros.
- **Encontrar avisos no caminho.** O aparelho compara a grade com os avisos do mesmo andar ou dos elevadores para aulas a partir do 3º andar, em andamento ou começando em até 40 minutos. A grade e o GPS não são enviados. O Mapa destaca os lugares com aviso confirmado. Um grupo formado em Companhia vê se o portão da própria rota fechou, sem alterar o encontro. Os detalhes abrem sobre o próprio grupo. Quem estiver lá pode confirmar o fechamento ou informar a reabertura.

- **Pontos e nível na conta, sem placar:**
  - avisar (+10, nos 5 primeiros avisos do dia), o aviso confirmado (+5), responder (+3, nas 10 primeiras respostas do dia) e cada valeu (+1); três "Não é verdade" tiram o aviso do ar e 15 pontos de quem avisou;
  - níveis: Chegando, Na área, Olho no campus, Guia do campus e Lenda do Pavilhão;
  - "Você ajudou" mostra o nível, a semana (quantas vezes alguém viu um aviso do aluno), os avisos de hoje e as conquistas. Ninguém vê os pontos de ninguém.
- **Comunidade:** o campus somado, sem ninguém: a semana e o mês (o atual e o anterior), com os problemas que mais se repetem (só avisos confirmados) e "Compartilhar o resumo" em texto, para o CA e o DCE levarem números à administração.
- **Em São Gonçalo.** Os avisos de lá têm lista própria e não se misturam com os do Maracanã. A tela abre no campus do aluno, e o filtro no topo troca entre os dois.
  - Dá para avisar do bandejão, da luz, do Wi-Fi e dos banheiros. O lugar é o bloco (A, B ou C) ou o campus todo, sem o andar, porque a planta de lá ainda não foi conferida.
  - Não há elevadores, medição de espera, "Pedir atualização" nem "Me avise": eles dependem dos lugares do Maracanã. A confirmação, os pontos e a moderação são os mesmos.
  - O mapa de lá não destaca os lugares com aviso, como o do Maracanã.
  - No Início, os avisos aparecem no dia de aula lá, só os confirmados e os do próprio aluno. Sem nenhum, a seção some.
- **No Início.** O período de presença provável vai de uma hora antes da primeira aula do dia no Maracanã até meia hora depois da última. Aulas em outro campus ou virtuais não contam; uma aula sem sala informada conta se a disciplina for do Maracanã. Nesse período o cartão do bandejão ganha destaque das 10h45 às 14h30 e das 16h45 às 20h, pelo relógio do aparelho. Essas janelas organizam o Início, sem afirmar o horário de funcionamento do RU. Pedidos ativos também podem manter o cartão à vista.
- **Sem internet.** A última lista pode ser restaurada por até 30 minutos, separada por conta e sem incluir pedidos, alertas pessoais ou medições. A tela informa o horário da consulta. Envios ficam indisponíveis até a reconexão.
- **No celular.** A preferência fica em Notificações. A primeira visita ou um pedido permite ao aparelho acompanhar o campus. Se falta a permissão de notificações, o app a pede logo depois de o servidor aceitar o pedido ou o alerta. O pedido vale mesmo sem ela, e a tela só promete um aviso quando ele pode chegar; senão, diz que o resultado aparece no app. Perguntas sobre um aviso no caminho se limitam a três por dia e uma por aviso. O aluno também pode receber confirmações, agradecimentos e mudança de nível.
  - **No Android.** O WorkManager verifica a cada 15 minutos, fora das 22h às 7h. O modo `campus-follow` acrescenta verificações durante os pedidos e alertas temporários. O sistema pode adiá-las e o app ignora alertas vencidos.
  - **No iPhone:** o iOS não acorda o app a cada 15 minutos, então o aparelho se registra no servidor com o token de push (`CampusPush`, `/v2/campus-now/push`), de novo a cada abertura. Os avisos do próprio aviso e o nível novo chegam por push do servidor, com os mesmos textos. Para o "ainda está lá?", o servidor manda um push silencioso enquanto há aviso confirmado (no máximo um a cada 30 minutos, das 7h às 22h), e o iPhone abre a rodada `campus` só com a pergunta (`ownAlerts: false`), conferindo a grade no aparelho; a grade não vai ao servidor. É melhor esforço: o iOS segura os silenciosos com pouca bateria ou depois de o aluno fechar o app no seletor de apps.
  - **Com a tela bloqueada:** a conta salva fica no Keychain, que só abre desbloqueado; a rodada do iPhone acha a conta por uma cópia do escopo (um id aleatório) nas preferências do aparelho, apagada na saída, e a sessão de aluno no cofre.
  - A chave só aparece no iPhone quando o servidor diz que manda push (a chave da Apple na VM), perguntado uma vez por abertura e só para quem já abriu o Agora no campus. Ver [iOS](ios.md#push-do-servidor).
- **Atualização.** A lista é consultada a cada 30 segundos na tela do campus e a cada minuto no Início. Durante um acompanhamento o intervalo cai para 15 segundos com o app aberto. A contagem de visualizações usa lotes de até 50, uma vez por aviso. A opção remota `disabledFeatures: ["campus"]` desativa o recurso.

- **Código:** domínio e casos de uso em `src/modules/campus-now`, adaptador em `src/adapters/outbound/private-api/campusNow.ts`, telas em `src/pages/CampusNow` e o bloco do Início em `src/features/CampusNow`. A API e a moderação estão no [README do servidor](../server/README.md#agora-no-campus).

### Como avaliar o uso

Na administração, **Agora no campus → Números** mostra os últimos 14 dias: os pedidos de atualização por dia e, em cada função, quantos tiveram resposta.

- **Pedir atualização:** os pedidos e quantos receberam uma confirmação em até 15 minutos. Muitos pedidos sem resposta mostram que falta gente avisando naquele período.
- **Me avise:** os alertas da fila, dos elevadores, da luz e dos portões, e quantos dispararam em até 30 minutos. Um alerta sem resposta não é uma falha: a situação pode não ter mudado.
- **Entrei na fila:** as medições que começaram e quantas terminaram com “Fui atendido”.

São contagens por dia, sem aluno. A mesma pessoa pode contar mais de uma vez, então os totais não dizem quantos alunos usaram.
