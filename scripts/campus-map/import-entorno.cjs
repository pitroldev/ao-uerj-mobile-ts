/*
 * Atualiza data/entorno-maracana.json: as ruas, os trilhos, as passarelas e a
 * estação em volta do Maracanã, do OpenStreetMap.
 *
 *   node scripts/campus-map/import-entorno.cjs --consulta
 *   node scripts/campus-map/import-entorno.cjs --osm <arquivo.json>
 *
 * A primeira linha escreve a consulta da Overpass API para a janela do
 * arquivo. A segunda lê a resposta dela, já baixada, corta o que passa da
 * janela e grava as linhas e a data dos dados. A janela e os nomes das ruas
 * ficam à mão. Depois, rode scripts/generate-campus-map.cjs.
 */
const fs = require('node:fs');
const path = require('node:path');

const folder = path.join(__dirname, 'data');
const file = path.join(folder, 'entorno-maracana.json');
const scheme = require('./data/esquema-pavilhao.json');
/** Os caminhos que a fonte do campus já tem (a rampa do metrô). */
const known = fs.readFileSync(
  path.join(folder, 'pavilhao-e-campus.geojson'),
  'utf8',
);

const [a, b, c] = scheme.referencial.para_wgs84.lon;
const [d, e, f] = scheme.referencial.para_wgs84.lat;
/** Do referencial do Pavilhão, em metros, para [latitude, longitude]. */
const degrees = ([x, y]) => [d + e * x + f * y, a + b * x + c * y];
function metres({ lat, lon }) {
  const area = b * f - e * c;
  return [
    ((lon - a) * f - (lat - d) * c) / area,
    ((lat - d) * b - (lon - a) * e) / area,
  ];
}

const DRIVEN =
  /^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street)(_link)?$/;
const WALKED = /^(footway|pedestrian|steps)$/;
/** Uma faixa de rua, em metros. */
const LANE = 3.2;
/** A largura da rua sem o número de faixas no mapa, pela importância dela. */
const WIDTHS = { primary: 10, secondary: 8, tertiary: 7 };
/** Três larguras bastam no desenho: cada uma é um traçado. */
const DRAWN = [6, 9, 12];

function widthOf({ highway, lanes }) {
  const width = lanes ? lanes * LANE : (WIDTHS[highway] ?? 6);
  return DRAWN.reduce((best, option) =>
    Math.abs(option - width) < Math.abs(best - width) ? option : best,
  );
}

const lengthOf = line =>
  line
    .slice(1)
    .reduce(
      (sum, [x, y], i) => sum + Math.hypot(x - line[i][0], y - line[i][1]),
      0,
    );

/** O trecho do segmento dentro da janela, ou nada (Liang-Barsky). */
function clip([x1, y1], [x2, y2], [left, top, right, bottom]) {
  let from = 0,
    to = 1;
  for (const [delta, low, high] of [
    [x2 - x1, left - x1, right - x1],
    [y2 - y1, top - y1, bottom - y1],
  ]) {
    if (!delta) {
      if (low > 0 || high < 0) return null;
      continue;
    }
    const [enter, leave] = [low / delta, high / delta].sort((p, q) => p - q);
    from = Math.max(from, enter);
    to = Math.min(to, leave);
  }
  if (from >= to) return null;
  const at = share => [x1 + (x2 - x1) * share, y1 + (y2 - y1) * share];
  return [at(from), at(to)];
}

/** A linha cortada na janela: um pedaço para cada vez que ela entra. */
function inside(line, window) {
  const pieces = [];
  for (let i = 1; i < line.length; i++) {
    const part = clip(line[i - 1], line[i], window);
    if (!part) continue;
    const last = pieces.at(-1)?.at(-1);
    if (last && Math.hypot(last[0] - part[0][0], last[1] - part[0][1]) < 0.01)
      pieces.at(-1).push(part[1]);
    else pieces.push(part);
  }
  return pieces;
}

/** Sem os pontos que mudam a linha em menos de 40 cm (Douglas-Peucker). */
function simplify(line, tolerance = 0.4) {
  const [first, last] = [line[0], line.at(-1)];
  const [dx, dy] = [last[0] - first[0], last[1] - first[1]];
  const length = Math.hypot(dx, dy);
  let farthest = 0,
    index = 0;
  for (let i = 1; i < line.length - 1; i++) {
    const [px, py] = [line[i][0] - first[0], line[i][1] - first[1]];
    const away = length
      ? Math.abs(px * dy - py * dx) / length
      : Math.hypot(px, py);
    if (away > farthest) [farthest, index] = [away, i];
  }
  if (farthest <= tolerance) return [first, last];
  return [
    ...simplify(line.slice(0, index + 1), tolerance).slice(0, -1),
    ...simplify(line.slice(index), tolerance),
  ];
}

function query([left, top, right, bottom]) {
  const corners = [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom],
  ].map(degrees);
  const [lats, lons] = [0, 1].map(axis => corners.map(point => point[axis]));
  const box = [
    Math.min(...lats),
    Math.min(...lons),
    Math.max(...lats),
    Math.max(...lons),
  ]
    .map(value => value.toFixed(5))
    .join(',');
  return [
    '[out:json];',
    '(',
    `  way["highway"~"${DRIVEN.source}"](${box});`,
    `  way["highway"~"${WALKED.source}"]["bridge"](${box});`,
    `  way["railway"~"^(rail|subway|platform)$"](${box});`,
    `  way["building"="train_station"](${box});`,
    ');',
    'out geom;',
  ].join('\n');
}

/** Em que parte do desenho o elemento entra, e com que largura. */
function kindOf({ id, tags = {} }, line) {
  if (tags.tunnel || Number(tags.layer) < 0) return null;
  if (DRIVEN.test(tags.highway)) return ['ruas', { largura: widthOf(tags) }];
  if (tags.railway === 'platform') return ['plataformas'];
  if (tags.railway) return ['trilhos'];
  if (tags.building === 'train_station') return ['estacao'];
  // as pontes curtas são travessias de rua
  if (
    WALKED.test(tags.highway) &&
    lengthOf(line) > 15 &&
    !known.includes(`way/${id} `)
  )
    return ['passarelas'];
  return null;
}

/** Um elemento por linha: o arquivo é para ler e comparar. */
function text(data) {
  const part = value =>
    Array.isArray(value) && typeof value[0] === 'object'
      ? `[\n${value.map(item => `    ${JSON.stringify(item)}`).join(',\n')}\n  ]`
      : JSON.stringify(value);
  const lines = Object.entries(data).map(
    ([key, value]) => `  ${JSON.stringify(key)}: ${part(value)}`,
  );
  return `{\n${lines.join(',\n')}\n}\n`;
}

function main() {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (process.argv.includes('--consulta')) {
    console.log(query(data.janela));
    return;
  }
  const index = process.argv.indexOf('--osm');
  if (index < 0 || !process.argv[index + 1]) {
    console.error(
      'Uso: node scripts/campus-map/import-entorno.cjs --consulta | --osm <arquivo.json>',
    );
    process.exit(1);
  }
  const answer = JSON.parse(fs.readFileSync(process.argv[index + 1], 'utf8'));
  const found = {
    ruas: [],
    trilhos: [],
    plataformas: [],
    passarelas: [],
    estacao: [],
  };
  for (const element of answer.elements) {
    const whole = element.geometry.map(metres);
    const kind = kindOf(element, whole);
    if (!kind) continue;
    const [name, extra] = kind;
    for (const line of inside(whole, data.janela))
      found[name].push({
        osm: `way/${element.id}`,
        ...extra,
        ll: simplify(line).map(point =>
          degrees(point).map(value => Number(value.toFixed(6))),
        ),
      });
  }
  const empty = Object.keys(found).filter(name => !found[name].length);
  if (empty.length) {
    console.error(`Nada na resposta para: ${empty.join(', ')}`);
    process.exit(1);
  }
  const versao = new Date(answer.osm3s.timestamp_osm_base).toLocaleDateString(
    'sv-SE',
    { timeZone: 'America/Sao_Paulo' },
  );
  fs.writeFileSync(file, text({ ...data, versao, ...found }));
  console.log(
    `${Object.entries(found)
      .map(([name, items]) => `${items.length} ${name}`)
      .join(', ')}, de ${versao}.`,
  );
}

main();
