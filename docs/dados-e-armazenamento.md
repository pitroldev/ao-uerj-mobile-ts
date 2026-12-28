# Dados e armazenamento

O que o app guarda, onde e o que sai do aparelho, no nível do código. É a referência para quem mexe em qualquer coisa que grava ou envia dados.

> [!IMPORTANT]
> Isto **não** é a política de privacidade. A política publicada é [`docs/privacidade.md`](privacidade.md): o link da Play Console e o do Sobre apontam para a página dela no GitHub, então o arquivo não muda de caminho (o `pnpm test:tooling` confere). Toda mudança no que o app guarda ou envia (as listas abaixo) entra lá também, com a data do topo, e no formulário "Segurança dos dados" da Play Console.

## No aparelho

### Conta e portal

- **Credenciais e identificação da conta:** no Keychain (iPhone) ou no Keystore (Android), por `react-native-keychain`. No iPhone, o item abre depois do primeiro desbloqueio desde que o aparelho ligou e só neste aparelho (`AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`, fora do backup), para a verificação no portal rodar com a tela bloqueada, como no Android. As contas gravadas antes, só com o aparelho desbloqueado, passam para esta na próxima entrada no app, que regrava a conta.
- **Cookies, token e IDs de requisição:** efêmeros, pertencem ao adaptador do Aluno Online.
- **Migração do app antigo:** a migração do antigo Redux persistido transfere as credenciais para o armazenamento seguro e remove a cópia em texto simples. Se a transferência falhar, um novo login pode ser necessário.
- **Reinstalação no iPhone:** o Keychain sobrevive à desinstalação; ver [iOS](ios.md#outros-detalhes).

### Cofre

O cache acadêmico persistido tem dono explícito (a conta), e a interface conserva a última resposta quando uma atualização falha. Ele fica no cofre do app:

- **Android:** AES-256-GCM, chave não exportável no Android Keystore, arquivos fora do backup (`noBackupFilesDir`).
- **iPhone:** ECIES com chave P-256 no Keychain, só deste aparelho, e arquivos em Application Support fora do backup.

| O quê                                                                                                       | Validade no cofre |
| ----------------------------------------------------------------------------------------------------------- | ----------------- |
| Grade, notas, histórico, currículo, Síntese da Formação, disciplinas universais e atividades complementares | 180 dias          |
| RID e detalhes de disciplinas                                                                               | 7 dias            |
| A última lista de cada campus do Agora no campus, sem os pedidos, os alertas e a medição do aluno           | 30 minutos        |

- A cópia antiga, sem cifra, é lida uma vez na atualização e apagada na primeira gravação.
- Sem o cofre (módulo nativo ausente), o cache segue no AsyncStorage, sem criptografia, com validade de sete dias para tudo.
- No mesmo cofre ficam também:
  - os PDFs que o aluno pede para guardar ("Guardar no aparelho", ver [Funcionalidades](funcionalidades.md#sem-internet-ou-com-o-portal-fora-do-ar)), no máximo 5 por conta;
  - a sessão de aluno do servidor próprio;
  - as chaves de membro de grupos antigos da Companhia agora, uma por participação.

### Preferências da conta

Ficam no AsyncStorage, em `ao:v2:preferences:<conta>:<chave>`, e o logout as apaga (a lista está em `ACCOUNT_PREFERENCES`, em `src/app/composition/createAppServices.ts`).

| Chave                                         | O que guarda                                                                                                                                                                 |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `notifications`, `notifications-check`        | As escolhas dos avisos, o estado da última verificação e a referência dos avisos: as últimas notas, as posições no RID Parcial e os resultados da inscrição lidos no período |
| `notifications-good-news`                     | A boa notícia que o aluno já viu no app                                                                                                                                      |
| `portal-return-alert`                         | O pedido de "Avisar quando voltar"                                                                                                                                           |
| `attendance`                                  | As faltas marcadas, por período                                                                                                                                              |
| `evaluations`                                 | As provas e os trabalhos anotados, por período, com a observação                                                                                                             |
| `mural-reads`                                 | Até onde o aluno leu cada conversa do mural no período, para contar as mensagens novas                                                                                       |
| `class-calendar`                              | Só com as aulas no calendário do celular: o que o app pôs lá (disciplina, sala, turma e dias) e as datas do período, para corrigir só o que mudar                            |
| `graduation-prerequisites`, `graduation-plan` | Os pré-requisitos lidos na Pesquisa de Disciplinas; a carga escolhida e os adiamentos do plano                                                                               |
| `elective-credits`                            | Os créditos configurados das eletivas em Meu Progresso                                                                                                                       |
| `home-layout`                                 | O Início personalizado                                                                                                                                                       |
| `companion-name`, `companion-invite`          | Nome escolhido e marca da última exibição ou dispensa do convite                                                                                                             |
| `companion-departure`, `companion-watch`      | Referência, horário, estado e indicação de resposta do próprio pedido, além da referência e do prazo do aviso opcional. Sem nomes dos colegas, sinal ou trecho               |
| `campus`                                      | O campus que o aluno confirmou e os palpites que ele recusou, para o app não perguntar de novo                                                                               |
| `campus-now`                                  | As salas da grade e o estado do Agora no campus, para a tarefa em segundo plano não entrar no portal                                                                         |
| `seat-alerts`                                 | Os avisos de vaga: a disciplina, a turma, as vagas da última leitura, quais o app já avisou e quando este celular leu o portal                                               |
| `rooms`                                       | As salas: as que o aluno anotou, as que a turma anotou das aulas dele e as respostas que ainda vão para o servidor. Valem até o fim do período                               |
| `ideas`                                       | Se o aluno já mandou ou somou uma sugestão e quais feitas ele já viu (as sugestões em si ficam no servidor)                                                                  |
| `app-info-version`                            | A última versão cuja folha de novidades o aluno viu                                                                                                                          |

A simulação de PF e CR não grava nada. O Plano até a formatura é calculado no aparelho.

### Preferências do app

No AsyncStorage, valem para o app inteiro e **não** são apagadas no logout: o tema, a última cópia do aviso remoto, os avisos dispensados, a data do último pedido de atualização, a versão da App Store que o aluno dispensou no Início ("Agora não") e o histórico de uso que decide o pedido de avaliação. No iPhone, também a marca da instalação (`ao:v2:install`, da regra da reinstalação).

No iPhone, com o push do servidor, três chaves do aparelho (`ao:v2:preferences:device:<chave>`) que a saída da conta apaga ou desliga:

- `background-account`: o escopo da conta (um id aleatório, sem a matrícula), para a rodada do push silencioso achar a conta com a tela bloqueada, quando o Keychain não abre (a conta gravada antes, só desbloqueado). Sai na saída da conta; uma restauração que falhou não a apaga.
- `campus-push` e `portal-push`: este aparelho está registrado no servidor para o push do campus e para o cutucão da verificação no portal. Só com elas o app pede a saída do registro.

### Fora do JS

- **Lembretes:** os de aula (disciplina, horário e sala), os das avaliações (título e corpo já montados) e os da Companhia agora ficam nas SharedPreferences do Android ou agendados no iOS.
- **Widget:** a grade salva (disciplina, horário e sala) fica nas SharedPreferences do Android (no iPhone, no App Group) para o widget desenhar com o app fechado. O logout a apaga, e o widget passa a pedir o login.
- **Calendário do celular:** só se o aluno levar as aulas para lá ("Adicionar aulas"): uma entrada por aula, com disciplina, sala, prédio, turma e horário, num calendário só delas. O app não lê os outros compromissos.
  - **Android:** um calendário local, que não vai para a conta Google. O id dele fica nas SharedPreferences. Desinstalar o app não o apaga, e o app reinstalado o troca pelo novo quando o aluno adiciona as aulas de novo.
  - **iPhone:** um calendário na conta em que o aluno cria os eventos, como o iCloud, que o leva aos outros aparelhos dele. O identificador fica no UserDefaults.
- **Segundo plano no iPhone:** a próxima vez da verificação e de "Avisar quando voltar" fica no UserDefaults, sem dados do aluno (só horários e o intervalo), para o app aberto pelo iOS em segundo plano saber o que fazer antes do JS.

### O que o logout faz

- Invalida resultados tardios, aguarda as operações nativas e limpa cookies, credenciais e o cache da conta.
- Tira as aulas do calendário do celular. Sem a permissão do calendário, elas ficam até o app voltar a ter acesso.
- Apaga os PDFs guardados, as preferências da conta, os lembretes e as verificações (cancelados), os avisos já mostrados na barra e a grade do widget.
- Tenta sair da volta em grupo e das participações antigas, cancela os avisos (os de vaga, também no servidor), apaga as chaves de membro e encerra a sessão de aluno no servidor, que também sai do aparelho. O id da instalação fica.
- As salas que o aluno mandou para a turma continuam no servidor até o fim do período; as anotações do aparelho saem com as preferências.
- Vale também para a troca de conta e para o logout automático, quando o portal recusa a senha salva.

## O que sai do aparelho

### Para o Aluno Online

O app entra no portal direto do aparelho, com o login do aluno. A senha e os cookies do portal só vão para ele.

### Para o servidor próprio

O backend é o [`server/`](../server/README.md), em `pitrol.dev`. O que ele guarda está em [server/README.md](../server/README.md#segurança-e-privacidade): as mensagens, os relatos e as sugestões ficam no MongoDB sem prazo de remoção, e o log não registra IP nem User-Agent.

- **Situação do portal:** durante uma queda do portal, o app consulta `https://pitrol.dev/aouerj/portal-status`, no máximo a cada 2 minutos. A requisição não leva dados do aluno, mas o servidor vê o IP do aparelho e o horário.
- **Relato de erro:** diagnóstico estruturado e descrição sanitizada. Não coleta HTML bruto, senha, cookies ou tokens do portal. Com o Sentry ativo, o diagnóstico leva também o id do evento de feedback correspondente (ver [Observabilidade](observabilidade.md)).
- **Mural:** nome do autor, turma, disciplina, período escolhido e texto.
  - Para mostrar a última mensagem de cada turma e quantas são novas, a lista do mural e a tela da disciplina mandam os códigos das disciplinas em curso, as turmas, o período e a data da última mensagem vista em cada conversa. O servidor só responde: não guarda o pedido nem as datas.
- **Gerador de grades:** os dados necessários ao cálculo. O servidor não guarda nada: calcula e responde.
- **Companhia agora** usa a sessão de aluno para guardar o trecho da volta, horário, nome de exibição e referência de cada participante. O servidor guarda os recados prontos, o sinal do grupo e a resposta individual sobre o encontro. Só os integrantes veem os primeiros nomes e o sinal e só até dez minutos após a saída.
  - Uma espera sem grupo fica até 40 minutos depois do horário e um grupo formado até duas horas depois. As denúncias ficam por 30 dias e as contagens diárias, por 183 dias. Um bloqueio guarda o par de contas sem prazo automático.
  - O horário sugerido é calculado no aparelho. O pedido não leva a grade, trajeto por GPS ou texto livre. O app mantém a consulta detalhada apenas em memória.
- **Agora no campus:** o tipo, a situação, o campus (Maracanã ou São Gonçalo) e o lugar, de listas prontas, sem texto livre, mais as respostas, os "Valeu", os "Não é verdade" e os avisos vistos. O "no seu caminho" sai da grade, no aparelho; a grade não vai para o servidor.
  - O campus que o aluno confirmou fica no aparelho. O servidor sabe só o do aviso que ele manda e o da lista que ele abre.
  - Um pedido de atualização (15 minutos) ou "Me avise" (30 minutos) fica ligado ao aluno e some ao cancelar ou até 30 minutos depois do prazo. Os outros alunos veem só quantos pediram.
  - A medição de fila guarda o início e o fim com um hash do aluno, do dia e do turno. É um pseudônimo, não um dado anônimo. A incompleta some em 91 minutos e a concluída, em 30 dias.
  - As contagens de uso por dia não têm aluno e ficam 183 dias.
- **Aviso de vaga:** a disciplina (o código e o nome), a turma e, no iPhone, o token de push, ligados ao aluno por 14 dias ou até ele desligar ou sair da conta.
  - Quando o app lê a página de uma disciplina que alguém espera, na tela ou em segundo plano, manda o número, as vagas e as ocupadas de cada turma. Vale para qualquer aluno com a sessão, mesmo sem aviso ligado. O servidor guarda isso sem quem leu, até 15 dias depois da última leitura.
  - A resposta traz os avisos do próprio aluno e os códigos das disciplinas esperadas, sem quem nem quantos.
- **Salas da turma:** ao salvar "para a turma", confirmar ou corrigir uma sala, vão o período, o último dia de aula, o código da disciplina, a turma, o dia da semana, o início da aula e as salas, com a sessão de aluno. O servidor guarda uma resposta por aluno e aula até o último dia de aula do período (180 dias, se o app não sabe a data).
  - Só vai sala com número. O que o aluno salva em "Só para mim" fica no aparelho.
  - A leitura baixa a lista do período inteiro, e o app acha nela as aulas do aluno: o pedido não diz quais são. A lista traz a sala e quantos disseram o mesmo, sem quem.
- **Avisos no aparelho:** os avisos são opt-in e montados no aparelho. Os do portal consultam só o portal. No Android, a Companhia consulta o próprio pedido e o Agora no campus lê os avisos, ambos com a sessão de aluno. No iPhone, a Companhia vincula o token de push ao pedido se o aluno pedir o aviso de formação. O servidor descarta o token após avisar, cancelar ou vencer o pedido. Os avisos do Agora no campus registram o token enquanto estão ligados (30 dias sem renovação, ou até desligar ou sair da conta), e a resposta de um pedido ou alerta chega por ele; o filtro do "ainda está lá?" segue no aparelho, e a grade não vai ao servidor. O aviso de vaga pergunta ao servidor e, na vez deste celular, lê a página da disciplina no portal; no iPhone, chega por push, com o nome da disciplina e a turma.

### Identificação do aluno

No Android, com a Play Integrity; no iPhone, com o App Attest da Apple. O mural, a busca de docentes, a Companhia agora, o Agora no campus, o aviso de vaga, as salas da turma, o relato de erro e o gerador de grades falam com o servidor próprio como o aluno identificado. O fluxo está em [Arquitetura](arquitetura.md#sessão-de-aluno).

- De 5 a 30 segundos depois do login confirmado no Aluno Online (ou na primeira tela que precisar), o app manda a **matrícula e o nome** do login a `/aouerj/v2/students/session`, com um id da instalação e uma atestação sobre exatamente esses campos.
- **Android:** a atestação é um token da Play Integrity. O servidor manda o Google decifrar o token para saber se o app é o da loja, instalado pela loja, sem modificação, num aparelho íntegro.
- **iPhone:** é o App Attest. O app cria uma chave nova no Secure Enclave, e a Apple a atesta sobre o hash desses campos. O servidor confere a cadeia de certificados da Apple para saber se o app é o da loja, sem modificação, num iPhone de verdade.
- **No servidor:** a matrícula e o nome ficam cifrados, com os aparelhos de onde o aluno entrou (um HMAC do id da instalação). O servidor devolve uma sessão, que vale 30 dias sem uso e vai em cada pedido. No aparelho, a sessão fica no cofre, fora do backup.
- **Quem vê o quê:** com a sessão, o servidor sabe quem escreveu cada mensagem do mural, quem mandou cada relato, quem estava em cada grupo da Companhia, quem espera vaga em cada turma e quem anotou cada sala. Os outros alunos continuam vendo só o primeiro nome (ou o nome do mural); só a moderação, no admin, vê matrícula e nome, para banir.
- **Banimento:** vale para a conta, em qualquer aparelho. O app mostra até quando e por quê.
- **Google e Apple:** o pedido não leva senha nem cookies do portal. O Google vê, pela Play Integrity, que o app pediu um veredito. A Apple vê, pelo App Attest, que o app pediu a atestação de uma chave: recebe a chave pública nova e um hash do pedido, sem a matrícula nem o nome.
- **Sem a atestação** (Android sem a Play, simulador do iPhone): o mural, a busca de docentes, a Companhia agora e o Agora no campus não abrem, o aviso de vaga não aparece, e as salas anotadas ficam só no aparelho. O relato de erro ainda chega, pela rota antiga, sem o aluno, e o gerador gera sem a sessão.

### Para o GitHub (aviso remoto)

O aviso remoto (ver [Aviso remoto](aviso-remoto.md)) está sempre ligado. O app baixa `config/app-status.json` deste repositório em `raw.githubusercontent.com` na abertura, ao voltar ao primeiro plano e, em segundo plano, quando a verificação de avisos vai de fato consultar o portal (antes disso, vale a cópia salva). Faz isso no máximo a cada 15 minutos, inclusive antes do login. A requisição não leva dados do aluno, mas o GitHub (Microsoft, nos EUA) vê o IP do aparelho, o horário e o User-Agent. Os links "Saiba mais" dos avisos só abrem hosts permitidos.

### Para as lojas

A atualização (In-App Updates da Play, só no Android) e a avaliação (In-App Review da Play; no iPhone, o `SKStoreReviewController`) usam as APIs da própria loja, que passam pelo app da loja no aparelho. O app não envia dados próprios nesses fluxos. No iPhone, para saber se há versão nova, o app lê a ficha pública do app na App Store (`itunes.apple.com/lookup?id=6835308883&country=br`, no máximo a cada 6 horas), que só leva o código do app; o "Atualizar" abre a página dele.

### Para o Sentry

Hoje, nada: o DSN está vazio. O que seria enviado está em [Observabilidade](observabilidade.md).
