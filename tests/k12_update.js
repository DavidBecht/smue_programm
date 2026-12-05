// Testklasse für den Versionscheck beim Start und das Aktualisieren der heruntergeladenen Datei
const fs = require('fs'), path = require('path');
const H = require('./hilfsmittel');
const { fall, klasse, kontext, basis, warte, TMP } = H;
const VERSION = require('../package.json').version;
const DIST = path.resolve(__dirname, '../dist/Smue-Programm.html');
const URL_V = /hif-applications\.github\.io\/smue_programm\/version\.json/;
const URL_APP = /hif-applications\.github\.io\/smue_programm\/app\/Smue-Programm\.html/;
// Gleiche Datei mit anderer Versionsnummer, als „neue Version“ vom Server
const alsVersion = v => fs.readFileSync(DIST, 'utf8').split('window.__SMU_VERSION="' + VERSION + '"').join('window.__SMU_VERSION="' + v + '"');

// Programm aus einer Kopie in TMP öffnen; server: { version, app, offline }; picker: 'gleich' | 'anders' | 'keiner'
async function oeffne(ctx, server, picker, entwurf) {
  const datei = path.join(TMP, 'u' + Math.random().toString(36).slice(2), 'Smue-Programm.html');
  fs.mkdirSync(path.dirname(datei)); fs.copyFileSync(DIST, datei);
  const p = await ctx.newPage(); p.fehler = []; p.on('pageerror', e => p.fehler.push(e.message));
  p.datei = datei; p.geschrieben = 0;
  await p.route(URL_V, r => server.offline ? r.abort() : r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: typeof server.version === 'string' ? JSON.stringify({ version: server.version }) : String(server.roh) }));
  await p.route(URL_APP, r => r.fulfill({ status: 200, contentType: 'text/html', headers: { 'access-control-allow-origin': '*' }, body: server.app || '' }));
  // Speichern-Dialog von Chrome nachgebildet: schreibt in die Kopie (gleich) oder in eine andere Datei (anders)
  await p.exposeFunction('__schreibe', (name, t) => { p.geschrieben++; fs.writeFileSync(name === 'Smue-Programm.html' ? datei : path.join(path.dirname(datei), name), t); });
  await p.addInitScript(art => {
    if (art === 'keiner') { delete window.showSaveFilePicker; delete window.showOpenFilePicker; window.showSaveFilePicker = undefined; return; }
    window.showSaveFilePicker = async () => {
      const name = art === 'gleich' ? 'Smue-Programm.html' : 'Smue-Programm (1).html';
      return { name, kind: 'file', queryPermission: async () => 'granted', createWritable: async () => { let t = ''; return { write: async x => { t += x; }, close: async () => window.__schreibe(name, t) }; } };
    };
  }, picker || 'gleich');
  await p.goto('file://' + datei);
  if (entwurf) { await p.evaluate(d => localStorage.setItem('smue-master-entwurf', JSON.stringify(d)), entwurf); await p.reload(); }
  await warte(300);
  return p;
}
const banner = async p => (await p.locator('#update').isVisible()) ? 'Hinweis' : 'kein Hinweis';
const naechste = (v, i) => v.split('.').map((x, j) => j === i ? Number(x) + 1 : j > i ? 0 : Number(x)).join('.');

module.exports = async function () {
  const ctx = await kontext();
  klasse('K12 Versionscheck beim Start');
  const zeige = async (server, erwartet) => { const p = await oeffne(ctx, server); const r = await banner(p); const e = p.fehler.length; await p.close(); return r + (e ? ' + Fehler' : ''); };
  await fall('ÄK-U01', 'Neuere Version auf dem Server', 'Hinweis', () => zeige({ version: naechste(VERSION, 1) }));
  await fall('ÄK-U02', 'Gleiche Version', 'kein Hinweis', () => zeige({ version: VERSION }));
  await fall('ÄK-U03', 'Ältere Version auf dem Server', 'kein Hinweis', () => zeige({ version: '0.9.9' }));
  await fall('GW-U01', 'Nur Patch-Stelle höher', 'Hinweis', () => zeige({ version: naechste(VERSION, 2) }));
  await fall('GW-U02', 'Zahlen statt Text vergleichen (Stelle 10 gegen 9)', 'Hinweis', () => zeige({ version: VERSION.split('.')[0] + '.' + Math.max(10, Number(VERSION.split('.')[1]) + 1) + '.0' }));
  await fall('ÄK-U04', 'Offline: kein Hinweis, keine Fehler', 'kein Hinweis', () => zeige({ offline: true }));
  await fall('ÄK-U05', 'Ungültige Antwort vom Server', 'kein Hinweis', () => zeige({ roh: '<html>nicht gefunden</html>' }));
  await fall('ÄK-U06', 'Hinweis nennt beide Versionen', 'true', async () => {
    const v = naechste(VERSION, 1), p = await oeffne(ctx, { version: v }); const t = await p.locator('#update').textContent(); await p.close();
    return String(t.includes(v) && t.includes(VERSION));
  });
  await fall('ÄK-U07', '„Später“ blendet den Hinweis aus', 'kein Hinweis', async () => {
    const p = await oeffne(ctx, { version: naechste(VERSION, 1) }); await p.click('#knopf-update-spaeter'); const r = await banner(p); await p.close(); return r;
  });

  klasse('K12 Aktualisieren');
  await fall('ÄK-U08', 'Chrome: Datei wird ersetzt, neue Version läuft, Entwurf bleibt', '9.9.9|Aktualisiert|Update-Entwurf|kein Hinweis', async () => {
    const p = await oeffne(ctx, { version: '9.9.9', app: alsVersion('9.9.9') }, 'gleich', basis({ title: 'Update-Entwurf' }));
    await p.click('#knopf-update'); await p.click('#update-weiter');
    await p.waitForFunction(() => window.__SMU_VERSION === '9.9.9', null, { timeout: 15000 }); await warte(300);
    const r = [await p.evaluate(() => window.__SMU_VERSION), /Aktualisiert/.test(await p.locator('#meldung').textContent()) ? 'Aktualisiert' : 'kein Toast',
      await p.inputValue('#titel').catch(() => '?'), await banner(p)].join('|');
    const inhalt = fs.readFileSync(p.datei, 'utf8').includes('window.__SMU_VERSION="9.9.9"');
    await p.close(); return inhalt ? r : 'Datei nicht ersetzt';
  });
  await fall('ÄK-U09', 'Chrome: andere Datei gewählt, kein Neustart, Hinweis', 'gespeichert|' + VERSION, async () => {
    const p = await oeffne(ctx, { version: '9.9.9', app: alsVersion('9.9.9') }, 'anders');
    await p.click('#knopf-update'); await p.click('#update-weiter'); await p.waitForSelector('#dialog', { timeout: 15000 });
    const r = (/gespeichert/.test(await p.locator('#dialog h2').textContent()) ? 'gespeichert' : 'anders') + '|' + await p.evaluate(() => window.__SMU_VERSION);
    await p.close(); return r;
  });
  await fall('ÄK-U10', 'Unvollständige Datei vom Server wird nicht geschrieben', '0|' + VERSION, async () => {
    const p = await oeffne(ctx, { version: '9.9.9', app: alsVersion('9.9.9').slice(0, 100000) }, 'gleich');
    await p.click('#knopf-update'); await p.click('#update-weiter'); await warte(1500);
    const r = p.geschrieben + '|' + await p.evaluate(() => window.__SMU_VERSION); await p.close(); return r;
  });
  await fall('ÄK-U11', 'Falsche Version in der Datei wird nicht geschrieben', '0', async () => {
    const p = await oeffne(ctx, { version: '9.9.9', app: alsVersion('9.9.8') }, 'gleich');
    await p.click('#knopf-update'); await p.click('#update-weiter'); await warte(1500);
    const r = String(p.geschrieben); await p.close(); return r;
  });
  await fall('ÄK-U12', 'Ohne Speichern-Dialog (Firefox): Download in den Download-Ordner', 'Smue-Programm.html|9.9.9', async () => {
    const p = await oeffne(ctx, { version: '9.9.9', app: alsVersion('9.9.9') }, 'keiner');
    const dl = p.waitForEvent('download', { timeout: 15000 }); await p.click('#knopf-update'); const d = await dl;
    const f = path.join(TMP, 'dl-' + Math.random().toString(36).slice(2) + '.html'); await d.saveAs(f);
    const v = /window\.__SMU_VERSION="([\d.]+)"/.exec(fs.readFileSync(f, 'utf8'))[1]; await p.close();
    return d.suggestedFilename() + '|' + v;
  });
  await ctx.close();
};
