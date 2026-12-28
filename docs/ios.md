# iOS

O app está na [App Store](https://apps.apple.com/br/app/ao-uerj-aluno-online/id6835308883) desde 18/11/2026, além da Google Play.

> [!IMPORTANT]
> O código nativo do iOS foi escrito sem Mac. Quem confere que ele compila e abre é o workflow manual [`ios.yml`](#o-workflow-iosyml): rode-o antes de publicar qualquer coisa que mexa em `ios/`.

## Estado atual

- **App Store:** o app `6835308883` ("AO UERJ: Aluno Online") está na loja do Brasil, gratuito, só para iPhone. A primeira versão publicada é a `2.17.2`, build `26`, compilada do tag `v2.17.2` e liberada em 18/11/2026. A cada versão, o `release.yml` chama o `ios-app-store.yml`, que assina e envia a compilação; a revisão e o lançamento são feitos no App Store Connect.
- **No app:** "Avaliar na App Store", no Sobre, o "Atualizar" da tela de versão sem suporte e o aviso "Versão X na App Store" do Início abrem a página do app na App Store (`itms-apps://` e, sem o app da loja, o site). O aviso vem da ficha pública do app na App Store (`adapters/outbound/delivery/appStoreUpdates.ts`), alguns dias depois de a versão sair, e o bloqueio por versão mínima só aparece se a App Store já tiver essa versão. Os convites levam os links das duas lojas, e o QR deixa escolher Android ou iPhone.
- **OTA:** cada GitHub Release com o `runtime-version-ios.txt` conta como build do iPhone na loja, e o OTA de `ios` vai para as mais novas (ver [Atualizações OTA](ota.md#a-regra-de-compatibilidade)).
- **Compila no CI:** o `ios.yml` (macOS, manual) compila o app e a extensão do widget em Release e abre o app num simulador.
- **Identificação do aluno:** a implantação do servidor carrega `APPLE_APP_ATTEST_APP_ID=4L52AMB8J7.com.aouerjmobile` de `deploy/server/app-store.env`; o `.env` privado da VM tem prioridade (ver [server/README.md](../server/README.md#identificação-do-aluno-v2)). O App Attest precisa de iPhone físico.
- **Versão:** `MARKETING_VERSION` e `CURRENT_PROJECT_VERSION` ficam no `project.pbxproj` e mudam à mão (ver [Release](release.md#versão)). O alvo mínimo é o iOS 16.4, o dos módulos do Expo SDK 58 (o `expo-updates`).

## Rodar no macOS

Precisa de macOS, Xcode, Ruby/Bundler e CocoaPods. Depois do `pnpm install`:

```sh
bundle install
bundle exec pod install --project-directory=ios
pnpm ios
```

No Windows e no Linux, não há como compilar o iOS: use o `ios.yml`.

## O workflow `ios.yml`

Roda só por `workflow_dispatch`, num runner `macos-15` (Actions > iOS simulator build > Run workflow), com o Xcode 26 mais novo da imagem: o Expo SDK 58 pede o Swift 6.2, e o Xcode padrão do runner ainda é o 16.4. No Mac, use também o Xcode 26.

1. Instala as dependências (`pnpm install --frozen-lockfile` e `pod install`). Antes do `pod install`, calcula o runtime version das atualizações OTA (`node scripts/ota/runtime-version.cjs ios`) e o passa ao build pelo `EXPO_UPDATES_FINGERPRINT_OVERRIDE` (ver [Atualizações OTA](#atualizações-ota)).
2. Compila em **Release**, como vai para a loja: o Xcode empacota o JS de iOS (o que só quebra nessa plataforma: resolução de módulos, assets) e o Hermes o compila.
3. Assina para rodar localmente ("Sign to Run Locally", `CODE_SIGN_IDENTITY=-`, sem conta da Apple). Sem assinatura, o app fica sem os entitlements, e o Keychain do simulador recusa tudo (`-34018`), o que o iPhone de verdade não faz.
4. Confere que o app leva o `Expo.plist` e o `EXUpdates.bundle`, com o manifesto do JS embutido e o mesmo runtime version que o publicador calcula.
5. Guarda o app do simulador no artefato `ios-simulator-app` por 7 dias. O `scripts/ci/ios-store-screenshots.sh` gera um projeto XCTest separado, abre esse Release, toca em **Explorar o mapa** e confirma os controles do mapa antes de capturar a tela. Depois entra com a [conta de demonstração](funcionalidades.md#conta-de-demonstração), confirma o campus, leva as aulas para o Calendário, aceita o pedido de acesso do iOS, confere que elas estão lá, as tira e confere que sumiram: é o único teste que passa pelo EventKit. As imagens reais, sem dados de alunos, ficam em `ios-store-screenshots` por 14 dias, também quando um dos testes falha. O runner de testes não entra no app distribuído.
6. O `scripts/ci/ios-smoke.sh` abre o app num iPhone Pro com Dynamic Island e tela média, formato exigido pela App Store, e confere que ele não cai: na abertura (o login), no tema escuro, no link `aouerj://open?target=home`, numa segunda abertura e numa rodada da verificação em segundo plano. As capturas e o log ficam no artefato `ios-smoke` por 14 dias. O `simctl openurl` pode exibir uma confirmação do iOS; as imagens de navegação da loja vêm do XCTest, não desse comando.

O resto do que depende do login fica nos testes do Jest, que rodam como iOS (ver [Testes](#testes)).

## Envio à App Store

O `.github/workflows/ios-app-store.yml` usa o environment `app-store`. A
cada tag de versão, o [Release](release.md#na-app-store) o chama no commit da
tag, com o `CURRENT_PROJECT_VERSION` do `project.pbxproj` dela como número da
build, e grava o runtime da build no GitHub Release (`runtime-version-ios.txt`),
para o [OTA](ota.md#a-regra-de-compatibilidade) contar com ela.

À mão, rode-o no tag da versão (`gh workflow run ios-app-store.yml --ref vX.Y.Z -f build_number=N`),
com um `build_number` maior que o último enviado. Com `upload` desligado, ele
apenas gera o artefato assinado, guardado por 14 dias. Nesse caso, o runtime
fica no artefato `ios-app-store-N`:

```sh
gh run download <id do run> -n ios-app-store-N -D /tmp/ios-app-store-N
gh release upload vX.Y.Z /tmp/ios-app-store-N/runtime-version-ios.txt
```

Com a build no App Store Connect, crie a versão, escolha a build, escreva o
"O que há de novo" (um parágrafo, no estilo das anteriores) e mande para a
revisão. A Apple libera sozinha depois de aprovar, para todos de uma vez.

O app (`com.aouerjmobile`) e o widget (`com.aouerjmobile.NextClassWidget`)
pertencem à equipe `4L52AMB8J7` e compartilham `group.com.aouerjmobile`.
Os perfis de distribuição precisam incluir esse grupo; o do app também
precisa permitir App Attest de produção e Push Notifications
(`aps-environment` = `production`). O workflow confere os perfis e os dois
entitlements de produção no app assinado antes do envio.

Secrets do environment, nunca do código:

- `IOS_DISTRIBUTION_P12`: certificado Apple Distribution com chave privada, em base64.
- `IOS_DISTRIBUTION_PASSWORD`: senha do P12.
- `IOS_APP_PROFILE` e `IOS_WIDGET_PROFILE`: perfis App Store Connect em base64.
- `ASC_API_PRIVATE_KEY`: conteúdo do arquivo `.p8` da chave de upload.
- `ASC_API_KEY_ID` e `ASC_API_ISSUER_ID`: identificadores dessa chave.

Ao renovar o certificado ou alterar capabilities, gere novamente os dois
perfis e atualize os secrets correspondentes. A chave de upload tem papel
Developer. O material de assinatura é instalado num keychain temporário,
removido ao fim do job. O IPA vai ao App Store Connect; o envio do binário
não envia automaticamente a versão à revisão.

Depois de um upload bem-sucedido, espere o processamento da Apple e confira
se a compilação aparece disponível no App Store Connect. O recibo de upload
não garante que o processamento foi aceito. O build 23 foi recusado por
`ITMS-90683`: o SDK de compartilhamento referencia a fototeca. O `Info.plist`
declara `NSPhotoLibraryUsageDescription` e `NSPhotoLibraryAddUsageDescription`
para a opção **Salvar imagem** da grade; os testes e o workflow conferem
as duas descrições antes de enviar o pacote.
O build 24 foi processado com sucesso pela Apple e associado à submissão.

Antes de submeter a versão, confira o resultado do `ios.yml`, as capturas
reais do app, a privacidade e os metadados da loja. Em "App Review
Information", o login é o da [conta de demonstração](funcionalidades.md#conta-de-demonstração)
(matrícula `123456`, senha `aouerj-demo`), que funciona sem o Aluno Online e
sem a conta de um aluno; as notas da revisão explicam por que não há conta
real. Ela só existe a partir do build que a traz no binário (uma
atualização OTA não chega à primeira abertura do revisor). A primeira publicação foi configurada como gratuita no
Brasil e com lançamento automático após aprovação.

## Módulos nativos

As specs de `src/specs` com implementação no iPhone ficam em `ios/AOUerjMobile/Native/*.mm`, registradas pelo `codegenConfig.ios.modulesProvider` do `package.json`. São 6 das 8: `DeviceTrust` (Play Integrity) e `InAppUpdates` (Play) só existem no Android.

- **`SecureVault`:** o cofre cifrado, com ECIES (P-256 no Keychain, só deste aparelho) e arquivos em Application Support fora do backup. Dá o cache de 180 dias e "Guardar no aparelho" nos documentos.
- **`AppNotifications`:** permissão e lembretes no `UNUserNotificationCenter`, como avisos de data única até a validade do plano.
  - O iOS guarda só os 64 avisos agendados mais próximos. Os lembretes usam até 60: as provas e trabalhos primeiro (até 20, com o "Já fiz" tratado na `LaunchCenter.swift`, um grupo por avaliação e, a cada plano, só o lembrete mais recente de cada uma na Central de Notificações) e as aulas com o resto (sem avaliações anotadas, as aulas ficam com os 60). As aulas vão como avisos de data única até a validade; quando não cabem, um aviso semanal por horário (`class:weekly:`), com a validade guardada no UserDefaults e cobrada pelo módulo quando o JS começa. Os avisos da Companhia agora ficam nos 4 lugares livres.
  - Também lê o destino das aberturas, guardado pela `LaunchCenter.swift`, e leva a verificação em segundo plano ao `BGTaskScheduler` (abaixo).
  - E dá o token de push do aparelho (`remoteNotificationToken`), pedido à `PushToken` do `AppDelegate.swift`, para o aviso de formação do grupo (abaixo).
- **`HomeWidget`:** grava a grade no App Group `group.com.aouerjmobile`, que a extensão `ios/NextClassWidget` (WidgetKit) lê para os widgets "Próxima aula" e "Hoje". A `WidgetStore.swift` (a grade, a regra da próxima aula e os textos) entra nos dois alvos.
- **`ClassCalendar`:** as aulas no calendário do iPhone (ver [Funcionalidades](funcionalidades.md#aulas-no-calendário-do-celular)), com o EventKit. O `EventKit.framework` é ligado à mão no alvo.
  - Pede o acesso total. Com o "só adicionar" (`requestWriteOnlyAccessToEvents`), o app não alcança nem os eventos que criou, e uma troca de sala ficaria errada. O iOS 17 em diante lê a `NSCalendarsFullAccessUsageDescription`, e o 16, a `NSCalendarsUsageDescription`; sem a chave certa, o pedido fecha o app.
  - Só busca eventos no calendário "Aulas da UERJ" e só mexe nos que têm o endereço do app (`aouerj://open?target=home&aula=…`). Tocar no endereço abre o Início.
- **`DocumentPages`:** as páginas de um PDF como imagens, para o leitor dos [documentos](emissao-de-documentos.md#o-leitor), com o PDFKit. O PDF é lido da memória, sem passar pelo armazenamento. O `PDFKit.framework` é ligado à mão no alvo.
- **`AppAttest`:** a sessão de aluno (ver [Arquitetura](arquitetura.md#sessão-de-aluno)), com o App Attest do DeviceCheck no lugar da Play Integrity, mais o SHA-2 do CommonCrypto e o `SecRandomCopyBytes`. O `DeviceCheck.framework` é ligado à mão no alvo, e o entitlement `com.apple.developer.devicecheck.appattest-environment` é `production`. No simulador, o App Attest não existe e o app não entra como aluno.

## Widgets, atalhos e App Intents

- **Ícone:** o `AppIcon` do `Images.xcassets` é de tamanho único (o Xcode gera os menores) e tem as três aparências do iOS 18: a clara, a escura (fundo transparente) e a tingida (cinza sobre preto). As duas últimas saem de `node scripts/generate-icons.cjs --logo` (ver [Ícone temático](notificacoes-e-widget.md#ícone-temático)). Antes do iOS 18, vale a clara.
- **Widgets:** "Próxima aula" nos tamanhos pequeno e médio, mais o retangular da tela de bloqueio no iOS 16+; "Hoje" nos tamanhos médio e grande, com 3 ou 7 aulas. Eles se redesenham pela linha do tempo do WidgetKit, e não por alarmes como no Android.
- **App Intents:** "Próxima aula" e "Aulas de hoje" respondem pela Siri, pelo app Atalhos e pelo Spotlight com a grade salva, sem abrir o app (`AppShortcuts.swift`, com frases prontas do iOS 16 em diante). "Abrir no AO UERJ" (`OpenAppIntent.swift`, nos dois alvos) abre o Início, as notas, o mapa ou os documentos, e é a ação do controle "Próxima aula" da Central de Controle (iOS 18).
- **Aberturas:** o toque no aviso chega pelo delegate do `UNUserNotificationCenter`. Os atalhos do ícone (`UIApplicationShortcutItems` no `Info.plist`, com os mesmos destinos do Android) e o toque no widget (`aouerj://open?target=home`) chegam pela `SceneDelegate`, na abertura (`connectionOptions`) e com o app aberto.

## Ciclo de vida com cenas

Como no template do React Native 0.88 (e exigido pelo SDK do iOS 27), a janela fica na `SceneDelegate.swift` (`UIApplicationSceneManifest` no `Info.plist`). O React Native é um só por processo, na `AppReactNative` (no mesmo arquivo), que a cena e a verificação em segundo plano abrem. O `AppDelegate` limpa o `URLCache`, registra o delegate dos avisos e a tarefa do `BGTaskScheduler` e prepara o React Native e o `expo-updates`.

Como no template do Expo SDK 58, o `AppDelegate` é um `ExpoAppDelegate` (repassa os eventos do app aos módulos do Expo) e entrega a fábrica (`ExpoReactNativeFactoryProvider`), uma `ExpoReactNativeFactory` criada na abertura. A cena continua a do app, e não a `ExpoAppSceneDelegate` do template: o React Native pode já estar aberto sem janela, e nenhum módulo do Expo instalado usa os eventos de cena que aquela classe repassa. A cena só espelha a janela no `AppDelegate`.

## Atualizações OTA

O `expo-updates` usa o início próprio do app (`EX_UPDATES_CUSTOM_INIT` no `Podfile`, que exige os módulos do Expo compilados do código-fonte): o handler do Expo não cria a tela, e a `AppReactNative` decide quando abrir o React Native.

1. **Abertura:** o `prepare()` cria a fábrica e liga o `AppController` do `expo-updates`, que escolhe o pacote JS (o da instalação ou a última atualização baixada) em milissegundos, sem esperar a rede.
2. **Até a escolha:** a cena que se conectar mostra o `BootSplash.storyboard`, e a rodada em segundo plano espera. Escolhido o pacote, os dois abrem na ordem dos pedidos: o host sem janela primeiro, e a cena em seguida, nele.
3. **O pacote:** o `bundleURL()` da `AppReactNative` e o handler do Expo, que dá o endereço do host, devolvem o pacote escolhido. A rodada sem janela e a tela usam o mesmo, e um `Updates.reloadAsync()` troca o do host.
4. **No debug:** o `expo-updates` se desliga sozinho, e o JS vem do Metro.

A configuração fica no `ios/AOUerjMobile/Expo.plist` (o endereço, o runtime version lido do `EXUpdates.bundle`, a busca a cada abertura sem esperar e o certificado, cópia do `config/ota/certificate.pem` conferida pelo `pnpm test:tooling`). O `EXUpdates.bundle`, com o runtime version e o manifesto do JS embutido, sai no build, por uma fase do pod do `expo-updates`.

O `pod install` mexe no projeto do Xcode (o `ExpoModulesProvider.swift`, a fase "[Expo] Configure project", as flags do Swift), e um build feito depois dele calcularia outro runtime version. Por isso o `ios.yml` e o `ios-app-store.yml` calculam o valor antes e o passam ao Xcode pelo `EXPO_UPDATES_FINGERPRINT_OVERRIDE`.

## Verificação em segundo plano

A verificação no portal, "Avisar quando voltar" e a leitura do aviso de vaga usam uma `BGAppRefreshTask` (`com.aouerjmobile.portal-check`, em `BGTaskSchedulerPermittedIdentifiers` e com `fetch` em `UIBackgroundModes` no `Info.plist`), na `BackgroundCheck` do `AppDelegate.swift`.

- **Um pedido só:** o iOS guarda um só pedido desse tipo por app, então a tarefa leva os dois modos (`check` e `return`, este de "Avisar quando voltar" e do aviso de vaga), cada um com a próxima vez no UserDefaults. O pedido é a mais próxima, fora das 22h às 7h, refeito a cada rodada e a cada mudança, e cancelado quando nada está ligado. Uma rodada roda também o modo que venceria nos 15 minutos seguintes.
- **Antes do React Native:** numa rodada, o app confere o horário, a conta salva e a permissão de avisos. A conta salva abre depois do primeiro desbloqueio desde que o aparelho ligou (`AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` no `credential-store.ts`), então a rodada roda também com a tela bloqueada, como no Android. Com a tela bloqueada, a `BackgroundCheck` lê o item do Keychain (`savedAccountReadable`): a conta gravada antes, só com o aparelho desbloqueado, não abre, e a rodada fica para 15 minutos depois, até a próxima entrada no app regravar a conta.
- **Com o app fechado:** nenhuma cena se conecta. Depois de o `expo-updates` escolher o pacote JS (ver [Atualizações OTA](#atualizações-ota)), a `AppReactNative` abre o host sem janela (a categoria `ao_startReactNativeWithoutWindow` do `AppNotificationsModule.mm`, que chama o `initializeReactHostWithLaunchOptions` do `RCTRootViewFactory`). Se o aluno abrir o app em seguida, a cena cria a tela nesse mesmo host, sem um segundo runtime. As opções de abertura da cena (link, atividade) não chegam a esse host; os destinos do app passam pela `LaunchCenter`.
- **No JS:** a rodada espera o JS assinar os eventos (`listenBackgroundTasks`) e chega a ele por `onBackgroundTask` (`{ id, modes }`). O JS (`src/app/background/backgroundRounds.ts`) roda a mesma tarefa do Android, com prazo de 25 segundos, e a encerra com `setTaskCompleted`. Quando o tempo do iOS acaba, `onBackgroundTaskExpired` para as consultas (os avisos do que já foi lido saem), e a rodada termina em até 2 segundos, com ou sem o JS.
- **Quem decide é o iOS:** a rodada parte do horário pedido, mas pode levar horas, não acontece com a "Atualização em 2º Plano" desligada nem depois de o aluno fechar o app no seletor de apps (até ele abrir de novo).
- **No simulador:** o `BGTaskScheduler` não roda. O `ios-smoke.sh` abre o app com `SIMCTL_CHILD_AO_SMOKE_BACKGROUND_CHECK=1`, que faz o `AppDelegate` seguir o caminho de uma rodada antes de a cena se conectar, e confere no log que o JS a encerrou e que a cena usou o React Native já aberto. Só o `simctl` ou o depurador definem a variável.

Os intervalos de cada verificação estão em [Notificações](notificacoes-e-widget.md#notificações).

## Push do servidor

No Android, o WorkManager consulta o próprio pedido de volta enquanto o aviso estiver ligado. No iPhone, o servidor usa o APNs para avisar quando o grupo se forma. Veja [No campus](no-campus.md), [Notificações](notificacoes-e-widget.md) e o [contrato do servidor](../server/README.md#companhia-agora).

- **O token:** o JS chama `remoteNotificationToken`. A `PushToken` (`AppDelegate.swift`) chama `registerForRemoteNotifications`, e o `AppDelegate` recebe o token (ou a falha) e o repassa, também ao Expo, pelo `super`. Sem resposta em 10 segundos, nada sai.
  - No aviso de grupo formado e em "Avisar quando voltar", o token vai só junto com o pedido e some com ele. No aviso de vaga também, e o app manda o token de novo a cada abertura enquanto houver um aviso ligado.
  - No Agora no campus e no cutucão do portal, o aparelho se registra (`PushRegistration`) enquanto o aviso está ligado, de novo a cada abertura, e sai ao desligar e no logout.
- **Os avisos:** o push leva `target` (`companion`, `campus`, `home` ou `subject:<código>`) fora do `aps`, e a `LaunchCenter` abre a tela ao toque, como nos avisos locais. Com o app na frente, ele aparece do mesmo jeito.
- **"Avisar quando voltar":** o servidor já testa o portal a cada pouco (o `/portal-status`); o pedido vai a `/v2/portal/return-alert`, e o push "O Aluno Online voltou" sai no primeiro teste em que o portal responde (das 22h às 7h, espera as 7h). Sem o servidor (ou sem o token), o pedido fica com a rodada `return` do `BGTaskScheduler`, como antes.
- **Aviso de vaga:** "Abriu vaga em…" sai até um minuto depois de um celular mandar a leitura com a vaga. A rodada `return` só lê, na vez deste iPhone. Ela vence 3 dias depois de ligada, e o app a renova a cada abertura.
- **Os silenciosos:** com o modo de fundo `remote-notification` no `Info.plist`, o `AppDelegate` entrega `"campus": "wake"` à `BackgroundCheck.handleRemoteWake` (a rodada `campus`, sem esperar o desbloqueio) e `"portal": "wake"` à `handlePortalWake`, o cutucão do servidor a cada 4 horas, das 7h às 22h, que roda o que venceu (a verificação no portal) com as mesmas conferências da rodada do `BGTaskScheduler`. O servidor manda o mesmo `"portal": "wake"` a um iPhone de quem espera vaga quando ninguém lê a disciplina há meia hora. As duas expiram sozinhas em 27 segundos, e o fim volta ao iOS pelo `completionHandler` (`newData`, `noData` ou `failed`). O iOS decide quantos silenciosos entrega (e nenhum com a Atualização em 2º Plano desligada ou o app fechado no seletor): é melhor esforço.
- **Capability:** o entitlement `aps-environment` é `production`. O App ID `com.aouerjmobile` precisa de Push Notifications ligado no portal da Apple, e o perfil `IOS_APP_PROFILE` precisa ser gerado de novo depois disso: sem o `aps-environment`, o `ios-signing.sh` para o envio.
- **No servidor:** a chave APNs (`.p8`, "Apple Push Notifications service") fica no `.env` privado da VM (`APNS_KEY_ID`, `APNS_PRIVATE_KEY`; ver [server/README.md](../server/README.md#companhia-agora)). Sem ela, o servidor responde `pushAvailable: false` na Companhia e `available: false` no Agora no campus: nem o botão do "Me avise" nem a chave dos avisos do campus aparecem no iPhone, e o "Avisar quando voltar" e a verificação no portal ficam só com o `BGTaskScheduler`.
- **No simulador:** o token de produção não existe, e o push de verdade precisa de iPhone físico. Um push de teste se manda ao simulador com `xcrun simctl push`.

## Fora do iPhone

- As leituras a cada 15 minutos: no iPhone, o servidor manda push no lugar delas (ver [Push do servidor](#push-do-servidor)).
- A atualização dentro do app (`InAppUpdates` é da Play): no iPhone, o app lê a versão mais nova na App Store, avisa no Início e o "Atualizar" abre a página do app. O pedido de avaliação existe nos dois, pela API de cada loja.

## Outros detalhes

- **Reinstalação:** o Keychain sobrevive à desinstalação. Na primeira abertura de cada instalação no iOS, uma conta salva sem nenhum dado no AsyncStorage (cache e preferências) é esquecida, e quem reinstala não volta logado com a senha antiga. A regra está em `persistence/previous-install.ts`.
- **Fontes:** os nomes em `fontFamily` (`Inter-Regular`, `InterDisplay-SemiBold`…) são os nomes PostScript dos arquivos, o que o iOS exige.
- **Rede:** o portal (TLS 1.2 com ECDHE, certificado SHA-256 de 2048 bits) e o `pitrol.dev` (TLS 1.3) passam no App Transport Security sem exceções por domínio.

## Testes

O projeto `native` do Jest (os `*.test.tsx`) roda como iOS (`defaultPlatform: 'ios'` no preset do React Native), sem os módulos nativos. Os testes que dependem do sistema trocam `Platform.OS`. O projeto `unit` (os `*.test.ts`) roda no Node, sem o preset.

O `pnpm test:tooling` também confere o projeto do Xcode (`scripts/__tests__/ios-project.test.cjs`): o scheme e os alvos, os recursos e o manifesto de privacidade, os módulos do `codegenConfig` contra as specs, o App Attest, o EventKit e os textos do pedido do calendário, a tarefa em segundo plano no `Info.plist` e o nome do módulo na `SceneDelegate.swift`. O `scripts/__tests__/ota-runtime.test.cjs` confere o `Expo.plist` (o endereço, o certificado e o runtime version) e o que entra no runtime version.
