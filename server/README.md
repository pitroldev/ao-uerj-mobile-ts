# Servidor do AO UERJ

O backend próprio do app, servido em `https://pitrol.dev`:

- em `/aouerj`, o mural de mensagens por turma, a lista de docentes, os
  relatos de erro, as sugestões dos apps antigos e a situação do Aluno Online
  vista do servidor. Veio da parte da UERJ do `server-pitroldev`; as rotas de
  rede (`/api/vpn`, `/api/isPortReachable`) e o site do pitrol.dev ficaram lá;
- em `/aouerj/v2`, a [identificação do aluno](#identificação-do-aluno-v2), a
  [Companhia agora](#companhia-agora), o [Agora no campus](#agora-no-campus),
  o [aviso de vaga](#aviso-de-vaga) e as [salas da turma](#salas-da-turma);
- em `/aouerj/ota`, as [atualizações pelo ar](#atualizações-pelo-ar-ota): o
  JavaScript novo que o `expo-updates` do app baixa sem passar pela loja;
- em `/schedules`, o gerador de grades, que veio do `class-schedule-generator`.

Node 22.18 ou mais novo roda o TypeScript direto, sem etapa de build. Express
5, MongoDB (Mongoose 9), zod, pino, helmet, express-rate-limit e
`worker_threads` para o gerador.

> [!TIP]
> **Para quem chega:** o app sempre fala com `https://pitrol.dev`; rodar o
> servidor na sua máquina serve para mexer nele. O `pnpm install` da raiz já o
> instala, e o `pnpm test:server` roda os testes sem banco instalado. Boas
> portas de entrada são o domínio e os casos de uso de cada módulo
> (`domain.ts` e `application.ts`), testados com os repositórios em memória.
> O resto da documentação está em [docs/README.md](../docs/README.md), e o
> guia de contribuição, em [CONTRIBUTING.md](../CONTRIBUTING.md).

## Desenvolvimento

O `pnpm install` da raiz instala também o servidor (pelo `postinstall`). Ele
não faz parte do workspace do app: tem dependências e lockfile próprios, e
nada dele entra no `node_modules` do React Native.

```sh
cp server/.env.example server/.env   # ajuste o MONGODB_URI
pnpm server dev                      # node --watch src/main.ts
pnpm test:server                     # node --test (sobe um mongod próprio)
pnpm test:deploy                     # os scripts de deploy/server (só Linux)
```

`pnpm type-check`, `pnpm lint` e `pnpm format:check` da raiz cobrem o
servidor. O CI roda `pnpm test:server`, `pnpm test:deploy` e o `shellcheck`
dos scripts no Quality e antes de cada implantação.

## Arquitetura

Hexagonal (portas e adaptadores), com os nomes do app:

```text
src/
  main.ts             a partida e o desligamento (SIGINT/SIGTERM)
  config.ts           o ambiente, conferido na partida (zod)
  composition.ts      a raiz de composição: o único que conhece os dois lados
  shared/             erros do domínio e o relógio (com a cache por tempo)
  modules/<nome>/     o hexágono, um por módulo
    domain.ts         tipos, limites e regras puras (domain/ no schedules)
    ports.ts          a porta de entrada (o que o módulo oferece) e as de
                      saída (o que ele precisa: repositório, sonda, solver)
    application.ts    os casos de uso: implementam a porta de entrada
  adapters/
    inbound/          quem chama os casos de uso
      http/           Express: app, middlewares, erros, validação, contrato
        aouerj/       uma feature por arquivo: esquema, JSON e rotas
        ota/          o protocolo do expo-updates: as rotas e o multipart
        schedules/    o pedido antigo → domínio (camada anticorrupção),
                      a resposta e as rotas
      scheduling/     o agendador que dispara a consulta ao portal
    outbound/         o que implementa as portas de saída
      mongo/          conexão, modelos e um repositório por agregado
      files/          anexos dos relatos e arquivos das atualizações
      ota/            o certificado do code signing e a conferência
      portal/         a consulta à página inicial do Aluno Online
      scheduleSolver/ a busca numa thread (com fila e prazo) ou na mesma
    logging.ts        o log em JSON
```

O domínio do gerador está dividido pelo que cada parte decide:

| Arquivo            | O que decide                                                         |
| ------------------ | -------------------------------------------------------------------- |
| `model.ts`         | Os tipos e os limites do pedido                                      |
| `compatibility.ts` | A política de compatibilidade: o que cabe na agenda e na mesma grade |
| `catalog.ts`       | As turmas que entram, a compatibilidade par a par e a identidade     |
| `metrics.ts`       | As medidas de uma grade (créditos, dias, tempo livre…)               |
| `ranking.ts`       | Uma estratégia por prioridade, compostas na ordem do aluno           |
| `leaderboard.ts`   | As cinco melhores, sem repetir, e o corte que poda a busca           |
| `search.ts`        | A busca em profundidade com poda                                     |

O Oxlint guarda as fronteiras:

- o domínio e os casos de uso não importam Express, Mongoose, pino, zod, o
  sistema de arquivos, a rede nem threads;
- o domínio não importa as portas nem os casos de uso;
- um adaptador de entrada não importa um de saída, nem o contrário: eles só
  se encontram no `composition.ts`.

Os testes:

| Arquivo                    | O que cobre                                                                      |
| -------------------------- | -------------------------------------------------------------------------------- |
| `schedules.test.ts`        | O domínio do gerador, comparado com um porte do gerador antigo                   |
| `application.test.ts`      | Os casos de uso, com os repositórios em memória (`test/support.ts`)              |
| `http.test.ts`             | As rotas, os status e os corpos que os apps publicados esperam                   |
| `mongo.test.ts`            | Os repositórios, os índices e a queda do banco, num mongod de verdade            |
| `adapters.test.ts`         | Anexos, a reconexão do banco, a fila e o pool de threads (heap estourado, saída) |
| `portal.test.ts`           | A situação do Aluno Online e a sonda, contra um portal local                     |
| `config.test.ts`           | O ambiente e os erros de configuração                                            |
| `main.test.ts`             | O processo de verdade: a partida, o log e o SIGTERM (este, fora do Windows)      |
| `smoke.test.ts`            | O `deploy/server/smoke.mjs` contra o servidor, como o deploy o roda              |
| `campusNow.test.ts`        | Agora no campus: as regras, os casos de uso, as rotas e a aba do admin           |
| `campusNow.mongo.test.ts`  | Agora no campus num mongod: o lugar guardado e as gravações de uma vez só        |
| `seatAlerts.test.ts`       | Aviso de vaga: as regras, a vez de ler, os avisos ao iPhone e as rotas           |
| `seatAlerts.mongo.test.ts` | Aviso de vaga num mongod: um por turma, a vez de um celular só e o que vence     |
| `rooms.test.ts`            | Salas da turma: as regras, a contagem, os limites, as rotas e a área do admin    |
| `rooms.mongo.test.ts`      | Salas da turma num mongod: uma resposta por aula, o que vence e a moderação      |
| `ota.test.ts`              | Atualizações pelo ar: o protocolo, os arquivos, as recusas e a limpeza           |
| `ota.mongo.test.ts`        | Atualizações pelo ar num mongod: a ordem, os índices únicos e o que fica         |

O mongod vem do `mongodb-memory-server`, na versão de produção
(`test/mongo.ts`). A primeira execução baixa o binário para
`~/.cache/mongodb-binaries`: uns 100 MB no Linux, 800 MB no Windows. Os
scripts de implantação têm os próprios testes em `deploy/server/test/`, com
pm2, nginx e sudo de mentira no `PATH`.

## API

Os caminhos, métodos, status e corpos são os do servidor que a produção já
roda, porque os apps publicados dependem deles. Os tipos estão em
[`src/adapters/inbound/http/contract.ts`](src/adapters/inbound/http/contract.ts),
que o app também importa.

| Rota                         | O que faz                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------ |
| `GET /aouerj/portal-status`  | Situação do portal (`up`, `down`, `unknown`), sem banco, com cache de 60 s     |
| `GET /aouerj/health`         | O processo e o estado do banco                                                 |
| `GET /aouerj/status`         | A versão no ar (commit, cor, desde quando) e as partes; 503 sem o banco        |
| `POST /aouerj/messages/get`  | A conversa de uma turma: as 500 mais recentes, da mais antiga para a mais nova |
| `POST /aouerj/messages/post` | Grava e devolve a mensagem (200)                                               |
| `GET /aouerj/docentes`       | Os nomes, em ordem alfabética (cache de 5 min)                                 |
| `GET /aouerj/docentes/:name` | Até 50 docentes cujo nome contém o texto (literal)                             |
| `POST /aouerj/reportError`   | Grava os anexos e o relato; responde `{ "status": "ok" }`                      |
| `POST /aouerj/suggestions`   | Grava a sugestão; responde `{ "status": "ok" }`                                |
| `GET /aouerj/reportError`    | Administração: os 100 relatos mais recentes, com e-mail                        |
| `GET /aouerj/suggestions`    | Administração: as 200 sugestões mais recentes, com e-mail                      |
| `GET /aouerj/admin`          | Administração no navegador: uma área para cada coisa (veja abaixo)             |
| `POST /schedules/generate`   | As até 5 melhores grades das turmas enviadas (`{ data, exhaustive }`)          |
| `GET /schedules/health`      | O gerador: buscas rodando e na fila                                            |

- **Erros:** sempre `{ "error", "message" }`. Entrada inválida é 400
  `invalid_request`, com a mensagem do servidor antigo ("fullName is
  required"); banco fora é 503 `database_unavailable`; excesso de gravações é
  429 `rate_limited`; JSON quebrado é 400 `invalid_json`; corpo grande demais é
  413 (100 KB em `/aouerj`, como no servidor antigo, e 1 MB em `/schedules`).
- **Tolerância com os apps antigos:** número em `turma`, `periodo` e
  `disciplina` vira texto, como o Mongoose já fazia. Um e-mail inválido num
  relato ou sugestão é descartado, sem recusar o resto.
- **Administração:** as listagens trazem e-mail. Elas exigem
  `Authorization: Bearer <ADMIN_TOKEN>` ou o cookie do login de
  `/aouerj/admin`. Sem o acesso (ou sem o token configurado), respondem 404,
  como uma rota que não existe.
- **Gerador:** fila cheia é 503 `generator_busy`; uma thread que não responde
  é 503 `generator_timeout`. Entrada inválida diz onde
  (`classes[0].schedules[0].week_day`).

### Avisos do portal no iPhone

O `/portal-status` vem do teste que o servidor faz sozinho na página inicial
do portal (`PORTAL_MONITOR`, a cada `PORTAL_MONITOR_INTERVAL_MS`). No Android,
o celular testa o portal a cada 15 minutos para o "Avisar quando voltar" e faz
a verificação dos avisos (notas, RID, inscrição, documentos) a cada 4 horas,
com o celular bloqueado inclusive. O iPhone não roda nada nessa frequência, e
o servidor ajuda de dois jeitos, sem nunca entrar no portal pelo aluno (ele
não tem a senha; `modules/portal/push.ts`):

- **"Avisar quando voltar" por push:** com o portal fora, o app pede o aviso
  com o token do APNs do aparelho (`POST /aouerj/v2/portal/return-alert`, em
  hex, guardado em minúsculas). Fica em `portalreturnalerts` (o `_id` é o
  aluno) por 3 dias, quando o índice TTL apaga. Um por aluno (o novo fica no
  lugar) e um dono por token. Depois de cada teste do portal com ele no ar,
  os pedidos feitos antes desse teste recebem "O Aluno Online voltou" /
  "Toque para atualizar seus dados no AO UERJ." (o `portalBackMessage` do
  app), com `thread-id` `portal`, `"target": "home"` fora do `aps`,
  `apns-collapse-id` `portal-back` e vencimento em 6 horas, e o pedido sai na
  mesma operação que o lê (as duas cores do azul/verde não avisam duas
  vezes). Das 22h às 7h (São Paulo), o pedido espera o primeiro teste no ar
  depois das 7h. O envio que falha devolve o pedido para o próximo teste; o
  token que a Apple recusou de vez (410, `BadDeviceToken`,
  `DeviceTokenNotForTopic`) vai embora com ele.
- **O cutucão da verificação:** com os avisos do portal ligados, o app
  registra o aparelho (`POST /aouerj/v2/portal/push`) a cada abertura. Fica
  em `portalpushdevices` por 7 dias desde o último registro. Das 7h às 22h,
  uma rodada a cada minuto manda um push silencioso
  (`{"aps":{"content-available":1},"portal":"wake"}`, `apns-push-type`
  `background`, prioridade 5, vence em 1 hora) a cada aparelho que não recebe
  um há 4 horas (`wokenAt`, marcado numa gravação só). O iPhone acorda para a
  verificação, que o próprio celular faz no portal; o iOS decide quando
  acorda, então é o melhor possível, não garantido.
- **As rotas**, todas com a sessão de aluno: `GET`, `POST` e `POST …/cancel`
  em `/aouerj/v2/portal/return-alert` e em `/aouerj/v2/portal/push`. Os `GET`
  dizem `available` e se há pedido (`requested`) ou registro (`registered`);
  os cancelamentos respondem 204 mesmo sem nada. Os `POST` contam no limite
  por aluno (`COMPANION_MEMBER_LIMIT_PER_MINUTE`); as leituras, não.
- **Sem a chave do APNs** (`APNS_KEY_ID` e `APNS_PRIVATE_KEY`, a mesma do "Me
  avise se abrirem"), os dois dizem `available: false`, e os pedidos recebem
  503 `push_unavailable`. O "Avisar quando voltar" também fica assim com
  `PORTAL_MONITOR=off`: sem o teste, o servidor não sabe quando o portal
  volta. O banimento apaga os dois registros do aluno.

### Administração no navegador

`https://pitrol.dev/aouerj/admin` pede o `ADMIN_TOKEN` e grava um cookie de 30
dias. A página de login não diz o que protege nem onde fica o token, e cada IP
tem 10 tentativas erradas a cada 15 minutos (acertar não conta).

Uma área para cada coisa, na barra lateral: **Moderação** (Companhia agora,
Agora no campus, Salas e Alunos), **Suporte** (Relatos e Sugestões) e
**Sistema** (Status). Cada área mostra quantas coisas pedem você, com uma lâmpada
vermelha quando algo denunciado ainda está no ar. Dentro da área, as abas
separam o que pede você, o que está no ar agora, o que já foi feito (7 dias)
e os números; a lista fica à esquerda e a prévia do item escolhido, à
direita. O Início mostra um cartão por área.

- **O cookie:** `HttpOnly`, `SameSite=Strict`, `Secure` em HTTPS e no caminho
  `/aouerj`. O valor é tirado do token por HMAC, não é o próprio token. Trocar
  o `ADMIN_TOKEN` derruba todos os logins; "Sair" apaga o deste navegador.
- **Os formulários:** tudo o que grava leva um `csrf` tirado do token, além
  do cookie `SameSite=Strict`, e volta para a mesma aba, no próximo item, com
  um aviso e o "Desfazer" quando há o inverso.
- **Relatos:** os abertos vêm juntados pela assinatura do erro
  (`reportSignature`: a tela e, com o diagnóstico dos apps 2.x, as leituras do
  portal com erro, o resultado do gerador ou o tipo; sem diagnóstico, só a
  tela), os maiores grupos primeiro. A prévia do grupo mostra quantos relatos
  e alunos, as versões do app e as OTAs, onde o aluno parou no gerador, a
  página do portal anonimizada no aparelho (num `iframe` sem script) e cada
  relato. "Resolver os N" grava `resolvedAt` em todos com a mesma hora, e o
  "Desfazer" reabre só esses; cada relato também se resolve sozinho. "Copiar
  resumo para issue" copia o grupo em Markdown, sem nome, matrícula nem
  e-mail. Os números: os relatos de 14 dias por tela e os abertos por versão.
- **Anexos:** o diagnóstico abre numa página, com as leituras do portal que
  estavam com erro (`portalErrors`) e as páginas que vieram junto (`pages`) ou
  não vieram (`pageErrors`). A página do portal (a da 1.x, crua, ou a dos apps
  novos, anonimizada no aparelho) abre com `Content-Security-Policy: sandbox`:
  sem script, numa origem própria e sem buscar nada na rede, então não lê o
  cookie nem as outras páginas. Só abre o anexo do próprio relato. A da 1.x
  (com dado pessoal) nunca aparece aberta na prévia, só pelo link.
- **Sugestões:** as novas e as decididas, das duas origens. As dos apps 1.x
  (nome e e-mail) só se leem: "Arquivar" (`archivedAt`) tira das novas, com
  o "Desfazer". As do app 2.x mostram a área, a versão, o aluno (com o link
  para a página dele) e as respostas, e as parecidas abertas no GitHub, com
  a marca das que o aluno viu e dispensou. "Publicar no GitHub" abre o issue
  (a marca vem antes da chamada: duas abas não abrem dois; o GitHub falhando
  devolve a sugestão às novas e a página diz isso, com 502). "Juntar à #N"
  (uma das parecidas ou o número digitado) soma o pedido do aluno a um issue
  aberto do tipo `Feature`, sem abrir outro. "Arquivar sem publicar" mostra
  ao aluno que não foi publicada, com o "Desfazer".
- **Companhia agora:** as denúncias juntadas por chamada. Pedem você as das
  chamadas que ainda valem e têm denúncia sem decisão. A prévia mostra a
  chamada como estava (sem as chaves), quem estava e quem denunciou, com o
  histórico de cada um, e o que os alunos veem. "Manter no ar" arquiva as
  denúncias (`reviewedAt`; uma denúncia nova volta a pedir); "Segure para
  tirar de vez" tira a chamada do ar. "No ar agora" lista as chamadas da
  lista; sem denúncia, só com os primeiros nomes. Os números: a procura (quem
  olhou e quantos acharam vazia), o funil (abertas, com companhia, no ponto),
  quem olhou em cada hora do dia mais recente e o que saiu do ar.
- **Agora no campus:** pedem você os avisos no ar com denúncia e os que
  saíram do ar sozinhos (3 "Não é verdade") sem decisão. "Segure para tirar do
  ar" tira os 15 pontos de quem avisou; "Manter no ar", "Manter fora do ar" e
  "Voltar ao ar" marcam a decisão, e as denúncias não o tiram mais sozinhas.
  Sem denúncia, quem avisou não aparece. Os números: os avisos por dia (14
  dias) e os que saíram pelas denúncias, onde mais avisam, a semana e quantos
  pedidos, alertas e medições de fila houve e tiveram resposta.
- **Salas:** as salas que a turma anotou, a dita por último primeiro (as 300
  respostas mais novas). A prévia mostra a aula, a sala, quem disse e quantas
  outras respostas há naquela aula. "Segure para tirar da lista" apaga todas
  as respostas iguais daquela aula, e quem anotou pode anotar de novo. Os
  alunos não denunciam salas, então a área nunca pede você.
- **Alunos:** os banidos e os que entraram por último, com a busca pela
  matrícula (por POST, para ela não ficar nos logs; achou, vai para a página
  do aluno pelo id). A prévia do aluno mostra matrícula, nome, aparelhos, o
  que ele fez em 30 dias (relatos, avisos e os que saíram do ar, denúncias
  recebidas e feitas) e "Banir" (motivo e prazo: 1, 7 ou 30 dias ou para
  sempre) ou "Desbanir". O banimento vale na hora nas rotas com sessão e na
  entrada por qualquer aparelho, e o aluno sai dos grupos da Companhia (as
  que ele abriu acabam). Sem `STUDENT_DATA_KEY`, a área avisa que a
  identificação está desligada.
- **Status:** o Aluno Online visto pelo servidor, o banco, a versão no ar e
  em que repositório as sugestões viram issue (ou que o GitHub App falta).
  Abre mesmo sem o banco.

As páginas são HTML montado no servidor (`http/aouerj/admin/`), no visual
escuro da administração: vermelho só no que os alunos estão vendo agora,
verde no item em prévia, âmbar no que pede você. Tudo funciona sem script;
`/aouerj/admin/admin.js` (um arquivo à parte, para a CSP `script-src 'self'`
do helmet valer) acrescenta os atalhos (J/K andam, E faz a ação principal, 0
a 7 trocam de área, Ctrl K abre o "Ir para"), o banir que só libera com o
motivo e o corte por segurar: 0,9 s, e 1,5 s no que não tem volta. As fontes
Inter (OFL) vêm de `/aouerj/admin/fonts/`. Os relatos antigos que chegaram
sem a tela aparecem como "Sem tela".

### Identificação do aluno (v2)

O app identifica o aluno pela matrícula, com a Play Integrity no Android e o
App Attest no iPhone (o módulo `modules/students`). As rotas de `/aouerj`
continuam iguais, sem nada disso, para os apps publicados.

1. **O desafio:** `GET /aouerj/v2/students/challenge` devolve 36 bytes de uso
   único, válidos por 5 minutos, com um HMAC do servidor. É o mesmo para os
   dois aparelhos, e sai enquanto um deles tiver quem ateste.
2. **A entrada:** depois do login no Aluno Online, o app manda a matrícula e
   o nome do portal em `POST /aouerj/v2/students/session`, com a atestação
   sobre o `requestHash`: o SHA-256 de `AO UERJ student session v1`, do
   desafio, da instalação (32 bytes, os mesmos de sempre no aparelho) e, cada
   um com o tamanho (u16) na frente, da matrícula e do nome. O Android manda
   `integrityToken`, o token da Play Integrity sobre o hash em hex; o iPhone
   manda `appAttest` (`keyId` e `attestation`, em base64 padrão), uma chave
   nova do App Attest atestada com os 32 bytes do hash como `clientDataHash`.
   Um dos dois, nunca os dois (400). A atestação vale só para aquela
   matrícula, naquele aparelho, agora.
3. **As checagens:** o desafio é nosso, vale e é gasto; no Android, o Google
   decifra o token e o servidor confere o pacote, o `requestHash`, a idade,
   `MEETS_DEVICE_INTEGRITY`, `PLAY_RECOGNIZED`, o certificado da Play e o app
   instalado pela loja (`LICENSED`); no iPhone, o servidor mesmo confere o
   App Attest (abaixo). O aparelho vem antes do app: num aparelho que não
   passa, a Play nem avalia o binário (`UNEVALUATED`). A recusa vai para o
   log (`student sign-in refused`) com o motivo (`detail`) e os rótulos do
   veredito (`verdict`: `app`, `device`, `licensing` e, se vier, o
   `playProtect`), só os nomes dos vereditos, sem nada do aluno.
4. **A sessão:** 32 bytes ao acaso, em `Authorization: Student <sessão>` em
   cada pedido. Vale 30 dias sem uso (cada uso empurra o prazo, uma vez por
   hora). O banco guarda só o SHA-256 (`studentsessions`, índice TTL). Uma
   sessão desconhecida dá 401 `invalid_session`, e o app entra de novo;
   `POST /students/session/end` é o logout.

**O iPhone (App Attest):** o servidor confere a atestação sozinho, sem falar
com a Apple (`adapters/outbound/attestation/appAttest.ts`), nos passos de
"Validating apps that connect to your server":

- **O objeto:** CBOR, `{ fmt: "apple-appattest", attStmt: { x5c, receipt },
authData }`, lido por um leitor estrito, feito só para ele (bytes, texto,
  listas e mapas de tamanho definido, sem chave repetida, nada sobrando, até
  24 KB). O pedido recusa uma `attestation` de mais de 32 768 caracteres e
  base64 fora da forma padrão (400).
- **A cadeia:** o credCert foi emitido e assinado pela intermediária, e ela
  pela Apple App Attestation Root CA, fixada no código (`appleRoot.ts`, com a
  impressão SHA-256 conferida na partida); os três valem agora.
- **O pedido:** o SHA-256 do `authData` com o `clientDataHash` (os 32 bytes do
  `requestHash`, que o servidor refaz como no Android) é o nonce da extensão
  1.2.840.113635.100.8.2 do credCert.
- **A chave:** o SHA-256 da chave pública do credCert (o ponto P-256 sem
  compressão) é o `keyId`, que também é o `credentialId` do `authData`.
- **O app:** o `rpIdHash` do `authData` é o SHA-256 do
  `APPLE_APP_ATTEST_APP_ID` (`<Team ID>.<bundle id>`).
- **Chave nova e ambiente:** o contador é zero e o `aaguid` é o da produção
  (`appattest` e sete zeros). `APPLE_APP_ATTEST_ENVIRONMENT=development`
  aceita também o `appattestdevelop` dos builds rodados pelo Xcode (a
  TestFlight e a App Store são sempre produção), e a partida avisa no log.

O iPhone não tem um `LICENSED` nem um `MEETS_DEVICE_INTEGRITY`: o App Attest
garante uma chave no Secure Enclave de um aparelho da Apple, no app assinado
pelo nosso time, mas não diz de onde o app foi instalado. O recibo (a métrica
de fraude da Apple) não é usado. Uma recusa é 403 `attestation_failed`, como
no Android, e o motivo vai só para o log. A implantação carrega a identidade
pública `4L52AMB8J7.com.aouerjmobile` de `deploy/server/app-store.env` antes
do `.env` privado da VM. O `.env` privado pode substituir esse valor; um
valor vazio desativa a entrada do iPhone, que responde 503
`student_identity_unavailable`, e o Android segue igual.
`TOKEN_ATTESTATION=development` vale só para a Play Integrity: o simulador do
iPhone não tem App Attest.

- **Testes:** `appAttest.test.ts`, contra uma cadeia de mentira que o
  `test/fixtures/appAttest.sh` gerou com o OpenSSL (uma raiz e uma
  intermediária no lugar das da Apple e um credCert por caso; as chaves
  privadas não ficam no Git): a atestação boa, o nonce de outro pedido, outro
  `keyId`, outro App ID, o `aaguid` de desenvolvimento ou outro, o contador,
  a cadeia que não chega à raiz (com uma intermediária impostora de mesmo
  nome), as datas e o CBOR malformado. As rotas, em `students.test.ts`.

**O aluno no banco** (`students`): um documento por matrícula, achado pelo
HMAC dela (`lookup`, único). Matrícula e nome ficam cifrados (AES-256-GCM, o
nome do campo como dado associado); os aparelhos, pelo HMAC da instalação (os
10 mais recentes). As chaves saem de `STUDENT_DATA_KEY` (32 bytes em base64,
`openssl rand -base64 32`) por HKDF. Sem ela, a entrada responde 503
`student_identity_unavailable`. Trocar essa chave perde o acesso aos alunos
já guardados.

**Banimento:** um aluno banido recebe 403 `student_banned`, com `until`
(`null` é para sempre) e `reason`, na entrada e em qualquer rota com sessão;
as chamadas que ele abriu acabam e ele sai das outras. Vale na hora no
processo que baniu; o cache de 30 segundos das sessões é o prazo para valer
num outro. Enquanto `STUDENT_TOKENS=accept`, um app antigo (2.11.1 a 2.13)
ainda entra na Companhia com o token anônimo, que não diz quem é: o
banimento só fecha tudo com `refuse`.

**Com a sessão:**

- a Companhia agora (abaixo) guarda o aluno de cada membro;
- o mural (`POST /v2/mural/thread` e `/v2/mural/messages`), a busca de
  docentes (`GET /v2/teachers` e `/v2/teachers/:name`) e o relato de erro
  (`POST /v2/reports`, sem e-mail) exigem a sessão e guardam o aluno nas
  gravações, com os corpos e as respostas de `/aouerj`;
- a lista do mural (`POST /v2/mural/summary`) recebe até 30 conversas
  (`threads`, com a disciplina, a turma, o período e, em `since`, até onde o
  aluno leu) e devolve a última mensagem de cada uma e quantas chegaram
  depois, sem as dele, contando até 100. Só lê: nem as conversas pedidas nem
  as datas ficam guardadas;
- o gerador (`/schedules`) aceita a sessão e conta a geração por aluno; sem
  ela, ou com o banco fora do ar, segue como antes (banido, 403).

As gravações contam por aluno (`COMPANION_MEMBER_LIMIT_PER_MINUTE`). Os
desafios, as entradas e as saídas contam por IP
(`STUDENT_RATE_LIMIT_PER_MINUTE`, 120: cada entrada é um desafio e um pedido,
e cada uma do Android gasta uma decifração da Play Integrity na cota do
Google; a do iPhone é conferida aqui mesmo; o aluno entra uma vez por mês,
então o Wi-Fi da UERJ cabe). O resultado de
cada sessão fica 5 minutos no cache do processo (nunca além do fim da
sessão ou do banimento; banir, desbanir e sair valem na hora), e só sessões
verdadeiras entram nele, até 20 000. Uma sessão que o cache já conhece
conta por aluno (`STUDENT_SESSION_LIMIT_PER_MINUTE`, 300), e não pelo IP: o
Wi-Fi da UERJ põe muitos alunos num IP só, e as listas da Companhia e de
Agora no campus atualizam sozinhas. A desconhecida (a primeira do processo,
um token inventado) conta antes do banco no teto da Companhia por IP. Os apps de 2.11.1 a
2.13 ainda entram na Companhia com o token anônimo (abaixo) enquanto
`STUDENT_TOKENS=accept`, o padrão; `refuse` exige a sessão (401
`session_required`).

### Tokens anônimos (apps de 2.11.1 a 2.13)

A primeira versão da v2 seguia o plano da prova de aluno anônima com o Privacy
Pass, e os apps dessa época continuam usando:

- **O token:** cada requisição leva `Authorization: PrivateToken token="…"`
  (RFC 9577), um token Blind RSA de 2048 bits (RFC 9578, tipo `0x0002`).
  Assinado às cegas, ele não se liga a quem o pediu, nem por nós.
- **O desafio:** fixo, com emissor e origem `pitrol.dev` e sem
  `redemption_context`, para o app buscar os tokens com antecedência e em
  lote.
- **Sem token válido:** 401 `unauthenticated`, sempre com a mesma resposta,
  e o desafio e a chave no `WWW-Authenticate`. O motivo (ausente, malformado,
  outra chave, chave vencida, assinatura falsa, já gasto) vai só para o log;
  o token nunca vai.
- **Uso único:** um token gasto fica na coleção `spenttokens` só como
  `SHA-256(id da chave ‖ nonce)`, sem a hora do uso, e o MongoDB o apaga um
  dia depois de a chave vencer (índice TTL; a folga cobre um relógio do banco
  adiantado). Um segundo uso perde na inserção, sem corrida.
- **As chaves:** `PRIVATE_TOKEN_KEYS`, com as chaves do emissor e a data em
  que cada uma deixa de valer (veja o `.env.example`). A privada (RSA comum,
  PKCS #8) resgata e emite; a pública (SPKI) só resgata, para uma chave
  antiga cuja privada já foi descartada. O id de cada chave é o SHA-256 do
  SPKI na forma da RFC; o servidor normaliza a que o OpenSSL exporta. Sem
  chave, a v2 responde 503 `student_access_unavailable`; sem o banco, 503
  `database_unavailable`, como as rotas de `/aouerj`.

**A emissão** (a fase 1 do plano) troca a atestação do app por um lote de
tokens assinados às cegas:

1. **O desafio:** `GET /aouerj/v2/tokens/challenge` devolve 36 bytes de uso
   único, válidos por 5 minutos, e a chave com que o app cega os pedidos. O
   desafio leva um HMAC do servidor e não fica guardado.
2. **O pedido:** o app cega até `TOKEN_BATCH_SIZE` tokens (32) e pede à Play
   Integrity (pedido standard) um token sobre o `requestHash`, o SHA-256 do
   desafio, da instalação (32 bytes ao acaso, criados uma vez) e dos pedidos.
   Os formatos estão em `contract.ts`.
3. **As checagens:** o desafio é nosso, vale e é gasto; cada pedido é para a
   chave atual; o Google decifra o token de integridade, e o servidor confere o
   pacote, o `requestHash`, a idade, `MEETS_DEVICE_INTEGRITY`,
   `PLAY_RECOGNIZED` e o certificado de assinatura da Play (a recusa vai para
   o log com os mesmos rótulos da entrada do aluno); a instalação não passou
   de `TOKEN_BATCHES_PER_DAY` lotes (4) no dia.
4. **A resposta:** as assinaturas cegas (RSA crua, conferida com a pública).
   O servidor não vê os tokens que saem delas, então o resgate não se liga à
   emissão.

O que fica no banco: o hash de cada desafio usado (`usedchallenges`, até
vencer) e, por instalação e dia, um HMAC com a contagem (`issuancecounters`,
um dia depois do fim do dia). O HMAC muda a cada dia, então os contadores de
dias diferentes não se ligam, e o banco sozinho não leva à instalação. O log
registra quantos tokens saíram e o motivo de uma recusa, nunca a instalação
nem a atestação.

O servidor não vê o login no Aluno Online: quem garante "aluno" é o app, que
só pede tokens logado (o limite registrado no plano). Sem a conta de serviço
da Play Integrity, a emissão responde 503 `token_issuance_unavailable` e o
resgate continua. `TOKEN_ATTESTATION=development` aceita qualquer app, para o
emulador e o debug, e a configuração o recusa em produção.

- **Testes:** o vetor 1 do apêndice A.2 da RFC 9578 confere a assinatura
  cega do servidor e o cliente de teste, que faz o papel do app (cegar,
  tirar o fator cego, montar o token). Também: o gasto duplo, o desafio
  forjado, vencido ou repetido, a atestação de outro pedido, o limite do dia,
  a corrida no contador, a Play Integrity com um Google de mentira, as chaves
  e o log.

| Rota                              | O que faz                                                                           |
| --------------------------------- | ----------------------------------------------------------------------------------- |
| `GET /aouerj/v2/tokens/challenge` | O desafio de emissão e a chave; 503 sem chave privada ou atestação                  |
| `POST /aouerj/v2/tokens`          | O lote: 403 `invalid_challenge` ou `attestation_failed`, 422, 429 com `Retry-After` |
| `GET /aouerj/v2/auth`             | 200 `{ "authenticated": true }` com token válido (que fica gasto); 401 sem          |

Desafios e lotes dividem um limite por IP (`TOKEN_RATE_LIMIT_PER_MINUTE`, 60).

### Companhia agora

#### Volta em grupo

A tela atual usa apenas a sessão de aluno. Cada conta tem um pedido por vez na saída do campus Maracanã. As respostas levam `Cache-Control: no-store`. A API não publica uma lista de pedidos ou grupos.

| Rota                                         | Uso                                                                                                                    |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `GET /aouerj/v2/companion/departure`         | Consulta o pedido da própria conta. Devolve `{ departure, pushAvailable }`, com `departure: null` quando não há pedido |
| `POST /aouerj/v2/companion/departure`        | Aplica uma ação e devolve o mesmo formato da consulta                                                                  |
| `POST /aouerj/v2/companion/departure/events` | Recebe `{ event }` para a contagem diária agregada e responde 204                                                      |

- `accept` recebe `at` em ISO 8601, `route` (`station` para o Portão 1 e a estação de metrô e trem ou `bus` para o Portão 5 e o ponto da São Francisco Xavier) e `name`. O horário deve ser do mesmo dia em São Paulo, múltiplo de cinco minutos e até três horas à frente. O prazo fecha cinco minutos antes da saída. O mesmo aceite é idempotente. Para mudar uma espera, inclua a referência anterior em `replace`.
- A primeira pessoa fica em `waiting`. O segundo aceite para o mesmo trecho e hora forma um grupo de até oito pessoas (`formed`). Não há anfitrião. Se ficar uma só pessoa, a saída termina (`ended`). Uma espera sem par expira (`expired`), sem migrar para outro horário.
- As demais ações recebem a referência individual `request`. `cancel` desfaz uma espera. `leave` sai do grupo. `say` envia uma frase pronta (`phrase`). `answer` recebe `reply` (`yes`, `no` ou `skip`) quando o próprio aluno e um colega marcam chegada ou dez minutos depois da saída. A partir daí a consulta omite os nomes dos colegas e o sinal, em `feedback` ou `done`. `departure_changed` e `departure_closed` retornam 409 e exigem conferir a saída.
- `block` recebe a referência `ref` de outro integrante e impede que as contas sejam agrupadas novamente. `report` recebe `reason`, retira quem denunciou e envia à moderação o retrato do grupo. Uma denúncia de assédio ou duas de membros diferentes encerram o grupo. Uma fila no mesmo documento garante que o relato sobreviva à retirada. A entrega à moderação usa o mesmo identificador em cada tentativa.
- No iPhone, `notify` recebe o `token` APNs durante a espera ou `null` para cancelar. Sem configuração APNs, `pushAvailable` é falso. O texto do aviso omite nomes, horário e destino. O Android consulta o pedido com o WorkManager. Veja [avisos](../docs/notificacoes-e-widget.md).
- As ações e os eventos usam o limite de escrita por aluno. Os eventos são `seen`, `adjusted`, `declined`, `failed` ou um dos motivos opcionais de dispensa. O painel separa as métricas da volta dos números da lista antiga. `return_confirmed` conta grupos com pelo menos dois “sim” distintos. Veja [como avaliar](../docs/no-campus.md#como-avaliar-a-mudança).

A coleção `companiondepartures` usa uma revisão por campus. As gravações comparam a revisão para impedir que uma troca de horário e a formação de um grupo se sobreponham. A consulta de um aluno seleciona só o grupo dele. A rotina periódica remove esperas 40 minutos depois do horário e grupos formados após duas horas, mesmo sem APNs. O índice TTL remove o documento quando o último item vence. As denúncias ficam por 30 dias, as contagens por 183 dias e os pares de contas bloqueadas em `companionblocks` sem expiração automática.

Publique o servidor antes do app. Se `MONGODB_AUTO_INDEX=false`, crie os índices adicionais no banco do servidor.

```js
db.companiondepartures.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
db.companionblocks.createIndex({ students: 1 });
```

#### Compatibilidade com versões anteriores

As rotas abaixo continuam disponíveis aos clientes antigos e à moderação. As esperas e os grupos da nova saída nunca entram nessa lista.

Encontros de minutos entre alunos que não se conhecem (o módulo
`modules/companion`): uma mesa no almoço (`lunch`) ou um grupo para voltar
depois da última aula da noite (`home`).

- **Quem abre, entra ou denuncia de fora** manda a sessão de aluno (os apps
  antigos, um token). Abrir e entrar devolvem uma **chave de membro** (32
  bytes ao acaso) que vale só naquela chamada: o app a manda em
  `X-Member-Key` para ler a chamada, mandar recado, sair e denunciar de
  dentro. O banco guarda só o SHA-256 dela.
- **Com a sessão, o membro guarda o aluno:** a moderação sabe quem estava em
  cada chamada denunciada; um aluno abre uma chamada por vez (abrir outra
  encerra a anterior), entra uma vez em cada uma (409 `already_member`), e
  quem foi tirado não volta por outro aparelho. A participação de um aluno só
  vale com a sessão dele: a chave sozinha dá 403 `session_required`. A
  resposta nunca mostra o aluno de ninguém, só os primeiros nomes.
- **A lista** pede o **passe de aluno** (`X-Student-Pass`): 36 bytes que um
  token compra em `POST /companion/pass` e que valem uma hora de leituras,
  para o app atualizar a lista sem gastar um token a cada 20 segundos. O passe
  leva um HMAC tirado da chave privada do emissor e não fica guardado; a
  troca de chave não derruba os passes da hora.
- **"De olho agora":** a lista diz em `watching` quantos alunos a olharam nos
  últimos 15 minutos, contando quem pergunta. Conta pelo SHA-256 do passe,
  guardado só por esses 15 minutos (coleção `companionwatchers`, índice TTL):
  o passe não se liga a ninguém, e o número serve para quem pensa em abrir
  uma mesa saber que há gente olhando.
- **Os prazos:** a chamada aparece na lista 1 hora antes do horário e sai 30
  minutos depois (a mesa) ou 10 minutos depois da saída (a volta); some de
  vez, do banco também (índice TTL), 30 minutos depois na mesa e 2 horas
  depois na volta, para dar tempo do "Cheguei em casa". Abre-se até 3 horas à
  frente.
- **As regras:** o ponto de encontro é um lugar do Mapa do app dentro do
  campus (`ru`, `lago`, `concha` na mesa; `concha`, `portao-1`, `portao-5` na
  volta), o destino é genérico (`metro`, `trem`, `onibus`), até 6 pessoas na
  mesa e 8 na volta, o nome é um primeiro nome só, e o recado tem até 80
  caracteres, sem telefone, @ ou link (422 `note_not_allowed`). A última vaga
  se ocupa na mesma operação que confere a vaga: duas pessoas não ficam com
  ela.
- **Recados prontos**, sem conversa livre: `on_my_way`, `at_spot`, `late` e,
  só na volta, `home_safe`. A chamada guarda os 60 mais recentes.
- **Denúncias:** uma por membro e, de fora, uma por aluno (com o token dos
  apps antigos, cada uma gasta um token). Assédio
  denunciado por quem foi junto tira a chamada do ar na hora; outro motivo,
  com duas pessoas de dentro (quem chamou não conta). A denúncia de fora não
  tira nada sozinha, porque uma pessoa só, com três tokens, derrubaria
  qualquer chamada: ela vai para a moderação, que tira a chamada do ar (ou a
  mantém, arquivando a denúncia) na área "Companhia agora" de `/aouerj/admin`. Cada denúncia guarda, por 30 dias, o que
  a chamada era (tipo, horário, ponto, destino, recado e os primeiros nomes) e
  de onde veio, sem as chaves.
- **Tirar alguém:** cada membro tem um apelido ao acaso (`ref`, 11
  caracteres) que só quem está na chamada vê. Quem chamou tira alguém por ele
  (`POST …/members/:ref/remove`); o id de quem saiu fica em `removed`, e a
  chave dele passa a receber 403 `removed_from_call`.
- **Os números do dia** (coleção `companionstats`, um documento por dia de
  São Paulo, meio ano): só contagens, sem id, nome, recado ou hora exata.
  Abertas por tipo, chamadas que chegaram a duas pessoas e que lotaram,
  entradas, saídas, encerradas, tirados, cada recado pronto, chamadas com um
  "Cheguei no ponto", denúncias por origem, fora do ar por denúncia ou pela
  moderação, aberturas recusadas pelo teto e, por hora, quem chegou à lista e
  quem a achou vazia. Uma falha ao gravá-los não atrapalha o pedido.
- **O teto:** 500 chamadas valendo ao mesmo tempo (503 `companion_full`).
- **Os limites:** o token já é o limite de quem pede o passe, abre e entra,
  então o IP tem só um teto folgado (`COMPANION_IP_LIMIT_PER_MINUTE`, 1200),
  porque o Wi-Fi da UERJ e o CGNAT das operadoras põem centenas de alunos num
  IP só. O que usa a chave de membro (recados, sair, tirar, denunciar de
  dentro) conta por chave (`COMPANION_MEMBER_LIMIT_PER_MINUTE`, 30).

| Rota                                                      | Com                  | O que faz                                                         |
| --------------------------------------------------------- | -------------------- | ----------------------------------------------------------------- |
| `POST /aouerj/v2/companion/pass`                          | token                | O passe de uma hora                                               |
| `GET /aouerj/v2/companion/calls`                          | passe                | As chamadas na lista, a mais próxima primeiro; 401 `invalid_pass` |
| `POST /aouerj/v2/companion/calls`                         | token                | Abre (201): a chamada e a chave de membro                         |
| `GET /aouerj/v2/companion/calls/:id`                      | chave                | A chamada por dentro: os primeiros nomes e os recados             |
| `POST /aouerj/v2/companion/calls/:id/members`             | token                | Entra (201); 409 `call_full` ou `call_closed`                     |
| `POST /aouerj/v2/companion/calls/:id/phrases`             | chave                | Manda um recado pronto; 409 `call_ended`                          |
| `POST /aouerj/v2/companion/calls/:id/leave`               | chave                | Sai; quem chamou encerra para todos                               |
| `POST /aouerj/v2/companion/calls/:id/members/:ref/remove` | chave de quem chamou | Tira alguém; 403 `not_the_host`, 409 `cannot_remove_host`         |
| `POST /aouerj/v2/companion/calls/:id/reports`             | chave ou token       | Denuncia, com o motivo                                            |

Sem a chamada (acabou, saiu do ar, nunca existiu): 404 `call_not_found`; uma
chave que não é dela: 403 `not_a_member`; uma chave tirada por quem chamou:
403 `removed_from_call`. Os tipos estão em `contract.ts`.

#### "Me avise se abrirem" no iPhone

Com a lista vazia, o aluno pede um aviso para a janela livre dele em vez de
abrir a própria mesa. No Android, uma tarefa do aparelho lê a lista a cada 15
minutos; o iPhone não roda nada sem a tela, então o servidor manda um push
pelo APNs.

- **O pedido:** um por aluno (o novo fica no lugar do antigo), com o tipo, até
  quando vigiar (`until`, de agora até 24 horas à frente: a janela livre do
  dia inteiro), as chamadas que o aluno já via (`seen`, até 50) e o token do
  APNs do aparelho. Fica na coleção `companioncallwatches` (o `_id` é o
  aluno) até `until`, quando o índice TTL o apaga.
- **O aviso:** sai quando aparece na lista uma chamada do tipo, com o horário
  até `until`, com vaga, fora de `seen` e sem o aluno dentro (a dele também
  não avisa); com várias, a de horário mais cedo. Um push só por pedido: quem
  manda apaga o pedido na mesma operação que o lê, então duas rodadas juntas
  (ou as duas cores na troca azul/verde) não mandam dois. Quem abre dispara a
  rodada na hora, sem esperar o envio; um agendador roda a cada minuto,
  porque a chamada aberta com antecedência só aparece na lista uma hora
  antes, e uma vaga pode abrir.
- **O push:** "Abriram uma mesa no seu intervalo" / "Mesa às HH:MM. Toque
  para ver e sentar junto." (ou "Abriram um grupo para voltar" / "Saída às
  HH:MM. Toque para ver e entrar no grupo."), com o horário de São Paulo,
  `thread-id` `companion`, `apns-collapse-id` `companion-watch` e
  `"target": "companion"` fora do `aps`. Vence (`apns-expiration`) quando a
  chamada sai da lista.
- **O APNs** (`adapters/outbound/push/apns.ts`): HTTP/2 com o token do
  provedor, um JWT ES256 assinado com a chave .p8 e refeito a cada 40 minutos;
  uma conexão só, reaberta quando cai. 410 e 400 `BadDeviceToken` (ou
  `DeviceTokenNotForTopic`) descartam o token com o pedido; outra recusa, a
  rede ou 10 segundos sem resposta devolvem o pedido para a próxima rodada (o
  push repetido fica no lugar do anterior, pelo `apns-collapse-id`). O log
  leva o status e o motivo da Apple, nunca o token do aparelho. O mesmo envio
  (`shared/push.ts`) serve ao Agora no campus, que também manda o push
  silencioso (`wake`, ver [Em segundo plano no
  iPhone](#em-segundo-plano-no-iphone)).
- **A configuração:** `APNS_KEY_ID` e `APNS_PRIVATE_KEY` (a chave .p8, em PEM;
  numa linha só, com `\n` no lugar das quebras), `APNS_TEAM_ID` (padrão
  `4L52AMB8J7`), `APNS_TOPIC` (padrão `com.aouerjmobile`) e
  `APNS_ENVIRONMENT` (`production`, a loja e o TestFlight; `sandbox`, os
  builds do Xcode). Sem o Key ID ou a chave, o push fica desligado: o `GET`
  diz `available: false`, e o pedido recebe 503 `push_unavailable`.

| Rota                                     | Com    | O que faz                                                               |
| ---------------------------------------- | ------ | ----------------------------------------------------------------------- |
| `GET /aouerj/v2/companion/watch`         | sessão | `available` e o pedido que vale (`watch`, ou `null`)                    |
| `POST /aouerj/v2/companion/watch`        | sessão | Pede o aviso: `{ watch }`; 400 `invalid_window`, 503 `push_unavailable` |
| `POST /aouerj/v2/companion/watch/cancel` | sessão | Cancela (204, com ou sem pedido)                                        |

Os pedidos contam no limite por aluno (`COMPANION_MEMBER_LIMIT_PER_MINUTE`).
O banimento apaga o pedido do aluno.

### Agora no campus

O módulo `modules/campus-now` reúne relatos temporários de alunos autenticados.
O servidor conhece a autoria para moderação, pontos e limites. Os colegas
veem as situações e as contagens, sem nome, matrícula ou localização pessoal.

- **Avisos rápidos.** No bandejão, as opções são sem fila, fila pequena,
  fila grande e fechado. Os elevadores do bloco C têm duas faixas de espera
  e a opção de elevadores parados. Há também falta de luz, Wi-Fi fora,
  banheiro sem água ou interditado e portão fechado. A combinação de
  `kind`, `status` e lugar é validada no servidor. A leitura de avisos
  históricos continua compatível com as situações retiradas.
- **Dois campi.** Os avisos valem no Maracanã e em São Gonçalo, e as listas
  não se misturam (`campus` no aviso; sem ele, é do Maracanã). Em São Gonçalo
  só há bandejão, luz, Wi-Fi e banheiros, e o lugar é um bloco (A, B ou C) ou
  o campus todo, porque não há a planta dos andares. Lá não valem os pedidos,
  os alertas, a medição da fila nem o "ainda está lá?" do iPhone. Os pontos,
  os limites e a moderação somam os dois campi. São Gonçalo tem caminho
  próprio (`/campus-now/sao-goncalo`): os apps antigos recusam a lista inteira
  ao ler um lugar que não conhecem, e um servidor antigo responde 404 em vez
  de guardar o aviso como do Maracanã. Para voltar o servidor a uma versão de
  antes disso, tire do ar no admin os avisos de São Gonçalo que valem: essa
  versão os poria na lista do Maracanã.
- **Confirmação.** O primeiro "Continua" de outro aluno confirma o relato
  e dá 5 pontos ao autor. A partir do nível 3 um relato pode sair confirmado,
  exceto ao mudar uma situação já confirmada. A última confirmação
  (`lastConfirmedAt`) e a publicação têm horários separados.
- **Validade.** Cada confirmação estende a validade, limitada a 12 horas
  desde a criação. No bandejão, sem fila vale 15 minutos, fila pequena ou
  grande vale 30 minutos e fechado vale 2 horas. As filas dos
  elevadores 45 ou 60 minutos e elevadores parados 3 horas. Luz, internet
  e falta de água valem 2 horas, banheiro interditado 3 e portão fechado 6.
  Três alunos diferentes podem encerrar com "Acabou". O autor pode
  encerrar com "Já resolveu".
- **Atualizações simultâneas.** Repetir o mesmo relato conta como confirmação
  (`merged`). No bandejão e nos elevadores, uma mudança mantém o último
  estado confirmado até um colega confirmar a nova situação (`replaced`).
  Problemas distintos no mesmo banheiro têm confirmação e encerramento
  independentes.
- **Pedidos e alertas.** Em `/watch`, `source: "ru"` pede uma atualização
  quando não há confirmação nos últimos 10 minutos. O pedido vale 15 minutos.
  Um id de aviso acompanha a diminuição da fila ou a volta da luz, do portão
  ou dos elevadores por 30 minutos. `enabled: false` cancela. Um novo toque
  no mesmo pedido ativo preserva seu prazo. O servidor resolve cada alerta
  uma vez após confirmação independente. Expiração e retirada pelo autor
  não avisam que a situação melhorou.
- **Tempo de espera.** Em `/wait`, `command` aceita `start`, `cancel`,
  `finish` ou `withdraw`. O relógio do servidor valida intervalos de 1 a 90
  minutos. Uma chave por aluno, dia e turno limita as medições. A faixa
  atual usa os quartis das esperas concluídas nos últimos 30 minutos. O
  histórico agrupa as quatro semanas anteriores por dia da semana e
  início da espera em intervalos de 15 minutos. Cada faixa ou mediana
  exige três medições. A resposta individual inclui só os tempos do
  próprio aluno e os agregados.
- **O uso por dia** (coleção `campusstats`, um documento por dia de São Paulo,
  183 dias): só contagens, sem aluno, aviso ou hora. `asked_*` soma cada
  pedido (`request`) e cada alerta criado por motivo (`queue`, `elevators`,
  `power`, `gate`); `answered_*`, os que tiveram resposta a tempo;
  `timer_started` e `timer_finished`, as medições. Repetir um pedido que ainda
  vale não conta de novo, e quem cancela continua em `asked_*`. Uma falha ao
  gravar não atrapalha o aluno. A Companhia grava as dela do mesmo jeito
  (`shared/dailyStats.ts`). Veja
  [como avaliar](../docs/no-campus.md#como-avaliar-o-uso).
- **Uma vez por aluno.** Cada aluno responde um aviso uma vez (de "Continua"
  ainda pode ir a "Acabou"; o resto é 409 `already_answered`), agradece uma
  vez e denuncia uma vez; o próprio aviso não se confirma, agradece nem
  denuncia (403 `own_notice`). Uma linha por aviso e aluno (`campusanswers`,
  `_id` `<aviso>:<aluno>`), com a condição no filtro da gravação, faz dois
  pedidos juntos contarem uma vez só.
- **"Não é verdade":** três denúncias de alunos diferentes tiram o aviso do
  ar, e quem avisou perde 15 pontos. A moderação vê os denunciados na área
  "Agora no campus" de `/aouerj/admin`, com quem avisou (nome e matrícula), e
  decide: tirar do ar (os 15 pontos saem, uma vez só) ou "Manter no ar" /
  "Voltar ao ar" (os pontos voltam, e as denúncias não o tiram mais sozinhas).
  O banimento tira do ar, na hora, os avisos do aluno que ainda valem, sem
  mexer nos pontos.
- **Os pontos** ficam por aluno (`campuspeople`), sem placar entre alunos:
  avisar, 10; responder ("Continua" ou "Acabou", a primeira vez em cada
  aviso), 3; o próprio aviso confirmado, 5; cada "Valeu" recebido, 1; aviso
  tirado do ar, −15 (nunca abaixo de zero). Por dia (de São Paulo), só os 5
  primeiros avisos e as 10 primeiras respostas dão pontos. Os níveis: 1 desde
  o começo, 2 com 100, 3 com 300, 4 com 800, 5 com 2000.
- **Os limites:** 10 avisos novos por aluno por dia (429
  `notice_limit_reached`); 300 avisos valendo no campus inteiro (503
  `campus_full`); as gravações por aluno por minuto, na mesma conta da
  Companhia (`COMPANION_MEMBER_LIMIT_PER_MINUTE`, 30, num contador próprio);
  as leituras, só o teto por IP da v2.
- **Para muitos alunos:** a lista que vale para todos fica guardada 5
  segundos no processo (e é refeita a cada gravação dele); o que cada um
  respondeu vem numa consulta só, pelos `_id`. "Quantos ajudaram hoje"
  (`helpersToday`: quem avisou, respondeu ou agradeceu no dia, contado pelas
  linhas de `campusdays`) fica guardado um minuto, e o resumo do campus, dez.
- **Vistos:** o app manda os ids que apareceram na tela (`POST /seen`, até
  50); cada aluno conta uma vez em cada aviso, e o próprio não conta. Só
  quem avisou vê `views` e `thanks`.
- **O resumo do campus** (`/community`): a semana, de segunda até agora
  (avisos, respostas, vistos e a média até acabar), e o mês de agora ou o
  anterior (`?month=AAAA-MM`), só com avisos confirmados que não saíram do
  ar, juntados por tipo, situação e área (o bloco ou o portão): em quantos
  dias houve, quantos avisos, a média até acabar e as duas horas com mais
  avisos. `weekdays` são os dias de segunda a sexta do mês até hoje.

| Rota                                                | O que faz                                                                |
| --------------------------------------------------- | ------------------------------------------------------------------------ |
| `GET /aouerj/v2/campus-now`                         | Os avisos que valem, o que o aluno respondeu, `helpersToday` e os pontos |
| `GET /aouerj/v2/campus-now?live=1`                  | Lista atual com "Sem fila", pedidos agrupados e alertas do aluno         |
| `POST /aouerj/v2/campus-now/watch`                  | Ativa ou cancela um pedido ou alerta                                     |
| `GET /aouerj/v2/campus-now/wait`                    | Tempo próprio, estimativa e histórico da espera                          |
| `POST /aouerj/v2/campus-now/wait`                   | Inicia, cancela, conclui ou retira uma medição                           |
| `POST /aouerj/v2/campus-now/notices`                | Avisa (201): o aviso, `merged`, `replaced` e os pontos                   |
| `POST /aouerj/v2/campus-now/notices/:id/answer`     | "Continua" (`confirm`) ou "Acabou" (`end`)                               |
| `POST /aouerj/v2/campus-now/notices/:id/thanks`     | "Valeu"                                                                  |
| `POST /aouerj/v2/campus-now/notices/:id/flag`       | "Não é verdade"                                                          |
| `POST /aouerj/v2/campus-now/seen`                   | Os avisos que apareceram na tela                                         |
| `GET /aouerj/v2/campus-now/you`                     | Os pontos, as contagens, a semana e os avisos de hoje do aluno           |
| `GET /aouerj/v2/campus-now/community?month=AAAA-MM` | O campus somado: a semana e o mês                                        |
| `GET /aouerj/v2/campus-now/sao-goncalo`             | A lista de São Gonçalo, sem pedidos nem alertas                          |
| `POST /aouerj/v2/campus-now/sao-goncalo/notices`    | Avisa em São Gonçalo                                                     |
| `GET /aouerj/v2/campus-now/sao-goncalo/you`         | O mesmo de `/you`, com os avisos de hoje de lá                           |
| `GET /aouerj/v2/campus-now/sao-goncalo/community`   | O mesmo de `/community`, com os avisos de lá                             |
| `GET /aouerj/v2/campus-now/push`                    | `available` (o servidor manda push) e `registered` (o iPhone do aluno)   |
| `POST /aouerj/v2/campus-now/push`                   | Registra o iPhone (`platform`, `token`), 204                             |
| `POST /aouerj/v2/campus-now/push/cancel`            | Tira o iPhone, 204                                                       |

Sem a sessão, 401; sem o aviso (acabou, saiu do ar, nunca existiu), 404
`notice_not_found`. Os tipos estão em `contract.ts`.

#### Em segundo plano no iPhone

No Android, uma tarefa do aparelho lê a lista a cada 15 minutos perto das
aulas e avisa no celular. O iPhone não roda nada sem a tela nessa frequência,
então o servidor entra em dois papéis (`modules/campus-now/push.ts`):

- **O registro:** o app manda o token do APNs do aparelho (`POST /push`,
  em hex, guardado em minúsculas) quando o aluno liga os avisos do Agora no
  campus, e de novo a cada abertura. Fica em `campuspushdevices` (o `_id` é
  o aluno) por 30 dias desde o último registro, quando o índice TTL apaga. Um
  por aluno e um dono por token: o mesmo aparelho com outra conta tira a
  anterior. O cancelamento (`/push/cancel`), o banimento e a Apple dizendo
  que o token morreu (410, `BadDeviceToken`, `DeviceTokenNotForTopic`) apagam.
- **O que quem avisou recebe, com alerta**, nas palavras do app
  (`campusNowText.ts`): "Seu aviso foi confirmado" na primeira confirmação de
  outro aluno; "N colegas agradeceram seu aviso" quando o aviso acaba (pelas
  respostas, por quem avisou, por outra situação no mesmo lugar ou por
  vencer) com algum "Valeu", uma vez por aviso (`thanksToldAt`); e "Nível N"
  quando os pontos sobem o nível (os devolvidos pela moderação, não). O
  vencimento a rodada a cada minuto pega (os que acabaram há até uma hora);
  o resto sai na hora, sem segurar o pedido de quem confirmou ou agradeceu.
  `thread-id` `campus`, `"target": "campus"` fora do `aps` e
  `apns-collapse-id` `campus-confirmed-<id>`, `campus-thanks-<id>` ou
  `campus-level`. O aviso removido pela moderação não avisa.
- **O "ainda está lá?":** depende do caminho do aluno (as salas da grade),
  que fica só no celular. Enquanto houver um aviso que vale e está
  confirmado, o servidor acorda os iPhones registrados com um push silencioso
  (`{"aps":{"content-available":1},"campus":"wake"}`, `apns-push-type`
  `background`, prioridade 5, vence em 15 minutos), no máximo um a cada meia
  hora por aparelho (`wokenAt`, marcado numa gravação só: as duas cores do
  azul/verde não acordam duas vezes). A rodada a cada minuto faz isso, e a
  primeira confirmação (ou o aviso de quem é de confiança) dispara na hora. O
  celular confere a grade e só pergunta se o aviso é do caminho; o iOS decide
  quando acorda, então é o melhor possível, não garantido.
- **Das 22h às 7h** (São Paulo), nada sai, nem fica para depois.
- Sem a chave do APNs (`APNS_KEY_ID` e `APNS_PRIVATE_KEY`, a mesma do "Me
  avise se abrirem"), o `GET` diz `available: false`, e o registro recebe 503
  `push_unavailable`. O registro e o cancelamento contam no limite por aluno
  (`COMPANION_MEMBER_LIMIT_PER_MINUTE`); a leitura, não.

### Aviso de vaga

O módulo `modules/seat-alerts` avisa o aluno quando abre vaga na turma
lotada que ele espera. O servidor não entra no Aluno Online nem tem a senha
de ninguém: os celulares leem a página da disciplina, cada um com a própria
conta, e mandam só os números.

- **O pedido** (`seatalerts`, `_id` `<aluno>:<disciplina>:<turma>`): a
  disciplina, o nome dela para o texto do aviso, a turma e, no iPhone, o
  token do APNs. Vale 14 dias (índice TTL), e pedir de novo renova. São até
  10 por aluno (409 `seat_alert_limit`), e cada token tem um dono só.
- **A leitura** (`seatreadings`, o código da disciplina no `_id`): as vagas
  e as ocupadas de cada turma, a hora e desde quando há vaga (`openedAt`),
  sem dizer quem leu. Só fica guardada a disciplina que alguém espera, até
  15 dias depois da última leitura. `seen: true` diz que a disciplina estava
  na tela: o aluno já viu a vaga, e o aviso dele não sai. O servidor não tem
  como conferir os números que chegam de um aluno identificado: por isso o
  aviso pede para conferir, e o toque lê a página de novo.
- **A vez de ler** (`/turn`): em segundo plano, o celular de quem espera
  pergunta o que há de novo e recebe em `read` até 3 disciplinas dele que
  ninguém leu nos últimos 10 minutos. A vez é de um celular só e dura 3
  minutos. Assim, mais gente esperando não pesa mais no portal. Com o portal
  fora do ar no teste do servidor, `read` vem vazio.
- **Quem avisa:** no Android, o próprio celular, com a resposta do `/turn`.
  No iPhone, uma rodada a cada minuto manda "Abriu vaga em Cálculo III" /
  "Turma 2 · 39 de 40 ocupadas. Toque para conferir." (o `seatMessage` do
  app), com `thread-id` `seats`, `"target": "subject:<código>"` fora do
  `aps`, `apns-collapse-id` `seat-<disciplina>-<turma>` e vencimento em 1
  hora.
- **Uma vez por vaga:** o aviso sai quando a vaga abriu depois do último
  aviso (`toldAt`, marcado numa gravação só: as duas cores do azul/verde não
  avisam duas vezes), com pelo menos 10 minutos entre dois da mesma turma. A
  leitura de mais de 1 hora não avisa. O envio que falha volta na rodada
  seguinte.
- **Acordar para ler:** quando ninguém lê uma disciplina há 30 minutos, a
  rodada manda a um iPhone de quem espera o push silencioso do cutucão
  (`"portal": "wake"`, vence em 15 minutos), e a outro se em 5 minutos a
  leitura não vier. Cada iPhone acorda no máximo a cada 30 minutos.
- **Das 22h às 7h** (São Paulo), nada sai. A saída da conta e o banimento
  apagam os pedidos do aluno.

| Rota                                   | O que faz                                                                        |
| -------------------------------------- | -------------------------------------------------------------------------------- |
| `GET /aouerj/v2/seat-alerts`           | Os avisos do aluno, com a última leitura, e as disciplinas esperadas (`watched`) |
| `POST /aouerj/v2/seat-alerts`          | Liga ou renova o aviso de uma turma                                              |
| `POST /aouerj/v2/seat-alerts/cancel`   | Desliga o de uma turma                                                           |
| `POST /aouerj/v2/seat-alerts/leave`    | Desliga todos (a saída da conta), 204                                            |
| `POST /aouerj/v2/seat-alerts/device`   | Troca o token do iPhone nos avisos do aluno, 204                                 |
| `POST /aouerj/v2/seat-alerts/readings` | As vagas de uma disciplina, lidas agora num celular                              |
| `POST /aouerj/v2/seat-alerts/turn`     | A rodada sem tela: os avisos e, com `read: true`, as disciplinas da vez          |

Sem a sessão, 401. Os `POST` contam no limite por aluno
(`COMPANION_MEMBER_LIMIT_PER_MINUTE`, num contador próprio); a leitura da
lista, não. Sem a chave do APNs, o pedido de um iPhone recebe 503
`push_unavailable`, e o Android segue igual.

### Salas da turma

O módulo `modules/rooms` guarda a sala que o aluno anota para a turma quando o
Aluno Online não a informa. Os colegas veem a sala e quantos disseram o mesmo,
nunca quem: isso é só da moderação.

- **A resposta** (`roomanswers`, `_id`
  `<período>:<disciplina>:<turma>:<dia>:<início>:<aluno>`): uma por aluno e
  aula da semana. Escrever, confirmar e corrigir são a mesma coisa, e a nova
  troca a anterior. Sem trechos (`segments: []`), a resposta é retirada.
- **Os trechos:** cada um diz a partir de que hora a aula fica em quais salas.
  Uma sala só; duas trocando às 16:10 (dois trechos); ou duas que variam (um
  trecho com as duas). São até 3 salas por aula.
- **O texto da sala:** até 40 caracteres, com pelo menos um número, só com
  letras, números e pontuação simples, e sem contato nem link. O que não passa
  recebe 400, e o app o guarda só no celular.
- **Salas iguais** são as que mudam só na caixa, no acento, na pontuação, no
  "Sala" ou no zero à esquerda: "Sala 5098-f" e "5098 F". O jeito de escrever é
  o de quem anotou primeiro. A regra (`segmentsKey`) é a mesma no app, em
  `src/modules/rooms/domain/rooms.ts`: mude as duas juntas.
- **A leitura** traz a lista do período inteiro, igual para todos, e o app acha
  nela as aulas do aluno. Assim o pedido não diz quais são. De cada aula vão as
  3 respostas mais dadas e a do próprio aluno. A lista fica 30 segundos na
  memória, e uma gravação a esquece. Um período que não é o de agora (o ano
  atual, o anterior ou o seguinte) vem vazio.
- **Até quando:** o app manda o último dia de aula (`until`), e o índice TTL
  apaga a resposta no fim dele, no horário de Brasília. Vale de 1 a 215 dias, e
  180 quando o app não sabe a data.
- **Limites:** 60 aulas por aluno no período (409 `room_limit`) e 60 por pedido.
  O banimento apaga as respostas do aluno.

| Rota                               | O que faz                                                           |
| ---------------------------------- | ------------------------------------------------------------------- |
| `GET /aouerj/v2/rooms?term=2026.2` | As aulas com sala anotada no período, com as respostas de cada uma  |
| `POST /aouerj/v2/rooms`            | Grava ou retira as respostas do aluno, várias aulas de uma vez, 204 |

Sem a sessão, 401. O `POST` conta no limite por aluno
(`COMPANION_MEMBER_LIMIT_PER_MINUTE`); a leitura, não. Para desligar a parte da
turma nos apps, inclua `class-rooms` em `disabledFeatures` do
[aviso remoto](../docs/aviso-remoto.md#disabledfeatures).

### Sugestões do app (v2)

O "Sugerir uma ideia" do app (`modules/ideas`). O aluno identificado manda a
ideia, a moderação olha na administração e a publica como issue no GitHub
(público), e o estado do issue volta para "Minhas sugestões". As sugestões
dos apps 1.x (`POST /aouerj/suggestions`, com nome e e-mail) continuam como
estavam.

| Rota                            | O que faz                                                                   |
| ------------------------------- | --------------------------------------------------------------------------- |
| `GET /aouerj/v2/ideas`          | As do aluno e os pedidos que ele somou, e quantas ainda pode mandar hoje    |
| `POST /aouerj/v2/ideas/similar` | Até 3 issues de sugestão abertos parecidos com o texto (`{ text }`)         |
| `POST /aouerj/v2/ideas`         | Guarda para a moderação (201); nada vai para o GitHub ainda                 |
| `POST /aouerj/v2/ideas/votes`   | Soma o pedido do aluno a um issue de sugestão aberto (`{ issue }`), uma vez |

- **Quem manda:** só com a sessão de aluno; banido recebe o 403 de sempre.
  Três por dia por aluno (o dia de São Paulo): a quarta é 429 `idea_limit`.
  As gravações e as buscas contam no limite por aluno, por minuto, das
  outras rotas com sessão.
- **O que é recusado:** título de 4 a 80 letras, problema de 10 a 1000, a
  ideia (opcional) até 1000, e a área, a resposta do "O Aluno Online já faz
  isso?" e a plataforma de listas fechadas (400 `invalid_request`).
  Telefone, e-mail, @, link ou nome de app de conversa em qualquer campo é
  422 `idea_contact`, com o campo na mensagem: é o mesmo filtro do recado da
  Companhia agora (`shared/contact.ts`), porque a sugestão fica pública.
- **O issue:** `[Sugestão] <título>`, nas mesmas seções do formulário de
  sugestão do repositório, com a versão do app e a plataforma, sem nome,
  matrícula, e-mail nem aparelho. O tipo é `Feature` e as etiquetas são
  `sugestão do app` e `área: <onde no app>`. Sai pela conta do GitHub App "AO UERJ
  Sugestões" (instalado só neste repositório, com Issues para ler e escrever
  e nada mais): o servidor assina um JWT com a chave do app e troca pelo token
  da instalação, que guarda até cinco minutos antes de vencer. Sem biblioteca
  do GitHub, só `fetch`.
- **Os pedidos repetidos:** antes de enviar, o app mostra as parecidas
  (palavras em comum com o título dos issues abertos do tipo `Feature`, sem
  acento e sem plural; a lista vem do GitHub com dez minutos de cache). "Somar
  meu pedido" grava um voto por aluno e issue, e o app guarda as parecidas que
  o aluno viu e dispensou (`seenSimilar`), que a moderação vê. O servidor
  mantém um comentário só, escrito pelo próprio app, com "N alunos pediram
  isto pelo app" (num issue que veio do app, a partir do segundo pedido); um
  comentário com a mesma marca escrito por outra pessoa não é editado.
- **O estado:** `received` (esperando a moderação), `not_published` (ela
  arquivou), e, no GitHub, `open`, `planned` (etiqueta `status: planejada`),
  `in_progress` (`status: em andamento`), `done` (fechado como concluído) e `closed`
  (fechado de outro jeito). As etiquetas de estado quem põe é você, no GitHub.
  Uma rodada a cada 30 minutos (`IDEA_SYNC_INTERVAL_MS`) lê os issues que as
  sugestões e os votos apontam e guarda o último estado (`trackedissues`).
  `requests` soma os alunos pelo app e os 👍 do issue.
- **Sem o GitHub App** (`GITHUB_APP_ID` e `GITHUB_APP_PRIVATE_KEY`; a chave
  em PEM, numa linha só, com `\n`): as sugestões chegam e a moderação vê,
  mas nada é publicado, as parecidas vêm vazias e o voto é 503
  `suggestions_unavailable`. Com o GitHub fora do ar, a busca e o voto são
  503 `github_unavailable`. `GITHUB_APP_INSTALLATION_ID` é opcional (sem ele,
  o servidor pergunta ao GitHub) e `GITHUB_REPOSITORY` tem como padrão
  `pitroldev/ao-uerj-mobile-ts`.
- **No banco:** `ideas` (o aluno, a ideia e a decisão; não vence, porque o
  aluno vê as dele), `ideavotes` (`<issue>:<aluno>`) e `trackedissues`.

### Atualizações pelo ar (OTA)

O app (`expo-updates`, com code signing) pergunta ao abrir se há JavaScript
novo para a build dele, e o CI (`.github/workflows/ota.yml`, com
`scripts/ota/publish.cjs`) publica. O servidor segue o
[protocolo 1 do expo-updates](https://docs.expo.dev/technical-specs/expo-updates-1/),
conferido também no código do cliente (`expo-updates` 58) e no
[servidor de exemplo da Expo](https://github.com/expo/custom-expo-updates-server).
Um canal só, sem o EAS (o módulo `modules/ota`).

| Rota                           | Quem | O que faz                                                |
| ------------------------------ | ---- | -------------------------------------------------------- |
| `GET /aouerj/ota/manifest`     | app  | A resposta do protocolo 1 para a plataforma e o runtime  |
| `GET /aouerj/ota/assets/:hash` | app  | O arquivo pelo SHA-256 (base64url, sem `=`); `HEAD` vale |
| `PUT /aouerj/ota/assets/:hash` | CI   | Envia um arquivo (201; 200 se ele já estava lá)          |
| `POST /aouerj/ota/updates`     | CI   | Publica um manifesto (201; 200 se ele já estava lá)      |
| `POST /aouerj/ota/directives`  | CI   | Publica a volta ao JS da build da loja                   |

**O pedido do app:** `expo-protocol-version: 1`, `expo-platform` (`android` ou
`ios`), `expo-runtime-version`, `accept` com `multipart/mixed`,
`expo-expect-signature` e, quando há, `expo-current-update-id` e
`expo-embedded-update-id`. Outro protocolo, ou um `accept` sem
`multipart/mixed`, é 406; outra plataforma ou o runtime faltando, 400
`invalid_request`.

**A resposta** leva sempre `expo-protocol-version: 1`, `expo-sfv-version: 0` e
`cache-control: private, max-age=0`, até nos erros. Vale a última publicação
da plataforma e do runtime, pela hora da publicação:

- **um manifesto:** 200, `multipart/mixed; boundary=…`, com a parte
  `manifest` (`content-type: application/json` e
  `expo-signature: sig="<base64>", keyid="main"`; o corpo é o texto que o CI
  assinou, byte a byte) e a parte `extensions` (`{"assetRequestHeaders":{}}`).
  Quem já roda esse update (o `expo-current-update-id`, em qualquer caixa)
  recebe "nada novo";
- **a volta ao JS da loja** (`rollBackToEmbedded`): a parte `directive`,
  assinada, para todo aparelho, mesmo o que já roda o JS da loja. O servidor
  de exemplo responde "nada novo" a esse, mas um update baixado e ainda não
  aberto ganharia do JS da loja na próxima abertura; o app ignora a mesma
  volta repetida (o `commitTime` dela não é mais novo que o do que ele roda);
- **nada novo** (nada publicado, ou o app já na mais recente): a parte
  `directive` com `{"type":"noUpdateAvailable"}`, assinada. Sem a assinatura
  pronta (abaixo), um 204 sem corpo, que o protocolo 1 aceita como "nada a
  fazer" e o `expo-updates` trata igual (`noUpdateAvailableOnServer`), sem
  nada a assinar;
- **sem o banco:** 503 `database_unavailable`. O app trata como uma consulta
  que falhou e segue com o JS que tem; um "nada novo" daria o mesmo no
  aparelho, mas diria que está tudo em dia sem saber, e precisaria da
  assinatura.

As partes vão com CRLF e os cabeçalhos em minúsculas: o cliente do iPhone
procura o `expo-signature` sem ignorar a caixa. A última publicação de cada
runtime fica 10 segundos no processo (todo app pergunta ao abrir), e publicar
a esquece na hora. As perguntas têm um teto por IP
(`OTA_MANIFEST_LIMIT_PER_MINUTE`, 1200), folgado pelo Wi-Fi da UERJ.

**Os arquivos** vão com o `content-type` do envio (sem charset a mais),
`cache-control: public, max-age=31536000, immutable`, `etag` e
`content-security-policy: default-src 'none'; sandbox` (um arquivo é dado, não
página). O envio guarda também as versões em Brotli e gzip, quando economizam
10%, servidas pelo `accept-encoding` (o Android manda `zstd, br, gzip`; sem o
cabeçalho, o original). O app confere o SHA-256 do que baixou. Sem limite por
IP e sem o banco: uma atualização baixa vários de uma vez.

#### Publicar (o CI)

A credencial é a própria assinatura do code signing (RSA PKCS #1 v1.5 com
SHA-256, `rsa-v1_5-sha256`), da chave que só o CI tem (o secret
`OTA_SIGNING_KEY`), conferida com o certificado que o app embute. Não há
token nem variável nova no servidor.

1. **Os arquivos:** `PUT /aouerj/ota/assets/<hash>` com o arquivo cru, o
   `content-type` dele e `expo-ota-signature: <base64>`, a assinatura do hash
   em ASCII. O servidor confere a assinatura e o tipo antes de ler o corpo, e
   depois o SHA-256 e o tamanho (`OTA_ASSET_LIMIT_MB`, 32; 413 acima). O mesmo
   arquivo de novo é 200 `exists` e não muda nada (fica o tipo do primeiro
   envio).
2. **O manifesto:** `POST /aouerj/ota/updates` com
   `{ platform, runtimeVersion, manifest, signature }`, o manifesto em texto (o
   que vai ao app) e a assinatura dele. O servidor confere a assinatura e o
   que o app precisa: `id` UUID, `createdAt` com os milissegundos
   (`2026-11-06T12:00:00.000Z`: sem eles, o Android usa a hora do aparelho e a
   ordem se perde), o `runtimeVersion` do pedido, a `fileExtension` de cada
   arquivo (o Android pula o que vem sem), a `key` sem barra, a URL de cada um
   em `<origem>/aouerj/ota/assets/<hash>` do próprio arquivo (na produção, a
   origem é `PUBLIC_URL` ou `https://pitrol.dev`; fora dela, qualquer uma, para
   o QA com um servidor local) e todos os arquivos já enviados.
3. **A volta:** `POST /aouerj/ota/directives` com
   `{ platform, runtimeVersion, directive, signature }`, só
   `{"type":"rollBackToEmbedded","parameters":{"commitTime":"…"}}`. A volta
   vale até um update com `createdAt` depois do `commitTime`.

Um texto assinado é público (o app o recebe), então a assinatura sozinha não
basta contra quem o repete:

- a mesma publicação de novo é 200 `already_published` e não muda nada, nem
  volta a ser a mais recente;
- nada com a data (`createdAt` ou `commitTime`) igual ou anterior à da
  última publicação do runtime entra (409 `not_newer`): o app também a
  ignoraria;
- o bundle de uma plataforma não vira o da outra (422 `platform_mismatch`): o
  manifesto não diz a plataforma, mas o arquivo de entrada de um do Android
  nunca é o de um do iPhone;
- uma data mais de uma hora à frente é recusada: travaria as publicações
  seguintes.

As recusas: 400 `invalid_request` (o corpo ou o cabeçalho); 403
`invalid_signature`; 422 `hash_mismatch`, `invalid_manifest`,
`invalid_directive`, `runtime_mismatch`, `unknown_asset` e
`platform_mismatch`; 409 `not_newer` e `update_conflict` (o mesmo `id` com
outro manifesto); 413; 429 `rate_limited` (`OTA_PUBLISH_LIMIT_PER_MINUTE`,
600 por IP, os envios e as publicações juntos); 503 `database_unavailable`
(as publicações; os envios não usam o banco) e `ota_publishing_unavailable`,
sem o certificado.

**O certificado:** a cópia canônica é `config/ota/certificate.pem`. A
implantação só leva `server/` e `deploy/`, então ele também está em
`src/adapters/outbound/ota/certificate.ts`, com a impressão SHA-256
conferida na partida, e o `ota.test.ts` falha se os dois diferirem. Trocar a
chave é trocar os dois e publicar uma build na loja: os apps instalados só
aceitam a chave antiga.

**A assinatura do "nada novo":** o servidor não tem a chave privada, então a
diretiva `{"type":"noUpdateAvailable"}` é assinada uma vez por quem a tem (a
RSA PKCS #1 v1.5 dá sempre a mesma assinatura para o mesmo texto) e colada em
`OTA_NO_UPDATE_AVAILABLE_SIGNATURE`, no mesmo arquivo. A partida a confere
com o certificado; enquanto ela não estiver lá, "nada novo" é o 204.

```sh
printf '%s' '{"type":"noUpdateAvailable"}' |
  openssl dgst -sha256 -sign private-key.pem | openssl base64 -A
```

**O que fica guardado:** no MongoDB (`otaentries`), cada publicação: a
plataforma, o runtime, o tipo (`manifest` ou `directive`), o texto exato, a
assinatura, o SHA-256 do texto, o `id` do update, a data dele, os hashes dos
arquivos e a hora da publicação, sem prazo (são poucas). Os arquivos ficam em
disco, em `OTA_DIR`: por padrão, a pasta `ota` ao lado de `REPORTS_DIR` (na
VM, `~/ao-uerj-server/shared/ota`, que fica de uma implantação para a outra,
como o `shared/AOreports`; na sua máquina, `server/ota`, fora do Git). Cada
um pelo SHA-256 em hex, com as versões comprimidas e um `.json` com o tipo e
os tamanhos, gravado por último (com fsync e renomeação: ninguém lê um
arquivo pela metade).

**A limpeza:** o protocolo pede que um arquivo nunca saia da URL, mas o app
só baixa os arquivos do manifesto que acabou de receber, sempre um dos
últimos. Depois de cada publicação, saem os arquivos que não estão nos 3
manifestos mais recentes de nenhuma plataforma e runtime (um runtime antigo,
de quem não atualizou o app na loja, guarda os seus; uma volta não conta) e
que não foram enviados, reenviados nem citados num manifesto nos últimos 7
dias (o CI manda os arquivos antes do manifesto e reenvia os que já estão
lá). Uma falha na limpeza vai para o log e não desfaz a publicação.

- **Testes:** `ota.test.ts`, com uma chave descartável gerada a cada execução
  e um certificado autoassinado montado em DER no próprio teste (nenhuma chave
  privada no Git): a escolha da publicação, o "nada novo" (assinado e o 204),
  a volta, o formato do multipart e do `expo-signature`, os arquivos (hash,
  tipo, Brotli e gzip, 304), cada recusa, o reenvio, os limites, o log e a
  limpeza; também que o certificado embutido é o de `config/ota`.
  `ota.mongo.test.ts`, as publicações num mongod.

### Consultar o que está no ar

```sh
curl -s https://pitrol.dev/aouerj/status
```

Responde o commit e a cor (azul ou verde) implantados, quando o processo
subiu, o banco, a situação do portal e a fila do gerador, sem dado de aluno e
sem cache. A versão do Node fica de fora: só serviria para mirar uma falha
conhecida. O status HTTP é 200, ou 503 enquanto o banco
não está conectado: serve para um monitor de disponibilidade. A implantação
usa a mesma rota para conferir que a versão que responde é o commit que
acabou de subir (`smoke.mjs --expect-commit`).

## Gerador de grades

O pedido e a resposta são os do `class-schedule-generator` que a produção
roda: o commit 7ea21b8 mais três correções que só existem na VM (o mínimo do
aluno no lugar de 3, os horários ocupados repassados à busca e o choque
permitido valendo nas duas ordens). As regras:

- sai a turma de disciplina desconhecida e a que bate com um horário ocupado
  (nem o choque permitido passa por cima dele);
- uma turma por disciplina, sem choque, a não ser que uma das duas disciplinas
  permita;
- duas grades com as mesmas disciplinas nos mesmos horários são uma só: fica
  a turma que veio antes no pedido;
- com `lunch_break`, uma grade só vale se, em cada dia com aula, sobra um
  trecho contínuo de pelo menos `minimum_minutes` dentro de
  `[start_time_in_minutes, end_time_in_minutes)` sem aula (a turma que sozinha
  já cobre a janela nem entra); ausente ou `null`, sem restrição;
- mais disciplinas primeiro, depois as prioridades do aluno na ordem dada; no
  empate, a encontrada antes.

O servidor antigo guardava todas as combinações e só depois ordenava: com 12
disciplinas de duas turmas sem choque, eram 531 441 combinações na memória.
Esta busca guarda só as cinco melhores e corta o ramo que não alcança o número
de disciplinas da quinta; no mesmo caso, visita menos de 20 mil. Um teste
compara as respostas com um porte linha a linha do gerador antigo
(`test/legacyGenerator.ts`) em 400 pedidos sorteados.

Cada busca roda numa thread (`worker_threads`), para a CPU ocupada não travar
o mural: `GENERATOR_CONCURRENCY` ao mesmo tempo, `GENERATOR_QUEUE_LIMIT` na
fila, 128 MB de heap por thread. A thread fica aquecida de uma busca para a
outra (`workerPool.ts`): abrir uma e carregar o TypeScript custava uns 0,5 s
na VM a cada geração. Depois de `GENERATOR_BUDGET_MS`, a busca devolve o
melhor que achou com `exhaustive: false` (o servidor antigo seguia até o app
desistir, aos 60 s). Se o app cancela, a thread da busca é encerrada e a
próxima abre outra.

O que mudou de propósito:

- **Tempo livre:** o cálculo antigo media de um fim de aula ao próximo começo
  na ordem dos fins e, com choque permitido, contava como livre um horário
  coberto por outra aula. Agora as aulas que se sobrepõem são juntadas antes.
  Sem sobreposição, o número é o mesmo.
- **Mínimo zero** vale como 1: o antigo devolvia a grade vazia.
- **O que nenhum app manda** saiu: `avoid_groups`, `blacklisted_teachers` e o
  `selected_by_user` da disciplina (este, quebrado: exigia todas as turmas da
  disciplina na mesma grade).
- **`CRITICAL_FIRST`** soma o `criticality` das disciplinas da grade. Os apps
  até a 2.10 não o mandavam (a ordem não mudava, como na produção antiga).
  Desde então, o app manda quantas obrigatórias que faltam cada disciplina
  trava, direta ou indiretamente, pelos pré-requisitos lidos no Plano até a
  formatura. Sem eles, o campo não vai, e o servidor conta zero.

## Segurança e privacidade

- O log é JSON, uma linha por requisição: id (`X-Request-Id`), método, caminho
  sem query, status e duração. Não guarda IP, User-Agent nem corpo.
- O limite é por IP, por minuto: 120 gravações (`RATE_LIMIT_PER_MINUTE`) e
  120 gerações (`GENERATOR_RATE_LIMIT_PER_MINUTE`), folgado porque os alunos
  de um campus saem pelo mesmo IP. Ele só vê o IP do aluno se o nginx mandar
  o `X-Forwarded-For` (o `snippets/ao-uerj-proxy.conf` do cutover manda) e
  com `TRUST_PROXY=1`; sem isso, todo mundo seria o `127.0.0.1` do nginx e
  dividiria um limite só.
- O processo ouve só em `127.0.0.1` (`HOST`): ninguém chega nele sem passar
  pelo nginx, nem forja o `X-Forwarded-For`.
- `helmet` põe os cabeçalhos de segurança, menos o HSTS: ele valeria para o
  `pitrol.dev` inteiro e os subdomínios, e quem decide isso é o nginx. O CORS
  fica aberto: os apps são nativos.
- **Limites dos campos:** o servidor antigo não conferia nada (só o corpo, de
  100 KB) e os apps 1.x não cortam o texto. Os limites daqui ficam bem acima
  do uso (nome 200, mensagem 10 000, descrição 20 000), para nada que passava
  antes ser recusado agora.
- **O que fica guardado na lista antiga de Companhia agora:** cada chamada (tipo, horário,
  ponto, destino, recado, os primeiros nomes, os apelidos, os recados prontos
  e os hashes das chaves de membro) até pouco depois do horário, quando o
  índice TTL a apaga; as denúncias, por 30 dias; o hash do passe de quem olhou
  a lista, por 15 minutos; e as contagens de cada dia, por meio ano. Com a
  sessão, também o id do aluno de cada membro e de quem denunciou. O "Me
  avise se abrirem" do iPhone guarda o id do aluno, o tipo, o horário, os ids
  das chamadas que ele via e o token do APNs do aparelho até o aviso sair ou
  até `until` (no máximo um dia). Sem IP e sem localização.
- **O que fica guardado em Agora no campus:** cada aviso (tipo, situação,
  campus, lugar, o id de quem avisou, as contagens e as datas) por 70 dias, para o
  resumo do mês anterior; o que cada aluno fez com cada aviso (a resposta, o
  "Valeu", a denúncia e se viu) até 2 dias depois do fim mais longe possível
  do aviso; as contagens do dia de cada aluno, por 3 dias; e os pontos e as
  contagens de sempre de cada aluno, sem prazo. Tudo pelo índice TTL, menos
  os pontos. Os pedidos e alertas (`campussubscriptions`) ficam por até
  30 minutos após o fim do prazo. As medições (`campusmeasurements`) usam
  uma chave derivada por aluno, dia e turno. As incompletas expiram em
  91 minutos e as concluídas em 30 dias. O uso de cada dia (`campusstats`)
  fica meio ano e só tem contagens. Sem texto livre, sem IP e sem
  localização. Para os avisos no
  iPhone, o id do aluno com o token do APNs do aparelho e a hora do último
  push silencioso, por 30 dias desde o último registro (o cancelamento, o
  banimento e o token recusado pela Apple apagam antes). O push leva só o
  tipo, a situação, o lugar, a hora, os números do aviso do próprio aluno ou
  a atualização solicitada,
  nunca quem confirmou ou agradeceu; o silencioso não leva nada do aviso.
- **O que fica guardado dos avisos do portal no iPhone:** o id do aluno com
  o token do APNs do aparelho e a hora do pedido de "Avisar quando voltar",
  até o aviso sair, o cancelamento ou 3 dias; e, para o cutucão, o id do
  aluno com o token e a hora do último push silencioso, por 7 dias desde o
  último registro. O banimento e o token recusado pela Apple apagam antes.
  Nada do portal: o servidor não tem a senha do aluno, e o aviso de volta e
  o silencioso não levam nada dele.
- **O que fica guardado do aviso de vaga:** o id do aluno com a disciplina, a
  turma, as horas do pedido, do último aviso e do último push silencioso e,
  no iPhone, o token do APNs, por 14 dias (desligar, sair da conta e o
  banimento apagam antes). As vagas ficam por disciplina, sem o aluno que as
  leu, até 15 dias depois da última leitura. Os outros alunos recebem só os
  códigos das disciplinas esperadas, sem quem nem quantos. O push leva o
  nome da disciplina, a turma e os números.
- **O que fica guardado das salas da turma:** o id do aluno com o período, a
  disciplina, a turma, o dia, o início da aula, as salas e a hora da resposta,
  até o último dia de aula do período (180 dias, sem essa data). Apagar a sala
  no app, a moderação e o banimento a tiram antes; sair da conta, não. Os
  outros alunos recebem a sala e quantos disseram o mesmo, sem quem.
- **O que fica guardado dos alunos identificados:** a matrícula e o nome do
  portal, cifrados, o HMAC da matrícula, os HMACs das instalações e as datas
  de entrada, sem prazo de remoção; as sessões, pelo hash, até vencerem; o id
  do aluno nas mensagens, nos relatos e nas chamadas da v2. Só a aba "Alunos"
  do admin abre matrícula e nome. Da atestação, nada: nem o token da Play
  Integrity, nem a chave, o certificado ou o recibo do App Attest (o iPhone
  entra com uma chave nova a cada vez, e o aparelho fica só como o HMAC da
  instalação, como no Android).
- **O que fica guardado:** as mensagens do mural (com o nome que o aluno
  escolheu), os relatos (página, descrição, e-mail opcional e os anexos em
  `AOreports/`) e as sugestões (nome, texto e e-mail opcional), sem prazo de
  remoção. Os anexos dos relatos da 1.x trazem a página do portal, com dados
  pessoais; os dos apps novos podem trazer a página anonimizada no aparelho
  (só estrutura, códigos de disciplina, horários e textos fixos do portal).
  A pasta fica fora do Git e só se lê no servidor.
- **O que fica guardado das atualizações pelo ar:** só o que o CI publica
  (os textos assinados e os arquivos do app, que já são públicos). A pergunta
  do app não grava nada: a plataforma, o runtime e o update dele vão nos
  cabeçalhos, que o log não guarda.
- **Quem posta:** na v2, só o aluno com a sessão, e o servidor sabe quem foi;
  o nome mostrado continua o que o app manda. As rotas de `/aouerj` dos apps
  antigos aceitam qualquer nome.

## Implantação

Automática, pelo workflow [`server.yml`](../.github/workflows/server.yml):
cada push na `main` que mexe no servidor, no contrato ou nos adaptadores do
app que falam com ele (um que só muda Markdown não implanta) roda lint, tipos,
os testes do servidor e o **teste de
contrato** (os adaptadores do app, com o axios do app, contra este servidor),
e só então implanta.

A implantação é azul/verde, na VM (`deploy/server/release.sh`):

1. a versão nova sobe ao lado da que está no ar (`ao-uerj-blue` na porta
   3101 ou `ao-uerj-green` na 3102, só em `127.0.0.1`), com o Node 22 dela;
2. a conferência (`deploy/server/smoke.mjs`) exige o banco conectado e passa
   por todas as rotas que os apps usam, só lendo;
3. só então o nginx troca de porta (`conf.d/ao-uerj-upstream.conf`) e a
   conferência roda de novo pelo nginx, como os apps chegam;
4. a versão anterior é encerrada, e as requisições em andamento terminam.

Uma falha até o passo 2 deixa a versão no ar intocada; no passo 3, o nginx
volta para a anterior. O CI ainda confere pela internet depois. Para voltar
de propósito: o workflow manual com `rollback`, que sobe de novo a versão
anterior (as últimas 5 ficam na VM).

A chave SSH do CI só roda `deploy/server/remote.sh` (`command=` e `restrict`
no `authorized_keys`), que só implanta commits que estão na `main`.

### Preparação (uma vez)

1. **VM:** `bash deploy/server/bootstrap.sh "<chave pública do CI>"`, de uma
   cópia de `deploy/server`. Instala o Node 22 em `~/ao-uerj-server/node`
   (o do sistema, 18, segue com os outros processos), cria o
   `shared/.env` com o `MONGODB_URI` do `server-pitroldev`, copia os anexos
   dos relatos para `shared/AOreports`, cria o upstream do nginx (sem uso
   ainda), liga o pm2 no boot e autoriza a chave do CI.
2. **GitHub:** o ambiente `production` (só a `main`), com os secrets
   `SERVER_SSH_KEY` e `SERVER_KNOWN_HOSTS` e as variáveis `SERVER_HOST` e
   `SERVER_USER`.
3. **Primeira implantação:** um push (ou o workflow manual). A versão sobe e é
   conferida, sem tráfego (`traffic=pending`).
4. **Cutover:** `bash ~/ao-uerj-server/releases/<sha>/deploy/server/cutover.sh`.
   Troca as quatro linhas `proxy_pass` do nginx (`/aouerj/` na 3000 e
   `/schedules/` na 3333, nos blocos 80 e 443) por
   `include snippets/ao-uerj-proxy.conf`, que manda o caminho inteiro para o
   upstream e passa o IP do aluno (`X-Forwarded-For`, para o limite por IP).
   Se a conferência pelo nginx falhar, desfaz sozinho. Se passar, copia os
   anexos que chegaram ao servidor antigo até ali e tira o `ao-uerj` e o
   `uerj-generator` do pm2 (as pastas deles ficam no disco). Voltar para eles
   é `cutover.sh --undo`: sobe os dois de novo e restaura o nginx.

Depois do cutover, cada push implanta sozinho.

### O que conferir

- Os modelos usam as mesmas coleções (`docentes`, `errorreports`,
  `muralmessages`, `suggestions`). Na primeira partida, o Mongoose cria os
  índices que faltam (o servidor antigo não tinha nenhum): a busca de uma
  conversa deixa de ler a coleção inteira. `MONGODB_AUTO_INDEX=false` não cria
  nada (o ensaio contra o banco de produção usa assim).
- Os anexos dos relatos ficam em `~/ao-uerj-server/shared/AOreports` (só o
  dono lê): o servidor não depende mais da pasta do `server-pitroldev`.
- Os arquivos das atualizações pelo ar ficam em `~/ao-uerj-server/shared/ota`,
  que o servidor cria no primeiro envio (sem `OTA_DIR` no `shared/.env`, ao
  lado do `REPORTS_DIR`).
- **O corpo dos envios no nginx:** o padrão do nginx é 1 MB
  (`client_max_body_size`), e o bundle passa disso. Se o bloco do
  `pitrol.dev` não muda o padrão, o envio do bundle dá 413 do próprio nginx;
  o `location` de `/aouerj/ota/assets/` precisa de um limite pelo menos do
  tamanho de `OTA_ASSET_LIMIT_MB` (32 MB), que o servidor confere de novo.
- **Memória:** a VM tem 1 GB. Cada instância usa uns 150 MB; durante a
  implantação, as duas cores rodam juntas por alguns segundos. O cutover
  devolve uns 120 MB ao aposentar os processos antigos.
- O processo antigo tinha também as rotas `/api`, que não vêm para cá. O
  nginx não as expõe (o `location /` redireciona para o blog).
