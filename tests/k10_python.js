// Testklasse für die Fragenart „Python: Unit-Test schreiben“
const H = require('./hilfsmittel');
const { fall, klasse, basis, kontext, master } = H;
const C = require('../src/core.js');

const KOPF = '# === datei: rechner.py ===\n';
const frage = () => ({
  id: 'qp', type: 'python', prompt: 'Teste summe.', points: 4,
  py: {
    dateien: KOPF + 'def summe(z):\n    return sum(z[1:])\n',
    start: 'import unittest\nfrom rechner import summe\n',
    fix: KOPF + 'def summe(z):\n    return sum(z)  # ZZREPARATUR\n',
    mutanten: [{ name: 'ZZMUTANT zählt nur zwei', dateien: KOPF + 'def summe(z):\n    return sum(z[:2])\n' }],
    anteil: 2, muster: 'ZZMUSTER'
  }
});
/* Code-Aufgabe: Schüler schreiben verdopple(), vier Tests der Lehrkraft prüfen. Die Tests holen alles mit *,
   damit eigene TestCase-Klassen im Schülercode mitkämen, würden sie nicht ausgefiltert. */
const codeFrage = (py) => ({
  id: 'qc', type: 'python', md: true, points: 4,
  prompt: '# Verdoppeln\n\nSchreib **verdopple(x)**, z. B. `verdopple(2)` ergibt 4. `__init__` bleibt.\n\n- Zahlen\n- Texte\n\n```python\ndef verdopple(x):\n    return x * 2\n```',
  py: Object.assign({
    art: 'code', datei: 'loesung.py', dateien: '', start: 'def verdopple(x):\n    pass\n', testsZeigen: false,
    tests: 'import unittest\nfrom loesung import *\nclass T(unittest.TestCase):\n    def test_a(self):\n        self.assertEqual(verdopple(2), 4)  # ZZGEHEIM\n    def test_b(self):\n        self.assertEqual(verdopple(0), 0)\n    def test_c(self):\n        self.assertEqual(verdopple(-3), -6)\n    def test_d(self):\n        self.assertEqual(verdopple("a"), "aa")\n',
    muster: 'def verdopple(x):\n    return x * 2  # ZZMUSTER\n'
  }, py || {})
});
const TEST = zahlen => 'import unittest\nfrom rechner import summe\nclass T(unittest.TestCase):\n    def test_s(self):\n        self.assertEqual(summe(' + JSON.stringify(zahlen) + '), ' + zahlen.reduce((a, b) => a + b, 0) + ')\n';

module.exports = async function () {
  klasse('PY Python-Aufgabe');
  const q = frage();
  await fall('ÄK-PY01', 'Mehrere Dateien aus einem Text', 'a.py|b/c.py', () => Object.keys(C.pyDateien('# === datei: a.py ===\nx=1\n# === Datei: b/c.py ===\ny=2')).join('|'));
  await fall('ÄK-PY02', 'Punkte: voll, halb entlarvt, nicht rot', '4|2|0', () => [
    C.pyPunkte(q, { rot: true, gruen: true, mutanten: [true] }),
    C.pyPunkte(q, { rot: true, gruen: true, mutanten: [false] }),
    C.pyPunkte(q, { rot: false, gruen: true, mutanten: [true] })].join('|'));

  const ctx = await kontext();
  const p = await master(ctx, basis({ questions: [q] }));
  const pruefen = test => p.evaluate(async ([q, test]) => {
    const l = window.SMU_PYRUN.neu(), e = await window.SMU.pyPruefen(q, test, l.lauf); l.stopp();
    return [e.rot, e.gruen, e.mutanten.join(), e.punkte].join('|');
  }, [q, test]);
  await fall('ÄK-PY03', 'Guter Test: rot am Fehler, grün an der Reparatur, Mutant entlarvt', 'true|true|true|4', () => pruefen(TEST([1, 2, 3])));
  await fall('ÄK-PY04', 'Schwacher Test übersieht den Mutanten', 'true|true|false|2', () => pruefen(TEST([1, 2])));
  await fall('GW-PY01', 'Ein Test, der immer scheitert, bringt nichts', '0', async () => (await pruefen('import unittest\nclass T(unittest.TestCase):\n    def test_x(self):\n        self.fail()\n')).split('|').pop());
  await fall('GW-PY02', 'Syntaxfehler bringt nichts', 'false|false|true|0', () => pruefen('def (:\n'));
  /* Schüler-Datei erzeugen: [html, entsiegelte Daten, kontrolle] */
  const erzeugt = async (seite) => {
    const dl = [], fang = d => dl.push(d); seite.on('download', fang);
    await seite.click('#knopf-erzeugen');
    for (let i = 0; i < 100 && dl.length < 2; i++) await seite.waitForTimeout(100);
    seite.off('download', fang);
    const fs = require('fs'), text = async d => fs.readFileSync(await d.path(), 'utf8');
    const html = await text(dl[0]), kontrolle = await text(dl[1]);
    const entsiegelt = await seite.evaluate(h => {
      const d = new DOMParser().parseFromString(h, 'text/html'), m = JSON.parse(d.getElementById('smu-meta').textContent);
      return JSON.stringify(window.SMU.unseal(d.getElementById('smu-data').textContent.trim(), m.id, ''));
    }, html);
    return [html, entsiegelt, kontrolle];
  };
  await fall('ÄK-PY05', 'Punkte zeigen (Vorgabe): Reparatur und Mutanten nur versiegelt in der Schüler-Datei, Musterlösung und Namen der Mutanten nie', 'false|true|false|true', async () => {
    const [html, entsiegelt, kontrolle] = await erzeugt(p);
    return [/ZZREPARATUR|ZZMUTANT|ZZMUSTER|sum\(z\[:2\]\)/.test(html), /ZZREPARATUR/.test(entsiegelt) && /sum\(z\[:2\]\)/.test(entsiegelt),
      /ZZMUSTER|ZZMUTANT/.test(entsiegelt), /ZZREPARATUR[\s\S]*ZZMUTANT|ZZMUTANT[\s\S]*ZZREPARATUR/.test(kontrolle)].join('|');
  });
  await fall('ÄK-PY05b', 'Punkte zeigen aus: Reparatur, Mutanten und Musterlösung fehlen ganz in der Schüler-Datei', 'false|false|true', async () => {
    const ohne = frage(); ohne.py.punkteZeigen = false;
    const m = await master(ctx, basis({ questions: [ohne] }));
    const [html, entsiegelt, kontrolle] = await erzeugt(m);
    await m.close();
    const geheim = /ZZREPARATUR|ZZMUTANT|ZZMUSTER|sum\(z\[:2\]\)/;
    return [geheim.test(html), geheim.test(entsiegelt), /ZZREPARATUR/.test(kontrolle)].join('|');
  });
  await fall('ÄK-PY08', 'Jedi nennt die Parameter des Konstruktors (ohne self), der getippte ist aktiv', 'Lager|name, menge=1|1|null', () => p.evaluate(async () => {
    const l = window.SMU_PYRUN.neu(), N = String.fromCharCode(10);
    const code = ['class Lager:', '    def __init__(self, name, menge=1):', '        self.name = name', ''].join(N);
    const s = await l.signatur({ 'lager.py': code }, ['from lager import Lager', 'x = Lager("a", '].join(N), 2, 15);
    const keine = await l.signatur({ 'lager.py': code }, ['from lager import Lager', 'x = 1'].join(N), 2, 5);
    l.stopp();
    return [s.name, s.params.join(', '), s.aktiv, JSON.stringify(keine)].join('|');
  }));

  /* Vorschau mit einer Python-Aufgabe öffnen und starten */
  const vorschau = async (entwurf) => {
    const m = await master(ctx, entwurf);
    await m.click('#knopf-vorschau');
    const f = m.frameLocator('#vorschau iframe');
    await f.locator('input[type=text]').nth(0).fill('A'); await f.locator('input[type=text]').nth(1).fill('B');
    await f.getByRole('button', { name: /starten|beginnen/i }).click();
    return { m, f };
  };
  await fall('ÄK-PY09', 'Parameterhilfe erscheint im Editor, sobald der Cursor in summe( steht', 'summe(z)', async () => {
    const { m, f } = await vorschau(basis({ questions: [frage()] }));
    const ed = f.locator('#a-qp .cm-content');
    await ed.click(); await m.keyboard.press('Control+End'); await m.keyboard.type('\nsumme(');
    const t = await f.locator('#a-qp .cm-signatur').textContent({ timeout: 60000 });
    await m.keyboard.type('1)'); await m.waitForTimeout(600);
    const danach = await f.locator('#a-qp .cm-signatur').count();
    await m.close();
    return danach ? 'nach ) noch da: ' + t : t;
  });
  await fall('ÄK-PY10', 'Nach dem Ausführen stehen die Punkte da: guter Test voll, schwacher mit Abzug', '4 von 4|2 von 4', async () => {
    const { m, f } = await vorschau(basis({ questions: [frage()] }));
    const lauf = async (test) => {
      await f.locator('#a-qp .cm-content').evaluate((el, t) => { const v = window.SMU_EDITOR.finde(el); v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: t } }); }, test);
      await f.locator('#py-start-qp').click();
      await f.locator('#py-punkte-qp').filter({ hasText: /von 4 Punkten/ }).waitFor({ timeout: 90000 });
      return (await f.locator('#py-punkte-qp').textContent()).match(/^\S+ von 4/)[0];
    };
    const r = [await lauf(TEST([1, 2, 3])), await lauf(TEST([1, 2]))];
    await m.close();
    return r.join('|');
  });
  await fall('ÄK-PY11', 'Kopiersperre: Code aus der Aufgabe und dem eigenen Test lässt sich einfügen, fremder Text nicht', 'kopiert|ok|gesperrt|ok', async () => {
    const { m, f } = await vorschau(basis({ lock: true, questions: [frage()] }));
    /* Kopieren wie im Browser: ein copy-Ereignis mit leerer Zwischenablage, CodeMirror füllt sie */
    const kopieren = (sel) => f.locator(sel).evaluate(el => {
      const dt = new DataTransfer(), e = new ClipboardEvent('copy', { clipboardData: dt, bubbles: true, cancelable: true });
      const v = window.SMU_EDITOR.finde(el); v.focus(); v.dispatch({ selection: { anchor: 0, head: v.state.doc.line(1).to } }); /* wie Strg+C: der Editor hat den Fokus */
      el.dispatchEvent(e); return dt.getData('text/plain');
    });
    const einfuegen = (text) => f.locator('#a-qp .cm-content').evaluate((el, t) => {
      const dt = new DataTransfer(); dt.setData('text/plain', t);
      const e = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
      const v = window.SMU_EDITOR.finde(el); v.focus(); v.dispatch({ selection: { anchor: v.state.doc.length } }); const vorher = window.SMU_EDITOR.finde(el).state.doc.length; el.dispatchEvent(e);
      return window.SMU_EDITOR.finde(el).state.doc.length > vorher ? 'ok' : 'gesperrt';
    }, text);
    const ausQuelle = await kopieren('.ide-flaeche.quelle .cm-content');
    const r1 = await einfuegen(ausQuelle);
    const r2 = await einfuegen('fremder Text von außen');
    const ausTest = await kopieren('#a-qp .cm-content');
    const r3 = await einfuegen(ausTest);
    await m.close();
    return [ausQuelle === 'def summe(z):' ? 'kopiert' : 'leer: ' + ausQuelle, r1, r2, r3].join('|');
  });
  await fall('ÄK-PY06', 'Jedi schlägt die Attribute eines Objekts aus dem Aufgabencode vor', 'true', () => p.evaluate(async () => {
    const l = window.SMU_PYRUN.neu();
    const code = ['class Lager:', '    def __init__(self):', '        self.bestand = 1', '    def liefere(self):', '        pass', ''].join(String.fromCharCode(10));
    const namen = await l.vorschlag({ 'lager.py': code }, ['from lager import Lager', 'x = Lager()', 'x.'].join(String.fromCharCode(10)), 3, 2);
    l.stopp();
    const n = namen.map(v => v[0]);
    return String(n.includes('bestand') && n.includes('liefere'));
  }));
  await fall('ÄK-PY07', 'IDE-Ansicht: Dateibaum, nur der Test ist änderbar, Vorschläge je Frage abschaltbar', 'rechner.py,test.py|1|true|false', async () => {
    const mitUndOhne = [frage(), Object.assign(frage(), { id: 'qo' })];
    mitUndOhne[1].py.vervoll = false;
    const m = await master(ctx, basis({ questions: mitUndOhne }));
    await m.click('#knopf-vorschau');
    const f = m.frameLocator('#vorschau iframe');
    await f.locator('input[type=text]').nth(0).fill('A'); await f.locator('input[type=text]').nth(1).fill('B');
    await f.getByRole('button', { name: /starten|beginnen/i }).click();
    const baum = await f.locator('.ide-baum').first().locator('.datei').evaluateAll(a => a.map(e => e.getAttribute('data-datei')).join());
    const q = f.locator('.ide').first().locator('.ide-flaeche.quelle .cm-content'); const vor = await q.textContent(); await q.click(); await m.keyboard.type('zz'); const aenderbar = vor === await q.textContent() ? 1 : 2;
    const schalter = await f.locator('.ide').first().evaluate(() => document.querySelector('#a-qp').closest('.ide') !== null);
    const ohne = await f.locator('#a-qo .cm-content').getAttribute('aria-autocomplete');
    await m.close();
    return [baum, aenderbar, schalter, ohne === 'list'].join('|');
  });
  await fall('ÄK-PY12', 'Jedi steckt nur in der Schüler-Datei, wenn eine Aufgabe Vorschläge anbietet', 'true,true|false,false|true,true', async () => {
    const teile = async (an) => {
      const fragen = an.map((v, i) => { const q = frage(); q.id = 'q' + i; q.py.vervoll = v; return q; });
      const m = await master(ctx, basis({ questions: fragen }));
      const [html] = await erzeugt(m);
      await m.close();
      return ['jedi', 'parso'].map(t => html.includes('id="smu-py-' + t + '">')).join();
    };
    return [await teile([true]), await teile([false]), await teile([false, true])].join('|');
  });
  await fall('ÄK-PY13', 'Code-Aufgabe: Punkte nach Anteil bestandener Tests, eigene Tests im Schülercode zählen nicht', '4|2|1|0|1', () => p.evaluate(async (q) => {
    const N = String.fromCharCode(10), l = window.SMU_PYRUN.neu(), r = [];
    const trick = ['import unittest', 'def verdopple(x):', '    return 0', 'class Mehr(unittest.TestCase):'].concat([1, 2, 3, 4, 5].map(i => '    def test_' + i + '(self): pass')).join(N);
    for (const code of [q.py.muster, ['def verdopple(x):', '    return abs(x) * 2'].join(N), ['def verdopple(x):', '    return 0'].join(N), 'def (:', trick]) {
      r.push((await window.SMU.pyPruefen(q, code + N, l.lauf)).punkte);
    }
    l.stopp();
    return r.join('|');
  }, codeFrage()));
  await fall('ÄK-PY14', 'Code-Aufgabe in der Schüler-Datei: einfache Zelle, Ausführen zeigt die Ausgabe und die bestandenen Tests, aber nicht die Tests selbst', '1|0|true|false|4 von 4 Punkten · 4 von 4 Tests bestanden.', async () => {
    const { m, f } = await vorschau(basis({ questions: [codeFrage({ vervoll: false })] }));
    const code = 'def verdopple(x):\n    return x * 2\n\nprint("Ergebnis", verdopple(21))\n';
    await f.locator('#a-qc .cm-content').evaluate((el, t) => { const v = window.SMU_EDITOR.finde(el); v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: t } }); }, code);
    await f.locator('#py-start-qc').click();
    await f.locator('#py-punkte-qc').filter({ hasText: /Tests bestanden/ }).waitFor({ timeout: 90000 });
    const aus = await f.locator('#py-aus-qc').textContent();
    const r = [await f.locator('.ide.zelle').count(), await f.locator('.ide-baum').count(), aus.includes('Ergebnis 42'), aus.includes('ZZGEHEIM'), (await f.locator('#py-punkte-qc').textContent()).trim()];
    await m.close();
    return r.join('|');
  });
  await fall('ÄK-PY15', 'Code-Aufgabe: Tests nur in der Schüler-Datei, wenn sichtbar oder Punkte gezeigt werden, die Musterlösung nie', 'true,false|false,false|true,false', async () => {
    const r = [];
    for (const py of [{}, { punkteZeigen: false }, { punkteZeigen: false, testsZeigen: true }]) {
      const m = await master(ctx, basis({ questions: [codeFrage(Object.assign({ vervoll: false }, py))] }));
      const [html, entsiegelt] = await erzeugt(m);
      await m.close();
      r.push([/ZZGEHEIM/.test(entsiegelt), /ZZMUSTER/.test(html + entsiegelt)].join());
    }
    return r.join('|');
  });
  /* numpy, Pillow, Bilddateien und zeige(): ein rotes 4×3-Bild als Anhang */
  const ROT = 'iVBORw0KGgoAAAANSUhEUgAAAAQAAAADCAIAAAA7ljmRAAAAEUlEQVR4nGP8z4AATEhsVA4AJnYBBZNezToAAAAASUVORK5CYII=';
  const npFrage = (py) => codeFrage(Object.assign({ vervoll: false, anhang: [{ name: 'rot.png', b64: ROT }],
    start: 'import numpy as np\nfrom PIL import Image\nb = np.array(Image.open("rot.png").convert("RGB"))\n',
    tests: 'import unittest\nfrom loesung import *\nclass T(unittest.TestCase):\n    def test_form(self):\n        self.assertEqual(b.shape, (3, 4, 3))\n    def test_rot(self):\n        self.assertEqual(int(b[..., 0].sum()), 12 * 255)\n',
    muster: 'import numpy as np\nfrom PIL import Image\nb = np.array(Image.open("rot.png").convert("RGB"))\n' }, py || {}));
  await fall('ÄK-NP01', 'numpy und Pillow nur in der Schüler-Datei, wenn eine Aufgabe sie verwendet (zeige braucht numpy)', 'false,false|true,false|true,true|true,false', async () => {
    const r = [];
    for (const start of ['print(1)\n', 'import numpy as np\n', 'from PIL import Image\n', 'zeige(feld)\n']) {
      const m = await master(ctx, basis({ questions: [codeFrage({ vervoll: false, start: start })] }));
      const [html] = await erzeugt(m);
      await m.close();
      r.push(['numpy', 'pillow'].map(t => html.includes('id="smu-py-' + t + '">')).join());
    }
    return r.join('|');
  });
  await fall('ÄK-NP02', 'Lehrer-Programm: Tests öffnen das angehängte Bild mit Pillow und numpy', '4', () => p.evaluate(async (q) => {
    const l = window.SMU_PYRUN.neu(), e = await window.SMU.pyPruefen(q, q.py.muster, l.lauf); l.stopp(); return String(e.punkte);
  }, npFrage()));
  await fall('ÄK-NP04', 'Fehlermeldung: ohne Zeilen des Programms, mit Codezeile und ^^^, auch in importierten Dateien und bei Syntaxfehlern', 'true|false|true|true|true|true|true', () => p.evaluate(async () => {
    const l = window.SMU_PYRUN.neu(), N = String.fromCharCode(10);
    const a = await l.lauf({ 'hilfe.py': 'def teile(x):' + N + '    return 1 / x' + N }, ['from hilfe import teile', 'x = 1', 'print(teile(x - 1))'].join(N), true);
    const b = await l.lauf({}, 'y = (1,' + N, true);
    l.stopp();
    const t = a.ausgabe;
    return [/^Traceback/.test(t), /<exec>|_smu_lauf|\/tmp\/smu/.test(t), /File "main\.py", line 3/.test(t) && /print\(teile\(x - 1\)\)/.test(t),
      /File "hilfe\.py", line 2/.test(t) && /return 1 \/ x/.test(t), /\^/.test(t), /ZeroDivisionError/.test(t),
      /main\.py/.test(b.ausgabe) && /SyntaxError/.test(b.ausgabe) && !/<exec>/.test(b.ausgabe)].join('|');
  }));
  await fall('ÄK-NP03', 'Schüler-Datei: Bild im Dateibaum, Ausführen zeigt Text und zeige()-Bilder in der richtigen Reihenfolge', 'true|true|PRE,CANVAS,MITTE,CANVAS|4,3|255,0,0,255|true', async () => {
    const { m, f } = await vorschau(basis({ questions: [npFrage()] }));
    const code = 'import numpy as np\nfrom PIL import Image\nb = np.array(Image.open("rot.png").convert("RGB"))\nprint("VOR", b.shape)\nzeige(b)\nprint("MITTE")\nzeige(b[..., 0] > 100)\n';
    await f.locator('#a-qc .cm-content').evaluate((el, t) => { const v = window.SMU_EDITOR.finde(el); v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: t } }); }, code);
    await f.locator('#py-start-qc').click();
    await f.locator('#py-punkte-qc').filter({ hasText: /Tests bestanden/ }).waitFor({ timeout: 120000 });
    const r = await f.locator('#py-aus-qc').evaluate(el => {
      const folge = Array.from(el.childNodes).map(n => n.nodeType === 3 ? (/MITTE/.test(n.textContent) ? 'MITTE' : /VOR \(3, 4, 3\)/.test(n.textContent) ? 'PRE' : '?') : n.tagName);
      const c = el.querySelector('canvas'); const px = Array.from(c.getContext('2d').getImageData(0, 0, 1, 1).data);
      return { folge: folge.filter(x => x !== '?').join(), groesse: c.width + ',' + c.height, px: px.join() };
    });
    const baum = await f.locator('.ide-baum .datei[data-datei="rot.png"]').count() === 1;
    await f.locator('.ide-baum .datei[data-datei="rot.png"]').click();
    const vorschauBild = await f.locator('.ide-anhang img').count() === 1;
    const punkte = /2 von 2 Tests bestanden/.test(await f.locator('#py-punkte-qc').textContent());
    await m.close();
    return [baum, vorschauBild, r.folge, r.groesse, r.px, punkte].join('|');
  });
  await fall('ÄK-PY16', 'Abgaben prüfen bei Code-Aufgaben: Punkte und Status aus den Tests der Kontrolldatei', '4,full|1,partial|0,wrong', () => p.evaluate(async (q) => {
    const N = String.fromCharCode(10), r = [];
    for (const code of [q.py.muster, ['def verdopple(x):', '    return 0'].join(N), 'def (:']) {
      const abgabe = { status: 'echt', hinweise: [], max: 4, fragen: [{ id: q.id, type: 'python', status: 'offen', antwort: code, max: 4, earned: 0 }] };
      const e = await window.SMU.pythonNachtragen(abgabe, { questions: [q], grading: null }, window.SMU_PYRUN.neu);
      r.push([e.fragen[0].earned, e.fragen[0].status].join());
    }
    return r.join('|');
  }, codeFrage()));
  await fall('ÄK-PY17', 'Abgabe mit „Punkte zeigen“: Python wird bei der Abgabe bewertet, Punkte und Note stehen da, das PDF ist echt und das Nachrechnen stimmt überein', '3 von 5|Note|false|echt|3|0', async () => {
    const fs = require('fs'), path = require('path');
    const m = await master(ctx, basis({ grading: { on: true, thresholds: [88, 75, 63, 50] },
      questions: [basis().questions[0], codeFrage({ vervoll: false })] }));
    const [html, , kontrolle] = await erzeugt(m);
    const datei = path.join(H.TMP, 'py17.html'); fs.writeFileSync(datei, html);
    const s = await H.schueler(ctx, datei);
    await s.fill('#a-q1', 'Antwort');
    await s.locator('#a-qc .cm-content').evaluate((el, t) => { const v = window.SMU_EDITOR.finde(el); v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: t } }); }, 'def verdopple(x):\n    return abs(x) * 2\n');
    await s.waitForTimeout(400);
    const dl = s.waitForEvent('download', { timeout: 120000 });
    await s.locator('.leiste button').click(); await s.click('#jetzt-abgeben');
    const pdf = path.join(H.TMP, 'py17.pdf'); await (await dl).saveAs(pdf);
    const punkte = (await s.locator('.note-hand').textContent()).replace(/\s+/g, ' ').trim();
    const info = await s.locator('.ergebnis-info').textContent();
    await s.close();
    const K = JSON.parse(kontrolle), r = C.pruefen(new Uint8Array(fs.readFileSync(pdf)), K);
    const status = r.status;
    const nach = await m.evaluate(async ([r, K]) => window.SMU.pythonNachtragen(r, K, window.SMU_PYRUN.neu), [r, K]);
    await m.close();
    return [punkte, /Note \d/.test(info) ? 'Note' : info, /Programmieraufgaben/.test(info), status, nach.earned, nach.hinweise.length].join('|');
  });
  await fall('ÄK-PY18', 'PDF „Nur Punkte“: Titel und Punkte je Frage, Note, aber kein Code, keine Antwort und keine Lösung', '2|0|0|true|true|false|false|false', async () => {
    const fs = require('fs'), path = require('path');
    const m = await master(ctx, basis({ pdfMode: 'punkte', showSolutions: true, grading: { on: true, thresholds: [88, 75, 63, 50] },
      questions: [basis().questions[0], codeFrage({ vervoll: false })] }));
    const [html] = await erzeugt(m); await m.close();
    const datei = path.join(H.TMP, 'py18.html'); fs.writeFileSync(datei, html);
    const s = await H.schueler(ctx, datei);
    await s.fill('#a-q1', 'falsch');
    await s.locator('#a-qc .cm-content').evaluate((el, t) => { const v = window.SMU_EDITOR.finde(el); v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: t } }); }, 'def verdopple(x):\n    return x * 2  # ZZCODE\n');
    await s.waitForTimeout(400);
    const dl = s.waitForEvent('download', { timeout: 120000 });
    await s.locator('.leiste button').click(); await s.click('#jetzt-abgeben');
    const pdf = path.join(H.TMP, 'py18.pdf'); await (await dl).saveAs(pdf);
    const seite = await s.locator('main').textContent();
    const r = [await s.locator('.posten.nur-punkte').count(), await s.locator('.py-code').count(), await s.locator('.antwort').count()];
    await s.close();
    const t = H.pdfText(pdf);
    return r.concat([/Verdoppeln/.test(t) && /4 \/ 4 P\./.test(t), /Note \d/.test(t), /ZZCODE|Deine Antwort|Richtig wäre/.test(t), /ZZCODE|Richtig wäre/.test(seite), /verdopple\(2\)/.test(t)]).join('|');
  });
  await fall('ÄK-PY19', 'Abgabe bei „Unit-Test schreiben“: wird auch bei der Abgabe bewertet, Punkte im PDF und beim Nachrechnen gleich', '4 von 4|echt|4|0', async () => {
    const fs = require('fs'), path = require('path');
    const m = await master(ctx, basis({ pdfMode: 'punkte', questions: [frage()] }));
    const [html, , kontrolle] = await erzeugt(m);
    const datei = path.join(H.TMP, 'py19.html'); fs.writeFileSync(datei, html);
    const s = await H.schueler(ctx, datei);
    await s.locator('#a-qp .cm-content').evaluate((el, t) => { const v = window.SMU_EDITOR.finde(el); v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: t } }); }, TEST([1, 2, 3]));
    await s.waitForTimeout(400);
    const dl = s.waitForEvent('download', { timeout: 120000 });
    await s.locator('.leiste button').click(); await s.click('#jetzt-abgeben');
    const pdf = path.join(H.TMP, 'py19.pdf'); await (await dl).saveAs(pdf);
    const punkte = (await s.locator('.note-hand').textContent()).replace(/\s+/g, ' ').trim();
    await s.close();
    const K = JSON.parse(kontrolle), r = C.pruefen(new Uint8Array(fs.readFileSync(pdf)), K), status = r.status;
    const nach = await m.evaluate(async ([r, K]) => window.SMU.pythonNachtragen(r, K, window.SMU_PYRUN.neu), [r, K]);
    await m.close();
    return [punkte, status, nach.earned, nach.hinweise.length].join('|');
  });
  await fall('ÄK-PY20', 'Abgaben prüfen meldet, wenn die Python-Punkte im Schüler-PDF vom Nachrechnen abweichen; es gilt der nachgerechnete Wert', '4|1|true', () => p.evaluate(async (q) => {
    const abgabe = { status: 'echt', hinweise: [], max: 4, pyAngezeigt: { [q.id]: 1 }, fragen: [{ id: q.id, type: 'python', status: 'offen', antwort: q.py.muster, max: 4, earned: 0 }] };
    const e = await window.SMU.pythonNachtragen(abgabe, { questions: [q], grading: null }, window.SMU_PYRUN.neu);
    return [e.earned, e.hinweise.length, /standen 1 Punkte, nachgerechnet sind es 4/.test(e.hinweise.join())].join('|');
  }, codeFrage()));
  await fall('ÄK-PY21', 'sqlite3: Vorschläge auch bei den Parametern connection und cursor, nur wenn sqlite3 importiert ist', 'true|true|true|true|false', () => p.evaluate(async () => {
    const l = window.SMU_PYRUN.neu(), N = String.fromCharCode(10), r = [];
    const frage = async (zeilen, name) => {
      const v = await l.vorschlag({}, zeilen.join(N), zeilen.length, zeilen[zeilen.length - 1].length);
      return v.some(x => x[0] === name);
    };
    const imp = 'import sqlite3';
    r.push(await frage([imp, 'def aufgabe(connection):', '    connection.'], 'executemany'));
    r.push(await frage([imp, 'def aufgabe(cursor):', '    cursor.'], 'fetchall'));
    r.push(await frage([imp, 'def aufgabe(connection):', '    cursor = connection.cursor()', '    cursor.'], 'fetchone'));
    r.push(await frage([imp, 'def aufgabe(conn, x=1):', '    conn.'], 'commit'));
    r.push(await frage(['def aufgabe(cursor):', '    cursor.'], 'fetchall'));
    l.stopp();
    return r.join('|');
  }));
  await fall('ÄK-PY22', 'Nebeneinander: jede Hälfte hat ihren Tab direkt darüber; einzeln stehen beide Tabs in der gemeinsamen Leiste', 'rechner.py 🔒|test.py ✎|true|true|true|true|gemeinsam', async () => {
    const { m, f } = await vorschau(basis({ questions: [Object.assign(frage(), { py: Object.assign(frage().py, { vervoll: false }) })] }));
    await m.setViewportSize({ width: 1600, height: 900 });
    const ide = f.locator('.ide').first();
    if (await f.locator('#py-teilen-qp').getAttribute('aria-pressed') !== 'true') await f.locator('#py-teilen-qp').click();
    const lage = async (tab, flaeche) => { const t = await ide.locator(tab).boundingBox(), p = await ide.locator(flaeche).boundingBox(); return t.y + t.height <= p.y + 1 && t.x >= p.x - 1 && t.x + t.width <= p.x + p.width + 1; };
    const r = [(await ide.locator('.ide-kopf.quelle .ide-tab').textContent()).trim(), (await ide.locator('.ide-kopf.test .ide-tab').textContent()).trim(),
      await lage('.ide-kopf.quelle .ide-tab', '.ide-flaeche.quelle'), await lage('.ide-kopf.test .ide-tab', '.ide-flaeche.test'),
      await ide.locator('.ide-kopf.quelle .ide-tab').getAttribute('aria-selected') === 'true', await ide.locator('.ide-kopf.test .ide-tab').getAttribute('aria-selected') === 'true'];
    await f.locator('#py-teilen-qp').click();
    r.push(await ide.locator('.ide-leiste .ide-tab').count() === 2 ? 'gemeinsam' : 'getrennt');
    await m.close();
    return r.join('|');
  });
  await fall('ÄK-PD01', 'pandas nur in der Schüler-Datei, wenn eine Aufgabe es verwendet (dann samt numpy und Abhängigkeiten)', 'false,false,false,false,false|true,true,true,true,true', async () => {
    const r = [];
    for (const start of ['print(1)\n', 'import pandas as pd\n']) {
      const m = await master(ctx, basis({ questions: [codeFrage({ vervoll: false, start: start })] }));
      const [html] = await erzeugt(m);
      await m.close();
      r.push(['pandas', 'numpy', 'python-dateutil', 'pytz', 'six'].map(t => html.includes('id="smu-py-' + t + '">')).join());
    }
    return r.join('|');
  });
  await fall('ÄK-PD02', 'Schüler-Datei: pd.read_sql mit sqlite3 läuft, Punkte stehen nach dem Ausführen da', 'true|2 von 2|false', async () => {
    const start = 'import sqlite3\nimport pandas as pd\n\ndef aufgabe(connection):\n    return pd.read_sql("SELECT 1 AS a", connection)\n\nprint(aufgabe(sqlite3.connect(":memory:")).to_string(index=False))\n';
    const tests = 'import sqlite3, unittest\nfrom loesung import aufgabe\nclass T(unittest.TestCase):\n    def test_a(self):\n        self.assertEqual(list(aufgabe(sqlite3.connect(":memory:"))["a"]), [1])\n    def test_b(self):\n        self.assertEqual(len(aufgabe(sqlite3.connect(":memory:"))), 1)\n';
    const { m, f } = await vorschau(basis({ questions: [codeFrage({ vervoll: false, start: start, tests: tests, muster: start, anhang: [{ name: 'daten.db', b64: '' }] })] }));
    await m.setViewportSize({ width: 1600, height: 900 });
    await f.locator('#py-start-qc').click();
    await f.locator('#py-punkte-qc').filter({ hasText: /Tests bestanden/ }).waitFor({ timeout: 120000 });
    const r = [/a\s+1/.test(await f.locator('#py-aus-qc').textContent()), (await f.locator('#py-punkte-qc').textContent()).includes('2 von 2 Tests') ? '2 von 2' : '?', await f.locator('#py-teilen-qc').getAttribute('aria-pressed')];
    await m.close();
    return r.join('|');
  });
  await fall('ÄK-PD03', 'Vorschläge zu pandas kommen schnell genug: pd. und df. nach pd.read_sql', 'true|true|true', () => p.evaluate(async () => {
    const l = window.SMU_PYRUN.neu(), N = String.fromCharCode(10), r = [];
    const frage = async (zeilen, name) => {
      const v = await l.vorschlag({}, zeilen.join(N), zeilen.length, zeilen[zeilen.length - 1].length);
      return v.some(x => x[0] === name);
    };
    await l.start();
    const imp = 'import pandas as pd', t = performance.now();
    r.push(await frage([imp, 'pd.'], 'read_sql'));
    r.push(await frage([imp, 'def f(connection):', '    df = pd.read_sql("x", connection)', '    df.'], 'to_string'));
    r.push(performance.now() - t < 30000);
    l.stopp();
    return r.join('|');
  }));
  await fall('ÄK-PD04', 'Angehängte Dateien (z. B. eine Datenbank) liegen bei jedem Lauf frisch da: Änderungen des einen Laufs sieht der nächste nicht', '1|1|1', () => p.evaluate(async () => {
    const l = window.SMU_PYRUN.neu(), r = [];
    const dateien = { 'daten.txt': { b64: btoa('a') } };
    const code = 'open("daten.txt", "a").write("x")\nprint(len(open("daten.txt").read()) - 1)\n';
    for (let i = 0; i < 3; i++) r.push((await l.lauf(dateien, code, true)).ausgabe.trim());
    l.stopp();
    return r.join('|');
  }));
  await fall('ÄK-MD01', 'Markdown im Fragetext: Überschrift, fett, Code, Liste und gefärbter Python-Block; __init__ bleibt', 'Verdoppeln|verdopple(x)|verdopple(2),__init__|2|true', async () => {
    const { m, f } = await vorschau(basis({ questions: [codeFrage({ vervoll: false })] }));
    const t = f.locator('.frage.md').first();
    const r = [await t.locator('h3').textContent(), await t.locator('strong').textContent(),
      (await t.locator('p code').allTextContents()).join(), await t.locator('li').count(), (await t.locator('pre.md-code .tok-wort').count()) > 0];
    await m.close();
    return r.join('|');
  });
  await fall('ÄK-MD02', 'Fragetext fürs PDF: Markdown ohne Zeichen, ohne Markdown unverändert', 'Verdoppeln|• Zahlen|**x**', () => {
    const q = codeFrage(), text = C.promptText(q);
    return [text.split('\n')[0], text.split('\n').filter(z => z.startsWith('•'))[0], C.promptText({ type: 'text', prompt: '**x**' })].join('|');
  });
  await fall('ÄK-MD03', 'Lehrer-Programm: Markdown einschalten zeigt die Vorschau unter dem Text', 'x', async () => {
    const m = await master(ctx, basis({ questions: [{ id: 'qt', type: 'text', prompt: '**x** und *y*', points: 1, accepted: ['a'], distractors: [], caseSensitive: false, typo: false }] }));
    await m.locator('#q-qt-md').check();
    const t = await m.locator('#q-qt-md-vorschau strong').textContent();
    await m.close();
    return t;
  });
  await p.close();
};
