// Testklassen für den Lehrer-Code: Die Lehrkraft bestätigt jede Abgabe am Schüler-Gerät.
const fs = require('fs'), path = require('path');
const C = require('../src/core.js');
const H = require('./hilfsmittel');
const { fall, klasse, basis, kontext, master, warte, protokoll, TMP } = H;

const fq = (i, o) => Object.assign({ id: 'q' + i, type: 'text', prompt: 'Frage ' + i, points: 1, accepted: ['ja'], distractors: [], caseSensitive: false, typo: false }, o);
const entwurf = mehr => basis(Object.assign({ lehrercode: true, questions: [fq(1), fq(2)] }, mehr || {}));

// Schüler-Datei und Kontrolldatei; der Lehrer-Code braucht einen Moment zum Ableiten
async function beide(ctx, d) {
  const m = await master(ctx, d); const dl = []; m.on('download', x => dl.push(x)); await m.click('#knopf-erzeugen');
  for (let i = 0; i < 200 && dl.length < 2; i++) await warte(50);
  const f = path.join(TMP, Math.random().toString(36).slice(2) + '.html'), j = f + '.json';
  await dl[0].saveAs(f); await dl[1].saveAs(j);
  const dialog = await m.textContent('#dialog').catch(() => '');
  await m.close();
  return { f, j, K: JSON.parse(fs.readFileSync(j, 'utf8')), dialog };
}
async function abgeben(s) {
  await s.fill('section[data-nr="1"] input', 'ja');
  await s.locator('.leiste button').click(); await s.click('#jetzt-abgeben');
}
async function bestaetigen(s, code) {
  const dl = s.waitForEvent('download', { timeout: 15000 });
  await s.fill('#lehrer-code', code); await s.click('#code-bestaetigen');
  const d = await dl; const f = path.join(TMP, Math.random().toString(36).slice(2) + '.pdf'); await d.saveAs(f);
  return f;
}
async function mitSchluessel(K) { K.lcSchluessel = await C.lcSchluessel(K.abgabecode, K.lcSalz, K.lcRunden); return K; }
// Prüfdaten eines PDFs auslesen und (wie ein Fälscher mit dem Schlüssel aus der Schüler-Datei) neu signieren
function pruefdaten(bytes) {
  const p = C.pruefStelle(bytes); let t = '';
  for (let i = p.payloadAt; i < p.sigFileAt - 1; i++) t += String.fromCharCode(bytes[i]);
  return JSON.parse(C.textB64(t.slice(0, t.lastIndexOf(':'))));
}
function neuSigniert(bytes, P, secret) {
  const p = C.pruefStelle(bytes), a = p.payloadAt - 'SMUPRUEF1:'.length, ende = p.end + ':SMUENDE'.length;
  const b64 = C.b64Text(JSON.stringify(P)), block = Buffer.from(C.pruefBlock(b64, C.hmac(secret, b64)), 'latin1');
  const neu = new Uint8Array(Buffer.concat([Buffer.from(bytes.slice(0, a)), block, Buffer.from(bytes.slice(ende))]));
  return C.siegeln(neu, secret);
}

module.exports = async function () {
  const ctx = await kontext();
  const T = await beide(ctx, entwurf());

  klasse('L1 Lehrer-Code im Lehrer-Programm');
  await fall('ÄK-L01', 'Kontrolldatei enthält den Code im Format XXXX-XXXX, der Dialog zeigt ihn', 'true|true', async () =>
    /^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/.test(T.K.abgabecode) + '|' + T.dialog.includes(T.K.abgabecode));
  await fall('ÄK-L02', 'Schüler-Datei enthält den Code nicht, nur den Prüfwert', 'false|false|true', async () => {
    const html = fs.readFileSync(T.f, 'utf8'), m = JSON.parse(/<script[^>]*id="smu-meta"[^>]*>([\s\S]*?)<\/script>/.exec(html)[1]);
    return html.includes(T.K.abgabecode) + '|' + html.includes(C.lcNorm(T.K.abgabecode)) + '|' + /^[0-9a-f]{64}$/.test(m.lc.pruef);
  });
  await fall('ÄK-L03', 'Ausgeschaltet: kein Code in der Kontrolldatei', 'undefined', async () => String((await beide(ctx, entwurf({ lehrercode: false }))).K.abgabecode));
  await fall('ÄK-L04', 'Jede Schüler-Datei bekommt einen neuen Code', 'true', async () => String((await beide(ctx, entwurf())).K.abgabecode !== T.K.abgabecode));

  klasse('L2 Bestätigen am Schüler-Gerät');
  await fall('ÄK-L05', 'Nach dem Abgeben: Bestätigungsseite, kein Ergebnis, kein PDF', '1|0|0', async () => {
    const s = await H.schueler(await kontext(), T.f); let pdf = 0; s.on('download', () => pdf++);
    await abgeben(s); await warte(1500);
    const r = await s.locator('#lehrer-code').count() + '|' + await s.locator('.ergebnis').count() + '|' + pdf; await s.context().close(); return r;
  });
  await fall('ÄK-L06', 'Falscher Code: Meldung und Eintrag im Protokoll', 'Dieser Code stimmt nicht.|lc|0', async () => {
    const s = await H.schueler(await kontext(), T.f); await abgeben(s);
    await s.fill('#lehrer-code', 'AAAA-AAAA'); await s.click('#code-bestaetigen');
    await s.waitForFunction(() => /stimmt nicht/.test(document.getElementById('code-fehler').textContent), null, { timeout: 15000 });
    const log = await protokoll(s);
    const r = await s.textContent('#code-fehler') + '|' + log.filter(e => e.kind === 'lc').map(e => e.kind).join() + '|' + await s.locator('.ergebnis').count(); await s.context().close(); return r;
  });
  await fall('GW-L01', 'Code mit 7 Zeichen wird nicht geprüft', 'Der Lehrer-Code hat 8 Zeichen.', async () => {
    const s = await H.schueler(await kontext(), T.f); await abgeben(s);
    await s.fill('#lehrer-code', T.K.abgabecode.slice(0, 8)); await s.click('#code-bestaetigen');
    const r = await s.textContent('#code-fehler'); await s.context().close(); return r;
  });
  await fall('ÄK-L07', 'Neu laden auf der Bestätigungsseite: bleibt dort', '1|0', async () => {
    const s = await H.schueler(await kontext(), T.f); await abgeben(s); await s.reload(); await warte(300);
    const r = await s.locator('#lehrer-code').count() + '|' + await s.locator('.ergebnis').count(); await s.context().close(); return r;
  });
  await fall('ÄK-L08', 'Zeit abgelaufen: automatisch abgegeben, dann Bestätigungsseite', '1|automatisch', async () => {
    const s = await H.schueler(await kontext(), T.f); await s.evaluate(() => window.__uhr(11 * 60000));
    await s.waitForSelector('#lehrer-code', { timeout: 5000 });
    const r = '1|' + (/automatisch/.test(await s.textContent('#bestaetigen')) ? 'automatisch' : 'nein'); await s.context().close(); return r;
  });
  let pdf;
  await fall('ÄK-L09', 'Richtiger Code, klein und ohne Bindestrich: Ergebnis und PDF', '1|0', async () => {
    const s = await H.schueler(await kontext(), T.f); await abgeben(s);
    pdf = await bestaetigen(s, T.K.abgabecode.replace('-', '').toLowerCase());
    const r = await s.locator('.ergebnis').count() + '|' + await s.locator('#lehrer-code').count(); await s.context().close(); return r;
  });

  klasse('L3 Abgaben prüfen');
  const K = await mitSchluessel(JSON.parse(JSON.stringify(T.K)));
  await fall('ÄK-L10', 'Bestätigtes PDF ist echt und nennt die Bestätigung', 'echt|true', async () => {
    const r = C.pruefen(new Uint8Array(fs.readFileSync(pdf)), K); return r.status + '|' + (r.bestaetigt >= pruefdaten(new Uint8Array(fs.readFileSync(pdf))).submittedAt);
  });
  await fall('ÄK-L11', 'Antwort geändert und mit dem Schlüssel der Schüler-Datei neu signiert: verändert', 'veraendert|Die Bestätigung mit dem Lehrer-Code passt nicht zu dieser Abgabe.', async () => {
    const b = new Uint8Array(fs.readFileSync(pdf)), P = pruefdaten(b); P.answers.q2 = 'ja'; P.shown.earned = 2; P.shown.pct = 100;
    const r = C.pruefen(neuSigniert(b, P, T.K.secret), K); return r.status + '|' + r.hinweise.join(' ');
  });
  await fall('ÄK-L12', 'Bestätigung entfernt und neu signiert: verändert', 'veraendert|Die Abgabe wurde nicht mit dem Lehrer-Code bestätigt.', async () => {
    const b = new Uint8Array(fs.readFileSync(pdf)), P = pruefdaten(b); delete P.lc;
    const r = C.pruefen(neuSigniert(b, P, T.K.secret), K); return r.status + '|' + r.hinweise.join(' ');
  });
  await fall('GW-L02', 'Unverändert neu signiert: weiterhin echt', 'echt', async () => {
    const b = new Uint8Array(fs.readFileSync(pdf));
    return C.pruefen(neuSigniert(b, pruefdaten(b), T.K.secret), K).status;
  });
  await fall('ÄK-L13', 'Im Lehrer-Programm: Status echt mit Bestätigungszeit', 'echt|Mit Lehrer-Code bestätigt um', async () => {
    const p = await master(ctx, basis()); await p.click('#knopf-pruefen');
    await p.setInputFiles('#datei-kontrolle', T.j);
    await p.waitForFunction(() => /^Geladen/.test(document.getElementById('pruef-kontrolle').textContent), null, { timeout: 15000 });
    await p.setInputFiles('#datei-abgaben', pdf);
    await p.waitForSelector('#pruef-liste tbody tr', { timeout: 5000 });
    const r = await p.textContent('#pruef-liste tbody tr .status') + '|' + (await p.textContent('#pruef-liste tbody tr .bestaetigt')).slice(0, 28);
    await p.close(); return r;
  });
  await ctx.close();
};

if (require.main === module) (async () => { await H.start(); await module.exports(); await H.stop(); })();
