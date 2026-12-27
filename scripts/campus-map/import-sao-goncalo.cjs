/*
 * Atualiza data/sao-goncalo.json com a geometria do OpenStreetMap.
 *
 *   node scripts/campus-map/import-sao-goncalo.cjs --consulta
 *   node scripts/campus-map/import-sao-goncalo.cjs --osm <arquivo.json>
 *
 * A primeira linha escreve a consulta da Overpass API com os elementos que o
 * arquivo usa. A segunda lê a resposta dela, já baixada, e grava a posição e o
 * contorno de cada um e a data dos dados. Os nomes, os detalhes e a posição
 * dos rótulos ficam à mão. Depois, rode scripts/generate-campus-map.cjs.
 */
const fs = require('node:fs');
const path = require('node:path');

const file = path.join(__dirname, 'data', 'sao-goncalo.json');

function option(name) {
  const index = process.argv.indexOf(name);
  return index > 0 ? process.argv[index + 1] : undefined;
}

/** Tudo o que tem um elemento do OpenStreetMap ("way/103430594"). */
const features = data => [
  data.contorno,
  ...data.ruas,
  ...data.caminhos,
  data.estacionamento,
  data.quadra,
  ...data.predios,
  ...data.lugares.filter(place => place.osm),
];

function query(data) {
  const ids = { node: [], way: [], relation: [] };
  for (const { osm } of features(data)) {
    const [type, id] = osm.split('/');
    ids[type].push(id);
  }
  const lines = Object.entries(ids)
    .filter(([, list]) => list.length)
    .map(([type, list]) => `  ${type}(id:${[...new Set(list)].join(',')});`);
  return ['[out:json];', '(', ...lines, ');', 'out geom;'].join('\n');
}

const same = (a, b) => a[0] === b[0] && a[1] === b[1];

/** Junta os trechos de uma relação num anel só. */
function ring(segments) {
  const [first, ...left] = segments;
  const points = [...first];
  while (left.length) {
    const end = points.at(-1);
    const index = left.findIndex(s => same(s[0], end) || same(s.at(-1), end));
    if (index < 0) throw new Error('O contorno do campus não fecha.');
    const [next] = left.splice(index, 1);
    points.push(...(same(next[0], end) ? next : next.reverse()).slice(1));
  }
  if (!same(points[0], points.at(-1)))
    throw new Error('O contorno do campus não fecha.');
  return points;
}

const pairs = geometry => geometry.map(({ lat, lon }) => [lat, lon]);

function position(element) {
  if (element.type === 'node') return [element.lat, element.lon];
  if (element.type === 'way') return pairs(element.geometry);
  return ring(
    element.members
      .filter(member => member.role === 'outer')
      .map(member => pairs(member.geometry)),
  );
}

const isPoint = value =>
  Array.isArray(value) && value.every(item => typeof item === 'number');

/** Cada posição ou contorno numa linha: o arquivo é para ler e comparar. */
function text(data) {
  const lines = [];
  const outline = JSON.stringify(
    data,
    (key, value) =>
      key === 'll' || isPoint(value)
        ? `#${lines.push(JSON.stringify(value)) - 1}`
        : value,
    2,
  );
  return outline.replace(/"#(\d+)"/g, (_, index) => lines[index]) + '\n';
}

function main() {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (process.argv.includes('--consulta')) {
    console.log(query(data));
    return;
  }
  const source = option('--osm');
  if (!source) {
    console.error(
      'Uso: node scripts/campus-map/import-sao-goncalo.cjs --consulta | --osm <arquivo.json>',
    );
    process.exit(1);
  }
  const answer = JSON.parse(fs.readFileSync(source, 'utf8'));
  const elements = new Map(
    answer.elements.map(item => [`${item.type}/${item.id}`, item]),
  );
  const missing = features(data).filter(({ osm }) => !elements.has(osm));
  if (missing.length) {
    console.error(`Fora da resposta: ${missing.map(m => m.osm).join(', ')}`);
    process.exit(1);
  }
  for (const feature of features(data))
    feature.ll = position(elements.get(feature.osm));
  data.versao = answer.osm3s.timestamp_osm_base.slice(0, 10);
  fs.writeFileSync(file, text(data));
  console.log(`${features(data).length} elementos de ${data.versao}.`);
}

main();
