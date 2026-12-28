# Funcionalidades

Como cada funcionalidade se comporta, com as regras que o código segue. Serve para quem vai mexer nela: antes de mudar uma regra, confira aqui o que os alunos já esperam.

| Funcionalidade                                 | Onde está a explicação                                                                                    |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Sem internet ou com o portal fora do ar        | [Abaixo](#sem-internet-ou-com-o-portal-fora-do-ar)                                                        |
| Notas, PF e faltas                             | [Abaixo](#notas-pf-e-faltas)                                                                              |
| Provas e trabalhos                             | [Abaixo](#provas-e-trabalhos)                                                                             |
| Próxima aula e aula atual                      | [Abaixo](#próxima-aula-e-aula-atual)                                                                      |
| Sala da aula: anotar e confirmar com a turma   | [Abaixo](#sala-da-aula)                                                                                   |
| A tela de cada disciplina em curso             | [Abaixo](#a-tela-da-disciplina)                                                                           |
| Pesquisa de Disciplinas: nome e vagas          | [Abaixo](#pesquisa-de-disciplinas)                                                                        |
| RID Parcial: entrou ou não                     | [Abaixo](#rid-parcial)                                                                                    |
| As grades do gerador                           | [Abaixo](#as-grades-do-gerador)                                                                           |
| Mural da turma: onde tem mensagem              | [Abaixo](#mural-da-turma)                                                                                 |
| Início do seu jeito                            | [Abaixo](#início-do-seu-jeito)                                                                            |
| Aulas no calendário do celular                 | [Abaixo](#aulas-no-calendário-do-celular)                                                                 |
| Plano até a formatura                          | [Abaixo](#plano-até-a-formatura)                                                                          |
| Atividades complementares                      | [Abaixo](#atividades-complementares)                                                                      |
| Aviso de vaga nas turmas lotadas               | [Abaixo](#aviso-de-vaga)                                                                                  |
| O campus do aluno                              | [No campus](no-campus.md#o-campus-do-aluno)                                                               |
| Companhia agora e Agora no campus              | [No campus](no-campus.md)                                                                                 |
| Lembretes, avisos do portal, widgets e atalhos | [Notificações e widget](notificacoes-e-widget.md)                                                         |
| Emissão de documentos                          | [Emissão de documentos](emissao-de-documentos.md)                                                         |
| Mapas offline: Maracanã e São Gonçalo          | [DESIGN.md do mapa](../src/pages/CampusMap/DESIGN.md) e [fontes do mapa](../scripts/campus-map/README.md) |
| Conta de demonstração (revisão das lojas)      | [Abaixo](#conta-de-demonstração)                                                                          |

Quando o AO não informa o semestre, a interface usa "Período atual". O período do mural é um filtro selecionado pelo usuário; não é uma confirmação do calendário acadêmico oficial.

## Sem internet ou com o portal fora do ar

- **Abertura:** com a conta salva, o app abre na hora com os dados salvos e entra no portal por trás ("Entrando no Aluno Online…"). As leituras esperam esse login, sem um segundo login em paralelo. Uma senha recusada nesse login leva ao Login.
- **Sem internet:** as consultas pausam e voltam com a conexão. Ações disparadas por toque (como "Entrar") tentam na hora e mostram o erro sem travar em pausa.
- **Wi-Fi sem internet liberada (portal cativo):** quando o aparelho está numa rede que ainda não liberou a internet (o ponto de exclamação no Wi-Fi), o Login avisa de imediato e oferece "Abrir navegador", sem bloquear o botão "Entrar". Se a rede redirecionar o acesso para fora do Aluno Online ou pedir autenticação de rede (HTTP 511), a tentativa para antes de enviar matrícula e senha, sem contar como queda do portal. Se o Aluno Online responder de verdade naquela rede (como num firewall do campus que bloqueia só o teste do sistema), as consultas seguem normalmente.
- **Portal fora do ar:** com a internet funcionando, uma resposta 502, 503 ou 504, ou duas falhas de rede seguidas, marcam o portal como fora do ar.
  - Daí em diante, as leituras falham na hora, sem esperar o tempo-limite.
  - Uma requisição leve à página inicial do portal testa a volta, com espera crescente: 1, 2, 5, 10 e depois 15 minutos. O teste só acontece com o app na tela.
  - Uma leitura pedida (tela aberta, "Tentar novamente", puxar para atualizar) também dispara o teste, no máximo a cada 30 segundos.
  - O aviso de cada tela diz desde quando e a próxima tentativa, e oferece "Tentar agora".
  - Com a situação vista pelo servidor próprio (`GET /aouerj/portal-status`, ver [server/README.md](../server/README.md#api)), o aviso diz se a queda é de todos ou se o problema pode ser a rede do aluno.
  - Quando o portal volta, o app avisa "O Aluno Online voltou" e atualiza as telas que falharam.
- **Lentidão:** uma resposta de 8 segundos ou mais troca a barra de atualização por "O Aluno Online está lento".
- **Avisar quando voltar:** no aviso da queda, o aluno pede um aviso. Fora do app, uma tarefa do WorkManager testa o portal a cada 15 minutos, com rede e fora das 22h às 7h, avisa uma vez no canal "Aluno Online de volta" e para. O pedido vence em 3 dias e sai no logout.
  - No iPhone, quem vigia é o servidor, que já testa o portal: o pedido vai com o token de push, e o aviso "O Aluno Online voltou" chega por push no primeiro teste em que o portal responde (das 22h às 7h, espera as 7h). Sem o servidor ou sem o token, a mesma tarefa roda quando o iOS deixar, no mínimo 15 minutos depois do pedido ou da rodada anterior (ver [iOS](ios.md#push-do-servidor)), e o aviso de confirmação diz que pode demorar.
- **Busca antecipada:** com a conta logada, internet, o portal no ar e o app na tela, grade, histórico, currículo e Síntese vencidos são renovados, uma página por vez, no máximo a cada 30 minutos por conta. Notas e RID ficam de fora, porque a verificação de avisos compara com o que o aluno já viu.
- **Ações que dependem do portal:** emitir, atualizar e excluir documentos e "Ler os pré-requisitos de novo" ficam desativados sem internet ou com o portal fora do ar.
- **Documentos guardados:** nos três pontos de um documento, "Guardar no aparelho" deixa o PDF cifrado no cofre. Ele abre com um toque e vai para outros apps sem internet e sem o portal. Quando a lista do portal não está no celular, ou não tem mais aquela versão, ele aparece em "Guardados no aparelho".

## Notas, PF e faltas

As contas seguem o art. 95 da Deliberação nº 33/CSEPE/1995, que o Aluno Online publica em "Critérios de Avaliação (Crédito)". O regime seriado (Deliberação nº 44/1979) tem outra conta e não é coberto. O código fica em `src/modules/academics/domain/rules/finalExam.ts`.

- **Quanto preciso na PF:** no quadro de notas do Início, cada disciplina diz o que falta para passar por nota.
  - A média semestral é a média de P1 e P2. A partir de 7,0, o rótulo é "Dispensado da PF".
  - Abaixo de 4,0, é "Sem direito à PF": a disciplina reprova mesmo que uma PF apareça lançada.
  - Entre 4,0 e 7,0, é "Precisa de X na PF", com X = 10 − média, arredondado para cima na primeira casa. Essa nota aparece tracejada na coluna da PF.
  - Só com uma das provas, o rótulo diz quanto a outra precisa para dispensar a PF ("6,5 na P2 dispensa a PF"). Quando nem 10 dispensa, diz quanto ela precisa para dar direito à PF ("Precisa de 5,0 na P1 para ter PF").
  - Com a PF lançada ou a média publicada, mostra a média final, (média + PF) ÷ 2, que aprova com 5,0.
  - As notas aparecem com uma casa, e a segunda só quando existe. Elas são cortadas em vez de arredondadas, e assim nada abaixo de 5 aparece como "5,0".
- **Simular PF e CR:** a folha começa cada PF na nota mínima, de novo a cada abertura, e muda a nota de 0,5 em 0,5. Mostra a média final de cada disciplina que precisa de PF e o CR aproximado de agora e com as notas do período.
  - Os créditos vêm do histórico, do currículo ou das disciplinas universais. A folha os lê ao abrir, do cache (que vale 24 horas) ou do portal.
  - O histórico já lista as disciplinas do período em curso, sem nota, e depois que o período termina, com a nota. A simulação troca essa linha pela do quadro de notas, e o período não conta duas vezes.
  - O CR segue a mesma regra aproximada do Meu Progresso. Atividades sem crédito ficam de fora, e sem nenhuma nota no histórico não há CR atual.
  - Também ficam de fora as disciplinas sem as duas provas e sem média lançada.
- **Controle de faltas:** o aluno marca "Faltei" de dois jeitos: tocando no dia, no calendário da [tela da disciplina](#a-tela-da-disciplina), ou numa aula já terminada da agenda da semana.
  - O limite é de 25% da carga horária (a frequência mínima é de 75% das horas-aula), contado em tempos de aula de 50 minutos.
  - A carga horária vem das mesmas fontes dos créditos. Sem ela, não há limite nem barra.
  - A folha das faltas mostra a barra: neutra sem faltas, verde abaixo da metade do limite, amarela da metade até o limite e vermelha além dele. Ela também lista as aulas das últimas 4 semanas e as faltas mais antigas.
  - Essa lista sai da grade e não conhece feriados nem o começo das aulas; nesses dias, basta não marcar.
  - O portal não mostra a frequência do período em curso, só a do histórico.

## Provas e trabalhos

O aluno anota as datas de P1, P2, PF, trabalhos, seminários e outras avaliações das disciplinas em curso. Não há tela nova: as datas aparecem onde ele já olha. Tudo fica só no aparelho, como as faltas. O código fica em `src/modules/evaluations` e `src/features/Evaluations`.

- **Onde aparece:**
  - No Início, "Próximas avaliações" fica logo abaixo da próxima aula, da mais perto para a mais longe, com a contagem ("Hoje", "Amanhã", "Em 4 dias") e a observação. Mostra 3 (o padrão, que muda em "Personalizar o Início"), com "Ver todas".
  - A próxima aula ganha "P2 nesta aula" (ou "Seminário nesta aula") quando há prova, seminário ou outra avaliação nela; trabalhos não entram.
  - Na semana, o dia com avaliação ganha a marca de calendário ao lado do ponto das aulas. No dia, as avaliações aparecem no topo, com "Editar", e a aula da prova troca o turno pelo tipo da prova.
  - No quadro de notas, enquanto a nota não sai, a célula da P1, da P2 ou da PF mostra a data anotada, tracejada. A célula vazia (e a PF necessária, quando há PF) anota a data daquela prova direto.
  - Na tela da disciplina, o dia fica azul no calendário, com o tipo ("P2", "Trab."), e há uma linha para cada avaliação que vem pela frente.
- **Num toque:** no calendário da tela da disciplina, tocar num dia que vem abre os tipos, e um toque anota. A data é a do dia, a hora é a da aula, e os lembretes são os padrões. Só a prova num dia sem aula pede a hora, na folha completa. Se a P2 já está em outro dia, o botão diz qual ("P2 · em 20/10") e muda para este.
- **A folha** (`features/Evaluations/EvaluationSheet`) abre por "Adicionar", por "Avaliação" num dia da semana, por "Anotar prova ou trabalho" na tela da disciplina, por "Horário, lembretes e observação" no dia tocado, pela célula de nota ou por uma avaliação:
  - A data parte da grade: as opções são até 4 dias de aula da disciplina nos próximos 28 dias (duas aulas no mesmo dia contam como uma), e o horário vem da aula daquele dia. Trabalhos começam com prazo às 23:59. "Outra data" abre um calendário na própria folha.
  - Uma P1 (P2, PF) por disciplina: anotar de novo troca a data, com o aviso antes de salvar. Prova com nota lançada não se anota ("P1 · saiu 6,5").
  - A observação tem até 500 caracteres.
- **Lembretes:** sete antecedências combináveis em cada avaliação: 1 semana, 3 dias, véspera, no dia, 2 h, 1 h e 30 min antes.
  - As de dias saem no horário dos avisos de dias antes (20:00 por padrão); "No dia", no horário do dia (7:00). As de horas contam a partir do início.
  - A folha lista quando cada um chega. Os que já passaram, ou que cairiam depois do início, não se escolhem.
  - Os padrões das novas avaliações (véspera e no dia) mudam em Notificações, onde uma chave também desliga todos.
  - Como os lembretes chegam no Android e no iPhone está em [Notificações](notificacoes-e-widget.md#notificações).
- **A nota manda:** quando a P1, a P2 ou a PF sai no portal, a data some da célula e a avaliação deixa o Início, a semana e os lembretes. A PF anotada sai também quando as notas a dispensam (média 7 ou mais), tiram o direito a ela (abaixo de 4) ou a média final é publicada.
- **"Já fiz":** os avisos de trabalhos, seminários e outras trazem o botão. Ele para os lembretes que faltam sem abrir o app, e a avaliação sai das próximas na volta ao app. Na folha, "Desfazer" traz de volta.

## Próxima aula e aula atual

O cartão do topo do Início sai da grade salva. Ele se atualiza na virada de cada minuto e quando o app volta à tela. O código está em `src/features/AttendedClassesSchedule/NextClassCard`.

- **Antes da aula:** "Próxima aula", com quanto falta para começar ("Hoje · em 22 min") ou o dia da semana.
- **Durante a aula:** "Aula atual", com quanto falta para acabar ("Faltam 35 min"). A barra no topo do cartão mostra quanto da aula já passou.
- **Depois dela:** se outra aula ainda começa no mesmo dia, uma segunda linha diz qual é, a hora, em quanto tempo e a sala. Na última do dia, essa linha não aparece.
- **Toques:** cada aula abre a [tela da disciplina](#a-tela-da-disciplina). Com duas aulas no cartão, o botão do mapa vira "Ver sala atual no mapa".
- Tempos seguidos da mesma disciplina contam como uma aula só. Aulas canceladas ou sem horário conhecido ficam de fora.
- **Troca de sala no meio:** com mais de uma sala anotada na mesma aula, o cartão mostra a de agora e, numa linha menor, a hora e a sala seguinte. O botão do mapa leva à de agora.

## Sala da aula

O Aluno Online nem sempre informa a sala, e às vezes manda duas sem dizer de que dia é cada uma. O aluno anota a sala de cada aula, e quem é da mesma turma confirma com um toque. O código fica em `src/modules/rooms`, `src/features/Rooms` e `server/src/modules/rooms`.

- **Qual sala vale:** a do Aluno Online, quando ele informa uma só. Sem ela, a do aluno. Sem a do aluno, a da turma.
- **A folha** abre por "Anotar sala" ou "Trocar sala", na próxima aula e na tela da disciplina. Tem uma linha por aula da semana:
  - A sala de um dia vale para os outros até o aluno escrever neles ("Igual à terça").
  - Uma aula pode ter até 3 salas: com a hora em que muda, entre os tempos dela, ou com "Varia", quando não há hora certa.
  - O app lê a sala com a regra do mapa. Se falta o bloco do pavilhão, pergunta qual é ("5º andar. Qual é o bloco?"). Se a sala não existe ("5098 G"), diz o que há de errado e não salva. O que ele não conhece fica como foi escrito.
- **Quem vê:** "Salvar para a turma" manda só as salas com número. Os colegas da mesma turma veem a sala e quantos disseram o mesmo, sem quem anotou. "Só para mim" guarda no celular e tira da turma o que o aluno tinha mandado.
- **O que a turma diz** aparece na próxima aula de quem não anotou a dela:
  - com um colega só, o app pergunta "É isso?", com "É isso" e "Corrigir";
  - com dois ou mais, diz quantos confirmaram;
  - com respostas diferentes e próximas (a menor com pelo menos 1/4 dos votos da mais dada), pergunta qual é a certa.
- **Quando a sala muda:**
  - O Aluno Online informou outra: ela passa a valer na hora, e o aviso oferece "Certo" e "Manter a minha".
  - Dois colegas ou mais dizem outra, e são mais que os que concordam com o aluno: a dele continua valendo, e o aviso oferece "Usar 6029 F" e "Manter a minha".
  - O Aluno Online mandou duas salas sem o dia: "Dizer a sala de cada dia" abre a folha sem copiar a sala de um dia para o outro.
- **Onde a sala aparece:** no Início, na semana, na tela da disciplina, no mapa, nos lembretes, no widget e nas aulas do calendário. A grade guardada continua como o portal a mandou.
- **Sem internet,** a sala vale na hora e vai para a turma quando a conexão volta. O app relê as da turma no máximo a cada 30 minutos, com o Início aberto, e só quando alguma aula está sem sala certa ou o aluno anotou alguma.
- **Sem a sessão de aluno** (Android sem a Play, iPhone sem o App Attest), a folha só tem "Salvar", e a sala fica no celular.
- **Até quando:** o último dia de aula do período, pelo [aviso remoto](aviso-remoto.md#terms). Depois dele, as salas se apagam no celular e no servidor. No celular, também quando o portal muda de período.
- Para desligar a parte da turma sem nova versão, inclua `class-rooms` em `disabledFeatures` do [aviso remoto](aviso-remoto.md#disabledfeatures).

As regras do servidor estão em [server/README.md](../server/README.md#salas-da-turma).

## A tela da disciplina

Cada disciplina em curso tem a própria tela, com tudo o que o app sabe dela. Ela abre pelo toque na aula: na próxima aula, na semana e em "Sem horário fixo". O código fica em `src/pages/AttendedSubject`.

- **A aula:** a de agora, com quanto falta para acabar, ou a próxima, com a sala em destaque, "Ver no mapa" e anotar ou trocar a sala. Os dias em outra sala ganham uma linha cada, e o que ainda está sem sala tem "Anotar sala" na linha dele.
- **As notas:** as que saíram e a que falta, tracejada, com a mesma conta do [quadro de notas](#notas-pf-e-faltas). A régua mostra onde a nota que falta precisa cair e a média que as duas precisam dar. Sem nenhuma nota, a seção não aparece.
- **As faltas:** um quadradinho para cada tempo que cabe faltar, cheio nas faltas marcadas. Tocar neles abre as aulas recentes, com a regra dos 75%.
- **O calendário:** as semanas do período, embaixo dos quadradinhos. Um dia de aula é uma caixinha, tracejada quando ainda vem. A falta é vermelha, a prova é azul, e o dia sem aula na UERJ é hachurado.
  - Tocar num dia que passou marca a falta, e tocar de novo desmarca. A aula de hoje conta a partir do começo dela. Com mais de uma aula no dia, a folha pergunta em quais o aluno faltou.
  - Tocar num dia que vem [anota a prova ou o trabalho](#provas-e-trabalhos). Num dia que já tem um, a folha muda o tipo, abre a edição ou apaga.
  - Ficam à vista as 4 semanas antes desta e as 3 depois; "Ver desde…" e "Ver até…" abrem o resto. As semanas inteiras sem aula viram uma faixa só ("Recesso até 18 de janeiro").
  - As datas do período, os feriados e o recesso vêm do [aviso remoto](aviso-remoto.md#terms). Sem elas, são 4 semanas para cada lado, sem feriados.
- **As linhas do fim:** as avaliações que vêm pela frente, "Anotar prova ou trabalho" (já com a disciplina escolhida), o [mural da turma](#mural-da-turma), com a última mensagem e quantas são novas, e "Ementa e requisitos", que abre a disciplina na Pesquisa.
- **O professor** vem da página da disciplina no portal, que o app guarda. Sem ela, aparece só a turma.
- **Sem horário na grade** (estágio, TCC, EAD), a aula e as faltas ficam de fora. A disciplina cancelada diz isso e só abre a ementa.
- **Voltar** do mapa, do mural ou da ementa traz à mesma disciplina, e dela, ao Início. Na semana, a aula que já terminou continua abrindo as faltas daquele dia.

## Pesquisa de Disciplinas

O código fica em `src/pages/SubjectDetails`, e as regras da busca, em `src/modules/academics/domain/rules/subjectSearch.ts`.

- **Pelo nome ou pelo código:** a busca olha as listas que o app já tem do aluno (o currículo, as universais e o histórico), sem um pedido ao portal a cada letra.
  - Acha todas as palavras escritas, em qualquer ordem, sem ligar para acento nem maiúscula. "calculo 3" acha "Cálculo Diferencial e Integral III".
  - Cada resultado diz onde o aluno está com a disciplina: "Cursando", "Falta", "Eletiva" ou "Feita", com a nota.
  - As universais são uma lista grande, e o app só as lê quando o aluno começa a escrever. Se uma das listas não chega, a tela diz qual, em vez de dizer que a disciplina não existe.
  - As de outro curso não estão nas listas: só pelo código, em "Buscar o código …".
  - Com o campo vazio, aparecem as disciplinas abertas há pouco, menos as que o aluno cursa (essas abrem pelo Início), e os avisos de vaga.
- **As vagas de cada turma:** o destaque é quantas sobram ("28 vagas de 40") ou "Lotada", com uma cadeira para cada lugar, cheia nos ocupados. Embaixo, o horário, quem dá a aula e quantos pediram na inscrição. Acima de 160 lugares, fica só o número. Sem os números do portal, "Vagas não informadas".

## RID Parcial

Na inscrição, o RID Parcial aparece no Início enquanto não há grade, até 30 dias depois da última atualização do portal. Ele responde se o aluno entrou. O código fica em `src/features/PartialRID`, e a regra, em `src/modules/academics/domain/rules/partialRid.ts`.

- **Quem ficou de fora vem primeiro,** num cartão com a resposta grande ("Faltam 6 lugares"), de quem está mais perto de entrar ao mais longe. Sem posição na fila, o cartão mostra a situação que o portal escreveu ("Aguardando").
- **Dentro das vagas:** uma linha por matéria, com a posição ("38º de 40"), da que tem menos folga à que tem mais. Com menos de 4 lugares de folga, a posição fica amarela. O toque mostra os pedidos, as vagas e a folga.
- **A fila desenhada:** uma bolinha por pedido, o aluno no lugar dele e, com mais pedidos que vagas, um traço na última vaga. As vagas que sobram ficam vazadas. As filas de até 60 pessoas dividem a mesma escala, para comparar uma com a outra; quando as bolinhas não cabem, a fila vira uma faixa.
- **Quem decide** é a situação do portal ("Classificado", "Excedente"). Sem uma que o app conheça, vale a conta entre a posição e as vagas. Quando as duas não batem, o app não diz quantos lugares faltam nem sobram.
- **"Ver outra turma"** lista as outras turmas da disciplina, com o horário, as vagas que sobram e se ela cabe junto com o resto do que o aluno pediu. As que cabem vêm primeiro. O app só lê as páginas dos outros pedidos com a folha aberta, e não troca o pedido: isso continua no Aluno Online.

## As grades do gerador

O último passo do Gerador de Grade mostra as grades lado a lado, para comparar sem abrir uma por uma. O código fica em `src/features/ScheduleSimulator/steps/ResultsStep`, e o pedido ao servidor, em [Arquitetura](arquitetura.md#gerador-de-grades-mural-e-suporte).

- **"Suas grades":** duas por linha, ou uma com a letra do sistema bem grande. Cada uma é a semana em miniatura, com a sigla de cada aula na cor do turno. Todas têm a mesma escala de dias e de horas, do primeiro ao último horário que alguma delas usa.
- **O dia de semana sem aula** fica verde, com "livre", e a contagem de dias também.
- **O toque abre a grade** inteira, com as turmas, os horários e os professores. As setas passam para a vizinha, "Todas" volta para onde o aluno estava, e "Compartilhar" manda a imagem dela. Quando só há uma, ela já abre.
- **Só entram as maiores:** as grades com menos disciplinas são as mesmas sem uma delas. Quem quer menos usa o limite, em cima das grades, ao lado do que mais importa e das turmas. Cada ajuste gera de novo.
- **O que ficou de fora:** a grade diz quais das escolhidas não entraram e por quê.

## Mural da turma

O código fica em `src/features/MessageBoard` e `src/modules/community`.

- **A lista** começa pelas turmas com mensagem, da mais nova para a mais antiga: a última mensagem, quando chegou e quantas são novas. As outras ficam em "Ainda sem mensagens".
- **O que é novo** conta a partir da última mensagem que o aluno viu naquela conversa, neste aparelho. Na primeira vez, o que já está no mural conta como lido. As mensagens do próprio aluno não contam, e o contador para em "99+".
- **Sem a resposta do servidor,** a lista mostra as turmas, com um aviso, e não diz que elas estão sem mensagem.
- **O que vai para o servidor:** as turmas do aluno e a data da última mensagem que ele viu em cada uma, só para a resposta (ver [Dados e armazenamento](dados-e-armazenamento.md#para-o-servidor-próprio)).

## Início do seu jeito

No fim do Início, "Personalizar o Início" abre uma folha em que o aluno arruma a tela, e cada toque vale na hora:

- **Seções:** mostrar ou esconder e mudar a ordem da Próxima aula, Companhia agora e Agora no campus (onde existem), Próximas avaliações, Notas e Semana. As setas sobem e descem; o leitor de tela anuncia a nova posição. Com tudo escondido, o Início oferece voltar à folha. Fora do Maracanã, a seção do campus tem o nome e o conteúdo do [campus do aluno](no-campus.md#o-campus-do-aluno), e só entra na lista o que existe lá.
- **Saudação:** "Olá" e a data, só a data ou nenhuma.
- **Espaçamento:** normal (o espaço do app) ou compacto, com as seções mais juntas.
- **Detalhes:** o botão "Ver no mapa" da próxima aula e quantas avaliações aparecem no Início (1, 3 ou 5).
- **Restaurar** volta ao Início de sempre. O atalho "Notas" do ícone mostra as notas mesmo escondidas.
- **Onde fica:** só no aparelho, por conta (`home-layout` nas preferências; o logout apaga). Uma seção nova de uma versão futura entra no lugar dela, visível. O código está em `src/modules/home` e na folha `src/features/HomeLayout`.

## Aulas no calendário do celular

No fim da "Semana", "Levar para o calendário" põe as aulas num calendário só delas ("Aulas da UERJ") no calendário do celular. A folha diz o que vai (quantas disciplinas, até quando e o que pula) e tem um botão, "Adicionar aulas". O código fica em `src/modules/calendar` e `src/features/ClassCalendar`, e a parte nativa em `ClassCalendar.kt` e `GoogleCalendar.kt` (Android) e em `ClassCalendarModule.mm` (iPhone).

- **O que vai:** uma entrada por aula, de hoje ao último dia de aula, com a disciplina, a sala e o prédio no local e a turma e os tempos nas notas. As canceladas e as sem horário ficam de fora. O horário é sempre o de Brasília, mesmo com o celular em outro fuso.
- **Fim do período, feriados e recesso:** vêm do [aviso remoto](aviso-remoto.md#terms), porque o portal não os informa. Um feriado municipal vale só para as aulas daquela cidade. Sem as datas do período, vão as aulas até o fim da quarta semana seguinte, e as outras entram quando o aluno abre o app.
- **Mantido em dia:** quando a grade salva ou as datas mudam, o app corrige só o que mudou, de hoje em diante. O que o aluno fez no calendário continua lá: um alerta numa aula, uma aula apagada ou um compromisso dele no mesmo calendário.
- **Google Agenda:** ele esconde os calendários de outros apps até o aluno ligar a conta deles nas configurações, uma proteção contra spam. O app não consegue ligar a conta "AO UERJ" nem saber se ela está ligada. Se é o Google Agenda que abre o calendário do celular, a folha mostra esse passo logo depois de adicionar as aulas, e "Abrir o Google Agenda" leva às configurações dele. "Não achou as aulas?" mostra o passo de novo, também a quem o usa ao lado de outro calendário. As versões antigas dele, como a de 2022, já mostram as aulas, e aí o passo sobra. No iPhone, "Ver no calendário" abre o Calendário da Apple, que as mostra na hora. Quem usa o app do Google no iPhone também precisa ligar a conta nele, e isso o AO UERJ não diz.
- **Tirar:** "Aulas no calendário", no mesmo lugar, abre a folha com "Ver no calendário" e "Tirar do calendário". Sair da conta também tira as aulas. Se o aluno apagar o calendário no celular, o app não o recria.
- **Permissão:** o pedido sai no toque em "Adicionar aulas". O Android pede só para gravar, e o app não consegue ler os compromissos do aluno. No iPhone o acesso é o total: com o "só adicionar", o iOS não deixa o app corrigir nem tirar o que ele mesmo criou. O app só lê o calendário dele.
- **Sem acesso:** com a permissão recusada de vez, a folha leva às configurações. Se o aluno tirar o acesso depois, as aulas ficam como estão, a folha avisa que o app não as corrige mais, e "Tirar do calendário" pede o acesso de novo.
- **Onde fica:** no Android, só no aparelho, e desinstalar o app não apaga o calendário. No iPhone, na conta em que o aluno cria os eventos (o iCloud, por exemplo) ou, se ela não aceita calendário novo, em outra dele.

## Plano até a formatura

Em Meu Progresso, o cartão "Plano até a formatura" abre a tela do plano: as obrigatórias que faltam distribuídas pelos próximos períodos, com os pré-requisitos, os gargalos e o prazo máximo do curso. O código fica em `src/modules/graduation` e `src/pages/GraduationPlan`.

- **Fontes:**
  - O currículo e o histórico dizem o que falta. Meu Progresso usa a classificação do currículo atual: uma disciplina que era obrigatória e passou a eletiva não abate outra obrigatória pendente. O plano considera as disciplinas da grade do período como aprovadas.
  - A Síntese da Formação dá a versão curricular, os créditos que faltam em cada grupo e o prazo. Os períodos restantes são o máximo, mais os extras, menos os utilizados (os cursados e o inscrito).
  - "Período em curso" mostra a base da previsão. Se a matrícula do portal estiver adiantada em relação às aulas, o aluno pode ajustar esse período no plano. A escolha fica no aparelho, por conta, vale também no cartão de Meu Progresso e volta ao automático quando o portal avança de período. O plano começa no semestre seguinte ao escolhido; o prazo máximo continua ancorado na Síntese.
  - Em Meu Progresso, os créditos exigidos de cada grupo de eletivas também vêm da Síntese, e esses grupos não se configuram à mão. Os que ela não informa, ou todos quando ela não carrega ou o regime é seriado, usam os créditos configurados. Um grupo com 0 crédito exigido aparece como "Não exigida".
  - Os pré-requisitos vêm da Pesquisa de Disciplinas, uma página por disciplina que falta, duas por vez. Na primeira abertura, a tela mostra o progresso da leitura. As leituras ficam guardadas por versão curricular, e as aberturas seguintes não consultam o portal. Uma leitura interrompida continua de onde parou.
  - A leitura para em bloqueio, limite de acessos, portal fora do ar, falta de rede ou sessão perdida. O plano usa o que já foi lido e oferece "Tentar novamente". "Ler os pré-requisitos de novo" esquece as leituras e consulta tudo outra vez, sem o cache das páginas.
- **Regras:**
  - Cada grupo de pré-requisitos é um "ou", e todos os grupos valem. Um grupo com uma só alternativa entre as que faltam vira dependência.
  - Gargalo é a disciplina que trava, direta ou indiretamente, ao menos 3 outras. A cadeia mais longa de dependências é o mínimo de períodos possível.
  - A trava de créditos usa o mínimo informado no currículo da conta, inclusive quando é zero. Só na ausência desse valor usa a Pesquisa de Disciplinas, que pode listar outras ramificações; não escolhe o maior entre as duas fontes. A comparação conta os créditos obrigatórios aprovados, com os do período em curso.
  - A carga é contada em disciplinas por período, com no mínimo 2, o piso da inscrição. Cada formatura possível usa a menor carga que chega lá. O padrão é a mais cedo, e uma carga maior que não adianta a data não vira opção. Depois do prazo, só fica a mais cedo, quando nem ela cabe, ou a que o aluno já tinha escolhido.
  - Cada período recebe, até a carga, primeiro as disciplinas que travam outras; depois, pelo período recomendado no currículo. Um período fica com 1 disciplina só quando não há outra disponível, e o cartão avisa que ele está abaixo do mínimo da inscrição.
  - As eletivas entram como vagas "a escolher", no tamanho mais comum das disciplinas do grupo.
  - "Adiar um período", na folha da disciplina, guarda o período a partir do qual ela pode entrar. Antes, a folha mostra o efeito na formatura. "Restaurar o plano" desfaz todos os adiamentos.
- **O desenho** (`PlanDrawing.tsx`, com as contas em `drawingFrame.ts`): o curso inteiro numa figura só.
  - Cada quadrado é uma disciplina e cada coluna, um período: em cinza as que o aluno já passou, em azul cheio as de agora, vazadas as que faltam.
  - O capelo marca a formatura. Arrastar o capelo, ou tocar em outra data, divide de novo as que faltam. No leitor de tela, ele é um controle que sobe e desce.
  - A faixa verde no chão são os períodos de folga até o prazo, que é a linha tracejada.
  - O prazo costuma ficar muito longe. Enquanto cada coluna tem pelo menos 22 dp, o desenho mostra todos os períodos até ele. Quando não tem, o eixo é cortado ("//") depois da última formatura possível, e o prazo vai para o canto, com a data dele. Assim, um prazo daqui a 20 períodos não espreme os que importam.
  - Se nem assim couber, os períodos mais antigos somem primeiro, com o mesmo corte.
- **Limites:**
  - O plano não conhece vagas, horários, a oferta de cada período nem correquisitos. A inscrição de verdade pode mudar.
  - Sem a Síntese, não há prazo, e os créditos exigidos das eletivas são os configurados em Meu Progresso.
  - Uma disciplina sem os pré-requisitos lidos entra como livre, com aviso. Uma que depende de disciplina fora das que faltam fica fora do plano, também com aviso.
- **Gerador de grades:** o app manda ao gerador quantas obrigatórias que faltam cada disciplina trava, pelos pré-requisitos lidos aqui (o `criticality` da prioridade `CRITICAL_FIRST`, ver [server/README.md](../server/README.md#gerador-de-grades)).
- Para desligar a tela sem nova versão, inclua `graduation-plan` em `disabledFeatures` do [aviso remoto](aviso-remoto.md#disabledfeatures).

## Atividades complementares

Em Meu Progresso, a seção "Atividades complementares" mostra as horas que contam e, ao tocar num tipo de atividade, as atividades dele.

- **Fonte:** as duas tabelas que "Disciplinas Realizadas" só traz para quem tem atividades registradas (`parsers/ComplementaryActivities.ts`):
  - a das atividades (período, tipo, horas e descrição);
  - o "Resumo por Tipo de Atividade", em que cada tipo conta só até um teto (CH Máxima); o que passa dele é excedente e não conta.
- **Leitura:** a mesma página do histórico. O adaptador compartilha por 15 segundos a requisição dessa página, então o histórico e as atividades pedidos juntos saem de uma requisição só.
- **Carga exigida:** a página não a informa. Ela aparece ("120 h de 200 h · faltam 80 h") só quando a Síntese da Formação traz um requisito de atividades complementares; senão, a seção mostra o total que conta.
- Sem atividades nem exigência, a seção não aparece.

## Aviso de vaga

Na Pesquisa de Disciplinas, cada turma lotada tem a chave "Avisar se abrir vaga". Quando abre uma, chega "Abriu vaga em Cálculo III", com "Turma 2 · 39 de 40 ocupadas. Toque para conferir.", e o toque abre a disciplina lida de novo no portal. O código fica em `src/modules/seat-alerts`, `src/features/SeatAlerts` e `server/src/modules/seat-alerts`.

- **Quem lê as vagas:** os celulares, cada um com a própria conta. Eles mandam só os números ao servidor, que não tem a senha de ninguém nem entra no portal.
  - Quem abre uma disciplina no app ajuda quem espera por ela, sem tocar em nada. Só vão os números de uma disciplina que alguém espera.
  - O celular de quem espera também lê com o app fechado. O servidor dá a vez a um celular de cada vez, a cada 10 minutos por disciplina, e cada celular lê até 3 disciplinas a cada 25 minutos. Assim, mais gente esperando a mesma turma não pesa mais no portal.
- **Quanto demora:** quando alguém abre a disciplina no app, até 1 minuto no iPhone e uns 15 no Android. Sem ninguém abrindo, uns 30 minutos, se o sistema deixar a tarefa rodar. Das 22h às 7h, ninguém lê em segundo plano nem recebe aviso.
- **Uma vez por vaga:** a vaga que continua aberta não avisa de novo. A turma que lota e abre outra vez avisa outra vez. A vaga que o aluno já viu na página da disciplina não vira aviso.
- **Na página da disciplina:** quem espera vaga nela vê as de agora. Ao abrir a página ou voltar para o app com ela na tela, a leitura de mais de 5 minutos é refeita. Para os outros alunos, ela vale 6 horas.
- **Limites:** até 10 avisos por aluno, e cada um acaba sozinho em 14 dias.
- **Onde desligar:** na própria turma, que mantém a chave mesmo com vaga, ou em "Avisos de vaga", na Pesquisa de Disciplinas, que mostra todos.
- **Onde não aparece:** sem a sessão de aluno (Android sem a Play, iPhone sem o App Attest), não há chave nem lista.
- **O que ele não faz:** o app não pede a vaga pelo aluno nem a guarda para ele. A inscrição e o SAID continuam no Aluno Online.
- **Quando a UERJ fecha as consultas:** ninguém lê as vagas, e o aviso não sai. Na inscrição de novembro de 2026, quase todo o Aluno Online fechou, e a página da disciplina junto. O celular de quem espera tenta de novo a cada 2 horas. Falta ver se ela fica aberta durante o SAID.
- Para desligar sem nova versão, inclua `seat-alerts` em `disabledFeatures` do [aviso remoto](aviso-remoto.md#disabledfeatures).

Como o aviso chega em cada sistema está em [Notificações](notificacoes-e-widget.md#outros-avisos), e as regras do servidor, em [server/README.md](../server/README.md#aviso-de-vaga).

## Conta de demonstração

A App Store e a Google Play pedem um acesso que funcione sempre, de qualquer lugar. Como só a UERJ cria matrículas, o app traz uma conta de demonstração, com um aluno fictício guardado no próprio app.

- **Credenciais:** matrícula `123456` e senha `aouerj-demo`, na tela de login normal (`src/adapters/outbound/demo/account.ts`). São públicas: a conta não dá acesso a nada real.
- **O que ela mostra:** todas as telas, com dados inventados e datas contadas a partir de hoje (o período corrente, aulas de segunda a sábado de manhã, à tarde e à noite, P1 lançada e P2 pendente, RID, resultado da inscrição, Síntese, documentos). Três disciplinas têm uma turma lotada (a turma 1 de Segurança da Informação, IME02-11031, por exemplo), e a vaga abre 10 minutos depois de ligar o aviso. O Início avisa "Conta de demonstração. Os dados são fictícios.", e o menu mostra "Conta de demonstração" no lugar da matrícula.
- **Isolamento:**
  - nenhuma requisição ao Aluno Online, em nenhum caminho (login, abertura, segundo plano). Com a matrícula demo e a senha errada, o login é recusado no aparelho;
  - nenhuma identidade no servidor: a sessão de aluno responde "identificação desligada", e o app nem chega a atestar (Play Integrity, App Attest);
  - mural, Companhia agora, Agora no campus, aviso de vaga, salas da turma e relatos respondem no aparelho; o que se posta fica na memória até o app fechar. Sem o push do servidor, no iPhone a vaga aparece só dentro do app;
  - o PDF dos documentos é uma página "Documento fictício, sem valor", sem imitar o da UERJ;
  - o gerador de grade vai ao servidor de verdade, sem identificar o aluno, como num aparelho sem a Play.
- **Sem pedido de avaliação** na loja, e os eventos do Sentry levam a marca `demo_account`.
- **Como funciona no código:** ver [Arquitetura](arquitetura.md#conta-de-demonstração).
