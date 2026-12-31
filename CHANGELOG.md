# Changelog

## [2.22.2](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v2.22.1...v2.22.2) (2026-12-31)


### Desempenho

* the React Compiler compiles every screen again ([70ea215](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/70ea215aa196d26b266883b0329e30d757f07a24))

## 2.22.1 (2026-12-28)

### Novidades

- Funcionalidades exclusivas: a folha abre com o que chegou na 2.22.0, com um desenho para cada novidade, e mostra só o que existe no seu campus e no seu celular.

## 2.22.0 (2026-12-28)

### Novidades

- Uma tela para cada disciplina: toque na aula para ver a sala, as notas que saíram e a que falta, as faltas, as provas e o mural da turma.
- Faltas e provas no calendário: na tela da disciplina, toque num dia que passou para marcar a falta e num dia que vem para anotar a prova ou o trabalho. Os feriados e o recesso já aparecem.
- RID Parcial: ele diz se você entrou e, se não entrou, quantos lugares faltam. A fila aparece desenhada, e "Ver outra turma" mostra quais cabem no seu horário.
- Documentos em um toque: o PDF abre no próprio app, com zoom. Nos três pontos, dá para compartilhar, guardar no aparelho, atualizar e excluir.
- Plano até a formatura em um desenho só: arraste o capelo para mudar a data e ver como ficam os próximos períodos.
- Gerador de Grade: as grades aparecem lado a lado, em miniatura, para comparar sem abrir uma por uma.
- Pesquisa de Disciplinas: a busca aceita o nome, sem acento e em qualquer ordem, e cada turma diz quantas vagas sobram.
- Aviso de vaga: numa turma lotada, ligue "Avisar se abrir vaga" e receba uma notificação quando alguém sair.
- Aula atual: o Início mostra quanto falta para ela acabar e qual é a próxima do dia.
- Aulas no calendário do celular: "Levar para o calendário" leva as aulas do período, com a sala e sem os feriados.
- Sala da aula: quando o Aluno Online não informa a sala, você anota, e a turma confirma com um toque.
- Mapa: agora é um só, com os prédios em pé e cada andar no lugar. "Como chegar" mostra um trecho por vez, do portão até a sala.
- Outros campi: o app pergunta onde você estuda e mostra só o que existe lá. São Gonçalo ganha mapa e Agora no campus, e Zona Oeste e Nova Friburgo, o horário do bandejão.
- Agora no campus: o bandejão e os elevadores vêm primeiro. Dá para pedir uma atualização, ser avisado quando algo mudar e marcar o seu tempo na fila.
- Companhia agora cuida só da volta do campus: perto do fim da última aula da noite, toque em "Topo ir junto" no Início. É a novidade da 2.21.0, que não chegou às lojas.
- Mural da turma: a lista mostra onde tem mensagem nova, com a última de cada turma.
- Notificações: cada chave mostra um exemplo do aviso que ela liga.

### Correções

- Notas: a data anotada para a P1, a P2 ou a PF saía cortada ("22/…"). Com a letra do celular grande, as notas também não são mais cortadas.
- Início: ao voltar para o app, a aula que acabou sai da tela na hora. Antes, podia ficar até um minuto a mais.
- Agora no campus: o bandejão do Maracanã só aparece no Início nos dias em que você tem aula lá.

## 2.21.0 (2026-12-20)

### Novidades

- Companhia agora passa a cuidar só da volta do campus. Perto do fim da última aula da noite, toque em “Topo ir junto” no Início. O pedido fica privado até outra pessoa topar o mesmo trecho e horário. Se ninguém topar até cinco minutos antes da saída, ele expira.
- Quem pega metrô ou trem sai do Portão 1 e segue junto até a Estação Maracanã. Em “Ajustar”, dá para trocar o horário ou escolher o caminho do Portão 5 até o ponto de ônibus da Rua São Francisco Xavier.
- Quando o grupo se forma, o app mostra o ponto no mapa e uma frase para vocês se reconhecerem. Dá para receber um aviso, mandar recados prontos e contar em particular se encontrou alguém. Dez minutos depois da saída, os nomes e a frase somem da tela.

### Correções

- No iPhone, corrigimos uma falha que podia ocorrer depois de uma atualização automática. Até a versão 2.19.0, o app tentava ativar avisos do servidor que essas versões ainda não suportavam.

## 2.20.0 (2026-11-20)

### Novidades

- Sugerir uma ideia: no Sobre, a sugestão é escrita no próprio app, sem conta no GitHub. Antes de mandar, o app mostra as sugestões parecidas que já existem, para somar o pedido em vez de repetir. Depois da moderação, a sugestão vira um issue público no GitHub, sem nome, matrícula nem e-mail. "Minhas sugestões" mostra o andamento de cada uma: Recebida, No GitHub, Planejada, Em andamento ou Feita.
- Pontos de ônibus no mapa: os 12 pontos em volta dos portões da UERJ, com a rua, o portão mais perto e as linhas que param em cada um. "Linhas e destinos" mostra para onde vai cada linha a partir dali, com a data dos dados da Prefeitura do Rio. A busca acha o ponto pelo número da linha, e o filtro Transporte lista os pontos junto do metrô e do trem.
- Mapa mais leve: abrir o mapa, tocar num lugar, abrir a planta de um andar e trocar de andar ficaram bem mais rápidos. O mapa não é mais refeito ao abrir "Como chegar" nem ao escolher um resultado da busca, e no Android arrastar e ampliar travam menos.
- iPhone: "Me avise se tiver mesa ou grupo" chega por notificação na hora em que abre uma que serve, mesmo com o app fechado.
- iPhone: Agora no campus com o app fechado: o aviso confirmado, o agradecimento, o nível novo e o "ainda está lá?" chegam por notificação.
- iPhone: avisos do Aluno Online também com a tela bloqueada, e "Avisar quando voltar" avisa assim que o portal volta.
- iPhone: quando sai uma versão nova na App Store, o Início avisa, com "Atualizar" e "Agora não". Uma versão antiga só fica bloqueada quando a loja já tem a versão mínima.
- iPhone: ícone escuro e tingido no iOS 18.
- iPhone: os lembretes de uma mesma avaliação ficam juntos, e só o mais recente fica na tela. Com a grade cheia e muitas provas, os lembretes das aulas passam a se repetir toda semana, em vez de faltarem os mais distantes.
- Servidor: administração por áreas, sugestões publicadas no GitHub por um app próprio do projeto e, quando a Play Integrity recusa um aparelho, o registro diz se o motivo foi o aparelho ou o app.

### Correções

- Android: a Play não esconde mais o app de tablets, Chromebooks e aparelhos sem Wi-Fi. A tela em retrato e o Wi-Fi viraram recursos opcionais. Sem Wi-Fi, o app usa os dados móveis.

## 2.19.0 (2026-11-18)

### Novidades

- Relato de problema com a página do portal: nas telas que leem o Aluno Online, o relato leva a página daquela tela, anonimizada no celular (sem nome, matrícula, notas, nomes de disciplinas e professores ou salas: só a estrutura, os códigos das disciplinas e os horários), e o tipo de erro de cada leitura que estava falhando. Dá para desligar em "Mandar a página do portal".

### Correções

- Grade de Horários com erro o tempo todo: quando um código da grade não achava a disciplina na tabela (duas disciplinas no mesmo horário, disciplinas em mais de uma tabela, uma linha sem o local), a grade inteira dava erro e "Tentar novamente" não resolvia. Agora as outras aulas aparecem.
- Quadro de notas: o aviso de duas linhas embaixo do nome da disciplina ("Precisa de 4,5 na P2 para ter PF") quebra na coluna do nome e não passa mais por trás das notas.

## 2.18.0 (2026-11-18)

### Novidades

- iPhone na App Store: "Avaliar na App Store", no Sobre, e o "Atualizar" da tela de versão sem suporte abrem a página do app na loja da Apple.
- Indicar o app para Android e iPhone: a mensagem, o "Copiar links" e as legendas da grade levam os links das duas lojas, e o QR deixa escolher Android ou iPhone, começando pelo do próprio celular. A imagem da grade diz "grátis para Android e iPhone".

## 2.17.3 (2026-11-18)

### Novidades

- Tema escuro redesenhado: cabeçalho e menu lateral em azul-marinho profundo para destacar o painel de conteúdo, superfícies em ardósia com separação clara entre fundo, cartões e divisórias, células de nota e tags contornadas e cores sincronizadas com os widgets do Android e do iPhone.

### Correções

- Login em Wi-Fi sem internet liberada (portal cativo): quando o celular marca o Wi-Fi com exclamação, o botão "Entrar" não trava mais em "Entrando…". A tela de login avisa que a rede pode exigir autenticação, oferece "Abrir navegador" e bloqueia redirecionamentos fora do Aluno Online antes de enviar matrícula e senha, sem marcar o portal como fora do ar. Se o Aluno Online responder naquela rede, as consultas seguem normalmente, e a conta de demonstração abre mesmo sem internet validada.

## 2.17.2 (2026-11-17)

### Correções

- Login com o Aluno Online instável: depois do fim do bloqueio, o portal muitas vezes não abre a sessão e responde "Página não encontrada!", e o app dizia "Sua sessão expirou". Agora ele tenta de novo sozinho, antes de mandar a senha, por até uns 20 segundos; se não der, avisa "O Aluno Online está instável".
- Aulas com mais de um local: a sala e o laboratório aparecem separados ("Sala 5098 F · LEE 09"), e o mapa abre no primeiro local, com um botão para cada um.
- Laboratórios da Engenharia Elétrica: cada LEE é uma sala do 5º andar do Bloco F, na ordem do corredor a partir da 5116, e o mapa avisa para conferir a porta.
- Mais formatos de local no mapa: "Bl. F", "5001-C/F" (antes ia para o bloco errado), locais colados na página da disciplina, as salas do Direito (DIR), o Laboratório Minato, "Sala 04 - Bloco D" de Letras e a COART. Aulas em outros campi aparecem como "Fora do Maracanã", com o prédio.

## 2.17.1 (2026-11-16)

### Novidades

- Conta de demonstração para quem revisa o app nas lojas: matrícula `123456` e senha `aouerj-demo` abrem todas as telas com um aluno fictício guardado no app, sem o Aluno Online e sem se identificar no servidor. O Início e o menu avisam que é uma conta de demonstração.

### Correções

- Login com o Aluno Online bloqueado na época de inscrição: o portal aceita o login e fecha quase todo o menu, e o app tratava isso como falha de login. Agora a conta entra, e cada página bloqueada responde na hora.
- Portal bloqueado como aviso, não como erro: cadeado âmbar, "Aluno Online bloqueado" e, no Início sem dados salvos, o que continua funcionando (Documentos, Mapa do campus, Agora no campus). O Plano até a formatura, Do currículo e o Gerador dizem isso uma vez só.

## 2.17.0 (2026-11-13)

### Novidades

- Gerador de grades em 3 passos (Disciplinas, Horários e Grades): marcar uma disciplina já busca as turmas e diz se ela não pode entrar e por quê. As grades saem sozinhas, mudam a cada ajuste e dizem por que uma disciplina ficou de fora.
- Horário de almoço: um ou dois tempos livres entre 11:30 e 14:10 em todo dia com aula, com a janela pintada na tabela de horários.
- Eletivas universais no gerador, num filtro próprio, com departamento e busca.
- Compartilhar a grade gerada como imagem, para salvar ou mandar para a turma.
- Reportar problema: o relato leva a atualização pelo ar em uso e, no gerador, um resumo só com números da última tentativa.
- Servidor: o gerador guarda o horário de almoço, e o admin dos relatos mostra a atualização pelo ar e a tentativa no gerador.

### Correções

- Gerador: os atalhos Manhã, Tarde e Noite marcam só de segunda a sexta, e o sábado ganhou botão próprio. Antes, eles tiravam sem aviso as turmas da noite com aula no sábado, comuns na FFP.

## [2.16.2](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v2.16.1...v2.16.2) (2026-11-11)


### Correções

* **auth:** recover expired portal login bootstrap ([da17648](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/da17648c8e97107cb66f902a13d77a739d852633))
* **graduation:** allow correcting the current academic period ([e3c26b6](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/e3c26b627003ffec735ba3892b50813631c91a41))
* **graduation:** respect current curriculum classifications and credit locks ([f0acbc3](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/f0acbc3f1d1898244648966036165c6649f6c7be))

## 2.16.1 (2026-11-08)

### Correções

- Atualizações pela Play: uma resposta atrasada da loja não faz mais um download concluído voltar a aparecer como "baixando", nem apaga o progresso já recebido.
- Reportar problema: um envio antigo não fecha mais um formulário reaberto. O envio fica protegido contra duplicidade, e uma falha mantém o texto para tentar de novo.
- Gerador de grades: os passos ficam sempre dentro dos limites, evitando uma tela vazia ao receber um índice inválido.

## 2.16.0 (2026-11-07)

### Novidades

- Atualizações pelo ar: as correções do app, como quando o Aluno Online muda, chegam na próxima vez que você abre o app, sem esperar uma versão nova na Play. O app só aceita código assinado pelo AO UERJ, e o Sobre mostra quando você está numa atualização.
- iPhone (ainda fora da App Store): o mural, a Companhia agora e o Agora no campus, com a identificação pela Apple (App Attest), e os avisos de nota nova, RID, inscrição e "Avisar quando voltar" em segundo plano, quando o iOS deixa.
- Servidor: as atualizações pelo ar (`/aouerj/ota`), com a publicação autenticada pela assinatura, e a entrada do iPhone com o App Attest.

### Correções

- Início: na época de inscrição, o RID parcial não mostra mais "Ops, … erro". O Aluno Online mudou a mensagem de "ainda sem resultado".
- Grade: a leitura da página nova do Aluno Online não depende mais da posição das tabelas.
- Início: "Ver todas" nas próximas provas segue o número que você escolheu em Personalizar o Início.
- iPhone: o widget volta a compilar, um lembrete com data inválida não derruba mais o app e os atalhos da Siri valem a partir do iOS 16. O app pede o iOS 16.4 ou mais novo.
- React Native 0.88.1, a versão para a qual o Expo SDK 58 foi feito.

## 2.15.2 (2026-11-05)

### Novidades

- Sobre: "Política de privacidade", numa seção nova, "Seus dados". A política diz o que fica no celular, o que vai para o servidor do app, quem vê e por quanto tempo. Ela fica no repositório do app, com o histórico de cada mudança.

## 2.15.1 (2026-11-05)

### Novidades

- Menu novo, pelo que você faz: "No campus" (Agora no campus, Companhia agora, Mapa, Mural da turma), "Meu curso" (Meu Progresso, Plano até a formatura, Disciplinas, Documentos) e "Inscrição" (Gerador de Grade, Pesquisa de Disciplinas). Na época de inscrição, o grupo ganha a etiqueta "Época de inscrição".
- Disciplinas numa tela só: Realizadas, Do currículo e Universais viram abas, e o menu volta para a última aba que você abriu.
- Agora no campus sempre no Início: sem aviso no caminho, uma linha "Nada no seu caminho" com o botão Avisar; na primeira vez, uma apresentação curta.
- Avisos mais curtos na Companhia agora e no Agora no campus: uma frase só ("Só alunos da UERJ.", "Ninguém vê quem avisou."), e o resto em "Como funciona".

## 2.15.0 (2026-11-04)

### Novidades

- Android: "Indicar o app" no pé do menu, com uma mensagem pronta para mandar no grupo da turma ou um QR para o colega do lado apontar a câmera. Dá para copiar o link ou mandar pelo app que você quiser, e mudar o texto antes.
- Sobre: "Avaliar na Play Store" e "Indicar para a turma", numa seção nova, "Ajude o app a crescer".
- A imagem da grade diz "grátis na Play Store" no rodapé, e o texto que vai junto leva o link do app.
- O mural sem conversas, o Agora no campus sem avisos e a Companhia agora sem mesas mostram um convite curto para chamar a turma.
- A Play pode pedir sua avaliação também depois de um PDF emitido, da formatura escolhida no plano, de um "Valeu" recebido e de uma vaga confirmada ou aprovação. O pedido nunca aparece por cima do que você está fazendo, e no máximo uma vez a cada 120 dias.

### Correções

- Android: compartilhar a grade volta a contar como momento bom. A biblioteca de compartilhamento não avisava o app quando você escolhia para onde mandar.
- O pedido de avaliação não trava os próximos quando a Play demora a responder, como logo depois de ligar o celular.
- Agora no campus busca a lista de novo quando você volta à tela pelo menu.

## 2.14.0 (2026-11-04)

### Novidades

- Android: Agora no campus, avisos dos próprios alunos sobre o campus. Fila ou elevador parado, fila ou bandejão fechado, falta de luz, de ar ou de tomada, Wi-Fi fora ou lento, banheiro sem água, sem papel ou fechado, portão, rampa ou sala trancada. Avisar leva dois toques, e quem passa por lá responde "Continua", "Acabou" ou "Valeu".
- O app mostra primeiro o que fica no caminho das suas aulas, só pela grade, sem usar a localização. Um aviso novo vale para todos depois que outro aluno confirma; três "Acabou" encerram, e quem avisou encerra na hora com "Já resolveu".
- Pontos e níveis para quem ajuda, sem placar entre alunos, e o resumo do campus na semana e no mês, para compartilhar.
- O Início mostra "Ainda está assim?" e os avisos do caminho enquanto você está no campus, e o celular pergunta no máximo três vezes por dia, perto da aula. Dá para desligar em Notificações.
- Moderação: três "Não é verdade" tiram o aviso do ar, e o aluno suspenso tem os avisos tirados na hora. O admin ganhou a aba "Agora no campus", para tirar ou devolver um aviso.
- Servidor: com a sessão já conhecida, cada aluno tem o próprio limite de pedidos, e os alunos no mesmo Wi-Fi da UERJ deixam de dividir um teto só.

## 2.13.1 (2026-11-03)

### Novidades

- Android: o app confirma que você é aluno da UERJ pela matrícula e pelo nome do login no Aluno Online, com a Play Integrity, e entra no servidor do app com uma sessão. O mural, a busca de docentes, a Companhia agora, o relato de erro e o gerador de grades passam a saber quem é o aluno; os outros alunos continuam vendo só o primeiro nome, e só a moderação vê a matrícula.
- Moderação: quem for denunciado pode ser suspenso por 1, 7 ou 30 dias ou para sempre, em qualquer aparelho. O app mostra até quando e por quê, e o suspenso sai das mesas e dos grupos na hora. Cada aluno abre uma mesa por vez e entra uma vez em cada uma.
- No iPhone e em aparelhos sem a Play Store, o mural sai do menu, como a Companhia agora. O relato de erro continua chegando.
- Os tokens anônimos da 2.11.1 saíram do app; o servidor ainda os aceita dos apps antigos.
- Companhia agora: palavras mais simples ("mesa", "grupo para voltar"), também no admin.
- Servidor: a aba "Alunos" no admin, com busca pela matrícula, banidos e a página de cada aluno.

## [2.13.0](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v2.12.0...v2.13.0) (2026-11-03)


### Novidades

* **companion:** invite on the Início, heads-up when someone opens, and fewer half-empty tables ([822ba12](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/822ba12d8c670df383fe53e25c3a471b2478456e))
* **home:** Personalizar o Início, with the sections, order, greeting, density and details ([44a839e](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/44a839e07722e74ec3f07f1a11b9558f276be7ab))
* **server:** Companhia agora watchers, host removal, moderation and daily counts ([4c0d3a0](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/4c0d3a0c750470d6c1ff0e86ea3985a7646232ec))

## [2.12.0](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v2.11.1...v2.12.0) (2026-11-03)


### Novidades

* **companion:** Companhia agora, an open table at lunch or the way home together ([0ea2e16](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/0ea2e16a02cb6ab1610d7f1339b554c104f021e5))
* **server:** Companhia agora in API v2, with a student pass and per-call member keys ([1fa541f](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/1fa541ffd8316319eb48d8ec6c5fb8f62d01354d))

## 2.11.1 (2026-11-02)

### Novidades

- Android: com o login confirmado no Aluno Online, o app passa a guardar tokens anônimos de aluno, pedidos em segundo plano ao servidor do app e atestados pela Play Integrity. Eles vão provar que uma requisição vem de um aluno com o app oficial da Play, sem dizer qual aluno; o servidor assina sem ver o que assina e não consegue ligar um token a quem o pediu. Nenhuma tela usa os tokens ainda, e o logout os apaga.
- Servidor: a API v2 (`/aouerj/v2`) emite os tokens anônimos, com a Play Integrity e um limite diário por instalação, e aceita cada um uma vez só.

## [2.11.0](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v2.10.0...v2.11.0) (2026-11-01)


### Novidades

* **planning:** rank schedules by the subjects that lock others ([3ff1bb8](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/3ff1bb8b36802f98247d6390d280bcd472e50214))
* **server:** bring the UERJ backend and the schedule generator into server/ ([83912f2](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/83912f2b59de0244857c32ccdb31eac96f43f4e3))
* **server:** triage the error reports in the browser at /aouerj/admin ([9148ac6](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/9148ac69f8559e5295a78adc32668a87c908cfe3))


### Correções

* **deploy:** install logrotate in the bootstrap and fix the pm2 unit check ([15ad77e](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/15ad77e34d0d2575d6793e0e8572b2473c04f75e))
* **deploy:** skip the pm2 logrotate when the VM has no logrotate ([8867fe7](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/8867fe7f28c37b3c1a75f3c9359155dd145d3853))
* **deploy:** stream the deploy output to the CI and fail without its outcome ([ee9a5a4](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/ee9a5a4018e331ec8bdb92f674722ec8ae128c5f))
* **deploy:** survive a dropped SSH channel and a stale state file ([fcd480a](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/fcd480a46e88ce6afaea6dc2dff78091aaceba60))
* **planning:** send one generator request and accept overbooked classes ([ebb8193](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/ebb81936a70337f271caa55b2aeb3163eeefcc0d))
* **server:** close the MongoDB client even after the database went down ([d94cc18](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/d94cc18a1c298eda7441c1ce294bc02c9fa35068))
* **server:** load the admin page with old screenless reports, and expose less ([1a5ae05](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/1a5ae05a3549cb9e7ffb87f24502a98768d08949))
* **server:** reconnect to MongoDB, keep a warm generator thread, tighten edges ([929a4fd](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/929a4fde83b66dfe08e7a5a7df462eb1d9d7e63f))

## 2.10.0 (2026-10-25)

### Novidades

- Provas e trabalhos: anote as datas de P1, P2, PF, trabalhos e seminários das disciplinas em curso.
  - Elas aparecem no Início ("Próximas avaliações", com a contagem e a observação), na semana e no quadro de notas. A próxima aula avisa quando tem prova nela.
  - A data parte das próximas aulas da disciplina, com o horário da aula; trabalhos começam com prazo às 23:59. "Outra data" abre um calendário.
  - Cada avaliação escolhe os próprios lembretes, de 1 semana a 30 minutos antes, com os horários que você quiser. Os padrões das novas ficam em Notificações.
  - A nota manda: quando a nota sai no portal (ou a PF deixa de ser necessária), a avaliação sai do Início e os lembretes param. Nos trabalhos, "Já fiz" no aviso também para os lembretes.
  - Tudo fica só no aparelho, e o logout apaga.
- Meu Progresso: a seção "Atividades complementares" mostra as horas que contam por tipo de atividade, com o teto de cada tipo e as atividades registradas.
- Widget "Hoje": todas as aulas do dia na tela inicial, com a que está acontecendo em destaque.
- Android 13 ou mais novo: o ícone acompanha as cores do tema (ícone temático do Material You).
- iPhone: "Próxima aula" e "Aulas de hoje" pela Siri e pelo app Atalhos, e o controle "Próxima aula" na Central de Controle (iOS 18).

### Correções

- Disciplinas Realizadas: um período antigo com uma disciplina que o portal deixou "Em Preparo" não aparece mais como "Em curso". O Plano até a formatura também não conta mais duas vezes os créditos de uma disciplina refeita e aprovada.
- Android: o pacote enviado à Play leva os símbolos de depuração do código nativo, para os relatórios de falha mostrarem onde o app parou.

## 2.9.1 (2026-10-24)

### Novidades

- iPhone: lembretes de aula, widget "Próxima aula", atalhos no ícone e os dados salvos criptografados, como no Android. O iPhone ainda não está na App Store.

### Correções

- Android: o app não fecha mais sozinho ao montar ou atualizar listas (como Disciplinas do Currículo). A falha vinha de uma biblioteca usada pelo React Native, que perdia o controle das telas montadas; o app passou para o React Native 0.88, que traz a correção.
- Início: disciplinas sem horário na grade (estágio, TCC, ensino a distância) não somem mais. Elas aparecem em "Sem horário fixo", e "Disciplinas em Curso" diz "Sem horário fixo na grade".
- Início: o RID Parcial só conta como inscrição em andamento quando o portal o atualizou nos últimos 30 dias. Com só um RID antigo e nenhuma disciplina, o Início diz que o Aluno Online não lista disciplinas em curso, em vez de "o período não se iniciou".

## 2.9.0 (2026-10-22)

### Novidades

- O app funciona melhor sem internet ou com o Aluno Online fora do ar:
  - Com a conta salva, abre na hora com os dados salvos e entra no portal por trás ("Entrando no Aluno Online…").
  - Quando o portal não responde, as telas não ficam esperando o tempo-limite. Um aviso diz desde quando, se a queda é de todos ou pode ser a sua rede e quando será a próxima tentativa, com "Tentar agora". Quando o portal volta, o app avisa e atualiza as telas.
  - "Avisar quando voltar" manda uma notificação quando o Aluno Online volta a responder (Android).
  - Grade, histórico, currículo e Síntese são renovados com antecedência, para estarem salvos quando faltar conexão.
  - No Android, os dados salvos ficam criptografados no aparelho e valem o período inteiro; o RID, 7 dias.
  - Emitir e excluir documentos e ler de novo os pré-requisitos do plano ficam indisponíveis enquanto o portal não responde.
- Documentos: "Guardar no aparelho" mantém o PDF, criptografado, para abrir e compartilhar sem internet (Android).

### Correções

- Disciplinas Realizadas: uma disciplina com a linha num formato inesperado não some mais do histórico. O app a encontra em qualquer coluna e, se não conseguir ler a linha, avisa em vez de omiti-la.

## 2.8.0 (2026-10-19)

### Novidades

- Nova imagem do "Compartilhar grade": um pôster com a semana em grade horária, de segunda a sexta (e sábado, se houver aula), com uma cor por disciplina e nome, horário e sala em cada aula.
  - O título traz o período e quantas disciplinas e tempos há na semana. Intervalos longos sem aula em nenhum dia são encurtados.
  - A legenda lista cada disciplina com o nome inteiro, a turma, os professores, a sala e o código.
  - Os professores vêm da Pesquisa de Disciplinas, na turma do aluno. Se o portal não responder em até 10 segundos, a imagem sai sem eles.
  - A imagem sai com 1080 px de largura em qualquer tela, sempre no tema claro.

## 2.7.0 (2026-10-19)

### Novidades

- Plano até a formatura: "Quando formar" no lugar do ritmo Leve, Normal ou Intenso.
  - O plano lista as formaturas possíveis, cada uma com a menor carga que chega lá, contada em disciplinas por período e nunca abaixo de 2, o mínimo da inscrição.
  - O padrão é a formatura mais cedo com a carga mais leve, sem lotar o primeiro período. Uma carga maior que não adianta a data não aparece como opção.
  - O cartão de cada período avisa quando ele fica abaixo do mínimo da inscrição, o que só acontece sem outra disciplina disponível.
- Meu Progresso: os créditos exigidos de cada grupo de eletivas vêm da Síntese da Formação, sem precisar configurar. Um grupo que ela não exige aparece como "Não exigida". Sem a Síntese, valem os créditos configurados.

## 2.6.0 (2026-10-19)

### Novidades

- Plano até a formatura, no menu e por um cartão no Meu Progresso: as obrigatórias que faltam distribuídas pelos próximos períodos, respeitando os pré-requisitos.
  - O prazo máximo vem da Síntese da Formação, que o app passou a ler, e o plano mostra quantos períodos sobram até ele.
  - Ritmo Leve, Normal ou Intenso (até 20, 26 ou 32 créditos por período), a cadeia de pré-requisitos mais longa e as disciplinas que travam outras.
  - Cada disciplina abre um detalhe com o motivo de estar naquele período, os pré-requisitos e o que ela libera. Dá para adiá-la um período, vendo antes o efeito na formatura, e restaurar o plano depois.
  - Na primeira vez, o app lê os pré-requisitos na Pesquisa de Disciplinas. Eles ficam guardados por versão curricular e saem no logout.

### Correções

- As folhas longas rolam a partir de qualquer ponto do conteúdo, e não só começando num botão.

## 2.5.0 (2026-10-18)

### Novidades

- Quanto preciso na PF, no quadro de notas do Início, pela regra do regime de créditos (art. 95 da Deliberação nº 33/1995):
  - cada disciplina diz o que falta: "Precisa de X na PF" (com a nota tracejada na coluna da PF), "Dispensado da PF", "Sem direito à PF" ou quanto a outra prova precisa;
  - com a PF lançada ou a média publicada, mostra a média final e se ela aprova.
- Simular PF e CR: ajuste a PF de 0,5 em 0,5 e veja a média final de cada disciplina e o CR aproximado com as notas do período.
- Controle de faltas: marque as aulas em que faltou na agenda da semana ou em Disciplinas em Curso e veja quantos tempos ainda pode faltar, pelo limite de 25% da carga horária. As faltas ficam só no aparelho.
- A agenda da semana marca "Encerrada" ou "Falta" nos dias anteriores, e Disciplinas em Curso mostra a barra de faltas de cada disciplina.

### Correções

- Notas com duas casas aparecem como o portal lança ("4,95"), sem arredondar para cima.
- O card "Próxima aula" ignora aulas sem horário informado pelo portal.
- Bibliotecas do app atualizadas (navegação, gestos, telas, SVG, Sentry e styled-components), com correções de segurança nas dependências de build.
- O atalho "Notas" só diz que o período não tem notas depois que elas carregam.
- Uma página que o Aluno Online não oferece à conta no momento mostra que ela não está disponível, em vez de "Sua sessão expirou".
- Notificações no Android:
  - a verificação em segundo plano faz um só login por rodada e pausa por 12 horas quando o portal recusa a entrada ou a senha;
  - de madrugada, não acessa a rede nem inicia o app;
  - uma leitura em branco do portal não gera mais avisos repetidos de nota, RID ou inscrição;
  - os lembretes de aula voltam sozinhos depois de retirar "Alarmes e lembretes", não chegam atrasados quando o app abre pouco antes da aula e não se repetem ao mudar a antecedência;
  - o desligamento remoto cancela lembretes e verificação também com o app fechado;
  - o logout automático por senha recusada também tira os avisos da barra.
- Widget e atalhos no Android:
  - os atalhos do ícone não reiniciam mais o app aberto;
  - o widget não pede login a quem já entrou: antes da primeira grade, pede para abrir o app;
  - o widget troca de aula no minuto certo quando o app pode agendar alarmes exatos e não acorda mais o aparelho a cada 3 horas;
  - o horário do bloco do dia não corta com fonte grande, e o dia fica mais legível no tema escuro.

## 2.4.0 (2026-10-18)

### Novidades

- Widget "Próxima aula" no Android, em uma linha na tela inicial, a partir da grade salva no aparelho e sem acessar o portal:
  - o dia ("Agora", "Hoje" ou o dia da semana), o horário, a disciplina, a sala e o local;
  - atualiza sozinho quando a aula começa ou termina, à meia-noite e quando o relógio muda;
  - sem conta, pede o login; sem disciplinas em curso com horário, avisa. O toque abre o Início.
- Atalhos no ícone do app no Android (tocar e segurar): Próxima aula, Notas, Mapa e Documentos. "Notas" abre o Início no quadro de notas ou avisa quando o período ainda não tem notas.

## [2.3.0](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v2.1.1...v2.3.0) (2026-10-18)

### Novidades

- Notificações no Android, ligadas uma a uma na nova tela Notificações, no menu:
  - lembrete 10, 15 ou 30 minutos antes de cada aula, com o horário e a sala, a partir da grade salva no aparelho;
  - avisos do Aluno Online, verificados a cada 4 horas entre 7h e 22h: nota nova, posição no RID, resultado da inscrição e documento perto de vencer.
- O valor da nota só aparece no aviso se você quiser. Quando o Android oculta conteúdo sensível na tela de bloqueio, os avisos mostram só um resumo.
- Convite no Início para ligar os lembretes de aula.

## 2.2.0 (2026-10-16)

### Novidades

- Emissão, consulta, download e compartilhamento de documentos do Aluno Online pelo app.
- Atualização manual do histórico e do progresso ao puxar a tela.

### Correções

- RID Parcial reconhece corretamente quando ainda não há resultado disponível.
- Disciplinas aprovadas e isentas são conciliadas entre histórico, currículo, progresso e Gerador de Grade.
- CR calculado pelo app é identificado como aproximado; histórico vazio não exibe um CR inventado.
- Gerador de Grade respeita horários indisponíveis e opções de conflito, inclusive quando encontra poucas combinações.
- Melhorias na recuperação da sessão e na estabilidade da conexão com o portal.
- Remoção do modo demo e dos dados simulados de execução do app.

## [2.1.1](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v2.1.0...v2.1.1) (2026-10-15)

### Novidades

- Melhorias nos gestos e na renderização do mapa.
- Tema escuro em marinho profundo, incluindo o menu e as bordas do app.
- Página Sobre revisada, com link para pitrol.dev e ícones oficiais em SVG.

## [2.1.0](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v2.0.0...v2.1.0) (2026-10-14)

### Novidades

- Mapa offline da UERJ, com busca de salas e plantas dos andares.
- Orientação pelos portões, blocos e corredores do campus.
- Acesso pelo botão "Explorar o mapa" antes do login, com melhorias de enquadramento e legibilidade.

## [2.0.0](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/707f6ea...v2.0.0) (2026-10-13)

A maior atualização do AO UERJ desde o lançamento: visual novo em todas as telas, tema escuro, um app mais estável e acessível e uma base técnica renovada.

### Novidades

- **Visual novo, "Agenda limpa"**, em todas as telas:
  - Início com a próxima aula, as notas do período e a agenda da semana;
  - Meu Progresso com a evolução do CR e o caminho no currículo;
  - Gerador de Grade em 7 passos;
  - Mural da turma, pesquisa e detalhe de disciplinas, histórico, currículo e universais.
- **Tema escuro.** No rodapé do menu, escolha entre Padrão do sistema, Claro ou Escuro.
- **Folhas inferiores novas.** Fecham arrastando, tocando fora ou pelo voltar. Os avisos aparecem por cima delas e são lidos pelos leitores de tela.
- **Teclado que não atrapalha.** No login, no mural, no Gerador e nas folhas, o campo e o botão principal ficam sempre acima do teclado.
- **Tela inteira (edge-to-edge)** em todas as versões do Android, com as barras do sistema seguindo o tema.
- **Abertura mais rápida e sem piscar.** O logo do splash nativo fica na tela até a primeira tela estar pronta.
- **Avisos do app.** Recados no Início e telas desativadas temporariamente, com explicação, quando o Aluno Online mudar.
- **Atualizações pela Play dentro do app**, com aviso de "Reiniciar" quando a nova versão termina de baixar.
- **Pedido de avaliação na Play** depois de momentos positivos, como compartilhar a grade ou gerar grades. Nunca por botão, e no máximo uma vez a cada 120 dias.

### Correções

- O app não fecha mais ao voltar do segundo plano depois de o Android recriar a tela.
- **Android 7 a 13:** a conexão com o Aluno Online funciona nesses aparelhos, que não reconheciam a cadeia de certificados atual do portal (raiz GlobalSign R46).
- **Modo offline:** o app guardava só as telas abertas na última sessão. Agora mantém todos os dados por até 7 dias.
- **Matrícula inexistente ou portal em manutenção:** antes aparecia "formato inesperado". Agora há uma mensagem clara, e os dados salvos não são apagados.
- Aspas, travessões e outros símbolos das páginas do portal aparecem corretamente.
- Cabeçalho, menu e logo voltam a responder depois de mudar o tamanho da fonte ou a navegação do sistema.
- O título do cabeçalho não fica mais preso na tela anterior.
- Arrastar a folha pela alça ou pelo título agora fecha.
- O menu lateral recolhe o teclado ao abrir.
- O Mural mantém o teclado aberto depois de enviar e atualiza "Hoje" e "Ontem" na virada do dia.
- A confirmação de "Copiado" não aparece mais em dobro no Android 13 ou superior.
- Nos campos numéricos (créditos e Gerador), o valor é selecionado ao tocar, para digitar por cima.

### Privacidade e segurança

- Backups na nuvem e a transferência entre aparelhos não levam mais os dados do app.
- O compartilhamento da grade só expõe arquivos temporários.
- Registro de falhas opcional (Sentry), com coleta mínima e desligado até ser configurado. Não envia nome, matrícula, notas, endereços do portal nem textos da tela.
- Os links dos avisos do app só abrem endereços conhecidos (UERJ, pitrol.dev, o repositório e a página do app na Play).
- Páginas de exemplo com dados do portal foram removidas do repositório e do histórico.

### Desempenho

- O React Compiler otimiza todos os componentes e hooks, com menos renderizações desnecessárias.
- Cada página do portal é lida uma vez só, em vez de três a cinco vezes.
- APK mais leve: saíram as fontes de ícones (cerca de 2 MB) e bibliotecas sem uso.
- Bibliotecas nativas alinhadas a páginas de 16 KB, exigência da Play.

### Por dentro do app

- React Native 0.83 → 0.87.1 (React 19.2, Hermes, nova arquitetura), TypeScript 7, pnpm 12, Gradle 9.4 e Android SDK 37.
- Nova camada de erros (`AppError`) e acesso ao Aluno Online reorganizado; `react-native-cheerio` (2017) trocado por `cheerio` + `parse5`.
- Modo demonstração e links de desenvolvimento para testar sem uma conta real.
- Testes: 828 testes com a Testing Library, E2E com o Maestro no Android e no iOS, e build de release em todo PR.
- Ferramentas: Oxlint com regras por tipos (lint de 17,5 s para cerca de 1 s), Prettier, Knip, Renovate, lefthook + commitlint e release-please, com publicação na trilha interna da Play.
- `versionCode` passa a seguir a versão (2.0.0 → 20000000).

## [v1.2.5](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v1.2.3...v1.2.5)

### New Features

- :page_facing_up: add: Licença [`d3963c6`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/d3963c6d4d1046302e79a4db5f54778c739f11a1)

### Fixes

- :adhesive_bandage: fix: Correção de bug, código antigo gerando falha no app [`953dfdf`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/953dfdf139ab6af73915e1b52d2bae949306d5f7)

### Styles

### Performance

### Other Changes

- :triangular_flag_on_post: chore: Habilitando novamente feature de notas do período [`5b900e2`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/5b900e206eba3a40d8adba09ea5512bca67ad930)

## [v1.2.3](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v1.2.0...v1.2.3)

### New Features

### Fixes

### Styles

### Performance

### Other Changes

## [v1.2.0](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v1.1.9...v1.2.0)

### New Features

### Fixes

### Styles

### Performance

### Other Changes

- :memo: docs: Possível backend para integração com o sistema oficial (SAG) [`1ac35bc`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/1ac35bc920cdcee01e0bb9b63bcd36c44ffd907a)

## [v1.1.9](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v1.1.8...v1.1.9)

### New Features

### Fixes

### Styles

### Performance

### Other Changes

## [v1.1.8](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v1.1.7...v1.1.8)

### New Features

### Fixes

### Styles

### Performance

### Other Changes

## [v1.1.7](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v1.1.6...v1.1.7)

### New Features

### Fixes

### Styles

### Performance

### Other Changes

## [v1.1.6](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v1.1.5...v1.1.6)

### New Features

### Fixes

### Styles

### Performance

### Other Changes

## [v1.1.5](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v1.1.4...v1.1.5)

### New Features

### Fixes

### Styles

- :lipstick: Style: Ajustes visuais nas mensagens de erro e Notas [`15acac1`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/15acac14745d01589d96a22ef7ae29b4b8ba62bf)

### Performance

### Other Changes

## [v1.1.4](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v1.1.3...v1.1.4)

### New Features

### Fixes

- :bug: fix: Cache não permitindo nova busca a disciplina [`ff8b310`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/ff8b310f4e44398fe8dcd27b078c9babf450e9ae)

### Styles

### Performance

### Other Changes

## [v1.1.3](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v1.1.2...v1.1.3)

### New Features

### Fixes

- :bug: fix: Correção da identificação de pre-requisito no SubjectDataFetcher [`2881a80`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/2881a8003c4f3d603bf1a8a53dc36aacc4faeed3)

### Styles

### Performance

### Other Changes

## [v1.1.2](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v1.1.1...v1.1.2)

### New Features

### Fixes

- :adhesive_bandage: fix: Preso na etapa de FetchDataStep caso a disciplina não tenha turmas [`243744f`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/243744fa30e887fd90432c71fe1dade9d50f65a8)
- :adhesive_bandage: fix: Correção do bug onde é possível inserir letras no SubjectAmountStep [`9b23871`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/9b238715363e12c471e53264a94d4f34db3e2b9a)

### Styles

### Performance

### Other Changes

## [v1.1.1](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v1.1.0...v1.1.1)

### New Features

- :sparkles: feat: Modal de informação [`cc693e2`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/cc693e215c25dd7996f9154a10aa12f858aa8f69)
- :necktie: add: Gerador de Quadro ao report de erro [`113a48b`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/113a48b7fbedbe440f0400e1f8c80e0dd2bca70d)

### Fixes

### Styles

### Performance

### Other Changes

- :necktie: chore: Classes conflitantes não são automaticamente selecionadas [`1f36186`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/1f361865fe564d93450560bda164dbd70c754658)
- :truck: chore: Diminuição do tempo de hold no BusyHoursStep [`9614b76`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/9614b76c1c8b35fed5b70bab660df66d8aef215e)

## [v1.1.0](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v1.0.6...v1.1.0)

### New Features

- :sparkles: add: MVP do Gerador de grades [`0b5343b`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/0b5343b58904d3aeb676ddf1721c6bfc379e7120)
- :sparkles: add: Quantidade de disciplinas a cursar sendo mostrada [`60241f0`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/60241f0070d5928a1f79217949c8bb290bf9ed3b)

### Fixes

- :bug: fix: Estado isBlocked não estava atualizando após desbloqueio do site oficial [`242833e`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/242833e077ff25406399b98072fa333ec3db66d4)

### Styles

### Performance

### Other Changes

## [v1.0.6](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v1.0.5...v1.0.6)

### New Features

### Fixes

- :bug: fix: Auth Refresh [`ffb9192`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/ffb9192aa8c1be7ad4823b87d6500fbd1b89add4)

### Styles

### Performance

### Other Changes

## [v1.0.5](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v1.0.4...v1.0.5)

### New Features

### Fixes

- :bug: fix: Página de busca de professores não estava sendo carregada [`328c276`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/328c2766b421496b1c217b68dae391b548dc439a)

### Styles

### Performance

### Other Changes

## [v1.0.4](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v1.0.2...v1.0.4)

### New Features

### Fixes

- :bug: fix: Correção da lógica de re-autenticação && lógica de retry agora é resposabilidade do react-query [`082c934`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/082c9341ffa5af5a90b339f20ae0054a99a81838)

### Styles

### Performance

- :zap: perf: Implementação do react-query & refatoração [`2bae390`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/2bae39028b67a3497bbce90883c6102697eac5fc)

### Other Changes

## [v1.0.2](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v1.0.1...v1.0.2)

### New Features

### Fixes

- :bug: fix: react-native-screens crash [`be8269c`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/be8269c9555661bd066fdae9b3644d7c156bb0e6)

### Styles

### Performance

### Other Changes

## [v1.0.1](https://github.com/pitroldev/ao-uerj-mobile-ts/compare/v1.0.0...v1.0.1)

### New Features

### Fixes

- :lipstick: fix: Correção de estilos e horários não sendo mostrados de forma correta na visualização de disciplinas [`b531e72`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/b531e722b6bb42c599d7edb3d3b12105eb7870ea)
- :adhesive_bandage: fix: Mensagem de EMPTY sendo mostrada junto a mensagem de ERROR [`b26476f`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/b26476f9429750ccb2dd308a1b0fcfc1eb5bf9a3)

### Styles

### Performance

### Other Changes

- :children_crossing: chore: Fixando orientação em Portrait [`c3bd200`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/c3bd200a8bbef70ebdae82e6fa7df8880cd5a566)

## [v1.0.0]()

### New Features

- :sparkles: add: Quadro de notas [`8935f4b`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/8935f4b23a9fce95d75bec30864f2c720ba83776)
- :sparkles: add: Mural de mensagens [`13f5008`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/13f5008a3dd592dbe69b41b052ae6692fe2c2af7)
- :children_crossing: add: DummyMessages para informar o usuário [`328f51f`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/328f51f360b91120ab832aa76dd9257a42354c9e)
- :sparkles: add: Bloqueio do Aluno Online [`0b799cb`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/0b799cb158a74f0bf7348d7865600f3840c5f548)
- :sparkles: add: RID Parcial [`0ecfa60`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/0ecfa60b993402d29ba60b40f3d292436ede35e0)
- :sparkles: add: Report de erros [`536b236`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/536b236c88987f3174027d7a4ebf2c826da99cf8)
- :sparkles: feat: Pesquisa de professores [`c67fde7`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/c67fde728eda8f2939d412eb482ae6b69e8f6bc0)
- :sparkles: add: Modal de disciplinas em curso [`898c7d8`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/898c7d896a85ddc0024280ccafe5f61f9da50105)
- :technologist: add: RoundedButton Component [`39ffd00`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/39ffd00a31caf9b3e846420959afba52be273ef1)
- :sparkles: add: About Page [`2653eda`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/2653eda6c335f15e74ed654def6c22b49787cb85)
- :sparkles: feat: Toast Notification [`e0c2b64`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/e0c2b64e907ef1cf79e6dab5c30dd8326ac5b97c)
- :technologist: add: TextArea Component [`f1f88ea`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/f1f88eaffdaedb35a0b6b019a03c9492e84b3048)
- :children_crossing: feat: Lógica de retry para requisições ao AlunoOnline [`4f437f5`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/4f437f5149794a5ce6baf6ad77e458251e51e4b5)

### Fixes

- :adhesive_bandage: fix: Caso atípico de falta de nota no RID Parcial [`308bdfc`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/308bdfc554858501d01c8e417cdf3cb570deb5a9)
- :bug: fix: DefaultIndex na grade de horários [`79c58c6`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/79c58c6a3184068aa85843344274d8fffd55fd01)
- :bug: fix: Novamente consertando o defaultIndex do quadro de horários [`d0f8c79`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/d0f8c79b8f0ee652aaa0a220771067361583075c)
- :bug: fix: SubjectDetail onPress [`c24ceea`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/c24ceea0a6947b8b817fb893b072f855bb466460)
- :adhesive_bandage: fix: Voltando a utilizar TouchableOpacity padrão do RN [`d7de029`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/d7de029aefca5f029d54d5ef9b315d8b526f12b1)
- :bug: fix: Login não verificando sucesso [`aa821b8`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/aa821b8fe59349f8db6b44f48fe6858275a84de3)
- :adhesive_bandage: fix: Header aparecendo na tela de login [`ea8c19c`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/ea8c19c3edd78062b321c837edeabfbdb6b5728a)
- :bug: fix: Verificador de bloqueio [`c06b03e`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/c06b03e79544ecca98af21f546ad82d99d09e456)

### Styles

- :lipstick: style: Adição de ícone android [`1db757d`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/1db757dde58810df9b93bcdacac4383879436f9b)
- :lipstick: style: Correção de estilos na página de detalhes da disciplina [`cd1d1f0`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/cd1d1f06ff7a3c710015c2951ae89b99b16a7bf2)
- :lipstick: style: Correções em espaçamento e cores nativas do Android [`7ba742f`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/7ba742fa83eafd9cc5638ee76d0a961796e6f270)

### Performance

### Other Changes

- :arrow_up: chore: Upgrade de dependências [`95115c8`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/95115c836817d0567c36571323807ec6f05c8a9e)
- :art: chore: Prettier & Eslint format [`29c5210`](https://github.com/pitroldev/ao-uerj-mobile-ts/commit/29c5210745049bec35f442c9f3d67eac307e5e26)
