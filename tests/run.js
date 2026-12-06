// Ejecutar con: node tests/run.js
const assert = require('node:assert/strict');
const { buildLayout } = require('../js/layout.js');
const { scoreQuestion, scoreSheet } = require('../js/scoring.js');
const { toDelimited } = require('../js/csv.js');
const { scanImage, interpret } = require('../js/scanner.js');
const groupsOf = (L) => L.ans.cols.map((c) => [c.qStart, c.qEnd]);
const { renderPhoto, rng } = require('./synth.js');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('FALLA ' + name + '\n' + (e.stack || e)); }
}

// ---------- puntaje ----------
test('una correcta: da el puntaje completo', () => {
  assert.equal(scoreQuestion([1], { correct: [1], points: 2 }, 1).earned, 2);
});
test('una correcta + una incorrecta con penalización 1: 0', () => {
  assert.equal(scoreQuestion([1, 2], { correct: [1], points: 2 }, 1).earned, 0);
});
test('sin penalización, la incorrecta no resta', () => {
  assert.equal(scoreQuestion([1, 2], { correct: [1], points: 2 }, 0).earned, 2);
});
test('varias correctas: el puntaje se reparte', () => {
  const k = { correct: [0, 2, 3], points: 3 };
  assert.equal(scoreQuestion([0], k, 1).earned, 1);
  assert.equal(scoreQuestion([0, 2], k, 1).earned, 2);
  assert.equal(scoreQuestion([0, 2, 3], k, 1).earned, 3);
});
test('varias correctas con penalización parcial', () => {
  const k = { correct: [0, 1], points: 2 };
  // 2 correctas (2) - 1 incorrecta * 0.5 * 1 = 1.5
  assert.equal(scoreQuestion([0, 1, 3], k, 0.5).earned, 1.5);
});
test('marcar todo no da el puntaje completo con penalización', () => {
  const k = { correct: [0, 1], points: 2 };
  assert.equal(scoreQuestion([0, 1, 2, 3], k, 1).earned, 0);
});
test('nunca baja de 0', () => {
  assert.equal(scoreQuestion([1, 2, 3], { correct: [0], points: 1 }, 1).earned, 0);
});
test('pregunta sin marcar: 0', () => {
  assert.equal(scoreQuestion([], { correct: [0], points: 1 }, 1).earned, 0);
});
test('pregunta anulada: puntaje completo a todos', () => {
  assert.equal(scoreQuestion([], { correct: [], points: 1 }, 1).earned, 1);
});
test('total y máximo', () => {
  const key = [{ correct: [0], points: 1 }, { correct: [1, 2], points: 2 }];
  const r = scoreSheet([[0], [1]], key, 1);
  assert.equal(r.total, 2);
  assert.equal(r.max, 3);
});
test('sin errores de punto flotante', () => {
  const k = { correct: [0, 1, 2], points: 1 };
  assert.equal(scoreQuestion([0, 1, 2], k, 1).earned, 1);
  assert.equal(scoreSheet([[0, 1]], [k], 1).total, 0.666667);
});

// ---------- descuento libre (0 a 1) y formato de números ----------
test('descuento libre: el caso de la pregunta 8 (correctas B y C, marcó A–E) según el valor', () => {
  const k = { correct: [1, 2], points: 1 };
  const all = [0, 1, 2, 3, 4];
  assert.equal(scoreQuestion(all, k, 1).earned, 0);
  assert.equal(scoreQuestion(all, k, 0.5).earned, 0.25);
  assert.equal(scoreQuestion(all, k, 0.33).earned, 0.505);
  assert.equal(scoreQuestion(all, k, 0.25).earned, 0.625);
  assert.equal(scoreQuestion(all, k, 0).earned, 1); // sin descuento, marcar todo da el máximo (se avisa en pantalla)
});
test('descuento: las incorrectas solo restan por las marcas que exceden la cantidad de correctas (regla del 24/10 y criterio del autor)', () => {
  const q = (c) => ({ correct: c, points: 1 });
  // Valores declarados por el autor el 2026-11-09 para su corrección a mano (descuento 0,33, pregunta de 1 punto).
  assert.equal(scoreQuestion([0, 2], q([0, 1]), 0.33).earned, 0.5); // 2 marcas con 2 correctas: la incorrecta no resta
  assert.equal(scoreQuestion([0, 2], q([0]), 0.33).earned, 0.67); // 1 correcta, marcó A y C
  assert.equal(scoreQuestion([0, 1, 2], q([0, 1]), 0.33).earned, 0.835); // 3 marcas con 2 correctas
  assert.equal(scoreQuestion([0, 1, 2, 3], q([0, 1, 2]), 0.33).earned, 0.89); // las 4 con 3 correctas
  // Diferencia abierta: el autor declaró 0,5 para las 4 con 2 correctas; la regla da 0,67.
  assert.equal(scoreQuestion([0, 1, 2, 3], q([0, 1]), 0.33).earned, 0.67);
  assert.equal(scoreQuestion([2], q([0, 1]), 0.33).earned, 0); // solo una incorrecta
  assert.equal(scoreQuestion([0, 1, 2, 3, 4], q([0, 1, 2, 3, 4]), 0.33).earned, 1); // clave con todas
  assert.equal(scoreQuestion([0, 1, 2, 3, 4], q([0, 1]), 0).earned, 1); // sin descuento, marcar todo da el máximo
  assert.equal(scoreQuestion([0, 1, 2, 3, 4], q([0, 1]), 1).earned, 0); // con descuento 1, las tres de más anulan los dos aciertos
});
test('descuento libre: más descuento nunca da más puntaje', () => {
  const k = { correct: [0, 2], points: 2 };
  for (const marked of [[0], [0, 1], [0, 2, 3], [0, 1, 2, 3, 4], [1, 3]]) {
    let prev = Infinity;
    for (const f of [0, 0.1, 0.25, 0.33, 0.5, 0.75, 1]) {
      const e = scoreQuestion(marked, k, f).earned;
      assert.ok(e <= prev + 1e-9, `${marked} con ${f}`);
      prev = e;
    }
  }
});
test('formato: hasta 3 decimales, sin ceros de más y con coma si se pide', () => {
  const { formatNumber } = require('../js/csv.js');
  assert.equal(formatNumber(4.666667, true), '4,667');
  assert.equal(formatNumber(0.5, true), '0,5');
  assert.equal(formatNumber(10, true), '10');
  assert.equal(formatNumber(0.666667, false), '0.667');
  assert.equal(formatNumber(0.505, true), '0,505');
});
test('versión: los archivos de index.html llevan el número de versión actual (correr: node tools/version.js)', () => {
  const V = require('../tools/version.js');
  const now = V.compute();
  const declared = V.declared();
  assert.ok(declared.length >= 10, 'index.html debería versionar sus archivos');
  assert.deepEqual([...new Set(declared)], [now], 'cambió el código sin actualizar la versión');
  assert.match(require('fs').readFileSync(require('path').join(__dirname, '../js/version.js'), 'utf8'), new RegExp(now));
});

// ---------- csv ----------
test('csv escapa separadores y comillas', () => {
  assert.equal(toDelimited([['a;b', 'c"d', 'e']], ';'), '"a;b";"c""d";e\r\n');
});

test('csv: neutraliza fórmulas (=, +, -, @, tab, retorno) y no toca números ni texto normal', () => {
  const peligrosos = ['=1+1', '=HYPERLINK("https://ejemplo.invalid","clic")', '+cmd', '-cmd', '@SUMA(A1)', '\t=1', '\r=1'];
  for (const v of peligrosos) {
    const salida = toDelimited([[v]], ';');
    assert.ok(!/^[=+\-@\t\r]/.test(salida.replace(/^"/, '')), 'sin neutralizar: ' + JSON.stringify(v));
    assert.ok(salida.replace(/^"/, '').startsWith("'"), 'falta la comilla: ' + JSON.stringify(v));
  }
  // Se neutraliza antes de poner comillas por separador.
  assert.equal(toDelimited([['=a;b']], ';'), '"\'=a;b"\r\n');
  // Lo legítimo queda igual.
  assert.equal(toDelimited([['1234567', 'Ana Pérez', '7,5', '-0,33', '0.5', 12, null, '', 'AB', "O'Brien"]], ';'), '1234567;Ana Pérez;7,5;-0,33;0.5;12;;;AB;O\'Brien\r\n');
});

// ---------- datos que vienen de afuera (Drive) ----------
const { cleanRemote, safeImageUrl, isSafeId } = require('../js/sanitize.js');
const okRemote = () => ({
  examId: 'abc123', examCreatedAt: 5, cfgUpdatedAt: 7, cfgHash: 'h', deleted: { x1: 9 },
  cfg: { title: 'Parcial de prueba', numQuestions: 2, numOptions: 4, regDigits: 7, modalidades: ['A', 'B'], penalty: 0.33, threshold: 0.18, thrVersion: 5, sheet: { logo: '' } },
  key: [{ correct: [0], points: 1 }, { correct: [1, 2], points: 2 }],
  sheets: [{ id: 'h1', nombre: 'Ana de prueba', registro: '1234567', modalidad: 0, answers: [[0], [1, 2]], photoId: 'Fx-_9', crops: { name: 'data:image/jpeg;base64,AAAA', reg: 'data:image/jpeg;base64,BBBB==' }, createdAt: 1, updatedAt: 2 }],
});
test('sanitize: unos datos de Drive normales pasan y quedan iguales', () => {
  const c = cleanRemote(okRemote());
  assert.ok(c);
  assert.deepEqual(c.sheets[0].answers, [[0], [1, 2]]);
  assert.equal(c.sheets[0].crops.name, 'data:image/jpeg;base64,AAAA');
  assert.equal(c.sheets[0].photoId, 'Fx-_9');
  assert.deepEqual(c.deleted, { x1: 9 });
});
test('sanitize: una imagen que no es data:image en base64 se descarta (no se puede cerrar el atributo src)', () => {
  assert.equal(safeImageUrl('data:image/jpeg;base64,AAAA'), 'data:image/jpeg;base64,AAAA');
  for (const mal of ['javascript:alert(1)', 'https://ejemplo.invalid/x.png', 'data:image/jpeg;base64,AA"onerror="x', 'data:text/html;base64,AAAA', 'x" onerror="y', '', null, 5]) {
    assert.equal(safeImageUrl(mal), '', 'pasó: ' + mal);
  }
  const r = okRemote();
  r.sheets[0].crops.name = 'x" onerror="alert(1)';
  r.cfg.sheet.logo = 'javascript:alert(1)';
  const c = cleanRemote(r);
  assert.equal(c.sheets[0].crops.name, '');
  assert.equal(c.cfg.sheet.logo, '');
});
test('sanitize: ids raros (de hoja, de foto, de examen) se rechazan o se anulan', () => {
  assert.ok(isSafeId('abc-DEF_123'));
  for (const mal of ['', 'a/b', '../x', "a'b", 'a"b', 'a b', 'a]b', 5, null, 'x'.repeat(101)]) assert.equal(isSafeId(mal), false, String(mal));
  let r = okRemote(); r.sheets[0].photoId = 'abc/permissions';
  assert.equal(cleanRemote(r).sheets[0].photoId, null);
  r = okRemote(); r.sheets[0].id = 'h1"] , [x';
  assert.equal(cleanRemote(r), null);
  r = okRemote(); r.examId = "x' or '1'='1";
  assert.equal(cleanRemote(r), null);
});
test('sanitize: formas imposibles se rechazan o se corrigen sin romper la app', () => {
  assert.equal(cleanRemote(null), null);
  assert.equal(cleanRemote([]), null);
  let r = okRemote(); r.cfg.numQuestions = 1e9; assert.equal(cleanRemote(r), null);
  r = okRemote(); r.cfg.numOptions = 'x'; assert.equal(cleanRemote(r), null);
  r = okRemote(); r.cfg.penalty = 5; assert.equal(cleanRemote(r), null);
  r = okRemote(); r.key = []; assert.equal(cleanRemote(r), null);
  r = okRemote(); r.sheets[0].answers = [['<img>'], null, [9, -1, 1.5, 2]];
  const c = cleanRemote(r);
  assert.deepEqual(c.sheets[0].answers, [[], []]);
  r = okRemote(); r.sheets[0].answers = null; r.sheets[0].nombre = { a: 1 }; r.sheets[0].registro = 12;
  const c2 = cleanRemote(r);
  assert.deepEqual(c2.sheets[0].answers, [[], []]);
  assert.equal(typeof c2.sheets[0].nombre, 'string');
  assert.equal(c2.sheets[0].registro, '12');
  r = okRemote(); r.deleted = { 'a/b': 1, ok1: 2, malo: 'x' };
  assert.deepEqual(cleanRemote(r).deleted, { ok1: 2 });
});
test('sanitize: los textos con HTML no se tocan (los escapa la pantalla), pero se acotan', () => {
  const r = okRemote(); r.sheets[0].nombre = '<img src=x onerror=alert(1)>'.padEnd(500, 'a');
  const c = cleanRemote(r);
  assert.equal(c.sheets[0].nombre.length, 300);
  assert.ok(c.sheets[0].nombre.startsWith('<img'));
});
// ---------- layout ----------
test('layout: sin burbujas superpuestas ni fuera de la hoja (V3: capacidad 38/57)', () => {
  const mods8 = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  for (const [q, opts, mods] of [[10, 4, ['a', 'b']], [20, 5, ['a', 'b', 'c']], [38, 5, ['a', 'b']], [57, 4, ['a', 'b']], [16, 6, mods8]]) {
    const L = buildLayout({ numQuestions: q, numOptions: opts, regDigits: 9, modalidades: mods }, 3);
    assert.equal(L.numQuestions, q, `capacidad insuficiente para ${q}x${opts}`);
    assert.equal(L.bubbles.filter((b) => b.kind === 'ans').length, q * opts);
    for (const b of L.bubbles) {
      assert.ok(b.x > 14 && b.x < 134 && b.y > 55 && b.y < 193, `fuera de zona: ${JSON.stringify(b)}`);
    }
    for (let i = 0; i < L.bubbles.length; i++) {
      for (let j = i + 1; j < L.bubbles.length; j++) {
        const a = L.bubbles[i], c = L.bubbles[j];
        assert.ok(Math.hypot(a.x - c.x, a.y - c.y) > 2 * L.r + 0.8, `superpuestas ${JSON.stringify([a, c])}`);
      }
    }
  }
});

test('layout: la capacidad se limita y avisa', () => {
  const L = buildLayout({ numQuestions: 500, numOptions: 5, modalidades: ['a', 'b'] });
  assert.equal(L.numQuestions, L.maxQuestions);
  assert.equal(L.version, 4);
  assert.equal(L.maxQuestions, 32);
  assert.equal(buildLayout({ numQuestions: 500, numOptions: 5, modalidades: ['a', 'b'] }, 3).maxQuestions, 38);
});
test('V4: la banda de ejemplos no se pisa con las burbujas ni con el pie', () => {
  for (const cfg of [{ numQuestions: 32, numOptions: 5, modalidades: ['a', 'b'] }, { numQuestions: 48, numOptions: 4, modalidades: ['a', 'b'] }, { numQuestions: 20, numOptions: 5, modalidades: ['a', 'b', 'c'] }]) {
    const L = buildLayout({ regDigits: 7, ...cfg }, 4);
    assert.equal(L.numQuestions, cfg.numQuestions, 'debe entrar la capacidad anunciada');
    const lastBottom = Math.max(...L.bubbles.map((b) => b.y + L.r));
    assert.ok(lastBottom < L.examples.line.y, `las burbujas (hasta ${lastBottom}) no pueden pasar la línea de la banda (${L.examples.line.y})`);
    const bandTop = L.examples.line.y, bandBottom = Math.max(...L.examples.texts.map((x) => x.y), ...L.examples.symbols.map((x) => x.y + x.r));
    assert.ok(bandBottom < 195, 'la banda debe terminar antes de la leyenda del pie');
    assert.ok(L.examples.symbols.every((x) => x.x - x.r >= 16 && x.x + x.r <= 132 && x.y - x.r > bandTop));
  }
  assert.deepEqual(buildLayout({ numQuestions: 10, numOptions: 4, modalidades: ['a'] }, 4).examples.symbols.map((x) => x.kind), ['filled', 'tick', 'cross', 'dot', 'half']);
  assert.equal(buildLayout({ numQuestions: 10, numOptions: 4, modalidades: ['a'] }, 3).examples, null);
});
test('layout: los campos manuscritos no pisan burbujas', () => {
  const L = buildLayout({ numQuestions: 20, numOptions: 5, regDigits: 9, modalidades: ['a', 'b'] });
  for (const f of [L.fields.name, L.fields.reg]) {
    for (const b of L.bubbles) {
      const inside = b.x > f.x - L.r && b.x < f.x + f.w + L.r && b.y > f.y - L.r && b.y < f.y + f.h + L.r;
      assert.equal(inside, false);
    }
  }
});

// ---------- lectura de fotos sintéticas ----------
const MODALIDADES = ['Presencial', 'Virtual', 'Híbrida'];

function makeExam(cfg, seed, opts) {
  opts = opts || {};
  const L = buildLayout(cfg, opts.version || 4);
  const layoutFor = (v) => buildLayout(cfg, v);
  const rand = rng(seed);
  const modalidad = Math.floor(rand() * L.modalidades.length);
  const answers = Array.from({ length: L.numQuestions }, () => {
    const set = new Set();
    set.add(Math.floor(rand() * L.numOptions));
    if (rand() < 0.3) set.add(Math.floor(rand() * L.numOptions));
    return [...set].sort((a, b) => a - b);
  });
  const marks = [];
  const kind = opts.kind || 'fill';
  for (const b of L.bubbles) {
    if (b.kind === 'mod' && modalidad === b.index) marks.push({ x: b.x, y: b.y, kind });
    if (b.kind === 'ans' && answers[b.q].includes(b.opt)) marks.push({ x: b.x, y: b.y, kind });
  }
  return { L, cfg, layoutFor, modalidad, answers, marks };
}

function checkRead(exam, photoOpts) {
  const img = renderPhoto(exam.L, exam.marks, photoOpts);
  const scan = scanImage(img, exam.layoutFor);
  assert.ok(scan.ok, scan.error);
  const r = interpret(scan);
  assert.equal(r.modalidad, exam.modalidad);
  assert.deepEqual(r.answers, exam.answers);
  assert.equal(r.flags.some((f) => f.dubious || f.blank), false, 'no debería haber dudosas');
  return { scan, r };
}

const CFG10 = { numQuestions: 10, numOptions: 4, regDigits: 7, modalidades: MODALIDADES };
const CFG20 = { numQuestions: 20, numOptions: 5, regDigits: 7, modalidades: MODALIDADES };

test('lee un examen de 10 preguntas (4 opciones)', () => checkRead(makeExam(CFG10, 11), { seed: 5 }));
test('lee un examen de 20 preguntas (5 opciones)', () => checkRead(makeExam(CFG20, 12), { seed: 6 }));
test('lee un examen de 50 preguntas (3 columnas)', () =>
  checkRead(makeExam({ ...CFG20, numQuestions: 50 }, 13), { seed: 7 }));
test('varias semillas y deformaciones', () => {
  for (let s = 1; s <= 6; s++) checkRead(makeExam(CFG20, 100 + s), { seed: s, jitter: 90 });
});
test('con poca luz y mucho ruido', () =>
  checkRead(makeExam(CFG20, 21), { seed: 8, paper: 150, lighting: 0.45, noise: 30 }));
test('hoja dada vuelta 180°', () => {
  const { scan } = checkRead(makeExam(CFG20, 22), { seed: 9, rot180: true });
  assert.equal(scan.rotated, true);
});
test('cruces finas de birome (como en una foto real)', () => {
  checkRead(makeExam(CFG20, 24, { kind: 'thincross' }), { seed: 11 });
  checkRead(makeExam(CFG20, 25, { kind: 'thincross' }), { seed: 12, paper: 150, lighting: 0.4 });
});
test('marcas con cruz', () => checkRead(makeExam(CFG20, 23, { kind: 'cross' }), { seed: 10 }));

test('lee bien con un logo oscuro grande junto a la esquina', () => {
  const exam = makeExam(CFG20, 61);
  const lr = exam.L.logoRect;
  const img = renderPhoto(exam.L, exam.marks, { seed: 12, ink: [{ x: lr.x, y: lr.y, w: lr.w, h: lr.h }] });
  const scan = scanImage(img, exam.layoutFor);
  assert.ok(scan.ok, scan.error);
  assert.deepEqual(interpret(scan).answers, exam.answers);
});
test('layout: textos personalizados con valores por defecto', () => {
  const L = buildLayout({ title: ' 1er parcial ', sheet: { subtitle: 'Metsi · Com. 3', nameLabel: '', logo: 'data:image/png;base64,AA' } });
  assert.equal(L.texts.title, '1er parcial');
  assert.equal(L.texts.subtitle, 'Metsi · Com. 3');
  assert.equal(L.texts.nameLabel, 'Nombre y apellido:');
  assert.equal(L.texts.logo, 'data:image/png;base64,AA');
  assert.equal(buildLayout({}).texts.title, 'Hoja de respuestas');
});
test('hoja: los textos se escapan y los largos se comprimen', () => {
  const { sheetSVG } = require('../js/sheet.js');
  const L = buildLayout({ title: 'A<B & "C"', sheet: { subtitle: 'x'.repeat(120), regLabel: 'y'.repeat(40) }, modalidades: ['a'] });
  const svg = sheetSVG(L);
  assert.ok(svg.includes('A&lt;B &amp; &quot;C&quot;'));
  assert.ok(/textLength=/.test(svg), 'debería comprimir textos largos');
  assert.equal(svg.includes('<B'), false);
});

// ---------- versiones de la hoja ----------
test('v1 congelada: las posiciones coinciden con las de las hojas ya impresas', () => {
  const fx = require('./fixtures/layout-v1.json');
  for (const [k, f] of Object.entries(fx)) {
    const L = buildLayout(f.cfg, 1);
    const got = { cfg: f.cfg, numQuestions: L.numQuestions, maxQuestions: L.maxQuestions, page: L.page, markers: L.markers, markerSize: L.markerSize,
      orientationBar: L.orientationBar, r: L.r, fields: L.fields, mod: { labelY: L.mod.labelY, items: L.mod.items }, ans: L.ans, bubbles: L.bubbles };
    assert.equal(JSON.stringify(got), JSON.stringify(f), 'cambió la v1 (' + k + ')');
  }
});
for (const v of [2, 3]) {
  test(`V${v} congelada: las posiciones coinciden con las de las hojas ya impresas`, () => {
    const fx = require(`./fixtures/layout-v${v}.json`);
    for (const [k, f] of Object.entries(fx)) {
      const L = buildLayout(f.cfg, v);
      const got = { cfg: f.cfg, numQuestions: L.numQuestions, maxQuestions: L.maxQuestions, markers: L.markers, markerShapes: L.markerShapes, orientationBar: L.orientationBar,
        fields: L.fields, mod: { labelY: L.mod.labelY, items: L.mod.items }, ans: L.ans, bubbles: L.bubbles, versionBits: L.versionBits, date: L.date, header: L.header };
      assert.equal(JSON.stringify(got), JSON.stringify(f), `cambió la V${v} (${k})`);
    }
  });
}
test('v1 y v2: códigos de versión y espacio para el nombre', () => {
  const v1 = buildLayout(CFG20, 1), v2 = buildLayout(CFG20, 2);
  assert.deepEqual(v1.versionBits.map((b) => b.on), [false, false, false]);
  assert.deepEqual(v2.versionBits.map((b) => b.on), [true, false, false]);
  assert.deepEqual(buildLayout(CFG20, 3).versionBits.map((b) => b.on), [false, true, false]);
  assert.deepEqual(buildLayout(CFG20, 4).versionBits.map((b) => b.on), [true, true, false]);
  const space = (L) => L.header.nameLineY - (L.header.subtitleY + 1);
  assert.ok(space(v2) - space(v1) >= 4.5, 'la v2 debe dar al menos ~5 mm más para escribir el nombre');
  // Con 2 modalidades (el caso real) la capacidad no baja; con más filas de modalidades baja como mucho una fila.
  const two = { numQuestions: 20, numOptions: 5, regDigits: 7, modalidades: ['Presencial', 'A distancia'] };
  assert.equal(buildLayout(two, 2).maxQuestions, buildLayout(two, 1).maxQuestions);
  assert.ok(v2.maxQuestions >= v1.maxQuestions - 2);
});
test('lee hojas v1 (ya impresas) y v2 y detecta cada versión', () => {
  for (const version of [1, 2, 3, 4]) {
    for (let s = 1; s <= 4; s++) {
      const exam = makeExam(CFG20, 300 + s, { version });
      const scan = scanImage(renderPhoto(exam.L, exam.marks, { seed: s, jitter: 70 }), exam.layoutFor);
      assert.ok(scan.ok, scan.error);
      assert.equal(scan.version, version);
      assert.deepEqual(interpret(scan).answers, exam.answers);
      assert.equal(interpret(scan).modalidad, exam.modalidad);
    }
  }
});
test('hoja v1 dada vuelta 180° también se lee', () => {
  const exam = makeExam(CFG10, 330, { version: 1 });
  const scan = scanImage(renderPhoto(exam.L, exam.marks, { seed: 5, rot180: true }), exam.layoutFor);
  assert.ok(scan.ok, scan.error);
  assert.equal(scan.version, 1);
  assert.deepEqual(interpret(scan).answers, exam.answers);
});
test('una versión futura se rechaza con un aviso, sin leer mal', () => {
  const exam = makeExam(CFG10, 331);
  exam.L.versionBits[0].on = false; exam.L.versionBits[1].on = false; exam.L.versionBits[2].on = true; // valor 4 => V5
  const r = scanImage(renderPhoto(exam.L, exam.marks, { seed: 6 }), exam.layoutFor);
  assert.equal(r.ok, false);
  assert.match(r.error, /más nuevo.*V5/);
});
test('señales de versión contradictorias se rechazan', () => {
  const exam = makeExam(CFG10, 332, { version: 2 });
  exam.L.orientationBar = buildLayout(CFG10, 1).orientationBar; // v2 con barra angosta (como v1)
  const r = scanImage(renderPhoto(exam.L, exam.marks, { seed: 7 }), exam.layoutFor);
  assert.equal(r.ok, false);
  assert.match(r.error, /formato/);
});
test('V4: sin la línea "Rellená el círculo…" (la banda la reemplaza) pero conserva "con birome"', () => {
  const { sheetSVG } = require('../js/sheet.js');
  const v4 = sheetSVG(buildLayout(CFG10, 4));
  assert.equal(v4.includes('Rellená el círculo por completo con birome'), false);
  assert.ok(v4.includes('con birome'), 'la indicación de birome tiene que seguir en el ejemplo correcto');
  assert.ok(v4.includes('CORRECTO') && v4.includes('INCORRECTO') && v4.includes('prevalecen aquellas marcadas'));
  // si el docente escribe una instrucción propia, se imprime
  const custom = sheetSVG(buildLayout({ ...CFG10, sheet: { instructions: 'Usá birome azul' } }, 4));
  assert.ok(custom.includes('Usá birome azul'));
  // las hojas ya impresas (V3) conservan su línea
  assert.ok(sheetSVG(buildLayout(CFG10, 3)).includes('Rellená el círculo por completo con birome'));
});
test('hoja: la v2 imprime leyendas, fecha y versión; la v1 no', () => {
  const { sheetSVG } = require('../js/sheet.js');
  const svg2 = sheetSVG(buildLayout({ ...CFG10, title: 'Parcial' }, 2));
  assert.equal((sheetSVG(buildLayout(CFG10, 3)).match(/>V3</g) || []).length, 1);
  assert.ok(svg2.includes('Rellená el círculo por completo con birome'));
  assert.ok(svg2.includes('prevalecen aquellas marcadas en la hoja de respuestas'));
  assert.ok(svg2.includes('Fecha:'));
  assert.ok(svg2.includes('>V2<'));
  const svg1 = sheetSVG(buildLayout(CFG10, 1));
  assert.equal(svg1.includes('Fecha:'), false);
  assert.equal(svg1.includes('>V1<'), false);
});

test('hoja con más de la mitad de las burbujas marcadas (nivel base robusto)', () => {
  // Reproduce una prueba real: casi todo marcado y luz despareja entre columnas.
  const L = buildLayout(CFG20, 2);
  const rand = rng(77);
  const answers = Array.from({ length: L.numQuestions }, () => {
    const s = new Set();
    const n = 3 + Math.floor(rand() * 3); // 3 a 5 marcas por pregunta
    while (s.size < n) s.add(Math.floor(rand() * L.numOptions));
    return [...s].sort((a, b) => a - b);
  });
  const marks = [];
  for (const b of L.bubbles) {
    if (b.kind === 'ans' && answers[b.q].includes(b.opt)) marks.push({ x: b.x, y: b.y, kind: 'fill' });
    if (b.kind === 'mod' && b.index === 0) marks.push({ x: b.x, y: b.y, kind: 'fill' });
  }
  const total = L.bubbles.filter((b) => b.kind === 'ans').length;
  assert.ok(answers.flat().length > total * 0.6, 'la hoja de prueba debe tener muchas marcas');
  for (const lighting of [0.25, 0.5]) {
    const scan = scanImage(renderPhoto(L, marks, { seed: 21, lighting, paper: 200 }), (v) => buildLayout(CFG20, v));
    assert.ok(scan.ok, scan.error);
    const r = interpret(scan, undefined, groupsOf(scan.layout));
    assert.deepEqual(r.answers, answers, 'lighting ' + lighting);
    assert.equal(r.modalidad, 0);
  }
});

test('hoja vecina sin cortar (2 por A4): se lee la hoja correcta', () => {
  for (const [neighbor, scale, shiftX] of [[148, 0.8, 0], [-148, 0.8, 0], [148, 0.65, 0], [-148, 0.7, 0], [148, 0.7, -170], [-148, 0.7, 170], [148, 0.6, -230]]) {
    for (const version of [1, 2, 3, 4]) {
      const exam = makeExam(CFG20, 400 + version, { version });
      const img = renderPhoto(exam.L, exam.marks, { seed: 31, neighbor, scale, shiftX, jitter: 60 });
      const scan = scanImage(img, exam.layoutFor);
      assert.ok(scan.ok, `vecina ${neighbor}, escala ${scale}, corrida ${shiftX}, V${version}: ${scan.error}`);
      assert.equal(scan.version, version);
      assert.deepEqual(interpret(scan, undefined, groupsOf(scan.layout)).answers, exam.answers);
    }
  }
});
test('manchas negras chicas y hoja vecina no confunden las esquinas', () => {
  const exam = makeExam(CFG10, 410);
  const img = renderPhoto(exam.L, exam.marks, { seed: 33, neighbor: 148, scale: 0.8, ink: [{ x: 60, y: 188, w: 4, h: 4 }, { x: 120, y: 120, w: 4, h: 4 }] });
  const scan = scanImage(img, exam.layoutFor);
  assert.ok(scan.ok, scan.error);
  assert.deepEqual(interpret(scan, undefined, groupsOf(scan.layout)).answers, exam.answers);
});

test('una grampa o un tachón pegado a la marca de la esquina no impide leer la hoja (hoja real del 18/11)', () => {
  // La marca (cuadrado de 8 mm) queda alargada ~1,6 por un trazo pegado: antes se rechazaba como «forma inesperada».
  const exam = makeExam(CFG20, 560);
  const tl = exam.L.markerShapes[0];
  for (const s of [1, 2, 3]) {
    const ink = [{ x: tl.x + tl.w / 2, y: tl.y - tl.h / 2, w: 4.8, h: 2 }];
    const scan = scanImage(renderPhoto(exam.L, exam.marks, { seed: s, ink }), exam.layoutFor);
    assert.ok(scan.ok, scan.error);
    assert.deepEqual(interpret(scan, undefined, groupsOf(scan.layout)).answers, exam.answers);
  }
});
test('papel curvado: el interior de la hoja se corre hasta una fila entera y la grilla se ajusta a los círculos (hojas reales del 19/11)', () => {
  // Las cuatro marcas quedan bien pero las burbujas aparecen hasta 5 mm más abajo (casi una fila de 5,5 mm): antes la
  // pregunta 1 caía en el espacio vacío de arriba y todas las respuestas se leían una fila corridas.
  for (const [seed, warp] of [[1, { dy: 5, dx: -1.6 }], [2, { dy: 4.5, dx: 1.5 }], [3, { dy: 3.5, dx: -1 }], [4, { dy: -4, dx: 1.2 }]]) {
    const exam = makeExam(CFG20, 700 + seed);
    const scan = scanImage(renderPhoto(exam.L, exam.marks, { seed, jitter: 60, warp }), exam.layoutFor);
    assert.ok(scan.ok, scan.error);
    assert.deepEqual(interpret(scan, undefined, groupsOf(scan.layout)).answers, exam.answers, 'warp ' + JSON.stringify(warp));
  }
});
test('modalidad: una marca liviana (X o tilde) se preselecciona como dudosa si una burbuja es claramente más oscura; si no, no se decide', () => {
  const ans = Array.from({ length: 4 }, () => [0, 0, 0, 0, 0]);
  const mk = (mod) => ({ scores: { mod, ans } });
  const x = interpret(mk([0.002, 0.169]), 0.17);
  assert.equal(x.modalidad, 1); assert.equal(x.modalidadWeak, true); assert.equal(x.modalidadProblem, true);
  assert.equal(interpret(mk([0.048, 0.119]), 0.17).modalidad, 1);
  const parejo = interpret(mk([0.16, 0.14]), 0.17); // las dos parecidas: no se adivina
  assert.equal(parejo.modalidad, null); assert.equal(parejo.modalidadProblem, true);
  const lleno = interpret(mk([0.0, 0.7]), 0.17); // marca normal: sin dudas
  assert.equal(lleno.modalidad, 1); assert.equal(lleno.modalidadWeak, false); assert.equal(lleno.modalidadProblem, false);
});
test('hoja V4: el rótulo «N° de registro» va pegado al primer casillero; las V1 a V3 no cambian', () => {
  const { sheetSVG } = require('../js/sheet.js');
  // El elemento <text> del rótulo del registro (solo ese: otros textos de la hoja también pueden alinearse a la derecha).
  const rotulo = (v) => { const L = buildLayout(CFG20, v); const m = sheetSVG(L).match(new RegExp('<text [^>]*>' + L.texts.regLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '</text>')); return { L, tag: m && m[0] }; };
  const v4 = rotulo(4);
  assert.ok(v4.tag, 'se dibuja el rótulo');
  assert.ok(v4.tag.includes('text-anchor="end"'), 'la V4 alinea el rótulo a la derecha');
  assert.ok(v4.tag.includes('x="' + (v4.L.fields.regBoxes.x - 2) + '"'), 'termina 2 mm antes del primer casillero');
  for (const v of [1, 2, 3]) {
    const r = rotulo(v);
    assert.ok(r.tag && !r.tag.includes('text-anchor') && r.tag.includes('x="16"'), 'la V' + v + ' queda como estaba (a la izquierda)');
  }
});

test('V3: marcas de esquina con forma propia (cuadrados a la izquierda, barras a la derecha)', () => {
  const L = buildLayout(CFG10, 3);
  assert.deepEqual(L.markerShapes.map((m) => [m.w, m.h]), [[8, 8], [16, 4], [8, 8], [16, 4]]);
  assert.equal(L.orientationBar, null);
  const area = (m) => m.w * m.h;
  assert.ok(L.markerShapes.every((m) => area(m) === 64), 'todas con la misma superficie negra');
  assert.ok(L.markerShapes.every((m) => m.x - m.w / 2 >= 5 && m.x + m.w / 2 <= 143 && m.y - m.h / 2 >= 5 && m.y + m.h / 2 <= 205), 'lejos del borde que no imprime');
});
test('V3: la hoja dada vuelta se reconoce por las formas, sin barra de orientación', () => {
  for (let s = 1; s <= 5; s++) {
    const exam = makeExam(CFG20, 500 + s, { version: 3 });
    const scan = scanImage(renderPhoto(exam.L, exam.marks, { seed: s, rot180: true, jitter: 90 }), exam.layoutFor);
    assert.ok(scan.ok, scan.error);
    assert.equal(scan.rotated, true);
    assert.equal(scan.version, 3);
    assert.deepEqual(interpret(scan, undefined, groupsOf(scan.layout)).answers, exam.answers);
  }
});
test('V3: con luz mala, mucha inclinación y ruido se lee igual', () => {
  for (let s = 1; s <= 4; s++) {
    const exam = makeExam(CFG20, 520 + s, { version: 3 });
    const scan = scanImage(renderPhoto(exam.L, exam.marks, { seed: s, jitter: 150, paper: 150, lighting: 0.45, noise: 28 }), exam.layoutFor);
    assert.ok(scan.ok, scan.error);
    assert.deepEqual(interpret(scan, undefined, groupsOf(scan.layout)).answers, exam.answers);
  }
});
test('V3: marcas con formas equivocadas se rechazan (cuatro cuadrados con código V3)', () => {
  const exam = makeExam(CFG10, 530, { version: 3 });
  exam.L.markerShapes = exam.L.markerShapes.map((m) => ({ ...m, w: 8, h: 8 }));
  const r = scanImage(renderPhoto(exam.L, exam.marks, { seed: 9 }), exam.layoutFor);
  assert.equal(r.ok, false);
});
test('V3: dos barras a la izquierda y dos cuadrados a la derecha no son una hoja válida', () => {
  const exam = makeExam(CFG10, 531, { version: 3 });
  const sh = exam.L.markerShapes;
  exam.L.markerShapes = [{ ...sh[1], x: 10 }, { ...sh[0], x: 134 }, { ...sh[3], x: 10 }, { ...sh[2], x: 134 }]; // formas intercambiadas
  // Así la hoja dada vuelta 180° se ve como una hoja derecha: se interpreta como dada vuelta y se lee igual.
  const r = scanImage(renderPhoto(exam.L, exam.marks, { seed: 9 }), exam.layoutFor);
  assert.ok(r.ok === false || r.rotated === true);
});
test('V3: una mancha negra cuadrada suelta no se confunde con una esquina', () => {
  const exam = makeExam(CFG20, 540, { version: 3 });
  const ink = [{ x: 70, y: 100, w: 8, h: 8 }, { x: 110, y: 150, w: 16, h: 4 }, { x: 40, y: 5, w: 8, h: 8 }];
  const scan = scanImage(renderPhoto(exam.L, exam.marks, { seed: 11, ink }), exam.layoutFor);
  assert.ok(scan.ok, scan.error);
  assert.deepEqual(interpret(scan, undefined, groupsOf(scan.layout)).answers, exam.answers);
});

test('un punto cuenta como respuesta si es lo bastante grande (y un puntito suelto no)', () => {
  const L = buildLayout(CFG20, 3);
  const radii = [0.2, 0.3, 0.5, 0.6, 0.8, 1.0, 1.5]; // radios en mm (diámetro = el doble)
  const marks = radii.map((r, q) => { const b = L.bubbles.find((x) => x.kind === 'ans' && x.q === q && x.opt === 1); return { x: b.x, y: b.y, kind: 'dot', r }; });
  for (const seed of [1, 2, 3]) {
    const scan = scanImage(renderPhoto(L, marks, { seed, jitter: 60, paper: 190, lighting: 0.3 }), (v) => buildLayout(CFG20, v));
    assert.ok(scan.ok, scan.error);
    const r = interpret(scan, undefined, groupsOf(scan.layout));
    const counts = radii.map((_, q) => r.answers[q].includes(1));
    assert.deepEqual(counts.slice(0, 2), [false, false], 'los puntitos de 0,4 y 0,6 mm no deben contar');
    assert.deepEqual(counts.slice(4), [true, true, true], 'los puntos de 1,6 mm o más deben contar');
  }
});
test('las cruces finas se leen con sensibilidad Alta aunque la foto tenga las burbujas vacías más oscuras (borrosa)', () => {
  // Foto de peor calidad: papel más oscuro y mucho ruido; las cruces finas tienen que seguir contando.
  for (let s = 1; s <= 3; s++) {
    const exam = makeExam(CFG20, 600 + s, { kind: 'thincross' });
    const scan = scanImage(renderPhoto(exam.L, exam.marks, { seed: s, paper: 140, lighting: 0.35, noise: 30, jitter: 100 }), exam.layoutFor);
    assert.ok(scan.ok, scan.error);
    assert.deepEqual(interpret(scan, 0.1, groupsOf(scan.layout)).answers, exam.answers); // con «Alta» (0,10): el valor «Normal» (0,16) se calibró con hojas rellenadas, no con cruces
  }
});

test('pregunta en blanco y marca tenue se señalan', () => {
  const exam = makeExam(CFG20, 31);
  // Borra todas las marcas de la pregunta 3 y deja una tenue en la pregunta 4.
  exam.marks = exam.marks.filter((m) => {
    const b = exam.L.bubbles.find((x) => x.x === m.x && x.y === m.y);
    return !(b.kind === 'ans' && (b.q === 3 || b.q === 4));
  });
  const b4 = exam.L.bubbles.find((x) => x.kind === 'ans' && x.q === 4 && x.opt === 1);
  exam.marks.push({ x: b4.x, y: b4.y, kind: 'dot', r: 0.4 }); // punto de 0,8 mm
  const scan = scanImage(renderPhoto(exam.L, exam.marks, { seed: 3 }), exam.layoutFor);
  assert.ok(scan.ok, scan.error);
  const r = interpret(scan);
  assert.equal(r.flags[3].blank, true);
  assert.deepEqual(r.answers[3], []);
  assert.equal(r.flags[4].dubious || r.answers[4].length === 0, true, 'la marca tenue debe ser dudosa o no contarse');
  // El resto sigue bien.
  for (let q = 0; q < 20; q++) if (q !== 3 && q !== 4) assert.deepEqual(r.answers[q], exam.answers[q]);
});

test('recorta nombre y registro de la foto, enderezados', () => {
  const { cropRegion } = require('../js/scanner.js');
  const exam = makeExam(CFG10, 41);
  const f = exam.L.fields;
  // "Escritura" simulada: una franja oscura en la mitad izquierda de los casilleros del registro.
  const ink = [{ x: f.reg.x + 3, y: f.reg.y + 4, w: 20, h: 3 }];
  const img = renderPhoto(exam.L, exam.marks, { seed: 4, ink });
  const scan = scanImage(img, exam.layoutFor);
  assert.ok(scan.ok, scan.error);
  const crop = cropRegion(img, scan.H, f.reg, 10);
  assert.equal(crop.width, Math.round(f.reg.w * 10));
  assert.equal(crop.height, Math.round(f.reg.h * 10));
  const mean = (x0, x1) => {
    let s = 0, n = 0;
    for (let y = 0; y < crop.height; y++) for (let x = x0; x < x1; x++) { s += crop.data[(y * crop.width + x) * 4]; n++; }
    return s / n;
  };
  const dark = mean(40, 200), clean = mean(crop.width - 150, crop.width - 10);
  assert.ok(dark < clean - 20, `la zona con tinta debe verse más oscura (${dark} vs ${clean})`);
});

test('foto sin hoja devuelve error claro', () => {
  const L = buildLayout(CFG10);
  const data = new Uint8ClampedArray(800 * 600 * 4).fill(200);
  const r = scanImage({ width: 800, height: 600, data }, L);
  assert.equal(r.ok, false);
  assert.match(r.error, /marcas/);
});

test('hoja cortada (falta una esquina) devuelve error', () => {
  const exam = makeExam(CFG10, 51);
  const img = renderPhoto(exam.L, exam.marks, { seed: 2 });
  // Tapa la esquina inferior derecha con "mesa".
  for (let y = 1300; y < img.height; y++) {
    for (let x = 900; x < img.width; x++) {
      const i = (y * img.width + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 200;
    }
  }
  const r = scanImage(img, exam.layoutFor);
  assert.equal(r.ok, false);
});

// ---------- identificación y duplicados ----------
const ID = require('../js/identity.js');
const hoja = (id, nombre, registro, extra) => ({ id, nombre, registro, ...extra });

test('identidad: los nombres se normalizan (mayúsculas, tildes, signos, espacios)', () => {
  assert.equal(ID.normName('  GÓMEZ,  María '), 'gomez maria');
  assert.equal(ID.normName('Gomez Maria'), ID.normName('gómez   maria'));
  assert.equal(ID.normReg(' 12.345 '), '12345');
});
test('identidad: hace falta nombre o registro (la modalidad no cuenta)', () => {
  const r = ID.analyze([hoja('a', '', ''), hoja('b', 'Ana', ''), hoja('c', '', '123'), hoja('d', '  ', ' ', { modalidad: 1 })]);
  assert.deepEqual(r.missing.map((s) => s.id), ['a', 'd']);
});
test('identidad: mismo registro frena (con mismo nombre, otro nombre o sin nombre)', () => {
  const kinds = (a, b) => ID.analyze([a, b]).hard.map((c) => c.kind);
  assert.deepEqual(kinds(hoja('a', 'Ana Gómez', '55'), hoja('b', 'ana gomez', '55')), ['same-data']);
  assert.deepEqual(kinds(hoja('a', 'Ana Gómez', '55'), hoja('b', 'Ana G.', '55')), ['same-reg-diff-name']);
  assert.deepEqual(kinds(hoja('a', 'Ana Gómez', '55'), hoja('b', '', '55')), ['same-reg']);
});
test('identidad: mismo nombre con registros distintos solo avisa', () => {
  const r = ID.analyze([hoja('a', 'Ana Gómez', '55'), hoja('b', 'Ana Gómez', '56')]);
  assert.equal(r.hard.length, 0);
  assert.equal(r.soft.length, 1);
});
test('identidad: si falta el registro en una, se compara por el nombre', () => {
  assert.equal(ID.analyze([hoja('a', 'Ana Gómez', ''), hoja('b', 'Ana Gómez', '55')]).hard.length, 1);
  assert.equal(ID.analyze([hoja('a', 'Ana Gómez', ''), hoja('b', 'Luis Paz', '55')]).hard.length, 0);
  assert.equal(ID.analyze([hoja('a', '', '55'), hoja('b', 'Luis Paz', '56')]).hard.length, 0);
});
test('identidad: confirmar que son distintas resuelve el conflicto', () => {
  const a = hoja('a', 'Ana', '55', { ack: ['b'] }), b = hoja('b', 'Ana', '55');
  assert.equal(ID.analyze([a, b]).hard.length, 0);
  assert.equal(ID.analyze([b, a]).hard.length, 0);
  // una tercera hoja con el mismo registro vuelve a consultar
  assert.equal(ID.analyze([a, b, hoja('c', 'Ana', '55')]).hard.length, 2);
});
test('identidad: las hojas con error de lectura no cuentan', () => {
  const r = ID.analyze([hoja('a', '', '', { failed: true }), hoja('b', 'Ana', '1'), hoja('c', 'Ana', '1', { failed: true })]);
  assert.equal(r.missing.length, 0);
  assert.equal(r.hard.length, 0);
});
test('identidad: conflictos de una hoja concreta', () => {
  const all = [hoja('a', 'Ana', '55'), hoja('b', 'Ana G', '55'), hoja('c', 'Luis', '9')];
  assert.deepEqual(ID.conflictsFor(all[0], all).map((c) => c.other.id), ['b']);
  assert.equal(ID.conflictsFor(all[2], all).length, 0);
});
test('identidad: conflictsFor/softFor con un análisis ya calculado dan lo mismo', () => {
  const all = [hoja('a', 'Ana', '55'), hoja('b', 'Ana G', '55'), hoja('c', 'Luis', '9'), hoja('d', 'Luis', '10')];
  const an = ID.analyze(all);
  for (const sh of all) {
    assert.deepEqual(ID.conflictsFor(sh, all, an).map((c) => c.other.id), ID.conflictsFor(sh, all).map((c) => c.other.id));
    assert.deepEqual(ID.softFor(sh, all, an).map((c) => c.other.id), ID.softFor(sh, all).map((c) => c.other.id));
  }
  assert.deepEqual(ID.softFor(all[2], all, an).map((c) => c.other.id), ['d']);
});
test('identidad: analizar 80 hojas es rápido (un redibujo no debe trabarse)', () => {
  const all = Array.from({ length: 80 }, (_, i) => hoja('h' + i, 'Alumno Número ' + i + ' Pérez', String(1000000 + i)));
  const t = Date.now();
  for (let i = 0; i < 20; i++) ID.analyze(all);
  assert.ok((Date.now() - t) / 20 < 50, 'cada análisis debería tardar menos de 50 ms');
});
test('guardado local: avisa al fallar por cuota y deja de avisar cuando vuelve a funcionar', () => {
  const { createSaver } = require('../js/storage.js');
  let full = true; const events = [];
  const s = createSaver({ setItem: () => { if (full) { const e = new Error('cuota'); e.name = 'QuotaExceededError'; throw e; } }, onChange: (ok, err) => events.push([ok, err && err.name]) });
  assert.equal(s.write('x'), false);
  assert.equal(s.write('x'), false); // sigue fallando: no repite el aviso
  full = false;
  assert.equal(s.write('x'), true);
  assert.equal(s.write('x'), true);
  assert.deepEqual(events, [[false, 'QuotaExceededError'], [true, null]]);
});
test('selector de Drive: deja solo imágenes sin repetir y avisa qué falta configurar', () => {
  const P = require('../js/picker.js');
  const docs = [
    { id: 'a', name: 'hoja1.jpg', mimeType: 'image/jpeg' }, { id: 'a', name: 'hoja1.jpg', mimeType: 'image/jpeg' },
    { id: 'b', name: 'doc', mimeType: 'application/pdf' }, { id: 'c', mimeType: 'image/png' }, { name: 'sin id', mimeType: 'image/png' },
  ];
  assert.deepEqual(P.imagesFrom(docs), [{ id: 'a', name: 'hoja1.jpg', mimeType: 'image/jpeg' }, { id: 'c', name: 'c', mimeType: 'image/png' }]);
  assert.deepEqual(P.imagesFrom(null), []);
  assert.deepEqual(P.missingConfig({ apiKey: '', appId: ' ' }), ['METSI_GOOGLE_API_KEY', 'METSI_GOOGLE_APP_ID']);
  assert.deepEqual(P.missingConfig({ apiKey: 'k', appId: '1' }), []);
});
test('selector de Drive: recuerda la carpeta de las fotos elegidas para abrir ahí la próxima vez', () => {
  const P = require('../js/picker.js');
  const img = (id, parentId) => ({ id, name: id, mimeType: 'image/jpeg', parentId });
  assert.equal(P.folderOf([img('a', 'F1'), img('b', 'F2'), img('c', 'F2')]), 'F2');
  assert.equal(P.folderOf([{ id: 'p', mimeType: 'application/pdf', parentId: 'F9' }, img('a', 'F1')]), 'F1');
  assert.equal(P.folderOf([img('a')]), '');
  assert.equal(P.folderOf(null), '');
});
test('selector de Drive: una foto elegida se baja de Drive con reintentos', async () => {
  const { createDrive } = require('../js/drive.js');
  const { createMockDrive } = require('./mockdrive.js');
  const mock = createMockDrive();
  const d = createDrive({ fetch: mock.fetch, getToken: async () => 'tok' });
  const root = await d.ensureRootFolder();
  const id = await d.upsertFile(root, 'foto.jpg', 'image/jpeg', Buffer.from([1, 2, 3, 4]), {});
  const back = Buffer.from(await (await d.downloadBlob(id)).arrayBuffer());
  assert.deepEqual([...back], [1, 2, 3, 4]);
});
test('selección de hojas: una a una, todas, y limpieza de las quitadas', () => {
  const { createSelection } = require('../js/selection.js');
  const sel = createSelection(); const all = ['a', 'b', 'c'];
  sel.toggle('a'); sel.toggle('c', true);
  assert.deepEqual(sel.ids().sort(), ['a', 'c']);
  assert.equal(sel.allSelected(all), false);
  sel.toggle('a'); assert.equal(sel.has('a'), false);
  sel.toggleAll(all); assert.equal(sel.size(), 3); assert.equal(sel.allSelected(all), true);
  sel.toggleAll(all); assert.equal(sel.size(), 0); // con todas marcadas, desmarca todo
  sel.toggle('b'); sel.toggle('z'); sel.prune(all);
  assert.deepEqual(sel.ids(), ['b']);
  assert.equal(sel.allSelected([]), false);
});
test('identidad: hash de archivo igual para bytes iguales, distinto si cambia uno', () => {
  const a = new Uint8Array([1, 2, 3, 4, 5, 250]), b = new Uint8Array([1, 2, 3, 4, 5, 250]), c = new Uint8Array([1, 2, 3, 4, 6, 250]);
  assert.equal(ID.hashBytes(a), ID.hashBytes(b));
  assert.notEqual(ID.hashBytes(a), ID.hashBytes(c));
});

// ---------- parecido de letra ----------
const SIM = require('../js/similar.js');
function strokes(seed, w, h, count, thick) {
  const r = rng(seed), bits = new Uint8Array(w * h);
  for (let s = 0; s < count; s++) {
    const x0 = r() * w, y0 = r() * h, x1 = r() * w, y1 = r() * h;
    for (let k = 0; k <= 40; k++) {
      const x = Math.round(x0 + (x1 - x0) * k / 40), y = Math.round(y0 + (y1 - y0) * k / 40);
      for (let dy = 0; dy < thick; dy++) for (let dx = 0; dx < thick; dx++) {
        if (x + dx < w && y + dy < h) bits[(y + dy) * w + x + dx] = 1;
      }
    }
  }
  return bits;
}
function shiftBits(bits, w, h, dx, dy, flip, seed) {
  const r = rng(seed), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = x - dx, sy = y - dy;
    let v = sx >= 0 && sy >= 0 && sx < w && sy < h ? bits[sy * w + sx] : 0;
    if (r() < flip) v = 1 - v;
    out[y * w + x] = v;
  }
  return out;
}
const fakeSig = (seed, opts) => {
  opts = opts || {};
  const W = 22, Hh = 26, n = 7, NW = 360, NH = 31;
  const reg = new Uint8Array(n * W * Hh);
  for (let k = 0; k < n; k++) {
    let box = strokes(seed * 100 + k, W, Hh, 4, 2);
    if (opts.dx !== undefined) box = shiftBits(box, W, Hh, opts.dx, opts.dy, 0.02, seed + k);
    reg.set(box, k * W * Hh);
  }
  let name = strokes(seed * 7 + 1, NW, NH, 14, 2);
  if (opts.dx !== undefined) name = shiftBits(name, NW, NH, opts.dx * 2, opts.dy, 0.01, seed);
  return SIM.makeSignature({ n, w: W, h: Hh, bits: reg }, { w: NW, h: NH, bits: name });
};
test('letra: la misma hoja fotografiada otra vez (corrida y con ruido) se reconoce', () => {
  for (let s = 1; s <= 6; s++) {
    const c = SIM.compare(fakeSig(s), fakeSig(s, { dx: (s % 3) - 1, dy: 1 - (s % 2) }));
    assert.ok(c.reg > 0.65, 'registro ' + c.reg);
    assert.ok(c.name > 0.65, 'nombre ' + c.name);
    assert.ok(c.score >= SIM.SIMILAR_THRESHOLD);
  }
});
test('letra: dos hojas distintas no se confunden', () => {
  let max = -1;
  for (let a = 1; a <= 8; a++) for (let b = a + 1; b <= 8; b++) max = Math.max(max, SIM.compare(fakeSig(a), fakeSig(b)).score);
  assert.ok(max < 0.4, 'el parecido máximo entre hojas distintas fue ' + max);
});
test('letra: el descarte a mitad de resolución no cambia el veredicto (METSI-30)', () => {
  const sigs = [];
  for (let a = 1; a <= 8; a++) {
    sigs.push(fakeSig(a));
    sigs.push(fakeSig(a, { dx: (a % 3) - 1, dy: 1 - (a % 2) })); // la misma hoja corrida y con ruido
    sigs.push(fakeSig(a, { dx: 3, dy: -1 })); // corrimiento grande (en el nombre son 6 px)
  }
  let pairs = 0, same = 0;
  for (let i = 0; i < sigs.length; i++) for (let j = i + 1; j < sigs.length; j++) {
    const fast = SIM.compare(sigs[i], sigs[j]), exact = SIM.compare(sigs[i], sigs[j], { exact: true });
    pairs++;
    for (const thr of [SIM.SIMILAR_THRESHOLD, 0.75]) assert.equal(fast.score >= thr, exact.score >= thr, `veredicto distinto en el par ${i}-${j} con umbral ${thr}`);
    if (exact.score >= SIM.SIMILAR_THRESHOLD) { same++; assert.equal(fast.score, exact.score, 'si se parecen, el valor tiene que ser el exacto'); }
  }
  assert.ok(same >= 8, 'tiene que haber pares de la misma hoja para que la prueba valga (' + same + ' de ' + pairs + ')');
});
test('letra: sin tinta no se puede comparar (null)', () => {
  const empty = SIM.makeSignature({ n: 7, w: 22, h: 26, bits: new Uint8Array(7 * 22 * 26) }, null);
  assert.equal(SIM.compare(empty, fakeSig(1)).score, null);
  assert.equal(SIM.compare(empty, empty).score, null);
});

// ---------- casos a revisar ----------
const REV = require('../js/review.js');
const rsheet = (extra) => ({ id: 's1', fileName: 'a.jpg', failed: false, version: 3, answers: [[0], [1, 2], []], autoAnswers: [[0], [1, 2], []], modalidad: 1, autoModalidad: 1,
  scan: { H: [1, 0, 0, 0, 1, 0, 0, 0, 1], scores: { mod: [0.1, 0.5], ans: [[0.5]] } }, nombre: 'Ana', registro: '99', crops: { reg: 'x', name: 'y' }, ...extra });
test('revisión: una hoja sin banderas ni correcciones no es un caso', () => {
  assert.equal(REV.needsReview(rsheet()), false);
  assert.equal(REV.buildCases([rsheet()], { letters: 'ABCDE' }).length, 0);
});
test('revisión: detecta las respuestas corregidas a mano', () => {
  const s = rsheet({ answers: [[0], [1], [3]] });
  assert.deepEqual(REV.editedQuestions(s).map((e) => e.q), [1, 2]);
  assert.equal(REV.needsReview(s), true);
});
test('revisión: la bandera de hoja y de pregunta marcan el caso', () => {
  assert.equal(REV.needsReview(rsheet({ review: { flag: true, note: '', q: {} } })), true);
  const s = rsheet({ review: { flag: false, note: '', q: { 4: true, 2: false } } });
  assert.deepEqual(REV.flaggedQuestions(s), [4]);
  assert.equal(REV.needsReview(s), true);
});
test('revisión: la modalidad corregida también cuenta', () => {
  assert.equal(REV.needsReview(rsheet({ modalidad: 0 })), true);
});
test('revisión: los casos NO incluyen nombre, registro ni recortes de la foto', () => {
  const cases = REV.buildCases([rsheet({ answers: [[0], [1], [3]], review: { flag: true, note: 'la 3 no la leyó', q: { 2: true } } })], { letters: 'ABCDE' });
  assert.equal(cases.length, 1);
  const txt = JSON.stringify(cases);
  assert.ok(!/Ana|99|crops|nombre|registro/.test(txt.replace(/"fileName":"[^"]*"/, '')), 'datos personales en el caso: ' + txt);
  assert.deepEqual(cases[0].edited, [{ q: 2, auto: 'BC', final: 'B' }, { q: 3, auto: '', final: 'D' }]);
  assert.deepEqual(cases[0].flaggedQuestions, [3]);
  assert.equal(cases[0].note, 'la 3 no la leyó');
  assert.ok(cases[0].scores && cases[0].H);
});
test('revisión: las hojas con error de lectura entran solo si se marcan', () => {
  const failed = { id: 'f', failed: true, error: 'No se encontraron las 4 marcas', fileName: 'b.jpg', answers: [] };
  assert.equal(REV.needsReview(failed), false);
  failed.review = { flag: true, note: '', q: {} };
  const c = REV.buildCases([failed], { letters: 'ABCDE' });
  assert.equal(c.length, 1);
  assert.match(c[0].error, /4 marcas/);
});

// ---------- Drive (simulado) y combinación de estados ----------
const { createDrive } = require('../js/drive.js');
const { mergeStates } = require('../js/merge.js');
const { createMockDrive } = require('./mockdrive.js');

const asyncTests = [];
function atest(name, fn) { asyncTests.push([name, fn]); }

atest('drive: crea carpetas, sube y lee archivos (texto y binario)', async () => {
  const mock = createMockDrive();
  const d = createDrive({ fetch: mock.fetch, getToken: async () => 'tok' });
  const root = await d.ensureRootFolder();
  assert.equal(await d.ensureRootFolder(), root, 'no duplica la carpeta raíz');
  assert.equal(await d.findExamFolder(root, 'e1'), null);
  const folder = await d.createExamFolder(root, 'e1', "1er parcial · d'Ana");
  assert.equal(await d.findExamFolder(root, 'e1'), folder);
  await d.upsertFile(folder, 'datos.json', 'application/json', JSON.stringify({ hola: 'ñandú' }), { examId: 'e1' });
  await d.upsertFile(folder, 'datos.json', 'application/json', JSON.stringify({ hola: 'ñandú 2' }), { examId: 'e1' });
  assert.deepEqual(await d.readJson(folder, 'datos.json'), { hola: 'ñandú 2' });
  assert.equal([...mock.files.values()].filter((f) => f.name === 'datos.json').length, 1, 'reemplaza, no duplica');
  const bytes = Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x0d, 0x0a, 0x80, 0x7f]);
  const pid = await d.upsertFile(folder, 'hoja-1.jpg', 'image/jpeg', new Blob([bytes]), { examId: 'e1' });
  const back = Buffer.from(await (await d.downloadBlob(pid)).arrayBuffer());
  assert.deepEqual([...back], [...bytes], 'la foto vuelve idéntica');
  const exams = await d.listExams(root);
  assert.equal(exams.length, 1);
  assert.equal(exams[0].examId, 'e1');
  await d.renameFolder(folder, 'Otro nombre');
  assert.equal((await d.listExams(root))[0].name, 'Otro nombre');
});

atest('drive: la subcarpeta se crea una sola vez', async () => {
  const mock = createMockDrive();
  const d = createDrive({ fetch: mock.fetch, getToken: async () => 'tok' });
  const root = await d.ensureRootFolder();
  const a = await d.ensureSubfolder(root, 'a-revisar');
  assert.equal(await d.ensureSubfolder(root, 'a-revisar'), a);
  assert.equal([...mock.files.values()].filter((f) => f.name === 'a-revisar').length, 1);
});

atest('drive: sin credenciales devuelve 401 con status', async () => {
  const mock = createMockDrive();
  const d = createDrive({ fetch: (u, o) => mock.fetch(u, { ...o, headers: {} }), getToken: async () => 'tok' });
  await assert.rejects(() => d.ensureRootFolder(), (e) => e.status === 401);
});

// ---------- Drive: menos pedidos (METSI-33) ----------
const { mapLimit } = require('../js/batch.js');
const lists = (mock) => mock.log.filter((l) => /^GET \/drive\/v3\/files\?q=/.test(l)).length;
const downloads = (mock) => mock.log.filter((l) => /alt=media/.test(l)).length;
async function driveWithFolder() {
  const mock = createMockDrive();
  const d = createDrive({ fetch: mock.fetch, getToken: async () => 'tok' });
  const root = await d.ensureRootFolder();
  const folder = await d.createExamFolder(root, 'e1', 'Examen');
  return { mock, d, folder };
}
atest('drive: una vez conocida la carpeta, sincronizar de nuevo no busca ni baja nada de más', async () => {
  const { mock, d, folder } = await driveWithFolder();
  await d.prime(folder);
  const first = await d.upsertFileInfo(folder, 'datos.json', 'application/json', '{"a":1}', {});
  assert.ok(first.md5Checksum, 'Drive informa la huella de lo que quedó');
  mock.log.length = 0;
  // segunda sincronización sin cambios de otro equipo: se mira la huella, no se baja el archivo
  const got = await d.readJsonIfChanged(folder, 'datos.json', first.md5Checksum);
  assert.equal(got.changed, false);
  const second = await d.upsertFileInfo(folder, 'datos.json', 'application/json', '{"a":2}', {});
  await d.upsertFileInfo(folder, 'resultados.csv', 'text/csv', 'x', {});
  assert.equal(lists(mock), 0, 'ninguna búsqueda por nombre: ' + mock.log.join(' | '));
  assert.equal(downloads(mock), 0, 'no se bajó datos.json');
  assert.notEqual(second.md5Checksum, first.md5Checksum);
});
atest('drive: si otro equipo cambió datos.json, sí se baja', async () => {
  const { mock, d, folder } = await driveWithFolder();
  const mine = await d.upsertFileInfo(folder, 'datos.json', 'application/json', '{"de":"yo"}', {});
  const other = createDrive({ fetch: mock.fetch, getToken: async () => 'tok' }); // otro dispositivo
  await other.upsertFileInfo(folder, 'datos.json', 'application/json', '{"de":"otro"}', {});
  const got = await d.readJsonIfChanged(folder, 'datos.json', mine.md5Checksum);
  assert.equal(got.changed, true);
  assert.deepEqual(got.data, { de: 'otro' });
});
atest('drive: subir muchas fotos nuevas no hace una búsqueda por cada una', async () => {
  const { mock, d, folder } = await driveWithFolder();
  await d.prime(folder);
  mock.log.length = 0;
  for (let i = 0; i < 12; i++) await d.upsertFile(folder, `hoja-${i}.jpg`, 'image/jpeg', new Blob([Buffer.from([i])]), {});
  assert.equal(lists(mock), 0);
  assert.equal([...mock.files.values()].filter((f) => /^hoja-/.test(f.name)).length, 12);
});
atest('drive: el prime reconoce lo que ya había y no lo duplica', async () => {
  const { mock, d, folder } = await driveWithFolder();
  await d.upsertFile(folder, 'hoja-1.jpg', 'image/jpeg', new Blob([Buffer.from([1])]), {});
  const again = createDrive({ fetch: mock.fetch, getToken: async () => 'tok' }); // sesión nueva: no recuerda nada
  await again.prime(folder);
  await again.upsertFile(folder, 'hoja-1.jpg', 'image/jpeg', new Blob([Buffer.from([2])]), {});
  assert.equal([...mock.files.values()].filter((f) => f.name === 'hoja-1.jpg').length, 1);
});
atest('drive: si borraron el archivo por fuera, se crea de nuevo; y forget vuelve a buscar', async () => {
  const { mock, d, folder } = await driveWithFolder();
  await d.prime(folder);
  const a = await d.upsertFile(folder, 'datos.json', 'application/json', '{}', {});
  mock.files.delete(a); // alguien lo borró en Drive
  const b = await d.upsertFile(folder, 'datos.json', 'application/json', '{"n":1}', {});
  assert.notEqual(b, a);
  assert.deepEqual(await d.readJson(folder, 'datos.json'), { n: 1 });
  d.forget(folder);
  mock.log.length = 0;
  await d.upsertFile(folder, 'datos.json', 'application/json', '{"n":2}', {});
  assert.equal(lists(mock), 1, 'después de forget vuelve a buscar el archivo');
  d.forgetAll();
  await d.prime(folder);
  mock.log.length = 0;
  await d.upsertFile(folder, 'datos.json', 'application/json', '{"n":3}', {});
  assert.equal(lists(mock), 0, 'prime después de forgetAll vuelve a recordar sin buscar por nombre');
});
atest('subidas en paralelo: nunca más de 3 a la vez, y un error frena las que faltan', async () => {
  let running = 0, peak = 0, started = 0;
  await mapLimit(Array.from({ length: 10 }, (_, i) => i), 3, async () => { started++; running++; peak = Math.max(peak, running); await new Promise((r) => setTimeout(r, 5)); running--; });
  assert.equal(started, 10); assert.equal(peak, 3);
  started = 0;
  await assert.rejects(() => mapLimit(Array.from({ length: 20 }, (_, i) => i), 3, async (i) => { started++; await new Promise((r) => setTimeout(r, 2)); if (i === 4) throw new Error('corte'); }), /corte/);
  assert.ok(started < 20, 'después del error no se siguen empezando subidas (' + started + ')');
});

// ---------- calibración con casos reales (tools/calibrar.js) ----------
const Calibrar = require('../tools/calibrar.js');
const { LETTERS: ABC } = require('../js/layout.js');
const casoDe = (exam, scan, extra) => ({ id: 'x', version: 4, scores: scan.scores, flaggedQuestions: [], edited: [], ...extra });
const examenDe = (cfg) => ({ numQuestions: cfg.numQuestions, numOptions: cfg.numOptions, threshold: 0.085 });

test('calibración: una hoja bien leída no da errores y la corrección a mano se respeta', () => {
  const exam = makeExam(CFG10, 21);
  const scan = scanImage(renderPhoto(exam.L, exam.marks, { seed: 9 }), exam.layoutFor);
  assert.ok(scan.ok, scan.error);
  const verdad = exam.answers[0].map((i) => ABC[i]).join('');
  const hojas = [{ file: 'f.json', id: 'x', exam: examenDe(CFG10), caso: casoDe(exam, scan, { edited: [{ q: 1, auto: 'Z', final: verdad }] }) }];
  assert.equal(Calibrar.evaluate(hojas, 0.085, 0.085).wrong, 0);
  // si el docente "corrigió" a otra letra, la lectura actual figura como error en esa pregunta
  const otra = ABC[(exam.answers[0][0] + 1) % CFG10.numOptions];
  hojas[0].caso.edited = [{ q: 1, auto: verdad, final: otra }];
  const r = Calibrar.evaluate(hojas, 0.085, 0.085);
  assert.equal(r.wrong, 1);
  assert.equal(r.detail[0].q, 1);
});
test('calibración: las preguntas marcadas con bandera y las hojas ilegibles no cuentan', () => {
  const exam = makeExam(CFG10, 22);
  const scan = scanImage(renderPhoto(exam.L, exam.marks, { seed: 10 }), exam.layoutFor);
  const hojas = [{ file: 'f.json', id: 'x', exam: examenDe(CFG10), caso: casoDe(exam, scan, { flaggedQuestions: [1, 2, 3] }) }];
  assert.equal(Calibrar.evaluate(hojas, 0.085, 0.085).total, CFG10.numQuestions - 3);
  const tmp = require('os').tmpdir() + '/metsi-casos-' + process.pid + '.json';
  require('fs').writeFileSync(tmp, JSON.stringify({ examen: examenDe(CFG10), casos: [{ id: 'a', failed: true }, casoDe(exam, scan)] }));
  assert.equal(Calibrar.loadCases([tmp]).length, 1);
  require('fs').unlinkSync(tmp);
});
test('calibración: el barrido de umbrales incluye el umbral por defecto sin errores en fotos sintéticas', () => {
  const hojas = [23, 24, 25].map((sd) => {
    const exam = makeExam(CFG10, sd);
    const scan = scanImage(renderPhoto(exam.L, exam.marks, { seed: sd }), exam.layoutFor);
    return { file: 'f.json', id: String(sd), exam: examenDe(CFG10), caso: casoDe(exam, scan, { edited: exam.answers.map((a, q) => ({ q: q + 1, auto: '', final: a.map((i) => ABC[i]).join('') })) }) };
  });
  const filas = Calibrar.sweep(hojas, 0.06, 0.12, 0.01, 0.085);
  assert.equal(filas.find((f) => f.threshold === 0.08 || f.threshold === 0.09).wrong, 0);
});
// Casos reales aportados por el docente (tests/fixtures/real/*.json): la lectura actual debe coincidir con lo que corrigió.
{
  const reales = Calibrar.loadCases(Calibrar.listFiles([Calibrar.DEFAULT_DIR]));
  if (reales.length) {
    test('calibración: la lectura coincide con las respuestas corregidas en los casos reales (' + reales.length + ' hojas)', () => {
      // Piso por defecto (0,17; el umbral se adapta a cada hoja). Con las 40 hojas reales (18/11 y 19/11, grilla ajustada) quedan 18 de
      // 789 mal leídas: marcas tachadas o anotadas a mano por el alumno («NO D») y marcas muy tenues que la app marca como dudosas.
      // El tope evita que la lectura empeore; si mejora, bajá el tope.
      const r = Calibrar.evaluate(reales, 0.17, 0.17);
      assert.ok(r.wrong <= 18, 'preguntas mal leídas (tope 18): ' + r.wrong + ' ' + JSON.stringify(r.detail.slice(0, 8)));
    });
  } else console.log('  --  calibración con casos reales omitida (tests/fixtures/real/ está vacía)');
}

test('letra: la firma con recortes ubicados no se parece entre hojas distintas y sí entre la misma hoja (aunque las líneas impresas sean iguales)', () => {
  const rng1 = rng(11), rng2 = rng(12);
  const printed = (w, h) => { const d = new Uint8ClampedArray(w * h * 4).fill(235); for (let x = 0; x < w; x++) for (const y of [0, 1, h - 2, h - 1]) { const k = (y * w + x) * 4; d[k] = d[k + 1] = d[k + 2] = 40; } return d; };
  const cell = (rnd, dx) => { const w = 66, h = 76, d = printed(w, h); for (let t = 0; t < 120; t++) { const x = Math.floor(10 + rnd() * 46) + dx, y = Math.floor(10 + rnd() * 56); for (let k = 0; k < 3; k++) { const i = (y * w + Math.min(w - 1, x + k)) * 4; d[i] = d[i + 1] = d[i + 2] = 30; } } return { width: w, height: h, data: d }; };
  const nameImg = (rnd) => { const w = 1200, h = 160, d = printed(w, h); for (let t = 0; t < 900; t++) { const x = 340 + Math.floor(rnd() * 780), y = 45 + Math.floor(rnd() * 60); const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = 30; } return { width: w, height: h, data: d }; };
  const box = { w: 8, h: 9 };
  const sheet = (seed) => { const r = rng(seed); return { cells: Array.from({ length: 6 }, () => cell(r, 0)), name: nameImg(r) }; };
  const A = sheet(21), B = sheet(22);
  const sig = (s) => SIM.signatureFromCrops(s.cells, s.name, 120, box);
  const same = SIM.compare(sig(A), sig(A)).score, diff = SIM.compare(sig(A), sig(B)).score;
  assert.ok(same > 0.9, 'la misma hoja: ' + same);
  assert.ok(diff < SIM.thresholdFor(sig(A)), 'hojas distintas con las mismas líneas impresas: ' + diff);
  assert.equal(SIM.thresholdFor({ v: 2 }), 0.75);
  assert.equal(SIM.thresholdFor({ v: 1 }), SIM.SIMILAR_THRESHOLD);
});

// ---------- archivo de examen (.json) ----------
const ExamFile = require('../js/examfile.js');
test('archivo de examen: exportar e importar da lo mismo (ida y vuelta)', () => {
  const cfg = { title: '2do Parcial', numQuestions: 3, numOptions: 5, penalty: 0.5 };
  const key = [{ correct: [1, 3], points: 5 }, { correct: [2], points: 2.5 }, { correct: [], points: 5 }];
  const file = ExamFile.build(cfg, key);
  assert.deepEqual(file.clave[0], { correctas: ['B', 'D'], puntos: 5 });
  const r = ExamFile.parse(JSON.stringify(file), { maxQuestions: () => 32 });
  assert.ok(r.ok, r.errors.join(' | '));
  assert.deepEqual(r.exam, { title: '2do Parcial', numQuestions: 3, numOptions: 5, penalty: 0.5, key });
});
test('archivo de examen: acepta correctas como texto y coma decimal, y avisa todos los errores juntos', () => {
  const ok = ExamFile.parse(JSON.stringify({ formato: 'metsi-examen', preguntas: 2, opciones: '4', penalizacion: '0,25', clave: [{ correctas: 'b, d', puntos: '1,5' }, { correctas: ['A'], puntos: 1 }] }));
  assert.ok(ok.ok, ok.errors.join(' | '));
  assert.deepEqual(ok.exam.key, [{ correct: [1, 3], points: 1.5 }, { correct: [0], points: 1 }]);
  assert.equal(ok.exam.penalty, 0.25);
  const bad = ExamFile.parse(JSON.stringify({ formato: 'otro', preguntas: 3, opciones: 4, penalizacion: 2, clave: [{ correctas: ['E'], puntos: 1 }, { correctas: ['AB'], puntos: -1 }] }), { maxQuestions: () => 2 });
  assert.equal(bad.ok, false);
  const txt = bad.errors.join('\n');
  for (const frag of ['formato', 'hasta 2 preguntas', 'penalizacion', 'trae 2 entradas', 'Pregunta 1', '"E"', 'Pregunta 2', '"AB"', 'puntos']) assert.ok(txt.includes(frag), 'falta el aviso sobre ' + frag + ' en:\n' + txt);
  assert.equal(ExamFile.parse('no es json').ok, false);
  assert.equal(ExamFile.parse('[]').ok, false);
});

// ---------- reintentos y renovación de sesión ----------
const { withRetry, isRetryable } = require('../js/retry.js');
const { createTokenManager } = require('../js/auth.js');
const httpErr = (status) => Object.assign(new Error('http ' + status), { status });
const netErr = () => Object.assign(new Error('red'), { network: true });

atest('reintentos: se reintenta con espera creciente y termina bien', async () => {
  const waits = []; let calls = 0;
  const r = await withRetry(async () => { if (++calls < 4) throw netErr(); return 'ok'; }, { sleep: async (ms) => waits.push(ms) });
  assert.equal(r, 'ok');
  assert.deepEqual(waits, [1000, 2000, 4000]);
});
atest('reintentos: la espera tiene un tope y los intentos son limitados', async () => {
  const waits = []; let calls = 0;
  await assert.rejects(() => withRetry(async () => { calls++; throw httpErr(503); }, { retries: 5, maxMs: 3000, sleep: async (ms) => waits.push(ms) }), (e) => e.status === 503);
  assert.equal(calls, 6);
  assert.deepEqual(waits, [1000, 2000, 3000, 3000, 3000]);
});
atest('reintentos: errores que no se arreglan repitiendo (401, 403, 404) no se reintentan', async () => {
  for (const st of [400, 401, 403, 404]) {
    let calls = 0;
    await assert.rejects(() => withRetry(async () => { calls++; throw httpErr(st); }, { sleep: async () => {} }));
    assert.equal(calls, 1, 'status ' + st);
  }
});
test('reintentos: cuáles errores son reintentables', () => {
  assert.equal(isRetryable(netErr()), true);
  for (const st of [408, 429, 500, 502, 503, 504]) assert.equal(isRetryable(httpErr(st)), true, String(st));
  assert.equal(isRetryable(httpErr(404)), false);
  assert.equal(isRetryable(new Error('sin status')), false);
});

atest('drive: un identificador raro no llega a la URL ni a la búsqueda', async () => {
  const { createDrive } = require('../js/drive.js');
  const llamadas = [];
  const d = createDrive({ fetch: async (u) => { llamadas.push(u); return { ok: true, status: 200, json: async () => ({ files: [] }), blob: async () => ({}) }; }, getToken: async () => 't', retries: 0 });
  for (const mal of ['abc/permissions', "x' or name contains '", '../x', '']) {
    await assert.rejects(() => d.downloadBlob(mal), /Identificador/);
    await assert.rejects(() => d.renameFolder(mal, 'n'), /Identificador/);
    await assert.rejects(() => d.readJson(mal, 'datos.json'), /Identificador/);
    await assert.rejects(() => d.listExams(mal), /Identificador/);
  }
  assert.equal(llamadas.length, 0);
  await d.downloadBlob('Abc-123_x');
  assert.equal(llamadas.length, 1);
});

atest('drive: un corte de red pasajero no pierde la operación', async () => {
  const mock = createMockDrive();
  let fails = 2;
  const flaky = (u, o) => (fails-- > 0 ? Promise.reject(new TypeError('Failed to fetch')) : mock.fetch(u, o));
  const waits = [];
  const d = createDrive({ fetch: flaky, getToken: async () => 'tok', sleep: async (ms) => waits.push(ms) });
  const root = await d.ensureRootFolder();
  assert.ok(root);
  assert.deepEqual(waits, [1000, 2000]);
});
atest('drive: un error 503 se reintenta y luego se recupera', async () => {
  const mock = createMockDrive();
  let fails = 1;
  const f = async (u, o) => (fails-- > 0 ? new Response('{}', { status: 503 }) : mock.fetch(u, o));
  const d = createDrive({ fetch: f, getToken: async () => 'tok', sleep: async () => {} });
  const root = await d.ensureRootFolder();
  await d.upsertFile(root, 'datos.json', 'application/json', '{"a":1}');
  assert.deepEqual(await d.readJson(root, 'datos.json'), { a: 1 });
});
atest('drive: si el corte sigue, falla con network=true después de los intentos', async () => {
  let calls = 0;
  const d = createDrive({ fetch: () => { calls++; return Promise.reject(new TypeError('Failed to fetch')); }, getToken: async () => 'tok', sleep: async () => {}, retries: 3 });
  await assert.rejects(() => d.ensureRootFolder(), (e) => e.network === true);
  assert.equal(calls, 4);
});
atest('drive: un 401 pide un token nuevo y reintenta una sola vez', async () => {
  const mock = createMockDrive();
  let current = 'viejo', refreshes = 0;
  const f = async (u, o) => (o.headers.Authorization === 'Bearer viejo' ? new Response('{}', { status: 401 }) : mock.fetch(u, o));
  const d = createDrive({ fetch: f, getToken: async () => current, refreshToken: async () => { refreshes++; current = 'nuevo'; return current; }, sleep: async () => {} });
  assert.ok(await d.ensureRootFolder());
  assert.equal(refreshes, 1);
});
atest('drive: si el 401 persiste tras renovar el token, falla sin repetir sin fin', async () => {
  let calls = 0, refreshes = 0;
  const f = async () => { calls++; return new Response('{}', { status: 401 }); };
  const d = createDrive({ fetch: f, getToken: async () => 'x', refreshToken: async () => { refreshes++; return 'y'; }, sleep: async () => {} });
  await assert.rejects(() => d.ensureRootFolder(), (e) => e.status === 401);
  assert.equal(calls, 2);
  assert.equal(refreshes, 1);
});

// Reloj y temporizadores falsos para probar la renovación sin esperar.
function fakeClock() {
  let t = 0, seq = 0; const timers = new Map();
  return {
    now: () => t,
    setTimer: (f, ms) => { timers.set(++seq, { at: t + ms, f }); return seq; },
    clearTimer: (id) => timers.delete(id),
    async advance(ms) {
      const end = t + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, v]) => v.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]); t = due[1].at; due[1].f();
        await new Promise((r) => setImmediate(r));
      }
      t = end;
    },
    pending: () => timers.size,
  };
}
atest('sesión: el token se guarda y se reutiliza hasta vencer', async () => {
  const clk = fakeClock(); let calls = 0;
  const m = createTokenManager({ ...clk, request: async () => ({ access_token: 't' + ++calls, expires_in: 3600 }), renewBeforeMs: 0 });
  assert.equal(await m.get(), 't1');
  assert.equal(await m.get(), 't1');
  assert.equal(calls, 1);
  assert.equal(m.status(), 'ok');
});
atest('sesión: pedidos simultáneos comparten un solo pedido de token', async () => {
  const clk = fakeClock(); let calls = 0;
  const m = createTokenManager({ ...clk, request: async () => { calls++; return { access_token: 't', expires_in: 3600 }; } });
  const all = await Promise.all([m.get(), m.get(), m.get()]);
  assert.deepEqual(all, ['t', 't', 't']);
  assert.equal(calls, 1);
});
atest('sesión: se renueva sola 5 minutos antes de vencer', async () => {
  const clk = fakeClock(); let calls = 0;
  const m = createTokenManager({ ...clk, request: async () => ({ access_token: 't' + ++calls, expires_in: 3600 }) });
  await m.get();
  await clk.advance(3600000 - 300000 - 1000);
  assert.equal(calls, 1);
  await clk.advance(1500);
  assert.equal(calls, 2);
  assert.equal(await m.get(), 't2');
  assert.equal(m.status(), 'ok');
});
atest('sesión: si no se puede renovar sin interacción pasa a needs-login y luego se recupera', async () => {
  const clk = fakeClock(); let calls = 0; let popupBlocked = false; const changes = [];
  const m = createTokenManager({ ...clk, onChange: (s) => changes.push(s),
    request: async () => { calls++; if (popupBlocked) throw new Error('popup_failed_to_open'); return { access_token: 't' + calls, expires_in: 3600 }; } });
  await m.get();
  popupBlocked = true;
  await clk.advance(3600000);
  assert.equal(m.status(), 'needs-login');
  await assert.rejects(() => m.get(), /popup/);
  popupBlocked = false;
  assert.equal(await m.get(), 't4');
  assert.equal(m.status(), 'ok');
  assert.deepEqual(changes, ['ok', 'needs-login', 'ok']);
});
atest('sesión: invalidate descarta el token y el siguiente get pide uno nuevo', async () => {
  const clk = fakeClock(); let calls = 0;
  const m = createTokenManager({ ...clk, request: async () => ({ access_token: 't' + ++calls, expires_in: 3600 }) });
  await m.get();
  m.invalidate();
  assert.equal(m.has(), false);
  assert.equal(await m.get(), 't2');
});

const sh = (id, t, extra) => ({ id, createdAt: t, updatedAt: t, answers: [[0]], registro: '', ...extra });
test('merge: une hojas de ambos lados, ordenadas por creación', () => {
  const m = mergeStates({ sheets: [sh('a', 1), sh('c', 3)], deleted: {} }, { sheets: [sh('b', 2)], deleted: {} });
  assert.deepEqual(m.sheets.map((x) => x.id), ['a', 'b', 'c']);
});
test('merge: gana la edición más reciente de una misma hoja', () => {
  const local = { sheets: [sh('a', 1, { registro: 'viejo' })], deleted: {} };
  const remote = { sheets: [{ ...sh('a', 1), updatedAt: 9, registro: '123' }], deleted: {} };
  assert.equal(mergeStates(local, remote).sheets[0].registro, '123');
  assert.equal(mergeStates(remote, local).sheets[0].registro, '123');
});
test('merge: una hoja borrada no reaparece, pero una editada después sí', () => {
  const del = { sheets: [], deleted: { a: 5 } };
  assert.equal(mergeStates(del, { sheets: [sh('a', 1)], deleted: {} }).sheets.length, 0);
  assert.equal(mergeStates({ sheets: [sh('a', 1)], deleted: {} }, del).sheets.length, 0);
  assert.equal(mergeStates(del, { sheets: [{ ...sh('a', 1), updatedAt: 8 }], deleted: {} }).sheets.length, 1);
});
test('merge: conserva el photoId aunque gane la otra versión', () => {
  const local = { sheets: [sh('a', 1, { photoId: 'P' })], deleted: {} };
  const remote = { sheets: [{ ...sh('a', 1), updatedAt: 7 }], deleted: {} };
  assert.equal(mergeStates(local, remote).sheets[0].photoId, 'P');
});
test('merge: configuración y clave de la versión más nueva', () => {
  const a = { cfg: { t: 'a' }, key: [1], cfgUpdatedAt: 1, sheets: [], deleted: {} };
  const b = { cfg: { t: 'b' }, key: [2], cfgUpdatedAt: 5, sheets: [], deleted: {} };
  assert.deepEqual(mergeStates(a, b).cfg, { t: 'b' });
  assert.deepEqual(mergeStates(b, a).key, [2]);
});

// ---------- lectura del número de registro (OCR local) ----------
const DIGITS = require('../js/digits.js');
const { cropRegion } = require('../js/scanner.js');
const DFX = require('./fixtures/digits-sample.json');
const dimgs = DFX.images.map((b) => Float32Array.from(Buffer.from(b, 'base64'), (v) => v / 255));

test('dígitos: el modelo tiene la forma esperada y clasifica dígitos sueltos', () => {
  const model = require('../js/digit-model.js');
  assert.deepEqual(model.layers.map((l) => [l.in, l.out]), [[784, 128], [128, 64], [64, 10]]);
  let ok = 0;
  dimgs.forEach((img, i) => { const p = DIGITS.classify(img); if (p.indexOf(Math.max(...p)) === DFX.labels[i]) ok++; });
  assert.ok(ok >= dimgs.length * 0.95, `acertó ${ok} de ${dimgs.length}`);
});

test('registro: un casillero tachado con X o con una raya cuenta como vacío (no se lee como dígito)', () => {
  const W = 66, H = 76;
  const cell = (draw) => {
    const data = new Uint8ClampedArray(W * H * 4).fill(255);
    const dot = (x, y) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = Math.round(x) + dx, Y = Math.round(y) + dy; if (X >= 0 && Y >= 0 && X < W && Y < H) { const k = (Y * W + X) * 4; data[k] = data[k + 1] = data[k + 2] = 30; } } };
    const line = (x0, y0, x1, y1) => { for (let t = 0; t <= 1; t += 0.005) dot(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t); };
    draw(line);
    return { width: W, height: H, data };
  };
  assert.equal(DIGITS.readCell(cell((l) => { l(4, 4, 62, 72); l(62, 4, 4, 72); })).empty, true, 'la X es un casillero vacío');
  assert.equal(DIGITS.readCell(cell((l) => l(6, 38, 60, 38))).empty, true, 'la raya es un casillero vacío');
  assert.equal(DIGITS.readCell(cell((l) => { l(12, 12, 54, 12); l(54, 12, 28, 70); })).empty, false, 'un 7 sí es un dígito');
  assert.equal(DIGITS.readCell(cell((l) => l(33, 8, 33, 68))).empty, false, 'un 1 sí es un dígito');
});

// Lee el registro de una hoja sintética con dígitos escritos en los casilleros.
function readSynthRegistro(version, seed, digitIdx, extra) {
  const cfg = { numQuestions: 10, numOptions: 4, modalidades: ['A', 'B'], regDigits: 7 };
  const L = buildLayout(cfg, version);
  const rand = rng(seed * 31 + version);
  const cells = digitIdx.map((k) => (k == null ? null : { img: dimgs[k], dx: (rand() - 0.5) * 1.2, dy: (rand() - 0.5) * 1.2 }));
  const photo = renderPhoto(L, [], { seed, jitter: 60, regBorders: true, regCells: cells, ...extra });
  const scan = scanImage(photo, (v) => buildLayout(cfg, v));
  assert.ok(scan.ok, scan.error);
  return DIGITS.readRegistro(scan.layout.fields.regBoxes, (rect, ppm) => cropRegion(photo, scan.H, rect, ppm));
}

test('dígitos: lee el registro de hojas V1 a V4 (perspectiva, ruido, borde impreso) sin errores silenciosos', () => {
  let total = 0, ok = 0, silent = 0;
  for (const version of [1, 2, 3, 4]) {
    for (let seed = 1; seed <= 3; seed++) {
      const rand = rng(seed * 7 + version);
      const idx = Array.from({ length: 7 }, () => Math.floor(rand() * dimgs.length));
      const res = readSynthRegistro(version, seed, idx);
      res.cells.forEach((c, i) => {
        total++;
        const truth = String(DFX.labels[idx[i]]);
        if (c.ch === truth) ok++; else if (!c.empty && !c.uncertain) silent++;
      });
    }
  }
  assert.ok(ok >= total * 0.97, `acertó ${ok} de ${total}`);
  assert.equal(silent, 0, 'un dígito mal leído tiene que quedar marcado como dudoso');
});

test('dígitos: un «1» (trazo fino y largo) no se confunde con un resto del borde del casillero', () => {
  const ones = DFX.labels.map((l, i) => (l === 1 ? i : -1)).filter((i) => i >= 0);
  const res = readSynthRegistro(4, 9, [...ones, ones[0]].slice(0, 7)); // el fixture trae 6 unos: se repite uno
  assert.equal(res.cells.filter((c) => c.empty).length, 0);
  assert.ok(res.cells.filter((c) => c.ch === '1').length >= 6);
});

test('dígitos: casilleros todos vacíos: no se inventa nada, aunque el borde esté corrido', () => {
  for (const shift of [0, 0.6, -0.6]) {
    const res = readSynthRegistro(4, 3, [null, null, null, null, null, null, null], { regBorderShift: shift });
    assert.ok(res.cells.every((c) => c.empty));
    assert.equal(res.text, '');
    assert.equal(res.complete, false);
    assert.equal(res.sure, false);
  }
});

test('dígitos: un registro de 6 dígitos en 7 casilleros (vacío al principio o al final) se lee completo y seguro', () => {
  const six = [3, 14, 25, 36, 47, 53];
  for (const [name, idx] of [['vacío al final', [...six, null]], ['vacío al principio', [null, ...six]]]) {
    const res = readSynthRegistro(4, 4, idx);
    assert.equal(res.read.length, 6, name);
    assert.equal(res.text.length, 6, name);
    assert.equal(res.text.includes('?'), false, name);
    assert.equal(res.complete, true, name);
    assert.equal(res.sure, true, name);
    assert.equal(res.text, six.map((k) => DFX.labels[k]).join(''), name);
  }
});

test('dígitos: con 7 dígitos no se descarta ninguno, y con 5 (dos vacíos) la lectura no es «segura»', () => {
  const res7 = readSynthRegistro(4, 5, [3, 14, 25, 36, 47, 53, 8]);
  assert.equal(res7.read.length, 7);
  assert.equal(res7.sure, true);
  const res5 = readSynthRegistro(4, 5, [3, 14, 25, 36, 47, null, null]);
  assert.equal(res5.read.length, 5);
  assert.equal(res5.text.includes('?'), false);
  assert.equal(res5.sure, false, 'faltan dígitos: hay que revisar');
});

test('dígitos: un casillero vacío ENTRE dígitos queda como «?» y la lectura no es «segura»', () => {
  const idx = [0, 12, null, 30, 44, 51, 5];
  const res = readSynthRegistro(4, 2, idx);
  assert.equal(res.cells[2].empty, true);
  assert.equal(res.text[2], '?');
  assert.equal(res.text.length, 7);
  assert.equal(res.complete, false);
  assert.equal(res.sure, false);
});

test('casos a revisar: no incluyen el registro leído ni el cargado', () => {
  const s = { id: 'x', fileName: 'a.jpg', failed: false, registro: '9876543', regAuto: { text: '9876543', st: 'kkkkkkk' },
    answers: [[0]], autoAnswers: [[1]], review: { flag: true, note: '', q: {} } };
  const out = JSON.stringify(REV.buildCases([s], { letters: 'ABCD', exam: {} }));
  assert.equal(out.includes('9876543'), false);
  assert.equal(out.includes('regAuto'), false);
});

// ---------- tanda de fotos: guardado tras cada una (METSI-28) y gris compartido (METSI-29) ----------
const { runBatch } = require('../js/batch.js');
atest('tanda: se guarda después de cada foto, así un corte a mitad no pierde lo ya leído', async () => {
  const sheets = [], saved = [];
  const save = () => saved.push(sheets.length); // lo que quedaría guardado en ese momento
  const tally = await runBatch(['a', 'b', 'c', 'd'], async (item, i) => {
    if (i === 3) throw new Error('la pestaña se cerró'); // corte en la cuarta foto
    sheets.push(item); return 'added';
  }, save);
  assert.deepEqual(saved, [1, 2, 3, 3], 'tras cada foto el guardado ya incluye las hojas anteriores');
  assert.equal(tally.added, 3);
  assert.equal(tally.failed, 1, 'un error en una foto no frena a las demás');
});
atest('tanda: cuenta cada resultado y avisa el progreso', async () => {
  const prog = [];
  const res = ['added', 'skipped', 'discarded', 'added'];
  const tally = await runBatch(res, async (r) => r, () => {}, (i, n) => prog.push([i, n]));
  assert.deepEqual(tally, { added: 2, skipped: 1, discarded: 1, failed: 0 });
  assert.deepEqual(prog, [[0, 4], [1, 4], [2, 4], [3, 4]]);
});
test('lectura: reutilizar el gris da exactamente los mismos recortes y la misma lectura', () => {
  const exam = makeExam({ numQuestions: 20, numOptions: 5, regDigits: 7, modalidades: ['A', 'B'] }, 31);
  const a = renderPhoto(exam.L, exam.marks, { seed: 31 });
  const b = { width: a.width, height: a.height, data: Uint8ClampedArray.from(a.data) }; // copia: no comparte el gris guardado
  const sa = scanImage(a, exam.layoutFor), sb = scanImage(b, exam.layoutFor);
  assert.deepEqual(sa.scores, sb.scores);
  const rect = { x: 14, y: 18, w: 124, h: 30 };
  for (let k = 0; k < 3; k++) { // la segunda y tercera vez ya usan el gris guardado
    const ca = cropRegion(a, sa.H, rect, 10), cb = cropRegion(b, sb.H, rect, 10);
    assert.deepEqual(ca.data, cb.data);
  }
  const na = require('../js/scanner.js').nameCrop(a, sa.H, exam.L.header.nameLineY, 10);
  const nb = require('../js/scanner.js').nameCrop(b, sb.H, exam.L.header.nameLineY, 10);
  assert.deepEqual(na && na.data, nb && nb.data);
});

// ---------- guardado diferido (METSI-32) ----------
test('guardado diferido: varios pedidos seguidos se agrupan en un solo guardado', () => {
  const { createDeferred } = require('../js/storage.js');
  const queue = []; let n = 0;
  const fake = { setTimeout: (f) => { queue.push(f); return queue.length; }, clearTimeout: (h) => { queue[h - 1] = null; } };
  const d = createDeferred(() => { n++; }, 400, fake);
  d.schedule(); d.schedule(); d.schedule();
  assert.equal(queue.length, 1, 'un solo temporizador');
  assert.equal(d.pending(), true); assert.equal(n, 0, 'todavía no guardó');
  queue[0](); // pasan los 0,4 s
  assert.equal(n, 1); assert.equal(d.pending(), false);
  d.schedule(); assert.equal(queue.length, 2, 'después de guardar se puede volver a pedir');
});
test('guardado diferido: flush guarda ya (al cerrar la página) y cancel descarta', () => {
  const { createDeferred } = require('../js/storage.js');
  const queue = []; let n = 0;
  const fake = { setTimeout: (f) => { queue.push(f); return queue.length; }, clearTimeout: (h) => { queue[h - 1] = null; } };
  const d = createDeferred(() => { n++; }, 400, fake);
  d.flush(); assert.equal(n, 0, 'sin nada pendiente no guarda');
  d.schedule(); d.flush(); assert.equal(n, 1, 'con algo pendiente guarda ya');
  assert.equal(queue[0], null, 'y el temporizador se canceló: no guarda dos veces');
  d.schedule(); d.cancel(); assert.equal(d.pending(), false); assert.equal(queue[1], null);
});

(async () => {
  for (const [name, fn] of asyncTests) {
    try { await fn(); passed++; console.log('  ok  ' + name); }
    catch (e) { failed++; console.log('FALLA ' + name + '\n' + (e.stack || e)); }
  }
  finish();
})();

// ---------- archivo de examen sin puntos (METSI-35) ----------
test('examen: se importa sin puntos (quedan null), con puntos si vienen, y al exportar no escribe lo que falta', () => {
  const EF = require('../js/examfile.js');
  const sin = EF.parse(JSON.stringify({ formato: 'metsi-examen', version: 1, titulo: 'Parcial', preguntas: 2, opciones: 5, clave: [{ correctas: ['B'] }, { correctas: ['A', 'C'], puntos: 3 }] }));
  assert.ok(sin.ok, sin.errors.join('|'));
  assert.equal(sin.exam.key[0].points, null); assert.equal(sin.exam.key[1].points, 3); assert.equal(sin.exam.penalty, 0.33);
  const malo = EF.parse(JSON.stringify({ formato: 'metsi-examen', preguntas: 1, opciones: 5, clave: [{ correctas: ['B'], puntos: -1 }] }));
  assert.equal(malo.ok, false);
  const out = EF.build({ title: 'Parcial', numQuestions: 2, numOptions: 5, penalty: 0.33 }, sin.exam.key);
  assert.ok(!('puntos' in out.clave[0])); assert.equal(out.clave[1].puntos, 3);
});
test('sanitize: los puntos sin definir (null) sobreviven a Drive y al guardado local', () => {
  const { cleanKey } = require('../js/sanitize.js');
  const k = cleanKey([{ correct: [1], points: null }, { correct: [], points: 2 }], 2, 5);
  assert.equal(k[0].points, null); assert.equal(k[1].points, 2);
});

// ---------- respuestas de Examen online (METSI-36) ----------
test('respuestas de Examen online: arma una hoja por alumno y rechaza lo que no corresponde al examen cargado', () => {
  const R = require('../js/respuestas.js');
  const op = ['a', 'b', 'c', 'd', 'e'];
  const base = () => ({ formato: 'examen-online/respuestas', version: 1, preguntas: [0, 1].map((i) => ({ posicion: i, tipo: 'opciones', opciones: op, correctas: [[0], [1, 2]][i] })),
    intentos: [{ registro: '100001', nombre: 'Pérez, Ana', estado: 'entregado', respuestas: [{ pregunta: 0, marcadas: [0] }, { pregunta: 1, marcadas: [2, 1, 1] }] }, { registro: '100002', nombre: 'Gómez, Beto', estado: 'bloqueado', respuestas: [] }] });
  const key = [{ correct: [0] }, { correct: [1, 2] }];
  const r = R.parse(JSON.stringify(base()), 2, 5, key);
  assert.ok(r.ok, r.errors.join('|')); assert.equal(r.hojas.length, 2); assert.deepEqual(r.hojas[0].answers, [[0], [1, 2]]); assert.deepEqual(r.hojas[1].answers, [[], []]); assert.equal(r.avisos.length, 0);
  assert.equal(R.parse(JSON.stringify(base()), 2, 5, [{ correct: [3] }, { correct: [1, 2] }]).avisos.length, 1);
  const malos = [[(d) => { d.formato = 'otro'; }, /formato/], [(d) => { d.version = 2; }, /versión/], [(d) => { d.preguntas.pop(); }, /1 preguntas.*tiene 2/],
    [(d) => { d.preguntas[1].opciones = op.slice(0, 4); }, /pregunta 2 tiene 4 opciones/], [(d) => { d.preguntas[0].tipo = 'texto'; }, /texto largo/],
    [(d) => { d.intentos[0].respuestas[0].marcadas = [7]; }, /no existe/], [(d) => { d.intentos[0].registro = ''; d.intentos[0].nombre = ''; }, /ni registro ni nombre/], [(d) => { delete d.intentos; }, /intentos/], [(d) => { d.intentos[1].registro = '100001'; }, /registro 100001 está repetido/]];
  for (const [f, re] of malos) { const d = base(); f(d); const x = R.parse(JSON.stringify(d), 2, 5, key); assert.equal(x.ok, false); assert.match(x.errors.join('|'), re); }
  assert.equal(R.parse('no es json', 2, 5).ok, false);
});

function finish() {
// ---------- acceso (login y usuarios) ----------
// Necesita `npm install` (jose y supabase-js); corre en un proceso aparte porque sus pruebas son asincrónicas.
test('acceso: sesión obligatoria, roles y administración de usuarios (tests/access.js)', () => {
  const r = require('node:child_process').spawnSync(process.execPath, [require('node:path').join(__dirname, 'access.js')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

console.log(`\n${passed} pasaron, ${failed} fallaron`);
process.exit(failed ? 1 : 0);
}
