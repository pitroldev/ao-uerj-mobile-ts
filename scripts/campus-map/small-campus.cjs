/*
 * O atlas de um campus pequeno, a partir de um arquivo como
 * data/sao-goncalo.json: as ruas, os prédios e os lugares em metros, com x
 * para leste, y para o sul e o norte para cima.
 */

/** O raio médio da Terra, em metros: num campus, a esfera basta. */
const RADIUS = 6371000;
const RADIANS = Math.PI / 180;
/** Decímetros: menos que um quarto de dp no zoom máximo. */
const round = value => Math.round(value * 10) / 10;

function projection([lat0, lon0]) {
  const north = RADIANS * RADIUS;
  const east = north * Math.cos(lat0 * RADIANS);
  return ([lat, lon]) => [
    round((lon - lon0) * east),
    round((lat0 - lat) * north),
  ];
}

/** O centro da área de um contorno fechado, em graus. */
function centre(ring) {
  // perto da origem, para a conta não perder as casas dos graus
  const [lat0, lon0] = ring[0];
  let area = 0,
    lat = 0,
    lon = 0;
  for (let i = 1; i < ring.length; i++) {
    const [y1, x1] = [ring[i - 1][0] - lat0, ring[i - 1][1] - lon0];
    const [y2, x2] = [ring[i][0] - lat0, ring[i][1] - lon0];
    const cross = x1 * y2 - x2 * y1;
    area += cross;
    lat += (y1 + y2) * cross;
    lon += (x1 + x2) * cross;
  }
  return [lat0 + lat / (3 * area), lon0 + lon / (3 * area)];
}

/** Um metro: o bastante para abrir o trajeto num mapa de fora. */
const degrees = value => Math.round(value * 1e5) / 1e5;

/** Quantos andares o prédio tem ("2 andares"): é a altura dele no desenho. */
function floorsOf(place) {
  const floors = Number(place?.detalhe.match(/^(\d+) andar/)?.[1]);
  return floors ? { floors } : {};
}

function smallCampusAtlas(data) {
  const local = projection(data.origem);
  const line = points => points.map(local);
  const rings = new Map(data.predios.map(({ id, ll }) => [id, ll]));
  const sources = data.fontes.map(({ titulo, url }) => ({
    title: titulo,
    url,
  }));
  return {
    campus: data.campus,
    version: data.versao,
    address: data.endereco,
    outline: line(data.contorno.ll),
    streets: data.ruas.map(({ nome, principal = false, ll }) => ({
      name: nome,
      main: principal,
      line: line(ll),
    })),
    streetLabels: data.rotulos.map(({ texto, ponto, angulo }) => ({
      text: texto,
      point: ponto,
      angle: angulo,
    })),
    paths: data.caminhos.map(({ ll }) => line(ll)),
    parking: line(data.estacionamento.ll),
    court: line(data.quadra.ll),
    buildings: data.predios.map(({ id, ll }) => ({
      id,
      ring: line(ll),
      ...floorsOf(data.lugares.find(place => place.id === id)),
    })),
    places: data.lugares.map(place => {
      const ring = rings.get(place.id);
      const position = ring ? centre(ring) : place.ll;
      return {
        id: place.id,
        name: place.nome,
        category: place.categoria,
        subtitle: place.detalhe,
        aliases: place.aka ?? '',
        ...(place.letra ? { letter: place.letra } : {}),
        point: local(position),
        coordinate: position.map(degrees),
        sources,
      };
    }),
    sources,
  };
}

module.exports = { smallCampusAtlas };
