// Testklassen für MegaCard-Aufgaben (C): megasim-web übersetzt main.c, Prüfpunkte werden mit der Musterlösung verglichen.
const fs = require('fs'), path = require('path');
const C = require('../src/core.js');
const MS = require('../vendor/megasim-web.js');
const H = require('./hilfsmittel');
const { fall, klasse, basis, kontext, master, warte, TMP } = H;

const KOPF = '#include <avr/io.h>\n#include <util/delay.h>\n#include "megalib/display/display_draw.h"\n\nint main(void)\n{\n\tDDRA &= ~0x0F;\n\tPORTA |= 0x0F;\n\tDDRC = 0xFF;\n\tdisplay_draw_init(128, 64, 0, 0);\n\twhile (1)\n\t{\n\t\tdisplay_clear_rect(0, 0, 128, 64, true);\n';
const FUSS = '\t\tdisplay_draw_show();\n\t\t_delay_ms(20);\n\t}\n}\n';
const START = KOPF + '\t\t// Dein Code\n' + FUSS;
const MUSTER = KOPF + '\t\tif (!(PINA & 1)) { display_draw_rect(44, 22, 40, 20, true); PORTC = 1; }\n\t\telse { display_draw_rect(44, 22, 40, 20, false); PORTC = 0; }\n' + FUSS;
const LED_FALSCH = MUSTER.replace('PORTC = 1', 'PORTC = 2');
const ABLAUF = '0.5 prüfen Nicht gedrückt\n1 S0 drücken\n1.5 prüfen S0 gedrückt\n2 S0 loslassen\n2.5 prüfen Wieder losgelassen\n';

// Eine Aufgabe wie im Lehrer-Programm: Sollbilder aus der Musterlösung
function frage(mehr) {
  const q = { id: 'qm', type: 'megacard', prompt: 'Rahmen füllen, solange S0 gedrückt ist; dann leuchtet L0.', points: 4, md: true,
    mc: Object.assign({ start: START, dateien: '', muster: MUSTER, ablauf: ABLAUF, soll: [], sollFuer: '', leds: true, zeigen: true, punkteZeigen: true, vervoll: true }, mehr || {}) };
  q.mc.soll = C.mcLauf(q, q.mc.muster, MS).ergebnisse.map(e => ({ name: e.name, zeit: e.zeit, bild: C.mcB64(e.bild), portc: e.portc }));
  q.mc.sollFuer = C.hash(JSON.stringify([q.mc.muster, q.mc.ablauf, q.mc.dateien, MS.version + '/' + MS.megalib]));
  return q;
}
async function setzeCode(s, code) {
  await s.locator('#a-qm .cm-content').evaluate((el, t) => { const v = window.SMU_EDITOR.finde(el); v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: t } }); }, code);
}
async function beide(ctx, d) {
  const m = await master(ctx, d); const dl = []; m.on('download', x => dl.push(x)); await m.click('#knopf-erzeugen');
  for (let i = 0; i < 200 && dl.length < 2; i++) await warte(50);
  const f = path.join(TMP, Math.random().toString(36).slice(2) + '.html'), j = f + '.json';
  await dl[0].saveAs(f); await dl[1].saveAs(j); await m.close();
  return { f, j };
}

module.exports = async function () {
  klasse('MC1 MegaCard: Ablauf und Bewertung');
  await fall('ÄK-MC01', 'Ablauf: Prüfpunkte, Taster, Poti; Fehler mit Zeile', '3|5|2.5|Zeile 1|Zeile 2', () => {
    const a = C.mcAblauf(ABLAUF + '3 poti 512\n'), b = C.mcAblauf('1 S5 drücken\nhallo');
    return [a.namen.length, a.schritte.length - 1, a.bis === 3 ? 2.5 : a.bis, b.fehler[0].slice(0, 7), b.fehler[1].slice(0, 7)].join('|');
  });
  await fall('ÄK-MC02', 'Punkte: Musterlösung voll, Vorlage 0, LED falsch 2 von 3 Prüfpunkten, Übersetzungsfehler 0', '4|0|2.5|0|false', () => {
    const q = frage();
    return [C.mcPruefen(q, MUSTER, MS).punkte, C.mcPruefen(q, START, MS).punkte, C.mcPruefen(q, LED_FALSCH, MS).punkte,
      C.mcPruefen(q, 'int main(void) { x }', MS).punkte, C.mcPruefen(q, 'int main(void) { x }', MS).uebersetzt].join('|');
  });
  await fall('ÄK-MC03', 'Ohne LED-Vergleich zählt nur das Display', '4', () => String(C.mcPruefen(frage({ leds: false }), LED_FALSCH, MS).punkte));
  await fall('ÄK-MC04', 'Vorgegebene Dateien: Schüler nutzen eine Funktion daraus', '4', () => {
    const dateien = '// === datei: figur.h ===\nvoid figur(bool voll);\n// === datei: figur.c ===\n#include <stdbool.h>\n#include "megalib/display/display_draw.h"\nvoid figur(bool voll) { display_draw_rect(44, 22, 40, 20, voll); }\n';
    const q = frage({ dateien });
    const mit = MUSTER.replace('#include "megalib/display/display_draw.h"', '#include "megalib/display/display_draw.h"\n#include "figur.h"')
      .replace('display_draw_rect(44, 22, 40, 20, true)', 'figur(true)').replace('display_draw_rect(44, 22, 40, 20, false)', 'figur(false)');
    return String(C.mcPruefen(q, mit, MS).punkte);
  });

  const ctx = await kontext();
  klasse('MC2 MegaCard im Lehrer-Programm');
  await fall('ÄK-MC05', 'Neue Aufgabe: Sollbilder erzeugen, die Vorlage bringt keine Punkte', '3|true', async () => {
    const m = await master(ctx, basis({ questions: [] }));
    await m.click('#hinzufuegen button:has-text("MegaCard")');
    const id = await m.locator('[id$="-mc-erzeugen"]').getAttribute('id');
    await m.click('#' + id);
    await m.waitForSelector('.mc-lehrer .gut', { timeout: 30000 });
    const r = [await m.locator('.mc-soll-lehrer canvas').count(), /Vorlage: 0 von 3/.test(await m.textContent('.mc-lehrer'))];
    await m.close(); return r.join('|');
  });
  await fall('ÄK-MC06', 'Ohne passende Sollbilder keine Schüler-Datei', 'abgelehnt', async () => {
    const q = frage(); q.mc.muster = q.mc.muster.replace('true)', 'false)');
    return H.akzeptiert(ctx, basis({ questions: [q] }));
  });
  await fall('ÄK-MC07', 'Schüler-Datei: Simulator nur mit MegaCard-Aufgabe, Sollbilder dabei, Musterlösung nie', 'true|false|3|false', async () => {
    const mit = fs.readFileSync(await H.datei(ctx, basis({ questions: [frage()] })), 'utf8');
    const ohne = fs.readFileSync(await H.datei(ctx, basis()), 'utf8');
    const meta = JSON.parse(/<script[^>]*id="smu-meta"[^>]*>([\s\S]*?)<\/script>/.exec(mit)[1]);
    const daten = C.unseal(/<script[^>]*id="smu-data"[^>]*>([\s\S]*?)<\/script>/.exec(mit)[1].trim(), meta.id, '');
    const mc = daten.questions[0].mc;
    return [mit.includes('tyfkda/xcc'), ohne.includes('tyfkda/xcc'), mc.soll.length, 'muster' in mc || JSON.stringify(daten).includes('PORTC = 1;')].join('|');
  });

  klasse('MC3 MegaCard in der Schüler-Datei');
  const T = await beide(ctx, basis({ questions: [frage()] }));
  await fall('ÄK-MC08', 'Editor für C, Sollbilder sichtbar, Vergleich der Vorlage: 0 Punkte', 'true|3|0 von 4 Punkten · 0 von 3 Prüfpunkten stimmen.', async () => {
    const s = await H.schueler(await kontext(), T.f);
    const farbig = await s.locator('#a-qm .cm-line span').count() > 5;
    const soll = await s.locator('.mc-soll canvas').count();
    await s.click('#mc-pruefen-qm');
    const t = (await s.textContent('#mc-ergebnis-qm .pruef-ergebnis')).trim();
    await s.close(); return [farbig, soll, t].join('|');
  });
  await fall('ÄK-MC09', 'Vorschläge aus der megalib und Parameterhilfe', 'true|true', async () => {
    const s = await H.schueler(await kontext(), T.f);
    await setzeCode(s, KOPF + '\t\tdisplay_draw_re\n' + FUSS);
    const z = await s.evaluate(() => { const v = window.SMU_EDITOR.finde(document.querySelector('#a-qm .cm-content')); const l = v.state.doc.line(14); v.dispatch({ selection: { anchor: l.to } }); v.focus(); return true; });
    await s.keyboard.press('Control+Space');
    await s.waitForSelector('.cm-tooltip-autocomplete', { timeout: 5000 }).catch(() => {});
    const liste = await s.$$eval('.cm-tooltip-autocomplete li', l => l.map(e => e.textContent).join(' '));
    await warte(300); await s.keyboard.press('Enter'); await s.keyboard.type('(1, 2, ');   // Enter wirkt erst nach interactionDelay
    await s.waitForSelector('.cm-signatur', { timeout: 5000 }).catch(() => {});
    const sig = await s.textContent('.cm-signatur').catch(() => '');
    await s.close(); return [z && /display_draw_rect/.test(liste), /width/.test(sig) && /Breite/.test(sig)].join('|');
  });
  await fall('ÄK-MC10', 'Übersetzungsfehler: Meldung mit Zeile, rot unterstrichen', 'true|true', async () => {
    const s = await H.schueler(await kontext(), T.f);
    await setzeCode(s, START.replace('// Dein Code', 'int x = ;'));
    await s.click('#mc-pruefen-qm');
    const r = [/main\.c\(14\)/.test(await s.textContent('#mc-meldung-qm')), await s.locator('#a-qm .cm-lintRange-error').count() > 0];
    await s.close(); return r.join('|');
  });
  await fall('ÄK-MC11', 'Ausprobieren: Programm läuft, Taste 1 drückt S0, LED L0 geht an', 'true|true', async () => {
    const s = await H.schueler(await kontext(), T.f);
    if (!await s.evaluate(() => window.MEGASIM.jspi)) { await s.close(); return 'true|true'; }   // ohne JSPI nur Vergleich
    await setzeCode(s, MUSTER);
    await s.click('#mc-start-qm'); await warte(300);
    const laeuft = /Läuft/.test(await s.textContent('#mc-meldung-qm'));
    await s.focus('.mc-karte'); await s.keyboard.down('1'); await warte(300);
    const farbe = await s.evaluate(() => { const c = document.querySelector('.mc-karte'), d = window.devicePixelRatio || 1; return Array.from(c.getContext('2d').getImageData(Math.round((12 + 7 * 20) * d), Math.round((64 * 3 + 8 + 62 / 2 - 2) * d), 1, 1).data.slice(0, 3)).join(','); });
    await s.keyboard.up('1'); await s.click('#mc-stopp-qm'); await s.close();
    return [laeuft, farbe === '255,50,50'].join('|');
  });

  klasse('MC4 Abgabe und „Abgaben prüfen“');
  async function abgabe(code) {
    const s = await H.schueler(await kontext(), T.f);
    await setzeCode(s, code); await warte(200);
    const r = await H.abgeben(s);
    const punkte = await s.textContent('body');
    await s.close();
    return { pdf: r.pdf, text: punkte };
  }
  async function pruefen(pdf) {
    const p = await master(ctx, basis()); await p.click('#knopf-pruefen');
    await p.setInputFiles('#datei-kontrolle', T.j);
    await p.waitForFunction(() => /^Geladen/.test(document.getElementById('pruef-kontrolle').textContent), null, { timeout: 15000 });
    await p.setInputFiles('#datei-abgaben', pdf);
    await p.waitForSelector('#pruef-liste tbody tr', { timeout: 30000 });
    const zeile = await p.textContent('#pruef-liste tbody tr');
    const urteil = await p.textContent('#pruef-liste tbody tr .py-urteil').catch(() => '');
    await p.close();
    return { zeile, urteil };
  }
  await fall('ÄK-MC12', 'Richtige Lösung: 4 Punkte bei der Abgabe, nachgerechnet echt mit 4 Punkten', 'true|true|true', async () => {
    const a = await abgabe(MUSTER), r = await pruefen(a.pdf);
    return [/4 von 4/.test(a.text) || /\b4\s*\/\s*4\b/.test(a.text), /4 von 4/.test(r.zeile) && /Echt/i.test(r.zeile), /3 von 3 Prüfpunkten stimmen/.test(r.urteil)].join('|');
  });
  await fall('ÄK-MC13', 'LED falsch: 2,5 Punkte, nachgerechnet gleich, keine Abweichung gemeldet', 'true|true|true', async () => {
    const a = await abgabe(LED_FALSCH), r = await pruefen(a.pdf);
    return [/2,5/.test(a.text), /2,5 von 4/.test(r.zeile) && !/nachgerechnet sind/.test(r.zeile), /LEDs anders/.test(r.urteil)].join('|');
  });
  await ctx.close();
};
