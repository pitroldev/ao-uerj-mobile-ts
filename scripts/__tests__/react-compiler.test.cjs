const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const babel = require('@babel/core');

const root = path.resolve(__dirname, '../..');

/**
 * Files the compiler may skip, and why. A skipped component still works, but
 * loses the automatic memoization without any warning in the build.
 */
const ALLOWED = {
  'src/pages/CampusMap/useMapCamera.ts':
    'the gesture callbacks read refs; the hook is memoized by hand',
};

/** What the React Compiler gives up on in a source: `line: reason`. */
function skippedIn(source, filename) {
  const skipped = new Set();
  babel.transformSync(source, {
    filename,
    configFile: false,
    babelrc: false,
    code: false,
    parserOpts: {
      plugins: ['typescript', ...(filename.endsWith('x') ? ['jsx'] : [])],
    },
    plugins: [
      [
        'babel-plugin-react-compiler',
        {
          logger: {
            logEvent(_file, event) {
              if (!/Error|Skip/.test(event.kind)) return;
              const reason =
                event.detail?.reason ??
                event.reason ??
                event.data ??
                event.kind;
              skipped.add(`${event.fnLoc?.start.line ?? '?'}: ${reason}`);
            },
          },
        },
      ],
    ],
  });
  return [...skipped];
}

function sources(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory())
      return /^(__tests__|test-utils)$/.test(entry.name) ? [] : sources(file);
    return /\.tsx?$/.test(entry.name) && !/\.(d|test)\.tsx?$/.test(entry.name)
      ? [file]
      : [];
  });
}

test('the check sees a component that the compiler skips', () => {
  const component = body =>
    `export function Card({ send }) {
      const press = async () => { ${body} };
      return <Button onPress={press} />;
    }`;
  assert.equal(
    skippedIn(component('try { await send(); } finally { done(); }'), 'a.tsx')
      .length,
    1,
  );
  assert.deepEqual(
    skippedIn(component('await send().finally(() => done());'), 'a.tsx'),
    [],
  );
});

test('the React Compiler compiles every component and hook', () => {
  const skipped = {};
  for (const file of sources(path.join(root, 'src'))) {
    const source = fs.readFileSync(file, 'utf8');
    // no JSX and no hook: nothing for the compiler to do
    if (file.endsWith('.ts') && !/\buse[A-Z]/.test(source)) continue;
    const reasons = skippedIn(source, file);
    if (reasons.length)
      skipped[path.relative(root, file).replace(/\\/g, '/')] = reasons;
  }
  const unexpected = Object.entries(skipped)
    .filter(([file]) => !(file in ALLOWED))
    .flatMap(([file, reasons]) => reasons.map(reason => `${file}:${reason}`));
  assert.deepEqual(
    unexpected,
    [],
    'Skipped by the React Compiler. For a try block, use src/shared/attempt.ts.',
  );
  assert.deepEqual(
    Object.keys(ALLOWED).filter(file => !(file in skipped)),
    [],
    'Now compiled: remove it from ALLOWED.',
  );
});
