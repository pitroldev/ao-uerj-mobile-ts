# Política de privacidade do AO UERJ

**Última atualização:** 28 de dezembro de 2026

O AO UERJ é um app não oficial e de código aberto para alunos da UERJ. Ele não tem vínculo com a universidade e usa a sua conta do Aluno Online. Esta política explica o que fica no seu celular, o que vai para o servidor do app, quem vê cada coisa e por quanto tempo. Ela vale para o app no Android, distribuído pela Google Play, e no iPhone, distribuído pela App Store.

## Resumo

- A sua senha do Aluno Online só vai para o portal da UERJ e fica guardada, cifrada, no seu celular.
- As suas notas, o histórico, a grade e os documentos ficam no seu celular. Eles não vão para o servidor do app. Para mostrar o mural, vão só os códigos das disciplinas e das turmas que você cursa, e o servidor não os guarda.
- O app manda ao servidor do AO UERJ a sua **matrícula** e o seu **nome**, para confirmar que você é aluno e moderar o mural, a Companhia agora e o Agora no campus.
- Se você ligar um **aviso de vaga**, o servidor passa a saber qual turma você espera. Os outros alunos não ficam sabendo.
- Se você **anotar a sala** de uma aula para a turma, os colegas veem a sala, mas não quem anotou. Dá para deixar só para você.
- O app não tem anúncios, não usa ferramentas de análise ou de rastreamento e não vende dados.
- O app não usa a sua localização, a câmera, o microfone nem os contatos. O calendário, só se você levar as aulas para ele.
- Você pode pedir acesso, correção ou exclusão dos seus dados pelo e-mail **contato@pitrol.dev**.

## Quem cuida dos dados

O AO UERJ é feito e mantido por Petro Cardoso ([pitrol.dev](https://pitrol.dev)), o controlador dos dados descritos aqui, nos termos da Lei Geral de Proteção de Dados (LGPD, Lei nº 13.709/2018). O contato para qualquer assunto de privacidade é **contato@pitrol.dev**.

A UERJ não opera o app e não responde por ele. O que acontece dentro do Aluno Online segue as regras da própria universidade.

## O que fica só no seu celular

O app entra no Aluno Online direto do seu celular, como um navegador faria. Tudo nesta seção fica no aparelho e não passa pelo servidor do AO UERJ. No iPhone, as aulas que você levar para o calendário podem ir para a sua conta da Apple (veja abaixo).

- **Login:** a matrícula e a senha ficam no armazenamento seguro do sistema (o Android Keystore ou o Keychain do iPhone), só neste aparelho e fora do backup. No iPhone, elas abrem depois do primeiro desbloqueio desde que o celular ligou, para os avisos do portal chegarem também com a tela bloqueada, como no Android. A senha e os cookies do portal só vão para o Aluno Online (`alunoonline.uerj.br`).
- **Dados do portal:** grade, notas, histórico, currículo, Síntese da Formação, RID e disciplinas ficam num cofre cifrado (no Android, AES-256-GCM com a chave no Android Keystore; no iPhone, com uma chave P-256 no Keychain, só deste aparelho), fora do backup do celular, para o app abrir sem internet ou com o portal fora do ar. Essa cópia vale até 180 dias (o RID e os detalhes de disciplinas, 7 dias).
- **Documentos:** os PDFs que você escolhe guardar ficam no mesmo cofre, no máximo 5 por conta.
- **O que você anota:** faltas, provas e trabalhos, as salas que você deixa só para você, o Plano até a formatura e as escolhas dos lembretes e dos avisos.
- **Lembretes e avisos:** os lembretes de aula e os avisos de nota nova, do RID e da inscrição são montados no celular. Para os avisos, o app consulta o portal em segundo plano, do próprio celular. No iPhone, o servidor do AO UERJ só manda um sinal sem conteúdo, a cada 4 horas, para o celular fazer essa consulta; a consulta e as notas continuam no celular (ver "Avisos com o app fechado, no iPhone", abaixo). O aviso de vaga é a exceção: o pedido vai para o servidor (ver "Aviso de vaga", abaixo).
- **Widget "Próxima aula":** guarda a disciplina, o horário e a sala das suas aulas, para aparecer com o app fechado.
- **Aulas no calendário:** se você tocar em "Adicionar aulas", o app põe as suas aulas (disciplina, sala, turma e horário) num calendário só delas, no calendário do celular, e as corrige quando a grade muda. Ele não lê os seus outros compromissos. No Android, esse calendário fica só no aparelho. No iPhone, ele entra na conta em que você cria os seus eventos: se for o iCloud, a Apple o guarda e o mostra nos seus outros aparelhos. Os outros apps que podem ver o seu calendário também veem as aulas.
- **Preferências do app:** o tema, os avisos que você dispensou e o histórico de uso que decide quando o app pede uma avaliação na loja.

Quando você sai da conta, o app apaga do celular o login, os dados do portal, os PDFs, as anotações, os lembretes e o widget dessa conta, e tira as aulas do calendário. As preferências do app ficam até você desinstalá-lo. Desinstalar apaga tudo, menos as aulas no calendário: tire-as antes, no app. Se esquecer, apague o calendário "Aulas da UERJ" no Calendário do iPhone ou desligue a conta "AO UERJ" no Google Agenda (Configurações > Gerenciar contas).

## O que vai para o servidor do AO UERJ

O servidor do app fica em `pitrol.dev`. Toda a comunicação usa HTTPS.

### Identificação do aluno

Para usar o mural, a busca de docentes, a Companhia agora, o Agora no campus, o aviso de vaga, as salas da turma, o relato de erro e o gerador de grades, o app confirma que você é aluno da UERJ. Logo depois do login no Aluno Online, ele manda ao servidor a sua **matrícula** e o seu **nome**, como aparecem no portal, um código desta instalação do app e uma verificação de que o app é o original: no Android, a do Google Play (Play Integrity), de que ele veio da Play Store; no iPhone, a da Apple (App Attest), de que ele é o app do AO UERJ, num iPhone de verdade.

- **Para que usamos:** para saber quem escreveu cada mensagem do mural, quem mandou cada relato, quem participou de um grupo da Companhia agora, quem mandou cada aviso do Agora no campus, quem pediu cada aviso de vaga e quem anotou cada sala. Também para moderar: impedir que a mesma pessoa entre duas vezes e suspender quem for denunciado por assédio, spam ou outro abuso.
- **Quem vê:** os outros alunos veem só o primeiro nome que você escolher, ou o nome que você assina no mural. A matrícula e o nome completo só aparecem para a moderação do app.
- **Como guardamos:** a matrícula e o nome ficam cifrados no banco (AES-256-GCM). A busca pela matrícula usa um código derivado dela (HMAC), e não a matrícula em si. Do celular, guardamos só um código derivado do id da instalação.
- **Sessão:** o app recebe uma sessão, que vence depois de 30 dias sem uso e fica no cofre do celular, fora do backup. Sair da conta encerra a sessão no servidor.
- **Suspensão:** se a sua conta for suspensa, o app mostra até quando e por quê. A suspensão vale em qualquer aparelho.
- **Sem essa verificação** (em aparelhos Android sem os serviços do Google, ou num iPhone que não tenha o App Attest), o app não faz essa identificação: as funções entre alunos (o mural, a Companhia agora e o Agora no campus) não abrem, o aviso de vaga não aparece, e as salas que você anota ficam só no celular. O relato de erro ainda chega, sem dizer quem mandou.

### Mural de mensagens

Quando você escreve no mural de uma turma, o app manda o nome que você quer mostrar, a disciplina, a turma, o período e o texto. A mensagem aparece para quem abrir o mural da mesma turma. Ela fica guardada sem prazo de remoção, ligada à sua identificação, para a moderação.

Para mostrar a última mensagem de cada turma e quantas são novas para você, o app manda ao servidor os códigos das disciplinas e das turmas que você cursa, o período e a data da última mensagem que você viu em cada uma. O servidor usa isso só para responder e não guarda. A data de leitura fica no seu celular até você sair da conta.

### Busca de docentes

O app só lê a lista de docentes e das turmas de cada um. O que você procura não fica ligado a você.

### Gerador de grades

Quando você pede para gerar, o app manda as turmas e as preferências escolhidas. O servidor calcula as grades, responde e não guarda nada. A sua identificação, quando existe, só serve para limitar quantos pedidos cada aluno faz por minuto.

### Aviso de vaga

Quando você liga **Avisar se abrir vaga** numa turma lotada, o servidor guarda, ligados à sua conta, a disciplina, a turma, a hora do pedido e a do último aviso. O pedido vale por 14 dias.

- **Ninguém vê que você espera.** O app dos outros alunos recebe só a lista das disciplinas em que alguém espera vaga, sem dizer quem nem quantos.
- **Os números de vagas vêm dos celulares.** O servidor não entra no Aluno Online. Quando você abre uma disciplina em que alguém espera vaga, o seu app manda ao servidor quantas vagas cada turma tem e quantas estão ocupadas, mesmo que você não tenha nenhum aviso ligado. O servidor guarda só esses números, sem dizer quem leu.
- **Com o app fechado:** se você espera uma vaga, o seu celular também lê a página dessa disciplina no Aluno Online, com o seu login, das 7h às 22h e no máximo a cada 25 minutos. A sua senha não passa pelo servidor do app.
- **No iPhone:** o código de notificação da Apple vai junto com o pedido. O servidor usa esse código para avisar que abriu vaga e para acordar o app quando ninguém lê a disciplina há meia hora. O aviso passa pela Apple com o nome da disciplina e o número da turma. No Android, o próprio celular pergunta ao servidor e mostra o aviso, sem esse código.
- O pedido sai do servidor quando você desliga o aviso, quando sai da conta ou depois dos 14 dias. Os números de vagas somem 15 dias depois da última leitura.

### Salas da turma

Quando o Aluno Online não informa a sala de uma aula, você pode anotá-la. Se você tocar em **Salvar para a turma**, o app manda ao servidor a disciplina, a turma, o dia da semana, o horário e a sala daquela aula. O mesmo vale quando você confirma ou corrige a sala que um colega anotou.

- **Os colegas não veem quem anotou.** Eles veem a sala e quantos disseram o mesmo. O servidor liga a sua resposta à sua conta para contar cada aluno uma vez só, e a moderação vê quem foi.
- **Só vai sala com número.** Um texto sem número, ou o que você salva em **Só para mim**, fica no seu celular.
- **Para mostrar as salas da turma,** o app baixa a lista do período inteiro e procura as suas aulas no celular. Esse pedido não diz ao servidor quais são as suas.
- **Para tirar da turma,** apague a sala no app ou salve em **Só para mim**. Sair da conta apaga as suas anotações do celular, mas a turma continua vendo a sala. No último dia de aula do período, tudo sai do servidor.

### Companhia agora

A Companhia ajuda a combinar a volta em grupo. Ao tocar em **Topo ir junto**, você envia o trecho, o horário e o primeiro nome ou apelido mostrado na tela. O servidor vincula o pedido à sua conta de aluno para evitar duplicatas e aplicar bloqueios. A escolha do horário usa a grade no celular. A Companhia não recebe a grade nem acompanha sua localização.

- Enquanto você espera, nenhum outro aluno vê seu pedido. Se ninguém topar até cinco minutos antes da saída, ele expira. Só quem entra no mesmo grupo vê seu primeiro nome ou apelido, o sinal de encontro e os recados prontos. A tela deixa de mostrar os nomes dos colegas e o sinal dez minutos depois do horário.
- A resposta sobre o encontro fica no pedido até ele ser apagado. Os colegas não veem a resposta. Para entender como a função está sendo usada, contamos por dia os convites, ajustes, pedidos, grupos, respostas e os motivos opcionais para dispensar o convite, sem nome nem matrícula nessas contagens.
- Se você bloquear alguém, o servidor guarda os identificadores das duas contas para evitar que voltem a entrar juntas em um grupo. Se houver denúncia, a moderação recebe o motivo, o trecho, o horário, quem denunciou e quem participava do grupo. A moderação pode identificar os alunos.
- Se você pedir um aviso de formação no iPhone, o servidor recebe o código de notificação da Apple junto com o pedido. Ele deixa de usar esse código ao avisar, ao cancelar ou quando a saída perde a validade. O aviso passa pela Apple sem nomes, horário ou destino. No Android, o celular consulta o próprio pedido em segundo plano.
- Em versões anteriores, ainda pode haver mesas de almoço ou grupos abertos em uma lista. Os pedidos privados desta versão ficam fora dessa lista.

### Avisos com o app fechado, no iPhone

O iPhone não deixa o app olhar o portal de tempos em tempos sozinho, então o servidor ajuda, sempre com o código de notificação deste iPhone, criado pela Apple, ligado à sua conta:

- **Avisos do portal:** com algum aviso do portal ligado (nota nova, RID, inscrição, documento), o código fica registrado no servidor, que manda um sinal sem conteúdo a cada 4 horas, das 7h às 22h, para o celular consultar o portal. O servidor não entra no portal nem recebe as suas notas. O registro sai quando você desliga esses avisos ou sai da conta, e some sozinho depois de 7 dias sem o app abrir.
- **"Avisar quando voltar":** o pedido vai ao servidor com o código, e o servidor, que já testa se o portal está no ar, manda "O Aluno Online voltou" quando ele responde. O pedido sai quando o servidor avisa, quando você cancela, quando sai da conta ou depois de 3 dias.

No Android, o próprio celular faz isso, e nada vai ao servidor.

### Agora no campus

Quando você avisa algo sobre o campus (por exemplo, "elevadores parados no hall do bloco C"), o app manda o tipo, a situação, o campus (Maracanã ou São Gonçalo) e o lugar, escolhidos de listas prontas, sem texto livre. Também vão as suas respostas "Continua" e "Acabou", os "Valeu", os "Não é verdade" e quais avisos você viu, para contar quantos alunos viram cada um.

- Os outros alunos veem o aviso sem saber quem avisou. A moderação vê quem foi.
- **"Pedir atualização" e "Me avise":** o servidor guarda o pedido ligado à sua conta, com a hora e o prazo (15 minutos para a atualização, 30 para o "Me avise"), para levar a resposta até você. Os outros alunos veem só quantas pessoas pediram uma atualização. O pedido some quando você cancela ou até 30 minutos depois do prazo.
- **Tempo na fila do bandejão:** quando você toca em "Entrei na fila" e em "Fui atendido", o servidor guarda os dois horários com um código calculado a partir da sua conta, do dia e do turno, sem o seu nome nem a sua matrícula. Esse código evita contar a mesma pessoa duas vezes. Os outros alunos veem só o tempo estimado, quando há pelo menos três medições. Você pode cancelar a medição ou removê-la logo depois de terminar. A que não termina some em cerca de 1 hora e meia, e a terminada fica 30 dias, para mostrar o tempo de espera de cada horário.
- O app não usa a sua localização: o "no seu caminho" sai da sua grade, no celular, e a grade não vai para o servidor.
- **O seu campus:** o app sugere um pelo código das disciplinas da sua grade, e você confirma ou troca. A escolha fica no celular e some quando você sai da conta. O servidor sabe só de qual campus é o aviso que você manda e a lista que você abre.
- **Avisos com o app fechado, no iPhone:** com os avisos do Agora no campus ligados, o app manda ao servidor o código de notificação deste iPhone, criado pela Apple, ligado à sua conta. O servidor usa esse código para avisar quando o seu aviso é confirmado, quantos agradeceram quando ele acaba, quando chega a resposta do que você pediu e quando o seu nível sobe, e para acordar o app de vez em quando enquanto há aviso confirmado no campus. Quem decide se pergunta "ainda está lá?" é o seu celular, com a sua grade. O código sai do servidor quando você desliga esses avisos ou sai da conta, e some sozinho depois de 30 dias sem o app abrir. No Android, o próprio celular olha a lista, sem esse código.
- Os seus pontos e o seu nível ficam na sua conta, no servidor, e ninguém mais os vê.
- Para saber se essas funções ajudam, contamos por dia quantos pedidos, "Me avise" e medições houve e quantos tiveram resposta, sem nome nem matrícula nessas contagens.
- Os avisos ficam 70 dias, para o resumo do mês anterior. As respostas, os "Valeu", as denúncias e o que você viu somem cerca de 2 dias depois do fim do aviso. As contagens do dia de cada aluno somem em 3 dias. Os pontos ficam enquanto a conta existir. No celular, a última lista de avisos fica até 30 minutos, para abrir sem internet.

### Relato de erro

Quando você relata um problema, o app manda a tela, o que você escreveu e um diagnóstico técnico: a operação que falhou, o tipo de erro (e o de cada leitura do Aluno Online que estava falhando), a versão do app (com a atualização que ela roda, se houver uma) e, às vezes, o código da disciplina. No relato do gerador de grades, vai também um resumo da sua última tentativa, só com números: o passo em que você parou, quantas disciplinas e turmas havia, quantos horários ocupados você marcou e o resultado. Nenhuma disciplina, turma ou horário vai junto. Com a identificação, o servidor sabe quem mandou.

Nas telas que leem o Aluno Online (a grade, as notas, o RID, o histórico, o currículo, as disciplinas), vai também a página do portal daquela tela, e a de cada leitura que estava falhando, para descobrirmos o que mudou nela. Antes de sair do celular, a página é anonimizada: o seu nome, a sua matrícula, as notas, os resultados, os nomes de disciplinas e professores, as salas e qualquer outro texto viram marcas (letra por "x", número por "9"). Ficam só a estrutura da página, os códigos das disciplinas, os tempos e horários das aulas e os textos fixos do portal, como os títulos das colunas. Scripts, imagens e os códigos de acesso do portal são apagados. Você pode desligar o envio da página no próprio relato, em "Mandar a página do portal". Os relatos ficam guardados sem prazo de remoção, para corrigir o app.

Os relatos das versões 1.x do app levavam a página do portal em que o erro aconteceu, que pode ter dados pessoais. Eles ficam só no servidor, fora do código público, e podem ser apagados a pedido.

### Sugestões

Quando você manda uma ideia em "Sugerir uma ideia", o app manda o título, o que você escreveu, a parte do app em que ela mexe, a sua resposta para "O Aluno Online já faz isso?", a versão do app e o sistema (Android ou iPhone). Com a identificação, o servidor sabe quem mandou, para limitar a três por dia e mostrar a você as suas em "Minhas sugestões".

- **A sugestão fica pública.** A moderação lê antes e, se publicar, ela vira um issue no [repositório do app no GitHub](https://github.com/pitroldev/ao-uerj-mobile-ts/issues), aberto pela conta do próprio projeto. Vão o título, as respostas, a parte do app, a versão e o sistema. Não vão o seu nome, a matrícula, o e-mail nem o aparelho. Por isso o app recusa telefone, e-mail, @ e links no texto.
- Quando você soma o seu pedido a uma sugestão que já existe, o issue mostra só quantos alunos pediram, sem dizer quem.
- O servidor guarda as suas sugestões e os pedidos somados enquanto a conta existir, e lê no GitHub o andamento de cada uma (planejada, em andamento, feita) para mostrar no app. Um issue já publicado fica no GitHub; se ele tiver algo seu por engano, peça e a gente apaga.

### Situação do portal

Quando o Aluno Online cai, o app pergunta ao servidor se o portal voltou, no máximo a cada 2 minutos. Esse pedido não leva dados seus.

### Atualizações do app

Ao abrir, o app pergunta ao servidor do AO UERJ se há uma atualização do código dele, para receber correções (por exemplo, quando o Aluno Online muda) sem esperar uma versão nova na loja. O pedido leva o sistema (Android ou iPhone), a versão do app, a atualização que está instalada e um código aleatório desta instalação, criado pela biblioteca de atualização, que não diz quem você é. O servidor não guarda esse código nem liga o pedido à sua conta. A atualização vem assinada pelo AO UERJ, e o app recusa qualquer código que não tenha essa assinatura. Ela usa a biblioteca `expo-updates`, mas não passa pelos servidores da Expo.

### Registros técnicos

O servidor do app registra cada pedido sem o IP, sem o User-Agent e sem o conteúdo: só o caminho, o resultado e quanto tempo levou. Para limitar abusos, ele conta os pedidos por IP na memória, sem gravar. Como em quase todo site, o servidor web que fica na frente pode manter registros de acesso com o IP e o horário, apagados periodicamente.

## Serviços de outras empresas

- **UERJ (Aluno Online):** o app conversa com o portal em seu nome, com o seu login.
- **Google (Android):** a Play Integrity confirma que o app é o original. O Google vê que o app pediu a verificação, mas não recebe a sua matrícula nem o seu nome, só um código calculado a partir deles. Atualizar e avaliar o app usam a própria Play Store, sem dados do AO UERJ. Esses serviços seguem a [política de privacidade do Google](https://policies.google.com/privacy).
- **Apple (iPhone):** o App Attest confirma que o app é o original. O iPhone cria uma chave nova a cada entrada, e a Apple recebe essa chave e um código calculado a partir do pedido, nunca a sua matrícula nem o seu nome. Atualizar e avaliar o app usam a própria App Store, sem dados do AO UERJ. Para avisar de versão nova, o app lê a ficha pública dele na App Store, uma consulta que só leva o código do app, sem nada seu. Os avisos que o servidor manda ao iPhone (o aviso de formação do grupo, o Agora no campus, o aviso de vaga, o "Avisar quando voltar" e o sinal dos avisos do portal) saem do servidor pelo serviço de notificações da Apple (APNs), com o código de notificação do iPhone e o texto do aviso, sem a sua matrícula nem o seu nome. Esses serviços seguem a [política de privacidade da Apple](https://www.apple.com/br/legal/privacy/).
- **GitHub (Microsoft):** o app baixa, no máximo a cada 15 minutos, um arquivo de avisos e de configuração deste repositório, em `raw.githubusercontent.com`. O pedido não leva dados seus, mas o GitHub vê o IP, o horário e o User-Agent. As sugestões publicadas viram issues públicos no repositório, abertos pelo servidor do AO UERJ, sem nada que diga quem mandou ([declaração de privacidade do GitHub](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement)).
- **Oracle Cloud e MongoDB Atlas:** o servidor roda numa máquina da Oracle Cloud, e o banco de dados fica no MongoDB Atlas. Eles guardam os dados em nome do AO UERJ e não os usam para outra coisa. Esses serviços podem ficar fora do Brasil, inclusive nos Estados Unidos.
- **Links e compartilhamento:** "Como chegar", no mapa, abre o Google Maps só com o destino. Os links do Sobre abrem o GitHub, o LinkedIn e a loja do app (a Play Store ou a App Store). Quando você compartilha a grade ou o convite do app, você escolhe o app de destino (o WhatsApp, por exemplo), e o que você manda segue as regras dele.

## O que o app não faz

- Não mostra anúncios.
- Não usa ferramentas de análise, de rastreamento ou de publicidade, nem o identificador de publicidade do Android ou do iPhone.
- Não vende os seus dados nem os compartilha para publicidade.
- Não pede a localização, a câmera, o microfone, os contatos nem os arquivos do celular.
- Não manda ao servidor a sua senha, as suas notas, o histórico nem a sua grade de horários. Ao anotar uma sala para a turma, vão só os dados daquela aula. Para mostrar o mural, só as disciplinas e as turmas que você cursa.

## Por quanto tempo

| O quê                                                | Onde               | Por quanto tempo                                                |
| ---------------------------------------------------- | ------------------ | --------------------------------------------------------------- |
| Login e dados do portal                              | celular            | até você sair da conta (os dados do portal valem até 180 dias)  |
| Aulas no calendário, se você as levar                | seu calendário     | até você tirá-las ou sair da conta                              |
| Cadastro (matrícula, nome e aparelhos)               | servidor           | enquanto você usar o app, ou até você pedir a exclusão          |
| Sessão                                               | servidor e celular | até 30 dias sem uso, ou até você sair da conta                  |
| Mensagens do mural e relatos de erro                 | servidor           | sem prazo, até você pedir a exclusão                            |
| Até onde você leu o mural                            | celular            | até você sair da conta                                          |
| Aviso de vaga (a disciplina e a turma)               | servidor           | até você desligar ou sair, ou 14 dias                           |
| Vagas lidas pelos celulares, sem dizer quem leu      | servidor           | 15 dias depois da última leitura                                |
| Sala que você anotou para a turma                    | servidor           | até você apagar, ou até o último dia de aula do período         |
| Pedido sem grupo na Companhia agora                  | servidor           | até 40 minutos depois do horário da saída                       |
| Grupo da Companhia agora e resposta sobre o encontro | servidor           | até 2 horas depois da saída                                     |
| Bloqueios entre participantes                        | servidor           | sem expiração automática                                        |
| Mesas abertas em versões anteriores                  | servidor           | até 30 minutos depois do horário                                |
| Denúncias da Companhia agora                         | servidor           | 30 dias                                                         |
| Aviso da Companhia no iPhone                         | servidor           | até avisar, cancelar ou vencer o pedido                         |
| Código de aviso do Agora no campus (iPhone)          | servidor           | até você desligar os avisos ou sair, ou 30 dias sem abrir o app |
| Código de aviso dos avisos do portal (iPhone)        | servidor           | até você desligar os avisos ou sair, ou 7 dias sem abrir o app  |
| "Avisar quando voltar" no iPhone                     | servidor           | até avisar, você cancelar ou sair, ou 3 dias                    |
| Avisos do Agora no campus                            | servidor           | 70 dias                                                         |
| Respostas, "Valeu", denúncias e o que você viu       | servidor           | cerca de 2 dias depois do fim do aviso                          |
| "Pedir atualização" e "Me avise"                     | servidor           | até você cancelar, ou até 30 minutos depois do prazo            |
| Tempo na fila do bandejão, sem terminar              | servidor           | cerca de 1 hora e meia, ou até você cancelar                    |
| Tempo na fila do bandejão, terminado                 | servidor           | 30 dias                                                         |
| Pontos e nível do Agora no campus                    | servidor           | enquanto a conta existir                                        |
| Sugestões e pedidos somados                          | servidor           | enquanto a conta existir, ou até você pedir a exclusão          |
| Sugestão publicada (sem identificação)               | GitHub, público    | enquanto o repositório existir                                  |
| Contagens sem nome                                   | servidor           | até meio ano                                                    |

## Seus direitos

Pela LGPD (art. 18), você pode pedir:

- a confirmação de que tratamos dados seus e o acesso a eles;
- a correção de dados errados ou desatualizados;
- a anonimização, o bloqueio ou a exclusão de dados desnecessários;
- a portabilidade dos seus dados;
- a informação sobre com quem os dados são compartilhados;
- a exclusão dos seus dados;
- a oposição a um tratamento.

Para pedir, mande um e-mail para **contato@pitrol.dev** com a sua matrícula. Podemos pedir uma confirmação de que a conta é sua. A resposta chega em até 15 dias.

Na exclusão, apagamos o seu cadastro, os aparelhos, as sessões, os avisos de vaga, as salas que você anotou e os pontos, e tiramos o vínculo com você das mensagens, dos relatos e dos avisos. Se preferir, apagamos também as mensagens e os relatos.

Você também pode reclamar à Autoridade Nacional de Proteção de Dados ([ANPD](https://www.gov.br/anpd)).

## Base legal

- **Executar as funções que você usa** (LGPD, art. 7º, V): o login no portal, o mural, a Companhia agora, o Agora no campus, o aviso de vaga, as salas da turma, o gerador de grades e o relato de erro.
- **Legítimo interesse** (LGPD, art. 7º, IX): confirmar que você é aluno, manter o app seguro, evitar fraudes e moderar as funções entre alunos.

## Segurança

- Toda a comunicação usa HTTPS.
- No celular, os dados ficam num cofre cifrado, fora do backup.
- No servidor, a matrícula e o nome ficam cifrados, e só a moderação os abre.
- O código é aberto: qualquer pessoa pode conferir o que o app faz no [repositório](https://github.com/pitroldev/ao-uerj-mobile-ts).

Se acontecer um incidente de segurança que possa trazer risco ou dano relevante aos alunos, avisamos os afetados e a ANPD.

## Crianças

O app é feito para alunos da UERJ e não é voltado a crianças.

## Mudanças nesta política

Quando esta política mudar, a data no topo muda. O histórico de todas as versões fica no [GitHub](https://github.com/pitroldev/ao-uerj-mobile-ts/commits/main/docs/privacidade.md). As mudanças importantes também aparecem no app.
