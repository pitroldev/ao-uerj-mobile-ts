const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { describe, test } = require('node:test');

const root = path.resolve(__dirname, '../..');

test('the bundled campus atlases match their source geometry without rewriting it', () => {
  const files = ['atlas.json', 'sao-goncalo.json'].map(name =>
    path.join(root, 'src/adapters/outbound/campus-map', name),
  );
  const state = () =>
    files.map(file => [fs.readFileSync(file), fs.statSync(file).mtimeMs]);
  const before = state();
  const result = spawnSync(
    process.execPath,
    [path.join(root, 'scripts/generate-campus-map.cjs'), '--check'],
    { cwd: root, encoding: 'utf8' },
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.deepEqual(state(), before);
});

test('the distributable GeoJSON uses the same original lake symbol as the app', () => {
  const scheme = require('../campus-map/data/esquema-pavilhao.json');
  const atlas = require('../../src/adapters/outbound/campus-map/atlas.json');
  const geo = JSON.parse(
    fs.readFileSync(
      path.join(root, 'scripts/campus-map/data/pavilhao-e-campus.geojson'),
      'utf8',
    ),
  );
  const feature = geo.features.find(
    item => item.properties.id === 'lago-dos-peixinhos',
  );
  assert.equal(feature.properties.representacao, 'simbolo-esquematico');
  assert.equal(feature.properties.origem_geometria, 'simbolo-proprio');
  assert.equal('area_m2' in feature.properties, false);
  assert.equal('dimensoes' in feature.properties, false);
  assert.doesNotMatch(JSON.stringify(feature), /Mosaico_|465538619/);

  const ring = atlas.shapes.find(item => item.id === feature.properties.id)
    .rings[0];
  const [a, b, c] = scheme.referencial.para_wgs84.lon;
  const [d, e, f] = scheme.referencial.para_wgs84.lat;
  const projected = [...ring, ring[0]].map(([x, y]) =>
    [a + b * x + c * y, d + e * x + f * y].map(
      value => Math.round(value * 1e7) / 1e7,
    ),
  );
  assert.deepEqual(feature.geometry.coordinates[0], projected);
});

const source = path.join(root, 'scripts/campus-map');

/**
 * Roda um importador numa cópia: ele grava no `data` ao lado dele. Sem
 * resposta da Overpass, pede a consulta.
 */
function runImporter(name, files, answer) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'ao-uerj-mapa-'));
  try {
    const script = path.join(folder, name);
    fs.mkdirSync(path.join(folder, 'data'));
    fs.copyFileSync(path.join(source, name), script);
    for (const file of files)
      fs.copyFileSync(
        path.join(source, 'data', file),
        path.join(folder, 'data', file),
      );
    const args = answer ? ['--osm', path.join(folder, 'osm.json')] : [];
    if (answer) fs.writeFileSync(args[1], JSON.stringify(answer));
    const result = spawnSync(
      process.execPath,
      [script, ...(answer ? args : ['--consulta'])],
      { encoding: 'utf8' },
    );
    return {
      ...result,
      written: fs.readFileSync(path.join(folder, 'data', files[0]), 'utf8'),
    };
  } finally {
    fs.rmSync(folder, { recursive: true });
  }
}

describe('importing São Gonçalo from OpenStreetMap', () => {
  const original = fs.readFileSync(
    path.join(source, 'data/sao-goncalo.json'),
    'utf8',
  );
  const data = JSON.parse(original);
  const features = [
    data.contorno,
    ...data.ruas,
    ...data.caminhos,
    data.estacionamento,
    data.quadra,
    ...data.predios,
    ...data.lugares.filter(place => place.osm),
  ];
  const geometry = points => points.map(([lat, lon]) => ({ lat, lon }));

  /** A resposta da Overpass com a mesma geometria que já está no arquivo. */
  const elements = features.map(({ osm, ll }) => {
    const [type, id] = osm.split('/');
    const element = { type, id: Number(id) };
    if (type === 'node') return { ...element, lat: ll[0], lon: ll[1] };
    if (type === 'way') return { ...element, geometry: geometry(ll) };
    // o contorno vem em trechos, e nem todos no mesmo sentido
    const middle = Math.floor(ll.length / 2);
    const members = [ll.slice(0, middle + 1), ll.slice(middle).reverse()];
    return {
      ...element,
      members: members.map(part => ({
        role: 'outer',
        geometry: geometry(part),
      })),
    };
  });

  const run = answer =>
    runImporter('import-sao-goncalo.cjs', ['sao-goncalo.json'], answer);

  test('asks for every element the file uses, and only those', () => {
    const { status, stdout, written } = run();
    assert.equal(status, 0);
    const asked = [...stdout.matchAll(/(node|way|relation)\(id:([\d,]+)\)/g)];
    assert.deepEqual(
      new Set(
        asked.flatMap(([, type, ids]) =>
          ids.split(',').map(id => `${type}/${id}`),
        ),
      ),
      new Set(features.map(({ osm }) => osm)),
    );
    assert.equal(written, original);
  });

  test('changes only the date when the geometry is the same', () => {
    const { status, stderr, written } = run({
      osm3s: { timestamp_osm_base: '2027-03-01T10:00:00Z' },
      elements,
    });
    assert.equal(status, 0, stderr);
    assert.equal(
      written.replaceAll('\r\n', '\n'),
      original.replaceAll('\r\n', '\n').replace(data.versao, '2027-03-01'),
    );
  });

  test('stops, without writing, when an element is missing', () => {
    const { status, stderr, written } = run({
      osm3s: { timestamp_osm_base: '2027-03-01T10:00:00Z' },
      elements: elements.slice(1),
    });
    assert.equal(status, 1);
    assert.match(stderr, new RegExp(data.contorno.osm));
    assert.equal(written, original);
  });
});

describe('importing the surroundings of Maracanã from OpenStreetMap', () => {
  const scheme = require('../campus-map/data/esquema-pavilhao.json');
  const original = fs.readFileSync(
    path.join(source, 'data/entorno-maracana.json'),
    'utf8',
  );
  const [left, top, right] = JSON.parse(original).janela;
  const [a, b, c] = scheme.referencial.para_wgs84.lon;
  const [d, e, f] = scheme.referencial.para_wgs84.lat;
  /** Um caminho em metros, como a Overpass o entrega. */
  const way = (id, tags, points) => ({
    type: 'way',
    id,
    tags,
    geometry: points.map(([x, y]) => ({
      lat: d + e * x + f * y,
      lon: a + b * x + c * y,
    })),
  });
  const everything = [
    way(1, { highway: 'residential' }, [
      [0, 200],
      [50, 200.2],
      [100, 200],
    ]),
    way(2, { highway: 'primary', lanes: '4' }, [
      [left - 100, 0],
      [left + 40, 0],
    ]),
    way(3, { highway: 'secondary', tunnel: 'yes' }, [
      [0, 0],
      [100, 0],
    ]),
    way(4, { railway: 'rail' }, [
      [0, 300],
      [90, 300],
    ]),
    way(5, { railway: 'platform' }, [
      [0, 310],
      [90, 310],
    ]),
    way(6, { highway: 'footway', bridge: 'yes' }, [
      [0, 250],
      [60, 250],
    ]),
    way(7, { highway: 'footway', bridge: 'yes' }, [
      [0, 260],
      [10, 260],
    ]),
    way(8, { building: 'train_station' }, [
      [0, 300],
      [90, 300],
      [90, 310],
      [0, 300],
    ]),
    way(9, { highway: 'residential' }, [
      [right + 10, top],
      [right + 90, top],
    ]),
  ];
  const run = elements =>
    runImporter(
      'import-entorno.cjs',
      [
        'entorno-maracana.json',
        'esquema-pavilhao.json',
        'pavilhao-e-campus.geojson',
      ],
      elements && {
        osm3s: { timestamp_osm_base: '2027-03-01T10:00:00Z' },
        elements,
      },
    );

  test('asks for the streets, the tracks, the footbridges and the station', () => {
    const { status, stdout, written } = run();
    assert.equal(status, 0);
    for (const wanted of [
      '"highway"~',
      '"bridge"',
      '"railway"~',
      'train_station',
    ])
      assert.ok(stdout.includes(wanted), wanted);
    assert.equal(written, original);
  });

  test('keeps what is drawn inside the window, by width, and the names', () => {
    const { status, stderr, written } = run(everything);
    assert.equal(status, 0, stderr);
    const data = JSON.parse(written);
    const before = JSON.parse(original);
    assert.equal(data.versao, '2027-03-01');
    assert.deepEqual(data.rotulos, before.rotulos);
    assert.deepEqual(data.janela, before.janela);
    // sem o túnel, a travessia curta e a rua de fora da janela
    const ids = name => data[name].map(({ osm }) => osm);
    assert.deepEqual(ids('ruas'), ['way/1', 'way/2']);
    assert.deepEqual(ids('passarelas'), ['way/6']);
    assert.deepEqual(ids('trilhos'), ['way/4']);
    assert.deepEqual(ids('plataformas'), ['way/5']);
    assert.deepEqual(ids('estacao'), ['way/8']);
    assert.deepEqual(
      data.ruas.map(({ largura }) => largura),
      [6, 12],
    );
    // o ponto que quase não muda a linha sai, e a rua acaba na janela
    assert.equal(data.ruas[0].ll.length, 2);
    const [lat, lon] = data.ruas[1].ll[0];
    assert.ok(Math.abs(lat - (d + e * left)) < 2e-6, `${lat}`);
    assert.ok(Math.abs(lon - (a + b * left)) < 2e-6, `${lon}`);
  });

  test('stops, without writing, when a whole kind is missing', () => {
    const { status, stderr, written } = run(
      everything.filter(({ tags }) => tags.railway !== 'rail'),
    );
    assert.equal(status, 1);
    assert.match(stderr, /trilhos/);
    assert.equal(written, original);
  });
});
