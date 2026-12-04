// Testklassen für die Sicherungsdatei (Absturz, Gast- und Inkognito-Modus) und den Hinweis auf ein früheres Profil.
// Die Datei-Dialoge des Browsers lassen sich nicht fernsteuern, darum ersetzt ein Skript sie durch eine Datei im Speicher.
const C = require('../src/core.js');
const H = require('./hilfsmittel');
const { fall, klasse, basis, kontext, datei, warte, protokoll } = H;

const fq = (i, o) => Object.assign({ id: 'q' + i, type: 'text', prompt: 'Frage ' + i, points: 1, accepted: ['ja'], distractors: [], caseSensitive: false, typo: false }, o);
const entwurf = mehr => basis(Object.assign({ zwischen: true, questions: [fq(1), fq(2)] }, mehr || {}));

// Kontext mit nachgebauten Datei-Dialogen; inhalt = Text, den „Sicherung öffnen“ liefert
async function zkontext(inhalt) {
  const ctx = await kontext();
  await ctx.addInitScript(arg => {
    window.__zw = { text: '', n: 0, vorschlag: '' };
    const handle = name => ({ name, kind: 'file',
      createWritable: async () => {
        if (window.__zwFehler) throw new DOMException('gesperrt', 'NotAllowedError');
        let buf = '';
        return { write: async t => { buf += typeof t === 'string' ? t : await new Response(t).text(); }, close: async () => { window.__zw.text = buf; window.__zw.n++; } };
      },
      getFile: async () => new File([window.__zw.text], name),
      queryPermission: async () => 'granted', requestPermission: async () => 'granted' });
    window.showSaveFilePicker = async o => { window.__zw.vorschlag = o.suggestedName; return handle(o.suggestedName); };
    window.showOpenFilePicker = async () => { if (arg) window.__zw.text = arg; return [handle('Sicherung.json')]; };
  }, inhalt || '');
  return ctx;
}
async function oeffnen(ctx, f, vor = 'Lena', nach = 'Huber') {
  const s = await ctx.newPage(); s.fehler = []; s.on('pageerror', e => s.fehler.push(e.message));
  await s.goto('file://' + f);
  await s.fill('#vorname', vor); await s.fill('#nachname', nach);
  return s;
}
async function starten(ctx, f, code) {
  const s = await oeffnen(ctx, f);
  if (code !== undefined) await s.fill('#startcode', code);
  await s.click('#sicherung-anlegen'); await warte(50);
  await s.click('button[type=submit]'); await s.waitForSelector('.uhr', { timeout: 4000 });
  return s;
}
const sicherung = s => s.evaluate(() => window.__zw.text);
const inhalt = text => { const j = JSON.parse(text); return { j, P: JSON.parse(C.textB64(j.data)) }; };
async function bisGesichert(s, pruef) {
  for (let i = 0; i < 80; i++) { const t = await sicherung(s); if (t && pruef(inhalt(t).P)) return t; await warte(100); }
  throw new Error('keine passende Sicherung');
}

module.exports = async function () {
  klasse('Z1 Sicherungsdatei beim Start');
  await fall('ÄK-Z01', 'Ohne Sicherungsdatei startet der Test nicht', 'Wähle zuerst die Sicherungsdatei|0', async () => {
    const ctx = await zkontext(); const s = await oeffnen(ctx, await datei(ctx, entwurf()));
    await s.click('button[type=submit]'); await warte(100);
    const r = (await s.textContent('.fehler')).slice(0, 32) + '|' + await s.locator('.uhr').count();
    await ctx.close(); return r;
  });
  await fall('ÄK-Z02', 'Vorschlag für den Dateinamen mit Test und Name', 'Sicherung_Grenztest_Huber_Lena.json', async () => {
    const ctx = await zkontext(); const s = await starten(ctx, await datei(ctx, entwurf()));
    const r = await s.evaluate(() => window.__zw.vorschlag); await ctx.close(); return r;
  });
  await fall('ÄK-Z03', 'Ausgeschaltet: keine Zeile, Start ohne Datei', '0|1', async () => {
    const ctx = await zkontext(); const s = await H.schueler(ctx, await datei(ctx, entwurf({ zwischen: false })));
    const r = await s.locator('#sicherung-status').count() + '|' + await s.locator('.uhr').count(); await ctx.close(); return r;
  });
  await fall('ÄK-Z04', 'Name fehlt: Hinweis statt Dialog', 'Trag zuerst deinen Vor- und Nachnamen ein.|', async () => {
    const ctx = await zkontext(); const f = await datei(ctx, entwurf()); const s = await ctx.newPage(); await s.goto('file://' + f);
    await s.click('#sicherung-anlegen'); await warte(50);
    const r = await s.textContent('.fehler') + '|' + await s.evaluate(() => window.__zw.vorschlag); await ctx.close(); return r;
  });

  klasse('Z2 Laufend sichern');
  await fall('ÄK-Z05', 'Antwort steht spätestens nach 4 s in der Datei, Status „Gesichert“', 'ja|Gesichert', async () => {
    const ctx = await zkontext(); const s = await starten(ctx, await datei(ctx, entwurf()));
    await s.fill('section[data-nr="1"] input', 'ja');
    const t = await bisGesichert(s, P => P.state.answers.q1 === 'ja');
    const r = inhalt(t).P.state.answers.q1 + '|' + (await s.textContent('#sicherung-status')).slice(0, 9); await ctx.close(); return r;
  });
  await fall('ÄK-Z06', 'Datei ist signiert und enthält keinen Startcode', 'Sicherung|echt|kein Code', async () => {
    const ctx = await zkontext(); const f = await datei(ctx, entwurf({ startCode: 'ABC' })); const s = await starten(ctx, f, 'ABC');
    const t = await bisGesichert(s, () => true); const { j, P } = inhalt(t);
    const r = j.smue + '|' + (/^[0-9a-f]{64}$/.test(j.sig) ? 'echt' : 'ohne') + '|' + ('code' in P.state ? 'Code drin' : 'kein Code'); await ctx.close(); return r;
  });
  await fall('ÄK-Z07', 'Nach der Abgabe steht „done“ in der Sicherung', 'done', async () => {
    const ctx = await zkontext(); const s = await starten(ctx, await datei(ctx, entwurf()));
    await s.locator('.leiste button', { hasText: 'Abgeben' }).click(); await s.click('#jetzt-abgeben');
    const t = await bisGesichert(s, P => P.state.phase === 'done'); const r = inhalt(t).P.state.phase; await ctx.close(); return r;
  });
  await fall('ÄK-Z08', 'Schreiben scheitert: Status mit Knopf, Eintrag im Protokoll', 'Sicherung unterbrochen Wieder verbinden|1', async () => {
    const ctx = await zkontext(); const s = await starten(ctx, await datei(ctx, entwurf()));
    await bisGesichert(s, () => true);
    await s.evaluate(() => { window.__zwFehler = true; });
    await s.fill('section[data-nr="1"] input', 'ja'); await warte(1500);
    const r = (await s.textContent('#sicherung-status')).trim() + '|' + (await protokoll(s)).filter(e => e.kind === 'zw').length; await ctx.close(); return r;
  });
  await fall('ÄK-Z09', 'Wieder verbinden: Status wieder „Gesichert“', 'Gesichert', async () => {
    const ctx = await zkontext(); const s = await starten(ctx, await datei(ctx, entwurf()));
    await bisGesichert(s, () => true);
    await s.evaluate(() => { window.__zwFehler = true; }); await s.fill('section[data-nr="1"] input', 'ja'); await warte(1500);
    await s.evaluate(() => { window.__zwFehler = false; }); await s.click('#sicherung-verbinden'); await warte(300);
    const r = (await s.textContent('#sicherung-status')).slice(0, 9); await ctx.close(); return r;
  });

  klasse('Z3 Nach dem Absturz wiederherstellen');
  // Absturz im Gastmodus: neuer Browser-Kontext ohne localStorage, nur die Sicherungsdatei bleibt
  async function absturz(d, aendern, code) {
    const ctx1 = await zkontext(); const f = await datei(ctx1, d); const s1 = await starten(ctx1, f, code);
    await s1.fill('section[data-nr="2"] input', 'ja');
    let t = await bisGesichert(s1, P => P.state.answers.q2 === 'ja'); await ctx1.close();
    if (aendern) t = aendern(t);
    const ctx2 = await zkontext(t); const s2 = await oeffnen(ctx2, f);
    if (code !== undefined) await s2.fill('#startcode', code);
    return { ctx: ctx2, s: s2, f };
  }
  await fall('ÄK-Z10', 'Gastmodus und Absturz: Antwort und Name wieder da, Protokoll vermerkt es', 'ja|Lena Huber|Aus der Sicherungsdatei wiederhergestellt', async () => {
    const { ctx, s } = await absturz(entwurf());
    await s.click('#sicherung-oeffnen'); await s.waitForSelector('.uhr', { timeout: 4000 });
    const r = await s.inputValue('section[data-nr="2"] input') + '|' + await s.textContent('.wer b') + '|' + ((await protokoll(s)).find(e => e.kind === 'reload') || {}).text.slice(0, 41);
    await ctx.close(); return r;
  });
  await fall('ÄK-Z11', 'Mit Startcode: ohne Code keine Wiederherstellung', 'Trag zuerst den Startcode ein, dann öffne die Sicherung.', async () => {
    const { ctx, s } = await absturz(entwurf({ startCode: 'ABC' }), null, 'ABC');
    await s.fill('#startcode', ''); await s.click('#sicherung-oeffnen'); await warte(100);
    const r = await s.textContent('.fehler'); await ctx.close(); return r;
  });
  await fall('ÄK-Z12', 'Mit Startcode: Wiederherstellung klappt', 'ja', async () => {
    const { ctx, s } = await absturz(entwurf({ startCode: 'ABC' }), null, 'ABC');
    await s.click('#sicherung-oeffnen'); await s.waitForSelector('.uhr', { timeout: 4000 });
    const r = await s.inputValue('section[data-nr="2"] input'); await ctx.close(); return r;
  });
  await fall('ÄK-Z13', 'Veränderte Sicherung (Zeit verlängert) wird abgelehnt', 'Diese Sicherungsdatei wurde verändert oder gehört zu einem anderen Test.|0', async () => {
    const { ctx, s } = await absturz(entwurf(), t => {
      const j = JSON.parse(t), P = JSON.parse(C.textB64(j.data)); P.state.endsAt += 3600000; j.data = C.b64Text(JSON.stringify(P)); return JSON.stringify(j);
    });
    await s.click('#sicherung-oeffnen'); await warte(300);
    const r = await s.textContent('.fehler') + '|' + await s.locator('.uhr').count(); await ctx.close(); return r;
  });
  await fall('ÄK-Z14', 'Fremde Datei wird abgelehnt', 'Das ist keine Sicherungsdatei dieses Programms.', async () => {
    const { ctx, s } = await absturz(entwurf(), () => '{"hallo":1}');
    await s.click('#sicherung-oeffnen'); await warte(300);
    const r = await s.textContent('.fehler'); await ctx.close(); return r;
  });
  await fall('GW-Z01', 'Zeit inzwischen abgelaufen: automatisch abgegeben, PDF kommt', 'abgegeben|pdf', async () => {
    const { ctx, s } = await absturz(entwurf({ minutes: 1 }));
    await s.evaluate(() => window.__uhr(2 * 60000));
    const dl = s.waitForEvent('download', { timeout: 15000 });
    await s.click('#sicherung-oeffnen'); const d = await dl;
    const r = (await s.locator('#pdf-holen').count() ? 'abgegeben' : 'offen') + '|' + d.suggestedFilename().split('.').pop(); await ctx.close(); return r;
  });

  klasse('Z4 Hinweis auf ein früheres Browserprofil');
  await fall('ÄK-Z15', 'Erster Start im frischen Fenster: kein Hinweis', '0', async () => {
    const ctx = await kontext(); const s = await H.schueler(ctx, await datei(ctx, basis()));
    const r = (await protokoll(s)).filter(e => e.kind === 'profil').length; await ctx.close(); return String(r);
  });
  await fall('ÄK-Z16', 'Zweiter Start im selben Browser: Hinweis im Protokoll', '1|kein frisches privates Fenster', async () => {
    const ctx = await kontext(); const f = await datei(ctx, basis());
    const s1 = await H.schueler(ctx, f); await s1.close();
    const s2 = await H.schueler(ctx, await datei(ctx, basis()), 'Max', 'Muster', undefined, false);
    const p = (await protokoll(s2)).filter(e => e.kind === 'profil');
    const r = p.length + '|' + (p[0] ? p[0].text.slice(-30) : ''); await ctx.close(); return r;
  });
};
