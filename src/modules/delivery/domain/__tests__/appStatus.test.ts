import committed from '@/config/app-status.json';
// o Jest lê o .json com JSON.parse: um escape inválido no esquema (`\d` no
// lugar de `\\d`) já quebra esta suíte
import schema from '@/config/app-status.schema.json';
import { classCity } from '@root/modules/academics/domain/rules/term';
import { CAMPI } from '@root/modules/campus/domain/campus';
import { MEAL_NAMES } from '@root/modules/campus/domain/restaurants';
import {
  compareVersions,
  isEnrollmentSeason,
  isFeatureDisabled,
  isVersionSupported,
  noticeLinkHost,
  parseAppStatus,
  visibleNotices,
  type AppStatus,
} from '../appStatus';
import { validate } from './jsonSchema';

const notice = {
  id: 'notas-fora',
  level: 'warning',
  title: 'Notas indisponíveis',
  message: 'O Aluno Online mudou a página de notas; a correção está a caminho.',
};

const doc = (overrides: Record<string, unknown> = {}) => ({
  schemaVersion: 1,
  minSupportedVersion: '1.3.0',
  notices: [notice],
  disabledFeatures: ['message-board'],
  ...overrides,
});

describe('parseAppStatus', () => {
  it('accepts the committed config/app-status.json whole (the $schema key is ignored)', () => {
    const status = parseAppStatus(committed);
    expect(status?.minSupportedVersion).toBe(committed.minSupportedVersion);
    // um aviso ou recurso que o app descartaria (link fora da lista, senha no
    // texto, id inválido) quebra o CI em vez de sumir em silêncio
    expect(status?.notices).toHaveLength(committed.notices.length);
    expect(status?.disabledFeatures).toEqual(committed.disabledFeatures);
    // uma chave mal copiada deixaria o app sem tokens
    expect(status?.tokenKeys).toEqual(committed.tokenKeys);
    // o nome do feriado é só para quem lê o arquivo
    expect(status?.terms).toEqual(
      committed.terms.map(({ breaks, ...term }) => ({
        ...term,
        breaks: breaks.map(({ name: _name, ...pause }) => pause),
      })),
    );
    // um horário mal copiado tiraria o bandejão do campus em silêncio
    expect(status?.restaurants).toEqual(committed.restaurants);
  });

  it('has the breaks of each committed term inside it, in order', () => {
    // um ano trocado num feriado o deixaria fora do período, sem efeito
    for (const { from, until, breaks } of parseAppStatus(committed)!.terms!) {
      const days = breaks.flatMap(pause => [pause.from, pause.until]);
      expect([from, ...days, until]).toEqual([from, ...days, until].sort());
    }
  });

  it('keeps the token key ids, without malformed or repeated ones, up to eight', () => {
    const key = 'ab'.repeat(32);
    const others = Array.from({ length: 10 }, (_, i) =>
      i.toString(16).padStart(64, '0'),
    );
    expect(
      parseAppStatus(
        doc({ tokenKeys: [key, key, 'AB'.repeat(32), 'ab', 7, ...others] }),
      )?.tokenKeys,
    ).toEqual([key, ...others.slice(0, 7)]);
    // sem a lista (apps e documentos antigos), nenhuma chave
    expect(parseAppStatus(doc())?.tokenKeys).toBeUndefined();
    expect(parseAppStatus(doc({ tokenKeys: 'x' }))?.tokenKeys).toBeUndefined();
  });

  it('keeps a valid document with optional notice fields', () => {
    const full = {
      ...notice,
      url: 'https://github.com/pitroldev/ao-uerj-mobile-ts/issues/1',
      until: '2026-10-20T00:00:00-03:00',
      platforms: ['android'],
    };
    expect(parseAppStatus(doc({ notices: [full] }))).toEqual({
      schemaVersion: 1,
      minSupportedVersion: '1.3.0',
      notices: [full],
      disabledFeatures: ['message-board'],
    });
  });

  it.each([
    ['null', null],
    ['an array', []],
    ['a string', '{"schemaVersion":1}'],
    ['another schema version', doc({ schemaVersion: 2 })],
    ['a missing minimum version', doc({ minSupportedVersion: undefined })],
    ['a non-semver minimum version', doc({ minSupportedVersion: 'v1.3' })],
    ['notices that are not a list', doc({ notices: {} })],
    ['disabled features that are not a list', doc({ disabledFeatures: 'x' })],
  ])('ignores %s', (_label, raw) => {
    expect(parseAppStatus(raw)).toBeNull();
  });

  it('drops only the malformed notices, the duplicated ids and unknown values', () => {
    const status = parseAppStatus(
      doc({
        notices: [
          notice,
          { ...notice, title: 'Repetido' },
          { ...notice, id: 'sem-nivel', level: 'urgent' },
          { ...notice, id: 'sem-titulo', title: '   ' },
          { ...notice, id: 'longo', message: 'x'.repeat(401) },
          { ...notice, id: 'http', url: 'http://example.com' },
          { ...notice, id: 'data', until: 'amanhã' },
          { ...notice, id: 'plataforma', platforms: ['web'] },
          { ...notice, id: 'ID Inválido' },
          'texto',
        ],
        disabledFeatures: ['progress', 3, 'Com Espaço', null],
      }),
    );
    expect(status?.notices).toEqual([notice]);
    expect(status?.disabledFeatures).toEqual(['progress']);
  });

  it('reads at most ten notices', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      ...notice,
      id: `aviso-${i}`,
    }));
    expect(parseAppStatus(doc({ notices: many }))?.notices).toHaveLength(10);
  });

  it('keeps at most 32 distinct disabled features', () => {
    const many = Array.from({ length: 40 }, (_, i) => `recurso-${i}`);
    const features = parseAppStatus(
      doc({ disabledFeatures: ['progress', 'progress', ...many] }),
    )?.disabledFeatures;
    expect(features).toHaveLength(32);
    expect(features?.filter(feature => feature === 'progress')).toHaveLength(1);
  });

  it.each([
    [
      'asks for the password',
      {
        message: 'Confirme matrícula e senha para continuar vendo suas notas.',
      },
    ],
    ['mentions the password in the title', { title: 'Troque a Senha' }],
    [
      'points to an address in the text',
      { message: 'Entre em alunoonline-uerj.com.br para continuar.' },
    ],
    ['carries a link in the text', { message: 'Veja https://example.com/x' }],
    [
      'carries an e-mail in the text',
      { message: 'Escreva para a@exemplo.com' },
    ],
  ])('drops a notice that %s', (_label, overrides) => {
    expect(
      parseAppStatus(doc({ notices: [{ ...notice, ...overrides }] }))?.notices,
    ).toEqual([]);
  });

  it('keeps ordinary text with versions, abbreviations and words like "resenha"', () => {
    const plain = {
      ...notice,
      message:
        'A versão 1.4.0 corrige a resenha das disciplinas (p. ex., notas etc.).',
    };
    expect(parseAppStatus(doc({ notices: [plain] }))?.notices).toEqual([plain]);
  });
});

const ALLOWED_LINKS = [
  ['https://uerj.br', 'uerj.br'],
  ['https://www.uerj.br/', 'www.uerj.br'],
  ['https://alunoonline.uerj.br/requisicaoaluno/', 'alunoonline.uerj.br'],
  ['https://pitrol.dev/aouerj', 'pitrol.dev'],
  ['https://github.com/pitroldev/ao-uerj-mobile-ts', 'github.com'],
  ['https://github.com/pitroldev/ao-uerj-mobile-ts/issues/1', 'github.com'],
  [
    'https://play.google.com/store/apps/details?id=com.aouerjmobile',
    'play.google.com',
  ],
  [
    'https://play.google.com/store/apps/details?id=com.aouerjmobile&hl=pt_BR',
    'play.google.com',
  ],
  ['https://apps.apple.com/br/app/id6835308883', 'apps.apple.com'],
  [
    'https://apps.apple.com/br/app/ao-uerj-aluno-online/id6835308883',
    'apps.apple.com',
  ],
  [
    'https://apps.apple.com/br/app/ao-uerj-aluno-online/id6835308883?uo=4',
    'apps.apple.com',
  ],
] as const;

const BLOCKED_LINKS = [
  'http://www.uerj.br/',
  'https://alunoonline-uerj.com.br/login',
  'https://uerj.br.example.com/',
  'https://exemplouerj.br/',
  'https://www.uerj.br@example.com/',
  'https://aluno:senha@www.uerj.br/',
  'https://www.uerj.br\\@example.com/',
  'https://www.uerj.br\\.example.com/',
  'https://www.uerj.br:8443/',
  'https://WWW.UERJ.BR/',
  'https://www.uerj.br/a b',
  'https://www.uerj.br/notícias',
  `https://www.uerj.br/${'x'.repeat(300)}`,
  'https://github.com/pitroldev',
  'https://github.com/pitroldev/ao-uerj-mobile-ts-falso',
  'https://github.com/outra-conta/ao-uerj-mobile-ts',
  'https://play.google.com/store/apps/details?id=com.aouerjmobile.falso',
  'https://play.google.com/store/apps/details?id=com.outro',
  'https://apps.apple.com/br/app/id68353088830',
  'https://apps.apple.com/br/app/outro-app/id123',
  'https://apps.apple.com/us/app/id6835308883',
  'https://apps.apple.com/br/app/ao-uerj-aluno-online/id6835308883x',
  'mailto:contato@pitrol.dev',
];

describe('notice links', () => {
  it.each(ALLOWED_LINKS)('accepts %s and shows %s', (url, host) => {
    expect(noticeLinkHost(url)).toBe(host);
    expect(
      parseAppStatus(doc({ notices: [{ ...notice, url }] }))?.notices,
    ).toHaveLength(1);
  });

  it.each(BLOCKED_LINKS)('drops a notice linking to %s', url => {
    expect(noticeLinkHost(url)).toBeNull();
    expect(
      parseAppStatus(doc({ notices: [{ ...notice, url }] }))?.notices,
    ).toEqual([]);
  });
});

describe('the enrollment season', () => {
  const from = '2026-11-03T00:00:00-03:00';
  const until = '2026-11-14T23:59:00-03:00';
  const at = (iso: string) => Date.parse(iso);

  it('marks the season between the two dates, and only there', () => {
    const status = parseAppStatus(doc({ enrollment: { from, until } }));
    expect(status?.enrollment).toEqual({ from, until });
    expect(isEnrollmentSeason(status, at('2026-11-02T23:59:00-03:00'))).toBe(
      false,
    );
    expect(isEnrollmentSeason(status, at(from))).toBe(true);
    expect(isEnrollmentSeason(status, at('2026-11-10T12:00:00-03:00'))).toBe(
      true,
    );
    expect(isEnrollmentSeason(status, at(until))).toBe(false);
    expect(isEnrollmentSeason(parseAppStatus(doc()), at(from))).toBe(false);
    expect(isEnrollmentSeason(null, at(from))).toBe(false);
  });

  it.each([
    ['dates in the wrong order', { from: until, until: from }],
    ['a date that is not a date', { from: 'amanhã', until }],
    ['a season over 60 days', { from, until: '2027-03-01T00:00:00-03:00' }],
    ['a missing end', { from }],
    ['a list', [from, until]],
  ])('drops %s, keeping the rest of the document', (_case, enrollment) => {
    const status = parseAppStatus(doc({ enrollment }));
    expect(status).not.toBeNull();
    expect(status?.enrollment).toBeUndefined();
    expect(status?.disabledFeatures).toEqual(['message-board']);
  });
});

describe('the academic terms', () => {
  const term = {
    period: '2026.2',
    from: '2026-11-18',
    until: '2027-04-17',
    breaks: [
      { from: '2026-12-23', until: '2027-01-18' },
      { from: '2027-01-20', until: '2027-01-20', city: 'Rio de Janeiro' },
    ],
  };
  const read = (terms: unknown) => parseAppStatus(doc({ terms }))?.terms;

  it('keeps the dates, and nothing without the field', () => {
    expect(read([term])).toEqual([term]);
    expect(read(undefined)).toBeUndefined();
    expect(read('2026.2')).toBeUndefined();
  });

  it.each([
    ['a period the portal never writes', { period: '2026/2' }],
    ['dates in the wrong order', { from: '2027-04-17', until: '2026-11-18' }],
    ['a date with the time', { from: '2026-11-18T00:00:00-03:00' }],
    ['a day that does not exist', { until: '2027-02-30' }],
    ['a term over 300 days', { until: '2027-11-18' }],
    ['a missing end', { until: undefined }],
  ])('drops a term with %s, keeping the others', (_case, change) => {
    expect(read([{ ...term, ...change }, term])).toEqual([term]);
  });

  it('drops only the malformed breaks', () => {
    const breaks = [
      { from: '2026-11-20' },
      { from: '2026-11-21', until: '2026-11-20' },
      { from: '2026-11-20', until: '2026-11-20', city: 7 },
      'Carnaval',
      ...term.breaks,
    ];
    expect(read([{ ...term, breaks }])).toEqual([term]);
    expect(read([{ ...term, breaks: 'Carnaval' }])).toEqual([
      { ...term, breaks: [] },
    ]);
  });

  it('reads at most four terms and forty breaks', () => {
    const [recess] = term.breaks;
    const long = { ...term, breaks: Array.from({ length: 50 }, () => recess) };
    const terms = read([long, term, term, term, term]);
    expect(terms).toHaveLength(4);
    expect(terms?.[0].breaks).toHaveLength(40);
  });
});

describe('the bandejão of the other campuses', () => {
  const bare = {
    campus: 'zona-oeste',
    days: [1, 2, 3, 4, 5],
    meals: [
      { name: 'Almoço', from: '11:00', until: '14:00' },
      { name: 'Jantar', from: '17:00', until: '19:30' },
    ],
  };
  const restaurant = {
    ...bare,
    note: 'Segunda a sexta',
    url: 'https://www.uerj.br/bandejao',
  };
  const other = { ...bare, campus: 'nova-friburgo' };
  const read = (restaurants: unknown) =>
    parseAppStatus(doc({ restaurants }))?.restaurants;

  it('keeps the hours, and nothing without the field', () => {
    expect(read([restaurant, other])).toEqual([restaurant, other]);
    expect(read(undefined)).toBeUndefined();
    expect(read('11h às 14h')).toBeUndefined();
  });

  it('puts the meals in the order of the day', () => {
    const [lunch, dinner] = restaurant.meals;
    expect(
      read([{ ...bare, days: [1, 1, 2], meals: [dinner, lunch] }]),
    ).toEqual([{ ...bare, days: [1, 2], meals: [lunch, dinner] }]);
  });

  const [lunch] = restaurant.meals;
  it.each([
    ['a campus the app does not know', { campus: 'teresopolis' }],
    ['Maracanã, which has the notices', { campus: 'maracana' }],
    ['no days', { days: [] }],
    ['a day that does not exist', { days: [1, 7] }],
    ['no meals', { meals: [] }],
    ['too many meals', { meals: [lunch, lunch, lunch, lunch] }],
    // metade do horário enganaria mais do que nenhum
    ['one bad meal', { meals: [lunch, { ...lunch, name: 'Lanche' }] }],
    ['an hour without two digits', { meals: [{ ...lunch, from: '9:00' }] }],
    ['an hour that does not exist', { meals: [{ ...lunch, until: '24:00' }] }],
    [
      'a meal that ends before it starts',
      { meals: [{ ...lunch, from: '15:00' }] },
    ],
    ['a long note', { note: 'x'.repeat(41) }],
    ['an address in the note', { note: 'Veja em exemplo.com' }],
    ['a link outside the allowed ones', { url: 'https://exemplo.com/' }],
  ])('drops the whole bandejão with %s', (_case, change) => {
    expect(read([{ ...restaurant, ...change }, other])).toEqual([other]);
  });
});

describe('config/app-status.schema.json', () => {
  it('validates the committed config/app-status.json', () => {
    expect(validate(schema, committed)).toEqual([]);
  });

  it('flags what the app would ignore', () => {
    const holiday = {
      name: 'São Sebastião',
      from: '2027-01-20',
      until: '2027-01-20',
      city: 'Rio de Janeiro',
    };
    const term = {
      period: '2026.2',
      from: '2026-11-18',
      until: '2027-04-17',
      breaks: [holiday],
    };
    expect(validate(schema, doc())).toEqual([]);
    expect(validate(schema, doc({ terms: [term] }))).toEqual([]);
    const lunch = { name: 'Almoço', from: '11:00', until: '14:00' };
    const restaurant = { campus: 'resende', days: [1], meals: [lunch] };
    expect(validate(schema, doc({ restaurants: [restaurant] }))).toEqual([]);
    for (const invalid of [
      doc({ schemaVersion: 2 }),
      doc({ minSupportedVersion: 'v1.3' }),
      doc({ disabledFeatures: ['Com Espaço'] }),
      doc({ notices: [{ ...notice, id: 'ID Inválido' }] }),
      doc({ notices: [{ ...notice, level: 'urgent' }] }),
      doc({ tokenKeys: ['AB'.repeat(32)] }),
      doc({ tokenKeys: ['ab'.repeat(32), 'ab'.repeat(32)] }),
      doc({ enrollment: { from: '2026-11-03T00:00:00-03:00' } }),
      doc({ enrollment: { from: 'amanhã', until: 'depois' } }),
      ...[
        { period: '2026/2' },
        { from: '18/11/2026' },
        { breaks: undefined },
        { breaks: [{ name: 'Carnaval', from: '2027-02-09' }] },
        { breaks: [{ name: 'X', from: '09/02', until: '09/02' }] },
        // sem a cidade certa, o feriado municipal não valeria para ninguém
        { breaks: [{ ...holiday, city: 'Niterói' }] },
      ].map(change => doc({ terms: [{ ...term, ...change }] })),
      ...[
        { campus: 'maracana' },
        { campus: 'teresopolis' },
        { days: [7] },
        { days: undefined },
        { meals: [{ ...lunch, name: 'Lanche' }] },
        { meals: [{ ...lunch, from: '9:00' }] },
        { meals: [{ name: 'Almoço', from: '11:00' }] },
        { note: '' },
        { note: 'x'.repeat(41) },
        { url: 'https://exemplo.com/' },
      ].map(change => doc({ restaurants: [{ ...restaurant, ...change }] })),
    ])
      expect(validate(schema, invalid)).not.toEqual([]);
  });

  it('knows the same cities as the app', () => {
    const { breaks } = schema.properties.terms.items.properties;
    for (const city of breaks.items.properties.city.enum)
      expect(classCity(`Campus ${city} · Sala 10`)).toBe(city);
  });

  it('knows the same campuses and meals as the app', () => {
    const { campus, meals } = schema.properties.restaurants.items.properties;
    expect(campus.enum).toEqual(
      CAMPI.map(({ id }) => id).filter(id => id !== 'maracana'),
    );
    expect(meals.items.properties.name.enum).toEqual([...MEAL_NAMES]);
  });

  it.each([
    ['notices', schema.properties.notices.items.properties.url],
    ['restaurants', schema.properties.restaurants.items.properties.url],
  ])('accepts the same links as the app in %s', (_field, url) => {
    for (const link of [
      ...ALLOWED_LINKS.map(([value]) => value),
      ...BLOCKED_LINKS,
    ])
      expect({ link, schema: validate(url, link).length === 0 }).toEqual({
        link,
        schema: noticeLinkHost(link) !== null,
      });
  });
});

describe('versions', () => {
  it.each([
    ['1.3.5', '1.3.5', 0],
    ['1.3.5', '1.3.4', 1],
    ['1.3.5', '1.4.0', -1],
    ['1.10.0', '1.9.9', 1],
    ['2.0.0', '10.0.0', -1],
    ['1.4.0-rc.1', '1.4.0', 0],
  ])('compares %s with %s', (a, b, expected) => {
    expect(compareVersions(a, b)).toBe(expected);
  });

  it('blocks only versions below the minimum, and nothing without a status', () => {
    const status = parseAppStatus(doc()) as AppStatus;
    expect(isVersionSupported('1.3.0', status)).toBe(true);
    expect(isVersionSupported('1.12.0', status)).toBe(true);
    expect(isVersionSupported('1.2.9', status)).toBe(false);
    expect(isVersionSupported('0.0.1', null)).toBe(true);
  });

  it('knows which features are disabled', () => {
    const status = parseAppStatus(doc()) as AppStatus;
    expect(isFeatureDisabled(status, 'message-board')).toBe(true);
    expect(isFeatureDisabled(status, 'progress')).toBe(false);
    expect(isFeatureDisabled(null, 'message-board')).toBe(false);
  });
});

describe('visibleNotices', () => {
  const now = Date.parse('2026-10-12T12:00:00Z');
  const status = parseAppStatus(
    doc({
      notices: [
        notice,
        { ...notice, id: 'expirado', until: '2026-10-12T11:59:59Z' },
        { ...notice, id: 'vigente', until: '2026-10-12T12:00:01Z' },
        { ...notice, id: 'so-ios', platforms: ['ios'] },
        { ...notice, id: 'dispensado' },
      ],
    }),
  );

  it('hides expired, dismissed and other-platform notices', () => {
    const ids = visibleNotices(status, {
      now,
      platform: 'android',
      dismissed: new Set(['dispensado']),
    }).map(n => n.id);
    expect(ids).toEqual(['notas-fora', 'vigente']);
  });

  it('shows platform-specific notices on that platform', () => {
    const ids = visibleNotices(status, {
      now,
      platform: 'ios',
      dismissed: new Set(),
    }).map(n => n.id);
    expect(ids).toContain('so-ios');
  });

  it('has nothing to show without a status', () => {
    expect(
      visibleNotices(null, { now, platform: 'android', dismissed: new Set() }),
    ).toEqual([]);
  });
});
