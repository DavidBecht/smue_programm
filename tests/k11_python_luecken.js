// Ergänzende Tests zu den Python-Aufgaben: Zeitgrenze, Prüfregeln, HTML im Markdown, Abgaben prüfen, Grenzwerte.
// Den Weg vom Schüler-PDF bis „Abgaben prüfen“ decken ÄK-PY17, ÄK-PY19 und ÄK-PY20 in k10_python.js ab.
const fs = require('fs'), path = require('path');
const H = require('./hilfsmittel');
const { fall, klasse, basis, kontext, master, akzeptiert, schueler, abgeben, warte, pdfText, TMP } = H;
const C = require('../src/core.js');

const KOPF = '# === datei: rechner.py ===\n';
const testFrage = (py) => ({
  id: 'qp', type: 'python', prompt: 'Teste summe.', points: 4,
  py: Object.assign({
    dateien: KOPF + 'def summe(z):\n    return sum(z[1:])\n',
    start: 'import unittest\nfrom rechner import summe\n',
    fix: KOPF + 'def summe(z):\n    return sum(z)\n',
    mutanten: [{ name: 'zählt nur zwei', dateien: KOPF + 'def summe(z):\n    return sum(z[:2])\n' }],
    anteil: 2, muster: ''
  }, py || {})
});
const codeFrage = (py) => ({
  id: 'qc', type: 'python', points: 4,
  prompt: 'Schreib verdopple(x).',
  py: Object.assign({
    art: 'code', datei: 'loesung.py', dateien: '', start: 'def verdopple(x):\n    pass\n', testsZeigen: false, vervoll: false,
    tests: 'import unittest\nfrom loesung import *\nclass T(unittest.TestCase):\n    def test_a(self):\n        self.assertEqual(verdopple(2), 4)\n    def test_b(self):\n        self.assertEqual(verdopple(0), 0)\n',
    muster: 'def verdopple(x):\n    return x * 2\n'
  }, py || {})
});
const GUT = 'import unittest\nfrom rechner import summe\nclass T(unittest.TestCase):\n    def test_s(self):\n        self.assertEqual(summe([1, 2, 3]), 6)\n';
const SCHLEIFE = 'while True:\n    pass\n';

/* Python ohne Browser nachgestellt: liefert festgelegte Ergebnisse, damit die Punkteregeln schnell prüfbar sind */
const laeufer = (antwort) => () => ({ lauf: (dateien, test) => Promise.resolve(antwort(dateien, test)), stopp() {} });
const e = (o) => Object.assign({ rot: true, gruen: true, mutanten: [] }, o);
const mitMutanten = (n, anteil) => { const q = testFrage({ mutanten: Array(n).fill(0).map((_, i) => ({ name: 'm' + i, dateien: KOPF + 'x=' + i + '\n' })) }); if (anteil === undefined) delete q.py.anteil; else q.py.anteil = anteil; return q; };

module.exports = async function () {
  klasse('PZ Punkteregeln und Grenzwerte (ohne Browser)');
  await fall('GW-PZ01', '0 Mutanten: rot und grün gibt volle Punkte', 4, () => C.pyPunkte(mitMutanten(0, 2), e()));
  await fall('GW-PZ02', '1 Mutant übersehen, Anteil nicht gesetzt: Hälfte der Punkte Abzug', 2, () => C.pyPunkte(mitMutanten(1), e({ mutanten: [false] })));
  await fall('GW-PZ03', 'Anteil 0: übersehener Mutant kostet nichts', 4, () => C.pyPunkte(mitMutanten(1, 0), e({ mutanten: [false] })));
  await fall('GW-PZ04', 'Anteil gleich der Punktzahl: übersehener Mutant gibt 0', 0, () => C.pyPunkte(mitMutanten(1, 4), e({ mutanten: [false] })));
  await fall('GW-PZ05', 'Anteil über der Punktzahl wird begrenzt', 0, () => C.pyPunkte(mitMutanten(1, 10), e({ mutanten: [false] })));
  await fall('GW-PZ06', '2 von 3 Mutanten entlarvt: Teilpunkte, nie voll', 3.5, () => C.pyPunkte(mitMutanten(3, 2), e({ mutanten: [true, true, false] })));
  await fall('GW-PZ07', '3 von 3 Mutanten entlarvt: volle Punkte', 4, () => C.pyPunkte(mitMutanten(3, 2), e({ mutanten: [true, true, true] })));
  await fall('ÄK-PZ01', 'Nicht grün an der Reparatur gibt 0, auch wenn alle Mutanten entlarvt sind', 0, () => C.pyPunkte(mitMutanten(1, 2), e({ gruen: false, mutanten: [true] })));
  await fall('GW-PZ08', 'Code-Aufgabe: kein Test gelaufen gibt 0', 0, () => C.pyCodePunkte(codeFrage(), { gelaufen: 0, bestanden: 0, abbruch: false }));
  await fall('GW-PZ09', 'Code-Aufgabe: 3 von 4 Tests bei 1 Punkt gibt 0,5, nie voll', 0.5, () => C.pyCodePunkte(Object.assign(codeFrage(), { points: 1 }), { gelaufen: 4, bestanden: 3, abbruch: false }));
  await fall('ÄK-PZ02', 'Zeitüberschreitung am fehlerhaften Code gilt nicht als rot', 'false', () => String(C.pyRot({ zeit: true, abbruch: true, fehlgeschlagen: 1 })));
  await fall('ÄK-PZ03', 'Unveränderter Startcode gilt als unbeantwortet', 'empty', () => C.grade(codeFrage(), 'def verdopple(x):\n    pass\n').status);
  await fall('ÄK-PZ04', 'Geänderter Code wartet auf die Lehrkraft', 'offen', () => C.grade(codeFrage(), 'def verdopple(x):\n    return 1\n').status);
  await fall('ÄK-PZ05', 'Anhang: Pfadteile mit .. werden entfernt, .py ist kein Anhang', 'x.png||bilder/a b.png', () => [C.pyAnhangName('../../x.png'), C.pyAnhangName('trick.py'), C.pyAnhangName('bilder\\a b.png')].join('|'));
  await fall('ÄK-PZ06', 'Dateiname der Schüler: ungültige Namen werden leer', 'a/b.py||', () => [C.pyName('../a/b.py'), C.pyName('1x.py'), C.pyName('lös ung.py')].join('|'));
  await fall('ÄK-PZ07', 'Abgaben prüfen bei Unit-Test-Aufgaben: Punkte und Note werden nachgetragen', '4,full|4|1', async () => {
    const r = { status: 'echt', hinweise: [], max: 4, fragen: [{ id: 'qp', type: 'python', status: 'offen', antwort: GUT, max: 4, earned: 0 }] };
    const q = testFrage();
    const x = await C.pythonNachtragen(r, { questions: [q], grading: { on: true, thresholds: [88, 75, 63, 50] } }, laeufer((d) =>
      /sum\(z\[1:\]\)/.test(d['rechner.py']) || /sum\(z\[:2\]\)/.test(d['rechner.py']) ? { gelaufen: 1, fehlgeschlagen: 1 } : { gelaufen: 1, fehlgeschlagen: 0 }));
    return [x.fragen[0].earned, x.fragen[0].status].join() + '|' + x.earned + '|' + x.note.nr;
  });
  await fall('ÄK-PZ08', 'Python startet nicht: Hinweis statt Note, keine Ausnahme', 'true|null', async () => {
    const r = { status: 'echt', hinweise: [], max: 4, earned: 0, fragen: [{ id: 'qc', type: 'python', status: 'offen', antwort: 'x', max: 4, earned: 0 }] };
    const x = await C.pythonNachtragen(r, { questions: [codeFrage()], grading: { on: true, thresholds: [88, 75, 63, 50] } },
      () => ({ lauf: () => Promise.reject(new Error('Python startet nicht.')), stopp() {} }));
    return [x.hinweise.some(h => /nicht ausgeführt.*startet nicht/.test(h)), JSON.stringify(x.note)].join('|');
  });
  await fall('ÄK-PZ09', 'Abgabe eines anderen Tests bekommt nach dem Nachtragen keine Note', 'null', async () => {
    const r = { status: 'fremd', hinweise: [], max: 4, fragen: [{ id: 'qc', type: 'python', status: 'offen', antwort: 'x', max: 4, earned: 0 }] };
    const x = await C.pythonNachtragen(r, { questions: [codeFrage()], grading: { on: true, thresholds: [88, 75, 63, 50] } }, laeufer(() => ({ gelaufen: 2, fehlgeschlagen: 0 })));
    return JSON.stringify(x.note);
  });

  const ctx = await kontext();
  klasse('PV Prüfregeln für Python-Fragen im Lehrer-Programm');
  const A = q => akzeptiert(ctx, basis({ questions: [q] }));
  await fall('ÄK-PV01', 'Gültige Unit-Test-Aufgabe', 'angenommen', () => A(testFrage()));
  await fall('ÄK-PV02', 'Gültige Code-Aufgabe', 'angenommen', () => A(codeFrage()));
  await fall('ÄK-PV03', 'Unit-Test: Programmcode ohne Datei-Zeile', 'abgelehnt', () => A(testFrage({ dateien: 'def summe(z): pass\n' })));
  await fall('ÄK-PV04', 'Unit-Test: Vorlage für den Test fehlt', 'abgelehnt', () => A(testFrage({ start: '  ' })));
  await fall('ÄK-PV05', 'Unit-Test: Reparatur ohne Datei-Zeile', 'abgelehnt', () => A(testFrage({ fix: 'def summe(z): return sum(z)\n' })));
  await fall('ÄK-PV06', 'Unit-Test: Mutant ohne Datei', 'abgelehnt', () => A(testFrage({ mutanten: [{ name: 'leer', dateien: '' }] })));
  await fall('ÄK-PV07', 'Code: ungültiger Dateiname der Schüler', 'abgelehnt', () => A(codeFrage({ datei: 'lös ung.py' })));
  await fall('ÄK-PV08', 'Code: Tests fehlen', 'abgelehnt', () => A(codeFrage({ tests: ' ' })));
  await fall('ÄK-PV09', 'Code: weitere Dateien ohne Datei-Zeile', 'abgelehnt', () => A(codeFrage({ dateien: 'x = 1\n' })));
  await fall('ÄK-PV10', 'Code: weitere Datei heißt wie die Datei der Schüler', 'abgelehnt', () => A(codeFrage({ dateien: '# === datei: loesung.py ===\nx = 1\n' })));
  await fall('ÄK-PV11', 'Code: sichtbare Tests heißen wie eine weitere Datei', 'abgelehnt', () => A(codeFrage({ testsZeigen: true, dateien: '# === datei: test_loesung.py ===\nx = 1\n' })));
  await fall('ÄK-PV12', 'Beschädigter Python-Entwurf wird abgewiesen', 'true', async () => {
    const p = await master(ctx); const f = path.join(TMP, 'py-kaputt.json');
    const q = testFrage(); delete q.py.fix; fs.writeFileSync(f, JSON.stringify(basis({ questions: [q] })));
    await p.setInputFiles('#datei-laden', f); await warte(150); const t = await p.textContent('#meldung'); await p.close(); return String(/kein Smü-Entwurf/.test(t));
  });

  klasse('PH HTML im Markdown');
  const BOESE = '# Titel\n\n<img src=x onerror="window.__boese=1"> **fett** <script>window.__boese=2</script>\n\n```python\n</pre><img src=y onerror="window.__boese=3">\n```';
  await fall('ÄK-PH01', 'Lehrer-Programm: HTML in der Markdown-Vorschau bleibt Text', 'false|0|true', async () => {
    const m = await master(ctx, basis({ questions: [{ id: 'qt', type: 'text', md: true, prompt: BOESE, points: 1, accepted: ['a'], distractors: [], caseSensitive: false, typo: false }] }));
    await warte(150);
    const r = [await m.evaluate(() => !!window.__boese), await m.locator('#q-qt-md-vorschau img, #q-qt-md-vorschau script').count(), /<img src=x/.test(await m.textContent('#q-qt-md-vorschau'))];
    await m.close(); return r.join('|');
  });
  await fall('ÄK-PH02', 'Schüler-Datei: HTML im Fragetext und im Codeblock bleibt Text', 'false|0', async () => {
    const s = await schueler(ctx, await H.datei(ctx, basis({ questions: [{ id: 'qt', type: 'text', md: true, prompt: BOESE, points: 1, accepted: ['a'], distractors: [], caseSensitive: false, typo: false }] })));
    await warte(150);
    const r = [await s.evaluate(() => !!window.__boese), await s.locator('.frage img, .frage script').count()];
    await s.close(); return r.join('|');
  });

  klasse('PL Python in der Seite: Zeitgrenze, input(), Abgabe');
  const p = await master(ctx, basis({ questions: [codeFrage()] }));
  const pruefen = (q, code) => p.evaluate(async ([q, code]) => {
    const l = window.SMU_PYRUN.neu(), r = await window.SMU.pyPruefen(q, code, l.lauf); l.stopp();
    return { punkte: r.punkte, zeit: !!r.zeit, rot: r.rot, gruen: r.gruen, mutanten: r.mutanten, ausgabe: String(r.ausgabe || '') };
  }, [q, code]);
  await fall('ÄK-PL01', 'Endlosschleife im Code der Schüler: Abbruch nach der Zeitgrenze, 0 Punkte', '0|true|true', async () => {
    const r = await pruefen(codeFrage(), 'def verdopple(x):\n    return x * 2\n' + SCHLEIFE);
    return [r.punkte, r.zeit, /Endlosschleife/.test(r.ausgabe)].join('|');
  });
  await fall('ÄK-PL02', 'Nach einer Endlosschleife läuft der nächste Lauf im selben Läufer normal', '0|4', () => p.evaluate(async (q) => {
    const l = window.SMU_PYRUN.neu();
    const a = await window.SMU.pyPruefen(q, 'def verdopple(x):\n    while True: pass\n', l.lauf);
    const b = await window.SMU.pyPruefen(q, q.py.muster, l.lauf); l.stopp();
    return a.punkte + '|' + b.punkte;
  }, codeFrage()));
  await fall('ÄK-PL03', 'Test hängt am fehlerhaften Code: nicht rot, 0 Punkte', 'false|0', async () => {
    const q = testFrage({ dateien: KOPF + 'def summe(z):\n    while True: pass\n' });
    const r = await pruefen(q, GUT); return [r.rot, r.punkte].join('|');
  });
  await fall('ÄK-PL04', 'Mutant mit Endlosschleife gilt als entlarvt', 'true|4', async () => {
    const q = testFrage({ mutanten: [{ name: 'hängt', dateien: KOPF + 'def summe(z):\n    while True: pass\n' }] });
    const r = await pruefen(q, GUT); return [r.mutanten[0], r.punkte].join('|');
  });
  await fall('ÄK-PL05', 'input() bricht mit verständlicher Meldung ab', '0|true', async () => {
    const r = await pruefen(codeFrage(), 'name = input("Name? ")\ndef verdopple(x):\n    return x * 2\n');
    return [r.punkte, /input\(\) geht hier nicht/.test(r.ausgabe)].join('|');
  });
  await p.close();

  await fall('ÄK-PL07', 'Ohne „Punkte zeigen“: Seite und PDF zeigen nach der Abgabe keine Note, nur den Hinweis auf die Lehrkraft', 'true|false|true', async () => {
    const s = await schueler(ctx, await H.datei(ctx, basis({ questions: [codeFrage({ punkteZeigen: false })], grading: { on: true, thresholds: [88, 75, 63, 50] } })));
    await s.locator('#a-qc .cm-content').evaluate((el) => { const v = window.SMU_EDITOR.finde(el); v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: 'def verdopple(x):\n    return x * 2\n' } }); });
    const a = await abgeben(s); const seite = await s.textContent('.ergebnis'); await s.close();
    return [/bewertet die Lehrkraft/.test(seite), /Note \d/.test(seite) || /Note \d/.test(pdfText(a.pdf)), /bewertet die Lehrkraft|Bewertung folgt/.test(pdfText(a.pdf))].join('|');
  });
  await ctx.close();
};
