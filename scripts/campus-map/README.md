# Fontes do mapa offline

Na raiz do repositório:

```sh
node scripts/generate-campus-map.cjs
node scripts/generate-campus-map.cjs --check
```

O primeiro comando escreve, em `src/adapters/outbound/campus-map/`, o `atlas.json` (Maracanã) e o `sao-goncalo.json` (São Gonçalo). O segundo compara os resultados sem alterar arquivos e falha se algum estiver desatualizado. Ambos funcionam sem rede, navegador ou dependências externas.

| Arquivo                                                          | Função                                                                         |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| [data/esquema-pavilhao.json](data/esquema-pavilhao.json)         | Medidas em metros, referencial geográfico, contornos e circulação.             |
| [data/pavilhao-e-campus.geojson](data/pavilhao-e-campus.geojson) | Geometria WGS84, caminhos e proveniência de cada feição.                       |
| [data/salas-pavilhao.json](data/salas-pavilhao.json)             | Numeração por andar, exceções, âncoras e medidas oficiais do 9º andar do D.    |
| [data/places.json](data/places.json)                             | Lugares e unidades exibidos no app, com coordenadas e URLs das fontes.         |
| [data/pontos-onibus.json](data/pontos-onibus.json)               | Pontos de ônibus perto dos portões: parada da SMTR, rua, posição e linhas.     |
| [data/entorno-maracana.json](data/entorno-maracana.json)         | O que há em volta: ruas, trilhos, plataformas, estação e passarelas do OSM.    |
| [room-model.cjs](room-model.cjs)                                 | Divisões de salas, portas, pilares e trajetos gerados a partir dessas medidas. |
| [data/sao-goncalo.json](data/sao-goncalo.json)                   | O campus de São Gonçalo: a geometria do OpenStreetMap e os nomes à mão.        |
| [small-campus.cjs](small-campus.cjs)                             | O atlas de um campus pequeno, em metros, a partir de um arquivo como esse.     |

O app carrega somente os atlas. O modelo de geração não contém telas, renderizador ou código de demonstração. Alterações nas fontes devem ser acompanhadas de regeneração e revisão dos testes em `src/adapters/outbound/campus-map/__tests__` e `src/modules/campus-map/domain/__tests__`.

O Lago dos Peixinhos usa um símbolo original gerado por [schematic-lake.cjs](schematic-lake.cjs), sob a GPL-3.0 do projeto. O octógono é calculado apenas a partir da extensão do pátio A–B: sua forma, seu tamanho e seu centro não representam medidas ou a posição exata do lago. O contorno anteriormente traçado sobre ortofotos foi removido das fontes atuais e do atlas. O GeoJSON mantém uma cópia do símbolo em WGS84, verificada pelos testes contra o atlas; ao mudar a geometria do pátio, essa cópia também precisa ser atualizada.

## Pontos de ônibus

Os 12 pontos do lado da UERJ, a até uns 200 m de um portão, vêm da camada [Pontos de Parada da rede de ônibus (SPPO)](https://www.arcgis.com/home/item.html?id=fd07613c9a1c45299389c0f7cff8e2a0) da Prefeitura do Rio/SMTR (CC BY 4.0), conferida em 19/11/2026. Os pontos do outro lado da linha do trem, na Mangueira, ficaram de fora. O código da parada e a rua de cada um ficam à mão em `data/pontos-onibus.json`; a rua veio do eixo de via mais perto no OpenStreetMap. O portão mais perto é calculado na geração.

As linhas e os destinos vêm do [GTFS dos ônibus](https://www.arcgis.com/home/item.html?id=b577e4c4c0924888823b630bbdb2c6fd) da SMTR (CC BY 4.0). Para atualizar, baixe o `gtfs.zip` de `https://dados.mobilidade.rio/gtfs/schedule`, extraia numa pasta à parte e rode, com a data dos arquivos do zip:

```sh
node scripts/campus-map/import-bus-stops.cjs --gtfs <pasta> --data AAAA-MM-DD
node scripts/generate-campus-map.cjs
```

O importador grava o nome oficial, a posição e, para cada linha, os destinos das viagens que passam ali (as que terminam no ponto não contam). Ele falha se uma parada sumir do GTFS ou ficar sem linhas. A tela do mapa mostra as duas datas e pede para conferir no ponto.

## Ruas, trilhos e estações do Maracanã

O que há em volta do campus vem do [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL), com os dados de 27/12/2026: os eixos das ruas, os trilhos e as plataformas do trem e do metrô, o prédio da estação e as passarelas. Ficam de fora os túneis e as pontes de até 15 m, que são travessias. Cada item guarda o elemento de onde veio (`osm`). Para atualizar, rode a consulta que o primeiro comando escreve na [Overpass API](https://overpass-turbo.eu/), salve a resposta em JSON e importe:

```sh
node scripts/campus-map/import-entorno.cjs --consulta
node scripts/campus-map/import-entorno.cjs --osm <arquivo.json>
node scripts/generate-campus-map.cjs
```

O importador corta as linhas na janela do arquivo (`janela`, em metros do referencial do Pavilhão), tira os pontos que mudam o traçado em menos de 40 cm e grava a data dos dados. A largura desenhada (6, 9 ou 12 m) sai do número de faixas ou da importância da rua no OSM: não é uma medida. Os nomes das ruas e o lugar deles (`rotulos`) ficam à mão no mesmo arquivo. Ele falha se a resposta vier sem ruas, trilhos, plataformas, passarelas ou estação.

## São Gonçalo

O mapa da FFP não tem plantas: são ruas, prédios, portões e pontos de ônibus. A posição e o contorno de tudo vêm do [OpenStreetMap](https://www.openstreetmap.org/relation/3519795) (ODbL), com os dados de 27/12/2026. Cada item de `data/sao-goncalo.json` guarda o elemento de onde veio (`osm`). Para atualizar, rode a consulta que o primeiro comando escreve na [Overpass API](https://overpass-turbo.eu/), salve a resposta em JSON e importe:

```sh
node scripts/campus-map/import-sao-goncalo.cjs --consulta
node scripts/campus-map/import-sao-goncalo.cjs --osm <arquivo.json>
node scripts/generate-campus-map.cjs
```

O importador troca só a geometria e a data. Os nomes, os detalhes e a posição dos rótulos ficam à mão no mesmo arquivo. Ele falha se um elemento sumir da resposta ou se o contorno do campus não fechar.

As salas ficam no app, em `src/modules/campus-map/domain/saoGoncalo.ts`, porque não há planta nem regra publicada para os números. Só entra a sala que uma página da UERJ cita com o bloco, com o endereço da página ao lado (lidas em 27/12/2026). Sala nova, só com uma fonte assim ou com a confirmação de quem estuda lá.

## Proveniência

A [proveniência das medidas](PLANTA.md) registra o levantamento de 13/10/2026, suas fontes e limites. Os dados preservam a atribuição do IPP/Prefeitura do Rio (CC BY 4.0), da SMTR/Prefeitura do Rio (CC BY 4.0) e do OpenStreetMap (ODbL). As cinco salas numeradas na planta DAENG têm limites documentados; as demais divisões são modeladas. As bibliotecas do C são zonas, sem porta confirmada. Mudanças posteriores no prédio exigem nova conferência.
