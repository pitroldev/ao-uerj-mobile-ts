# Mapa do campus — registro nativo

Complemento de [DESIGN.md](DESIGN.md); descreve a implementação React Native, sem criar tokens paralelos.

## Interação

- É o único recurso disponível sem conta, pelo botão **Explorar o mapa** na tela de entrada. O visitante tem um cabeçalho com retorno ao login, sem acesso ao menu ou à tela Sobre; as rotas privadas só são registradas após autenticação.
- SVG local com arraste, pinça e botões de zoom e reenquadramento; não depende de tiles remotos. O zoom vai do campus inteiro a uma sala de 6 m com 60 dp, e o centro da tela não passa de 40 m do que está desenhado.
- **Quem leva a câmera.** Uma escolha na busca, no cartão ou na coluna leva o mapa até ela (460 ms). Um toque no próprio desenho só o move se o escolhido estiver escondido atrás da busca, do cartão ou da coluna. Trocar de andar não o move. As contas ficam em [mapMotion.ts](mapMotion.ts), sem React, e a animação, em [useMapCamera.ts](useMapCamera.ts). Quem pede menos movimento ao sistema recebe a chegada direto.
- Alvos nativos e botões têm 48 dp. O alvo de um marcador é cortado no meio do caminho até o vizinho, e nunca tem menos de 20 dp ([placeMarks.ts](../../features/CampusMap/placeMarks.ts)); a busca lista todos os lugares.
- No Maracanã, a R. São Francisco Xavier fica embaixo e o Bloco A, à direita, no campus e na planta: a agulha da escala diz onde está o norte. Em São Gonçalo, o norte fica para cima.
- Voltar fecha o caminho, a busca ou a escolha, uma coisa por vez. Escolher um resultado dispensa o teclado; o cartão respeita o inset inferior.
- Texto nativo acompanha a escala do sistema. Texto SVG é cartográfico e não recebe essa ampliação; o escolhido e as instruções também aparecem no cartão. A coluna de andares, com o desenho por baixo, rola quando não cabe.
- Para o TalkBack, cada marcador é um botão ("No mapa: Portão 1, com aviso"), e o desenho tem um rótulo só, com o andar aberto. Com a busca aberta, o mapa sai da leitura.

## Desempenho

Cada elemento do SVG é uma view nativa, e qualquer prop que muda rasteriza a camada inteira de novo (no Android, um bitmap do tamanho da camada, na thread de UI). O que custa é montar views, mudar props e rasterizar; o desenho segue estas regras, cobertas por [redraw.test.tsx](__tests__/redraw.test.tsx) e [mapMotion.test.ts](__tests__/mapMotion.test.ts).

- **Medir antes de desenhar.** [usePlotSize](usePlotSize.ts) mede a tela, a busca e o cartão no `useLayoutEffect`, antes da pintura, e o desenho só existe depois disso: é montado e rasterizado uma vez, já no tamanho certo. O `onLayout` cobre a janela dividida, e um tamanho que chega por ele só vale quando para de mudar (80 ms). Com o teclado na tela, a medida espera ele sair (até 1,2 s): escolher um resultado da busca fechava o teclado aos poucos, e o mapa era desenhado pequeno e refeito a cada passo.
- **O desenho fica parado, e a GPU o leva.** Cada [MapLayer](MapLayer.tsx) é o mapa num recorte, com 120 dp de margem. Arraste, pinça e voo mudam só a transformação dele, na thread de UI. Ele é refeito quando a câmera para longe dali ou com o zoom muito diferente.
- **O destino é desenhado na partida.** Num voo para outro andar ou para longe, há dois desenhos: o de onde a câmera saiu e o de aonde ela vai, pronto antes de ela chegar. No fim, sobra um. Por baixo deles, o campus inteiro em meia resolução cobre a beira de um arraste rápido.
- **A geometria é calculada uma vez.** Ruas, prédios e andares ficam em metros, dentro de um grupo com a transformação da câmera, e guardados por atlas ([perAtlas](../../features/CampusMap/perAtlas.ts)). Refazer o desenho muda a transformação do grupo e as espessuras em dp; os caminhos são os mesmos.
- **Uma cor, um caminho.** As faces da mesma cor que não se cobrem vão juntas, em camadas de trás para a frente (`paintLayers`), e os números das salas, num texto por tamanho. O campus tem cerca de 90 views (eram 270), e um andar inteiro, de 140 a 270 (a planta de um corredor do F já teve 979). Os textos fora do recorte não são criados.
- **O `MapScreen` tem de continuar compilado pelo React Compiler.** Ele desiste da tela inteira com uma função ou um valor usado antes de declarado, e aí abrir uma folha ou digitar na busca refaz o mapa em JavaScript.
- **Marcadores à parte.** Portões, letras e placas são views próprias por cima do desenho: têm tamanho fixo em qualquer zoom, e só a posição muda.

No Android, a própria biblioteca gastava mais da metade de um redesenho do campus fora do desenho: relia o arquivo da fonte do APK para cada texto (descompactar e interpretar, antes de olhar o próprio cache) e mandava um evento de layout por elemento, com ou sem alguém ouvindo. O [patch do react-native-svg](../../../patches/react-native-svg@15.16.0.patch) guarda a fonte já carregada e deixa o evento só no grupo raiz: o `onLayout` continua valendo no `Svg`, mas não nos elementos dentro dele.

O atlas do Maracanã (650 KB) é lido na primeira vez que uma tela pede, pelo `require` do adaptador, e não na abertura do app. O de São Gonçalo (8 KB) também, e à parte.

Uma mudança no desenho se confere em três frentes: as views criadas, mudadas e destruídas por interação (o renderer de teste marca cada operação com `globalThis.TEST_RENDERER_ENABLE_PROFILING`), o desenho antes e depois no emulador e o tempo de quadro, com `adb shell dumpsys gfxinfo com.aouerjmobile framestats` em volta de cada interação (o trecho de `DrawStart` a `SyncQueued` é o SVG virando bitmap).

Em 20/11/2026, no AVD de Android 13 com o APK de debug, um redesenho do campus levava cerca de 320 ms com a biblioteca como vem, 195 ms com o cache de fontes e 125 ms também sem os eventos de layout. Em 27/12/2026, com o relevo e no mesmo tipo de APK, a mediana de um quadro ao arrastar ficou entre 20 e 29 ms no campus (era de 18 a 21) e entre 20 e 25 ms num andar (era de 30 a 53). Foram poucas rodadas, e o debug interpreta o Java: o release é mais rápido. Em aparelho físico o tempo de quadro não foi medido.

## Dados e fidelidade

Regenerar os atlas com `node scripts/generate-campus-map.cjs`, na raiz. O que segue é do Maracanã; as fontes de São Gonçalo estão no [README do modelo](../../../scripts/campus-map/README.md#são-gonçalo). O [modelo de geração](../../../scripts/campus-map/README.md) usa fontes geométricas locais, sem HTML ou rede. São 79 plantas por bloco/andar e 3.202 destinos posicionáveis, além das ruas, circulação e pilares. A numeração modelada não representa levantamento físico de cada sala.

- **Documentado:** as cinco salas numeradas do 9º andar do D mantêm os limites e portas da DAENG (2024).
- **Deduzido:** divisões e números modelados permanecem distintos. `9019` e `9020` são rótulos deduzidos em cômodos sem número impresso na prancha oficial.
- **Zona:** bibliotecas do C têm área localizada, com indicação para seguir as placas até a entrada; não recebem uma porta confirmada.
- **Sem posição:** números fora da malha, módulos ocupados e exceções conhecidas recebem trajeto até o bloco, sem sala pintada.
- **Números no mesmo lugar:** a planta desenha uma sala por módulo, e cerca de metade dos números possíveis cai onde já há outra. Escolhido um deles, a sala é pintada na posição deduzida, por cima da vizinha, e o número desta sai.

As instruções incluem portão, hall do C, andar, ligações e referências do corredor. A passagem da entrada do F ao hall do C no térreo exige confirmação na portaria. Fontes históricas não comprovam alterações posteriores no prédio.

## Validação

`node scripts/generate-campus-map.cjs --check` verifica a correspondência exata entre fontes e atlas. `pnpm test campus-map CampusMap` cobre geometria, salas oficiais, exceções, trajetos, enquadramento, marcadores e interação.

Para alterações visuais, conferir Android em 390 dp/claro/fonte 1,0 e 320 dp/escuro/fonte 1,3: entrada sem conta, busca, caminho passo a passo, zoom, plantas B/C/D/F, troca de andar e retorno com teclado. O mapa público deve continuar isolado das rotas privadas e limpar a escolha ao trocar de conta.

iOS, TalkBack e aparelho físico não foram verificados. A tipografia cartográfica não define a escala de novos controles.
