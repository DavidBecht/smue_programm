// Testklassen für HTML-Unterlagen: abgeschotteter Rahmen, Herumklicken, Kopieren in den eigenen Code.
const fs = require('fs'), path = require('path');
const C = require('../src/core.js');
const MS = require('../vendor/megasim-web.js');
const H = require('./hilfsmittel');
const { fall, klasse, basis, kontext, warte, protokoll, TMP } = H;

// Eine kleine Doku-Seite mit Reitern wie die megalib-Doku: Skript, localStorage und history in try
const SEITE = `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Doku</title></head><body>
<nav><button id="r1">Ausserhalb</button><button id="r2">Innerhalb</button></nav>
<section id="s1"><pre id="code1">display_draw_rect(10, 10, 20, 20, true);</pre></section>
<section id="s2" hidden><p id="text2">Zweiter Reiter</p></section>
<script>
function zeige(n) { document.getElementById('s1').hidden = n !== 1; document.getElementById('s2').hidden = n !== 2;
  try { history.replaceState(null, '', '#r' + n); } catch (e) {} try { localStorage.setItem('r', n); } catch (e) {} }
document.getElementById('r1').onclick = function () { zeige(1); };
document.getElementById('r2').onclick = function () { zeige(2); };
</script></body></html>`;

const KOPF = '#include <avr/io.h>\n#include "megalib/display/display_draw.h"\nint main(void)\n{\n\tdisplay_draw_init(128, 64, 0, 0);\n\twhile (1)\n\t{\n';
const START = KOPF + '\t\t\n\t\tdisplay_draw_show();\n\t}\n}\n';
const MUSTER = KOPF + '\t\tdisplay_draw_rect(10, 10, 20, 20, true);\n\t\tdisplay_draw_show();\n\t}\n}\n';
function mcFrage() {
  const q = { id: 'qm', type: 'megacard', prompt: 'Rechteck zeichnen', points: 2, md: true,
    mc: { start: START, dateien: '', muster: MUSTER, ablauf: '0.2 prüfen', soll: [], sollFuer: '', leds: false, zeigen: true, punkteZeigen: true, vervoll: true } };
  q.mc.soll = C.mcLauf(q, MUSTER, MS).ergebnisse.map(e => ({ name: e.name, zeit: e.zeit, bild: C.mcB64(e.bild), portc: e.portc }));
  q.mc.sollFuer = C.hash(JSON.stringify([MUSTER, q.mc.ablauf, '', MS.version + '/' + MS.megalib]));
  return q;
}

// Entwurf mit Unterlage über „Entwurf laden“ (Unterlagen stehen nicht im localStorage)
async function dateiMitUnterlage(ctx, docs) {
  const d = basis({ lock: true, questions: [mcFrage()], docs });
  const j = path.join(TMP, Math.random().toString(36).slice(2) + '.json'); fs.writeFileSync(j, JSON.stringify(d));
  const m = await H.master(ctx);
  await m.setInputFiles('#datei-laden', j);
  await m.waitForFunction(() => document.querySelectorAll('.unterlagen-liste li').length > 0, null, { timeout: 15000 });
  const r = await H.erzeugen(m); await m.close();
  return r.datei;
}
async function oeffnen(s) {
  await s.click('#knopf-unterlagen');
  await s.waitForSelector('.u-html-frame', { timeout: 5000 });
  return s.frameLocator('.u-html-frame');
}

module.exports = async function () {
  const html = { name: 'Doku', art: 'html', data: Buffer.from(SEITE, 'utf8').toString('base64') };
  const ctx = await kontext();
  klasse('UH1 HTML-Unterlagen im Lehrer-Programm');
  const F = await dateiMitUnterlage(ctx, [html]);
  await fall('ÄK-UH01', 'HTML-Unterlage in der Schüler-Datei, ohne pdf.js', 'true|false', async () => {
    const t = fs.readFileSync(F, 'utf8');
    return [/class="smu-doc" data-art="html" data-name="Doku"/.test(t), t.includes('id="smu-pdfworker"')].join('|');
  });

  klasse('UH2 HTML-Unterlagen in der Schüler-Datei');
  const k2 = await kontext(); await k2.grantPermissions(['clipboard-read', 'clipboard-write']);
  const s = await H.schueler(k2, F);
  const fr = await oeffnen(s);
  await fall('ÄK-UH02', 'Rahmen abgeschottet: Skripte ja, gleiche Herkunft nein; der Test kommt nicht hinein', 'allow-scripts|true', async () =>
    [await s.getAttribute('.u-html-frame', 'sandbox'), await s.evaluate(() => document.querySelector('.u-html-frame').contentDocument === null)].join('|'));
  await fall('ÄK-UH03', 'Herumklicken: Reiter wechseln geht, ohne Fehler', 'Zweiter Reiter|0', async () => {
    await fr.locator('#r2').click();
    return (await fr.locator('#text2').textContent()) + '|' + s.fehler.length;
  });
  await fall('ÄK-UH04', 'Klick in die Unterlage ist kein Fensterwechsel', '0', async () => {
    await fr.locator('#r1').click(); await warte(200);
    await s.click('.leiste'); await warte(200);
    return String((await protokoll(s)).filter(e => /Testfenster verlassen/.test(e.text || e)).length);
  });
  await fall('ÄK-UH05', 'Code aus der Unterlage kopieren und in den eigenen Code einfügen: erlaubt, im Protokoll', 'true|true', async () => {
    await fr.locator('#code1').click(); await fr.locator('#code1').selectText();   // wie beim Markieren mit der Maus: Fokus in der Unterlage
    await s.keyboard.press('Control+C'); await warte(300);
    const ed = s.locator('#a-qm .cm-content');
    await ed.evaluate(el => { const v = window.SMU_EDITOR.finde(el); v.focus(); v.dispatch({ selection: { anchor: v.state.doc.line(8).to } }); });
    await s.keyboard.press('Control+V'); await warte(200);
    const code = await ed.evaluate(el => window.SMU_EDITOR.finde(el).state.doc.toString());
    const log = (await protokoll(s)).map(e => e.text || String(e)).join(' / ');
    return [code.includes('display_draw_rect(10, 10, 20, 20, true);'), /Aus der Unterlage „Doku“ kopiert/.test(log)].join('|');
  });
  await fall('ÄK-UH06', 'Eingefügter Code aus der Doku bringt die Punkte', '2 von 2 Punkten', async () => {
    await s.click('#mc-pruefen-qm');
    return (await s.textContent('#mc-ergebnis-qm .pruef-ergebnis')).split(' · ')[0];
  });
  await fall('GW-UH01', 'Fremder Text bleibt gesperrt', 'false', async () => {
    await s.evaluate(() => navigator.clipboard.writeText('fremder_text();'));
    const ed = s.locator('#a-qm .cm-content');
    await ed.evaluate(el => window.SMU_EDITOR.finde(el).focus());
    await s.keyboard.press('Control+V'); await warte(200);
    return String((await ed.evaluate(el => window.SMU_EDITOR.finde(el).state.doc.toString())).includes('fremder_text'));
  });
  await fall('GW-UH02', 'Rechtsklick in der Unterlage gesperrt (kein Kontextmenü mit „Suchen“)', 'true', async () =>
    String(await fr.locator('#code1').evaluate(el => !el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })))));
  await s.close();

  klasse('UH3 PDF und HTML gemischt');
  await fall('ÄK-UH07', 'Mit einem PDF kommt pdf.js mit, beide Reiter da', 'true|2', async () => {
    const { jsPDF } = require('jspdf'), doc = new jsPDF(); doc.text('Blatt', 20, 20);
    const pdf = { name: 'Blatt', data: Buffer.from(doc.output('arraybuffer')).toString('base64') };
    const f = await dateiMitUnterlage(ctx, [pdf, html]);
    const s2 = await H.schueler(await kontext(), f);
    await s2.click('#knopf-unterlagen'); await warte(300);
    const r = [fs.readFileSync(f, 'utf8').includes('id="smu-pdfworker"'), await s2.locator('.u-tabs [role=tab]').count()];
    await s2.close(); return r.join('|');
  });
  await ctx.close(); await k2.close();
};
