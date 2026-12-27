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

describe('importing São Gonçalo from OpenStreetMap', () => {
  const source = path.join(root, 'scripts/campus-map');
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

  /** Roda numa cópia: o importador grava no `data` ao lado dele. */
  function run(answer) {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'ao-uerj-mapa-'));
    try {
      const script = path.join(folder, 'import-sao-goncalo.cjs');
      const file = path.join(folder, 'data/sao-goncalo.json');
      fs.mkdirSync(path.dirname(file));
      fs.copyFileSync(path.join(source, 'import-sao-goncalo.cjs'), script);
      fs.writeFileSync(file, original);
      const args = answer ? ['--osm', path.join(folder, 'osm.json')] : [];
      if (answer) fs.writeFileSync(args[1], JSON.stringify(answer));
      const result = spawnSync(
        process.execPath,
        [script, ...(answer ? args : ['--consulta'])],
        { encoding: 'utf8' },
      );
      return { ...result, written: fs.readFileSync(file, 'utf8') };
    } finally {
      fs.rmSync(folder, { recursive: true });
    }
  }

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
