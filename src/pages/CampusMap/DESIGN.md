---
name: AO UERJ — Mapa do campus
description: O campus em relevo, os andares do Pavilhão no lugar deles e o caminho até a sala, um passo por vez.
---

# Design System: Mapa do campus

## Overview

Registro local de [CampusMap.tsx](CampusMap.tsx), do Maracanã, e de [SmallCampusMap.tsx](SmallCampusMap.tsx), de São Gonçalo. [CampusMapPage.tsx](CampusMapPage.tsx) escolhe qual abre. Os dois usam o mesmo palco ([MapStage.tsx](MapStage.tsx)) e o mesmo desenho ([src/features/CampusMap](../../features/CampusMap/Scene.tsx)), que também aparece pequeno no Agora no campus e na Companhia. Preserva o cabeçalho azul, o painel com curva superior esquerda e a linguagem direta do AO UERJ.

**Regra do mapa único.** O Pavilhão fica sempre no lugar dele no campus: fechado ou cortado num andar, com a planta na altura do andar. Não há outra tela para a planta. Escolher uma sala leva a câmera até ela, e quem abre o mapa vê de onde ela saiu.

## Colors

Os temas [claro](../../themes/light.ts) e [escuro](../../themes/dark.ts) governam tudo, e a paleta do desenho é `campusMap`: terreno esverdeado, prédios azulados, ruas, trilhos e água nos dois temas; `campusMap.floor`, a planta. `selection` destaca o telhado escolhido; `fill` e `onFill`, a sala; `accent`, o trajeto.

## Typography

Reutiliza Inter e a escala de [tokens.ts](../../themes/tokens.ts): `titleS` para o que foi escolhido (18/24), `headline` para o passo do caminho, `body` para resultados (15/21) e `caption` para a origem da posição e a escala (12/16). Os pesos vêm das famílias estáticas do Inter. As particularidades do texto SVG estão no [registro nativo](DESIGN.native.md).

## Layout

O mapa vai de ponta a ponta. Por cima dele, no alto, a busca e os filtros; à direita, os andares; embaixo, o cartão do que foi escolhido e, encostados nele, a escala com o norte e as fontes, de um lado, e o zoom, do outro. O enquadramento é o da parte livre: nada do que se procura fica atrás de um deles.

O primeiro chip dos filtros é o campus, com a seta de quem abre uma lista: é por ele que se vai do Maracanã a São Gonçalo. Com algo escolhido, os chips somem e o mapa ganha o espaço. A busca cobre o mapa com a lista de resultados.

**A coluna de andares** aparece com o Pavilhão escolhido, do 12º ao semienterrado, como num elevador. Sem nada escolhido, o botão **Andares** abre o térreo. Trocar de andar não move a câmera: o mesmo ponto do prédio continua no mesmo lugar da tela.

## Elevation & Depth

O campus é desenhado em relevo, visto do alto e de frente para a R. São Francisco Xavier: a planta continua em escala, e a altura sobe na tela ([relief.ts](../../features/CampusMap/relief.ts)). As alturas são as do IPP; em São Gonçalo, 3,5 m por andar. Sombra e janelas são as únicas marcas de volume: sem brilho, degradê ou perspectiva. O painel, o cartão e as folhas herdam o tratamento de profundidade dos componentes existentes.

## Shapes

O painel mantém a curva superior esquerda de 48 dp. O cartão tem a mesma curva, menor (24 dp), e o canto superior direito reto do app, que também vale para a busca, a coluna de andares e a placa da sala.

A planta mostra o andar inteiro, com os seis blocos, as rampas entre o F e os braços (as setas apontam para o lado que sobe), escadas, elevadores, banheiros e auditórios. As paredes são baixas, para a sala aparecer inteira.

## Components

- `TextField`, `FilterChip` e `ListRow` compõem busca e filtros; o filtro marcado também recebe um check.
- **Marcadores:** a letra no telhado de cada bloco (ou ao lado da planta, com um andar aberto); portões, metrô, trem e bandejão num círculo com o nome; os outros prédios, só o nome; os pontos de ônibus num quadrado com o ônibus. O que não cabe perde o nome ou some até o zoom aumentar, menos o escolhido. O aviso do Agora no campus é um selo no canto, vermelho para um problema.
- **A sala** é pintada por inteiro, com a placa do número encostada na parede oposta à da porta. Sala sem letra pede o bloco, no cartão ou numa das placas do mapa.
- **Como chegar** abre o caminho no próprio cartão: um passo por vez, com o trecho em destaque e a câmera nele. O primeiro é do lado de fora, e nele se escolhe entre o Portão 1 e o 5. Fora do Pavilhão, o botão abre o mapa do celular.
- **Toque no desenho:** uma sala ou um telhado abre o cartão sem tirar o mapa do lugar.
- O ponto de ônibus escolhido mostra a rua, o portão mais perto e as linhas em etiquetas; **Linhas e destinos** abre a folha com o destino de cada linha, as datas da SMTR e "Como chegar a pé". O número de uma linha na busca acha os pontos dela.
- Em **São Gonçalo** não há andares. Os blocos levam a letra; os portões e os pontos, o nome.
- As fontes, as datas e os limites ficam numa folha, a um toque na escala.

## Do's and Don'ts

- **Do:** manter os tokens e componentes compartilhados como fonte de verdade.
- **Do:** preservar as medidas e a distinção entre a sala com registro (número escuro), a deduzida (número em cinza, piso mais claro) e a da planta oficial (parede mais forte). Quando a posição é deduzida, uma linha no cartão diz.
- **Don't:** pintar a área provável de uma sala, ou um halo em volta dela. Sem posição, o caminho termina no bloco.
- **Don't:** em São Gonçalo, dizer o prédio de uma sala sem uma página que o confirme. A sala desconhecida pede a busca pelo bloco.
- **Don't:** apresentar uma divisão deduzida ou um número sem registro como informação da planta oficial; usar apenas o [modelo e suas fontes](../../../scripts/campus-map/README.md).
