(function () {
  'use strict';
  var C = window.SMU;
  var STORE = 'smue-master-entwurf';
  var TYPES = {
    text: 'Kurzantwort', number: 'Zahl', single: 'Eine richtige Antwort',
    multi: 'Mehrere richtige Antworten', tf: 'Richtig oder falsch', cloze: 'Lückentext', table: 'Tabelle ausfüllen', python: 'Python (Code oder Unit-Test)', megacard: 'MegaCard (C mit Simulator)'
  };
  var seq = Date.now() % 100000;
  function uid() { return 'q' + (++seq).toString(36); }
  function pin() { return String(1000 + Math.floor(Math.random() * 9000)); }

  /* Vorlagen für die zwei Arten von Python-Aufgaben */
  var PY_STANDARD = {
    test: function () { return { art: 'test', dateien: '# === datei: rechner.py ===\ndef summe(zahlen):\n    return sum(zahlen[1:])\n', start: 'import unittest\n\nfrom rechner import summe\n\n\nclass TestSumme(unittest.TestCase):\n    def test_fehler_reproduzieren(self):\n        pass\n\n\nif __name__ == "__main__":\n    unittest.main()\n', fix: '# === datei: rechner.py ===\ndef summe(zahlen):\n    return sum(zahlen)\n', mutanten: [], anteil: 2, muster: '' }; },
    code: function () {
      return { art: 'code', datei: 'loesung.py', dateien: '', start: 'def ist_schaltjahr(jahr):\n    # Dein Code\n    pass\n',
        tests: 'import unittest\n\nfrom loesung import ist_schaltjahr\n\n\nclass TestSchaltjahr(unittest.TestCase):\n    def test_durch_vier(self):\n        self.assertTrue(ist_schaltjahr(2024))\n\n    def test_normales_jahr(self):\n        self.assertFalse(ist_schaltjahr(2023))\n\n    def test_jahrhundert(self):\n        self.assertFalse(ist_schaltjahr(1900))\n\n    def test_vierhundert(self):\n        self.assertTrue(ist_schaltjahr(2000))\n',
        testsZeigen: false, muster: 'def ist_schaltjahr(jahr):\n    return jahr % 4 == 0 and (jahr % 100 != 0 or jahr % 400 == 0)\n' };
    }
  };
  /* Vorlage einer MegaCard-Aufgabe: ein Rahmen, gefüllt und mit LED L0, solange S0 gedrückt ist */
  var MC_START = '#include <avr/io.h>\n#include <util/delay.h>\n#include "megalib/display/display_draw.h"\n\nint main(void)\n{\n\tDDRA &= ~0x0F;   // Taster S0 bis S3 als Eingang\n\tPORTA |= 0x0F;   // mit Pull-up\n\tDDRC = 0xFF;     // LEDs als Ausgang\n\tdisplay_draw_init(128, 64, 0, 0);\n\n\twhile (1)\n\t{\n\t\tdisplay_clear_rect(0, 0, 128, 64, true);\n\t\t// Dein Code\n\n\t\tdisplay_draw_show();\n\t\t_delay_ms(20);\n\t}\n}\n';
  function mcStandard() {
    return { start: MC_START, dateien: '', ablauf: '0.5 prüfen Nicht gedrückt\n1 S0 drücken\n1.5 prüfen S0 gedrückt\n2 S0 loslassen\n2.5 prüfen Wieder losgelassen\n',
      muster: MC_START.replace('\t\t// Dein Code\n', '\t\tif (!(PINA & (1 << 0)))\n\t\t{\n\t\t\tdisplay_draw_rect(44, 22, 40, 20, true);\n\t\t\tPORTC = 0x01;\n\t\t}\n\t\telse\n\t\t{\n\t\t\tdisplay_draw_rect(44, 22, 40, 20, false);\n\t\t\tPORTC = 0x00;\n\t\t}\n'),
      soll: [], sollFuer: '', leds: true, zeigen: true, punkteZeigen: true, vervoll: true };
  }
  function newQuestion(type) {
    var q = { id: uid(), type: type, prompt: '', points: type === 'multi' || type === 'cloze' ? 2 : 1 };
    if (type !== 'cloze') q.md = true; /* neue Fragen: Text mit Markdown */
    if (type === 'text') { q.accepted = []; q.distractors = []; q.caseSensitive = false; q.typo = false; }
    if (type === 'number') { q.value = ''; q.tol = ''; q.unit = ''; }
    if (type === 'single' || type === 'multi') q.options = [{ text: '', correct: false }, { text: '', correct: false }, { text: '', correct: false }];
    if (type === 'tf') q.answer = true;
    if (type === 'python') { q.points = 4; q.py = PY_STANDARD.code(); }
    if (type === 'megacard') { q.points = 4; q.mc = mcStandard(); }
    if (type === 'cloze') { q.caseSensitive = false; q.typo = false; }
    if (type === 'table') { q.points = 2; q.caseSensitive = false; q.typo = false; var t = truthTable(2); q.table = t.table; q.choices = t.choices; }
    return q;
  }
  /* Wahrheitstabelle für n Variablen: Eingänge vorgegeben, Ergebnis-Spalte füllen Schüler aus */
  var VARS = ['A', 'B', 'C', 'D'];
  function truthTable(n) {
    var rows = [];
    for (var i = 0; i < Math.pow(2, n); i++) {
      var row = [];
      for (var v = 0; v < n; v++) row.push({ t: String((i >> (n - 1 - v)) & 1) });
      row.push({ t: '', fill: true });
      rows.push(row);
    }
    return { table: { head: VARS.slice(0, n).concat(['Ergebnis']), rows: rows }, choices: '0, 1' };
  }
  var MAX_COLS = 8, MAX_ROWS = 32;
  function resizeTable(q, cols, rows) {
    var t = q.table;
    cols = Math.max(1, Math.min(MAX_COLS, cols | 0)); rows = Math.max(1, Math.min(MAX_ROWS, rows | 0));
    while (t.head.length < cols) t.head.push('');
    t.head.length = cols;
    while (t.rows.length < rows) t.rows.push([]);
    t.rows.length = rows;
    t.rows.forEach(function (r) { while (r.length < cols) r.push({ t: '' }); r.length = cols; });
  }

  function emptyDraft() {
    return { sample: false, title: '', subject: '', cls: '', teacher: '', minutes: 20, startCode: '', pin: pin(),
      shuffleQ: false, shuffleO: true, showSolutions: true, logBlur: true, fullscreen: true, lock: true, pruefAn: false, pruefArt: 'gesamt', pruefZahl: 2, reveal: false, selfRestart: false, single: false, skipZahl: 2, scoreOnly: false, browserCheck: true, zwischen: true, lehrercode: false, pdfMode: 'voll',
      grading: { on: false, thresholds: [88, 75, 63, 50] }, questions: [] };
  }
  function sampleDraft() {
    var d = emptyDraft();
    d.sample = true; d.title = 'Beispiel: Österreich-Kunde'; d.subject = 'Geografie'; d.cls = '2B'; d.teacher = ''; d.minutes = 15;
    d.questions = [
      { id: uid(), type: 'text', prompt: 'Wie heißt die Landeshauptstadt von Tirol?', points: 1, accepted: ['Innsbruck'], caseSensitive: false, typo: true },
      { id: uid(), type: 'number', prompt: 'Aus wie vielen Bundesländern besteht Österreich?', points: 1, value: '9', tol: '', unit: '' },
      { id: uid(), type: 'single', prompt: 'Welcher Fluss fließt durch Wien?', points: 1, options: [{ text: 'Donau', correct: true }, { text: 'Inn', correct: false }, { text: 'Mur', correct: false }, { text: 'Salzach', correct: false }] },
      { id: uid(), type: 'multi', prompt: 'Welche dieser Staaten grenzen an Österreich?', points: 3, options: [{ text: 'Deutschland', correct: true }, { text: 'Italien', correct: true }, { text: 'Slowenien', correct: true }, { text: 'Frankreich', correct: false }, { text: 'Polen', correct: false }] },
      { id: uid(), type: 'tf', prompt: 'Der Großglockner ist der höchste Berg Österreichs.', points: 1, answer: true },
      { id: uid(), type: 'cloze', prompt: 'Die Landeshauptstadt der Steiermark heißt {Graz}, die Landeshauptstadt von Kärnten heißt {Klagenfurt|~Linz|~Eisenstadt}.', points: 2, caseSensitive: false, typo: true }
    ];
    return d;
  }

  /* Prüft einen Entwurf vollständig, bevor er übernommen wird. Liefert den bereinigten Entwurf oder null. */
  function strings(a) { return Array.isArray(a) && a.every(function (x) { return typeof x === 'string'; }); }
  function usable(q) {
    if (!q || typeof q !== 'object' || !TYPES[q.type] || typeof q.prompt !== 'string' || typeof q.points !== 'number') return false;
    if (typeof q.id !== 'string' || !q.id) return false;
    if (q.image !== undefined && !(q.image && /^data:image\/jpeg;base64,/.test(q.image.data) && q.image.w > 0 && q.image.h > 0)) return false;
    if (q.type === 'text') return strings(q.accepted) && (q.distractors === undefined || strings(q.distractors));
    if (q.type === 'number') return typeof q.value === 'string';
    if (q.type === 'single' || q.type === 'multi') return Array.isArray(q.options) && q.options.every(function (o) { return o && typeof o.text === 'string'; });
    if (q.type === 'tf') return typeof q.answer === 'boolean';
    if (q.type === 'python') {
      var y = q.py;
      if (y && y.anhang !== undefined && !(Array.isArray(y.anhang) && y.anhang.every(function (a) { return a && typeof a.name === 'string' && typeof a.b64 === 'string'; }))) return false;
      if (y && y.art === 'code') return ['dateien', 'start', 'tests', 'muster', 'datei'].every(function (k) { return typeof y[k] === 'string'; });
      return !!y && ['dateien', 'start', 'fix', 'muster'].every(function (k) { return typeof y[k] === 'string'; }) && Array.isArray(y.mutanten) &&
        y.mutanten.every(function (m) { return m && typeof m.name === 'string' && typeof m.dateien === 'string'; }) && (y.anteil === undefined || typeof y.anteil === 'number');
    }
    if (q.type === 'megacard') {
      var c = q.mc;
      return !!c && ['start', 'dateien', 'muster', 'ablauf'].every(function (k) { return typeof c[k] === 'string'; }) && Array.isArray(c.soll) &&
        c.soll.every(function (s) { return s && typeof s.name === 'string' && typeof s.bild === 'string' && typeof s.zeit === 'number' && typeof s.portc === 'number'; });
    }
    if (q.type === 'table') {
      var t = q.table;
      return !!t && strings(t.head) && t.head.length >= 1 && t.head.length <= MAX_COLS && Array.isArray(t.rows) && t.rows.length >= 1 && t.rows.length <= MAX_ROWS &&
        t.rows.every(function (r) { return Array.isArray(r) && r.length === t.head.length && r.every(function (c) { return c && typeof c.t === 'string'; }); }) &&
        (q.choices === undefined || typeof q.choices === 'string');
    }
    return true;
  }
  function cleanDraft(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.questions) || !raw.questions.every(usable)) return null;
    var d = emptyDraft();
    Object.keys(d).forEach(function (k) {
      if (k === 'questions' || k === 'grading' || raw[k] === undefined || raw[k] === null) return;
      d[k] = typeof d[k] === 'string' ? String(raw[k]) : typeof d[k] === 'number' ? (Number(raw[k]) || 0) : !!raw[k];
    });
    if (['voll', 'punkte', 'ohne', 'quittung'].indexOf(d.pdfMode) < 0) d.pdfMode = 'voll';
    d.questions = raw.questions;
    var g = raw.grading;
    if (g && Array.isArray(g.thresholds) && g.thresholds.length === 4) d.grading = { on: !!g.on, thresholds: g.thresholds.map(Number) };
    return d;
  }

  var D = null, problems = {};
  try { D = cleanDraft(JSON.parse(localStorage.getItem(STORE))); } catch (e) { D = null; }
  if (!D) D = sampleDraft();

  /* Unterlagen (PDFs für Schüler): zu groß für localStorage, daher in IndexedDB; im Entwurf als "docs" */
  var DOCS = [];
  function docsDb(mode, fn) {
    return new Promise(function (ok, no) {
      if (!window.indexedDB) { no(new Error('idb')); return; }
      var r = indexedDB.open('smue-unterlagen', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('h'); };
      r.onerror = function () { no(r.error); };
      r.onsuccess = function () {
        var tx = r.result.transaction('h', mode), q = fn(tx.objectStore('h'));
        tx.oncomplete = function () { ok(q && q.result); r.result.close(); };
        tx.onerror = function () { no(tx.error); };
      };
    });
  }
  /* Unterlage: PDF (data = Base64, beginnt mit JVBER) oder eine HTML-Seite (art 'html', data = Base64 des Texts),
     etwa die megalib-Doku als eine Datei. HTML läuft bei Schülern in einem abgeschotteten Rahmen. */
  function cleanDocs(a) {
    return Array.isArray(a) ? a.filter(function (d) { return d && typeof d.name === 'string' && typeof d.data === 'string' && (d.art === 'html' ? /^[A-Za-z0-9+/=]+$/.test(d.data) : /^JVBER/.test(d.data)); })
      .map(function (d) { var c = { name: d.name.slice(0, 60), data: d.data }; if (d.art === 'html') c.art = 'html'; return c; }) : [];
  }
  function saveDocs() { docsDb('readwrite', function (s) { s.put(DOCS, 'docs'); }).catch(function () { /* nur im Speicher */ }); }
  function docBytes(d) { return Math.floor(d.data.length * 3 / 4); }
  function mb(n) { return n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : C.fmt(Math.round(n / 104857.6) / 10) + ' MB'; }

  var storeFull = false;
  function persist() {
    try { localStorage.setItem(STORE, JSON.stringify(D)); storeFull = false; } catch (e) {
      if (!storeFull) toast('Der Browser-Speicher ist voll. Sichere den Test mit „Entwurf speichern“.');
      storeFull = true;
    }
    summary();
  }

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'class') el.className = attrs[k];
      else if (k === 'text') el.textContent = attrs[k];
      else if (k === 'value') el.value = attrs[k];
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] === true) el.setAttribute(k, '');
      else if (attrs[k] !== false && attrs[k] != null) el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c != null) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  var toastT = 0;
  function toast(t) {
    var el = document.getElementById('meldung');
    el.textContent = t; el.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(function () { el.hidden = true; }, 3500);
  }

  function field(id, label, control, hint) {
    return h('div', { class: 'feld' }, [h('label', { for: id, text: label }), control, hint ? h('span', { class: 'hinweis', text: hint }) : null]);
  }
  function bindText(id, obj, key, attrs) {
    var a = { type: 'text', id: id, value: obj[key] == null ? '' : obj[key], oninput: function (e) { obj[key] = e.target.value; persist(); } };
    Object.keys(attrs || {}).forEach(function (k) { a[k] = attrs[k]; });
    return h('input', a);
  }
  function bindCheck(id, obj, key, label, after) {
    return h('label', { class: 'haken' }, [
      h('input', { type: 'checkbox', id: id, checked: !!obj[key], onchange: function (e) { obj[key] = e.target.checked; persist(); if (after) after(); } }),
      h('span', { text: label })]);
  }

  /* ---------- Einstellungen ---------- */
  function renderSettings() {
    var box = document.getElementById('einstellungen');
    box.textContent = '';
    var g = D.grading;
    var keyRow = !g.on ? null : h('div', { class: 'schluessel' }, ['Note 1 ab', 'Note 2 ab', 'Note 3 ab', 'Note 4 ab'].map(function (t, i) {
      return h('div', { class: 'feld' }, [h('label', { for: 'grenze-' + i, text: t }), h('input', { type: 'number', id: 'grenze-' + i, min: 0, max: 100, value: g.thresholds[i], 'aria-label': t + ' Prozent', oninput: function (e) { g.thresholds[i] = Number(e.target.value); persist(); } })]);
    }));
    box.append(
      h('section', { class: 'blatt tafel' }, [h('h2', { text: 'Test' }),
        field('titel', 'Titel', bindText('titel', D, 'title', { placeholder: 'z. B. Bruchrechnen', maxlength: 120 })),
        h('div', { class: 'paar' }, [
          field('fach', 'Fach', bindText('fach', D, 'subject')),
          field('klasse', 'Klasse', bindText('klasse', D, 'cls'))]),
        field('lehrkraft', 'Lehrkraft', bindText('lehrkraft', D, 'teacher')),
        field('minuten', 'Zeit in Minuten', h('input', { type: 'number', id: 'minuten', min: 1, max: 600, value: D.minutes, oninput: function (e) { D.minutes = Number(e.target.value); persist(); } }))]),
      h('section', { class: 'blatt tafel' }, [h('h2', { text: 'Ablauf' }),
        bindCheck('misch-fragen', D, 'shuffleQ', 'Fragen mischen'),
        bindCheck('einzeln', D, 'single', 'Eine Frage pro Seite, kein Zurück', renderSettings),
        D.single ? field('ueberspringen', 'Wie oft Fragen überspringen (ans Ende stellen)', h('input', { type: 'number', id: 'ueberspringen', min: 0, max: 99, step: 1, value: D.skipZahl, oninput: function (e) { D.skipZahl = Number(e.target.value); persist(); } })) : null,
        bindCheck('misch-optionen', D, 'shuffleO', 'Antwortmöglichkeiten mischen'),
        bindCheck('loesungen', D, 'showSolutions', 'Richtige Lösungen nach der Abgabe zeigen'),
        bindCheck('nurpunkte', D, 'scoreOnly', 'Nach der Abgabe nur die Punkte zeigen'),
        h('div', { class: 'feld' }, [h('span', { class: 'etikett', id: 'pdf-stufe-t', text: 'PDF für Schüler' }),
          h('div', { class: 'schalter', role: 'radiogroup', 'aria-labelledby': 'pdf-stufe-t', id: 'pdf-stufe' }, [
            ['voll', 'Vollständig: Antworten mit ✓/✗ und Punkten je Frage', 'pdf-voll'],
            ['punkte', 'Nur Punkte: Punkte je Frage und Note, ohne Angabe, Antworten und Lösungen', 'pdf-punkte'],
            ['ohne', 'Ohne Bewertung: nur die eigenen Antworten', 'pdf-ohne'],
            ['quittung', 'Nur Abgabebestätigung: Gesamtpunkte, keine Antworten', 'pdf-quittung']].map(function (o) {
            return h('label', { class: 'haken' }, [h('input', { type: 'radio', name: 'pdf-stufe', id: o[2], checked: D.pdfMode === o[0], onchange: function () { D.pdfMode = o[0]; persist(); } }), h('span', { text: o[1] })]);
          }))]),
        bindCheck('pruef-an', D, 'pruefAn', 'Prüfknopf bei jeder Frage anbieten', renderSettings),
        D.pruefAn ? h('div', { class: 'schalter', role: 'radiogroup', 'aria-label': 'Wie oft geprüft werden darf' }, [['gesamt', 'Anzahl gilt für alle Fragen zusammen', 'pruef-art-gesamt'], ['frage', 'Anzahl gilt für jede Frage', 'pruef-art-frage']].map(function (o) {
          return h('label', { class: 'haken' }, [h('input', { type: 'radio', name: 'pruef-art', id: o[2], checked: D.pruefArt === o[0], onchange: function () { D.pruefArt = o[0]; persist(); } }), h('span', { text: o[1] })]);
        })) : null,
        D.pruefAn ? field('pruef-anzahl', 'Anzahl der Prüfungen', h('input', { type: 'number', id: 'pruef-anzahl', min: 1, max: 99, step: 1, value: D.pruefZahl, oninput: function (e) { D.pruefZahl = Number(e.target.value); persist(); } })) : null,
        bindCheck('aufloesen', D, 'reveal', 'Auflösen-Knopf bei jeder Frage anbieten'),
        bindCheck('neustart', D, 'selfRestart', 'Neustart ohne Lehrer-PIN erlauben'),
        bindCheck('fenster', D, 'logBlur', 'Auffälliges Verhalten mit Uhrzeit protokollieren'),
        bindCheck('vollbild', D, 'fullscreen', 'Test im Vollbild erzwingen'),
        bindCheck('nur-chrome', D, 'browserCheck', 'Nur in Chrome oder Edge starten'),
        bindCheck('sicherung', D, 'zwischen', 'Sicherungsdatei verlangen: Antworten laufend auf der Festplatte speichern (übersteht Absturz und Inkognito-Modus)'),
        bindCheck('lehrercode', D, 'lehrercode', 'Abgabe mit Lehrer-Code bestätigen: Nach dem Abgeben tippst du am Schüler-Gerät einen Code ein, erst dann gibt es Ergebnis und PDF'),
        bindCheck('sperre', D, 'lock', 'Kopieren, Einfügen und Rechtsklick sperren'),
        h('p', { class: 'hinweis', text: 'Protokolliert wird, was im Testfenster passiert. Welche Seiten oder Programme außerhalb offen sind, kann ein Browser nicht sehen.' }),
        field('startcode', 'Startcode (optional)', bindText('startcode', D, 'startCode', { autocomplete: 'off' }), 'Ohne diesen Code sehen Schüler die Fragen nicht. Du sagst ihn zu Beginn an.'),
        field('pin', 'Lehrer-PIN', bindText('pin', D, 'pin', { autocomplete: 'off' }), 'Gibt einen Computer für die nächste Person frei.')]),
      h('section', { class: 'blatt tafel', id: 'unterlagen' }, [h('h2', { text: 'Unterlagen (PDF oder HTML)' }),
        h('p', { class: 'hinweis', text: 'Schüler können diese Unterlagen während des Tests neben den Fragen öffnen: PDFs mit Suche und Inhaltsverzeichnis, HTML-Seiten (z. B. die megalib-Doku als eine Datei) zum Herumklicken. Aus HTML-Seiten dürfen Schüler Text kopieren und in ihren Code einfügen.' }),
        DOCS.length ? h('ul', { class: 'unterlagen-liste' }, DOCS.map(function (d, i) {
          return h('li', { class: 'zeile' }, [
            h('input', { type: 'text', value: d.name, 'aria-label': 'Name der Unterlage', maxlength: 60, oninput: function (e) { d.name = e.target.value; saveDocs(); } }),
            h('span', { class: 'hinweis', text: (d.art === 'html' ? 'HTML · ' : '') + mb(docBytes(d)) }),
            h('button', { class: 'btn klein still', type: 'button', text: 'Entfernen', onclick: function () { DOCS.splice(i, 1); saveDocs(); renderSettings(); } })]);
        })) : null,
        h('button', { class: 'btn klein', type: 'button', id: 'knopf-pdf-dazu', text: 'Unterlage hinzufügen', onclick: function () { pdfInput.click(); } }),
        DOCS.length ? h('p', { class: 'hinweis', text: 'Die Schüler-Datei wird dadurch etwa ' + mb(DOCS.reduce(function (s, d) { return s + d.data.length; }, 0) + (DOCS.some(function (d) { return d.art !== 'html'; }) ? 1450000 : 0)) + ' größer.' }) : null]),
      h('section', { class: 'blatt tafel' }, [h('h2', { text: 'Bewertung' }),
        bindCheck('noten', g, 'on', 'Note nach Notenschlüssel anzeigen', renderSettings),
        g.on ? h('p', { class: 'hinweis', text: 'Grenzen in Prozent der Gesamtpunkte, darunter Note 5.' }) : null,
        keyRow]));
  }

  /* ---------- Fragen ---------- */
  function move(i, d) {
    var j = i + d;
    if (j < 0 || j >= D.questions.length) return;
    var t = D.questions[i]; D.questions[i] = D.questions[j]; D.questions[j] = t;
    persist(); renderQuestions();
  }
  function changeType(q, type) {
    var next = newQuestion(type);
    next.id = q.id; next.prompt = q.prompt; next.points = q.points;
    if (type !== 'cloze' && q.md !== undefined) next.md = q.md;
    if (q.options && next.options) next.options = q.options.map(function (o) { return { text: o.text, correct: o.correct }; });
    if (type === 'single' && next.options) {
      var seen = false;
      next.options.forEach(function (o) { if (o.correct && seen) o.correct = false; if (o.correct) seen = true; });
    }
    D.questions[D.questions.indexOf(q)] = next;
    persist(); renderQuestions();
  }

  function optionsEditor(q) {
    var radio = q.type === 'single';
    var rows = q.options.map(function (o, i) {
      var id = 'o-' + q.id + '-' + i;
      return h('div', { class: 'optionszeile' }, [
        h('input', { type: radio ? 'radio' : 'checkbox', name: 'korrekt-' + q.id, id: id + '-k', checked: !!o.correct, 'aria-label': 'Antwort ' + (i + 1) + ' ist richtig', title: 'Richtige Antwort markieren', onchange: function (e) {
          if (radio) q.options.forEach(function (x) { x.correct = false; });
          o.correct = e.target.checked; persist();
        } }),
        h('input', { type: 'text', id: id, value: o.text, 'aria-label': 'Antwort ' + (i + 1), placeholder: 'Antwort ' + (i + 1), oninput: function (e) { o.text = e.target.value; persist(); } }),
        h('button', { class: 'btn still icon rot', type: 'button', title: 'Antwort entfernen', 'aria-label': 'Antwort ' + (i + 1) + ' entfernen', text: '×', onclick: function () {
          q.options.splice(i, 1); persist(); renderQuestions();
        } })]);
    });
    return h('div', { class: 'optionen' }, [
      h('span', { class: 'hinweis', text: radio ? 'Markiere die richtige Antwort.' : 'Markiere alle richtigen Antworten. Falsch angekreuzte ziehen anteilig Punkte ab, mindestens bleiben 0 Punkte.' })
    ].concat(rows, [h('div', {}, [h('button', { class: 'btn klein', type: 'button', text: '+ Antwort', onclick: function () {
      q.options.push({ text: '', correct: false }); persist(); renderQuestions();
      var el = document.getElementById('o-' + q.id + '-' + (q.options.length - 1)); if (el) el.focus();
    } })])]));
  }

  /* ---------- Bilder: werden verkleinert und direkt in Entwurf und Schüler-Datei gespeichert ---------- */
  var imageFor = null;
  function fit(img, edge, quality) {
    var sw = img.naturalWidth, sh = img.naturalHeight, f = Math.min(1, edge / Math.max(sw, sh));
    var c = h('canvas', { width: Math.max(1, Math.round(sw * f)), height: Math.max(1, Math.round(sh * f)) }), x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, 0, 0, c.width, c.height);
    return { data: c.toDataURL('image/jpeg', quality), w: c.width, h: c.height };
  }
  function addImage(q, file) {
    if (!file || !/^image\//.test(file.type)) { toast('Das ist keine Bilddatei. Verwende JPG, PNG, GIF oder WebP.'); return; }
    if (file.size > 25 * 1024 * 1024) { toast('Das Bild ist größer als 25 MB. Verkleinere es zuerst.'); return; }
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      URL.revokeObjectURL(url);
      var r = fit(img, 1200, 0.8);
      if (r.data.length > 700000) r = fit(img, 900, 0.7);
      r.alt = q.image ? q.image.alt : '';
      q.image = r; persist(); renderQuestions();
    };
    img.onerror = function () { URL.revokeObjectURL(url); toast('Dieses Bild kann nicht gelesen werden. Verwende JPG, PNG, GIF oder WebP.'); };
    img.src = url;
  }
  function imageEditor(q) {
    var p = 'q-' + q.id, pickFile = function () { imageFor = q; document.getElementById('datei-bild').click(); };
    if (!q.image) return h('div', { class: 'bildzeile' }, [
      h('button', { class: 'btn klein', type: 'button', id: p + '-bild', text: 'Bild hinzufügen', onclick: pickFile }),
      h('span', { class: 'hinweis', text: 'oder hineinziehen oder mit Strg+V einfügen' })]);
    return h('div', { class: 'bildkarte' }, [
      h('img', { src: q.image.data, alt: q.image.alt || 'Bild zur Frage' }),
      h('div', { class: 'bildangaben' }, [
        field(p + '-alt', 'Bildbeschreibung (optional)', bindText(p + '-alt', q.image, 'alt')),
        h('div', { class: 'zeile' }, [
          h('button', { class: 'btn klein', type: 'button', id: p + '-bild', text: 'Bild ersetzen', onclick: pickFile }),
          h('button', { class: 'btn klein rot', type: 'button', id: p + '-bildweg', text: 'Bild entfernen', onclick: function () { delete q.image; persist(); renderQuestions(); } })])])]);
  }

  /* Lösung mit Typ: Auswahlfeld und Hinweis, was als richtig zählt */
  var TYPEN = [['', 'Text'], ['bin', 'bin'], ['hex', 'hex'], ['dez', 'dez'], ['bytes', 'bytes']];
  function teile(s) { return String(s || '').split('|').map(function (x) { return x.trim(); }).filter(Boolean); }
  function artVon(alts) {
    var a = alts.map(function (x) { var t = C.typed(x); return t ? t.art + ':' + t.breite : ':0'; });
    if (a.some(function (x) { return x !== a[0]; })) return null;
    var k = (a[0] || ':0').split(':');
    return { art: k[0], breite: Number(k[1]) || 0 };
  }
  function mitArt(alts, art, breite) {
    return alts.map(function (x) { var w = C.showSolution(x); return art ? art + (art === 'bin' && breite ? breite : '') + ':' + w : w; });
  }
  function typHinweis(alts) {
    var infos = alts.map(function (x) { return { x: x, i: C.loesungInfo(x) }; }).filter(function (o) { return o.i; });
    if (!infos.length) return null;
    var mehr = alts.length > 1, f = infos.filter(function (o) { return o.i.fehler; })[0];
    if (f) return { klasse: 'fehler', text: (mehr ? '„' + f.x + '“: ' : '') + f.i.fehler };
    var w = infos.filter(function (o) { return o.i.warnung; })[0];
    if (w) return { klasse: 'warnung', text: (mehr ? '„' + w.x + '“: ' : '') + w.i.warnung };
    var g = [];
    alts.forEach(function (x) { var i = C.loesungInfo(x); (i ? i.gilt : [x]).forEach(function (y) { if (g.indexOf(y) < 0) g.push(y); }); });
    return { klasse: 'gilt', text: 'Richtig z. B.: ' + g.join(' · ') };
  }
  function zeigeHinweis(el, alts) {
    var r = typHinweis(alts);
    el.hidden = !r; el.className = 'typ-hinweis' + (r ? ' ' + r.klasse : ''); el.textContent = r ? r.text : '';
  }
  /* Auswahlfeld Text/bin/hex/dez/bytes für eine Zelle; lesen() und schreiben() greifen auf den Lösungstext zu */
  function typWahl(id, lesen, schreiben) {
    var sel = h('select', { id: id + '-typ', class: 'zelle-typ', 'aria-label': 'Art der Lösung', title: 'Text vergleicht die Schreibweise. bin, hex, dez und bytes vergleichen den Wert.' }),
      stellen = h('input', { type: 'number', id: id + '-stellen', class: 'zelle-stellen', min: 0, max: 64, step: 1, 'aria-label': 'Mindestens so viele Stellen', title: 'Mindestens so viele Stellen, z. B. 7 für 7 Datenbits. Leer: beliebig.', placeholder: 'min.' }),
      hinweis = h('div', { id: id + '-hinweis', class: 'typ-hinweis', 'aria-live': 'polite', hidden: true });
    function sync() {
      var alts = teile(lesen()), a = artVon(alts);
      sel.textContent = '';
      if (!a) sel.append(h('option', { value: '*', text: 'gemischt', selected: true, disabled: true }));
      TYPEN.forEach(function (t) { sel.append(h('option', { value: t[0], text: t[1], selected: !!a && a.art === t[0] })); });
      stellen.hidden = !a || a.art !== 'bin';
      if (document.activeElement !== stellen) stellen.value = a && a.breite ? a.breite : '';
      zeigeHinweis(hinweis, alts);
    }
    function neu() {
      var alts = teile(lesen()), art = sel.value === '*' ? '' : sel.value, b = Math.max(0, Math.min(64, parseInt(stellen.value, 10) || 0));
      schreiben(mitArt(alts, art, b).join('|')); sync();
    }
    sel.addEventListener('change', neu); stellen.addEventListener('input', neu);
    sync();
    return { sync: sync, teile: [h('div', { class: 'zelle-typwahl' }, [sel, stellen]), hinweis] };
  }

  function tableEditor(q) {
    var p = 'q-' + q.id, t = q.table, cols = t.head.length;
    var num = function (id, label, val, max, on) {
      return field(id, label, h('input', { type: 'number', id: id, min: 1, max: max, step: 1, value: val, onchange: function (e) { on(Number(e.target.value)); persist(); renderQuestions(); } }));
    };
    var vars = h('select', { id: p + '-wt-n', 'aria-label': 'Anzahl der Variablen' }, [1, 2, 3, 4].map(function (n) { return h('option', { value: n, selected: n === 2, text: n + (n === 1 ? ' Variable' : ' Variablen') }); }));
    var grid = h('table', { class: 'editor-tabelle' }, [
      h('thead', {}, [h('tr', {}, t.head.map(function (x, c) {
        return h('th', {}, [h('input', { type: 'text', id: p + '-k' + c, value: x, 'aria-label': 'Überschrift Spalte ' + (c + 1), placeholder: 'Spalte ' + (c + 1), oninput: function (e) { t.head[c] = e.target.value; persist(); } })]);
      }))]),
      h('tbody', {}, t.rows.map(function (row, r) {
        return h('tr', {}, row.map(function (cell, c) {
          var id = p + '-z' + r + '-s' + c, wahl = null;
          var feld = h('input', { type: 'text', id: id, value: cell.t, 'aria-label': (cell.fill ? 'Lösung' : 'Vorgabe') + ' Zeile ' + (r + 1) + ', Spalte ' + (c + 1), placeholder: cell.fill ? 'Lösung' : '', oninput: function (e) { cell.t = e.target.value; persist(); if (wahl) wahl.sync(); } });
          if (cell.fill) wahl = typWahl(id, function () { return cell.t; }, function (v) { cell.t = v; feld.value = v; persist(); });
          return h('td', { class: cell.fill ? 'leer' : '' }, [feld].concat(wahl ? wahl.teile : []).concat([
            h('button', { class: 'zelle-art', type: 'button', id: id + '-art', 'aria-pressed': cell.fill ? 'true' : 'false', title: cell.fill ? 'Schüler füllen diese Zelle aus. Klicken macht sie zur Vorgabe.' : 'Vorgegebene Zelle. Klicken lässt sie von Schülern ausfüllen.', text: cell.fill ? 'ausfüllen' : 'vorgegeben', onclick: function () {
              if (cell.fill) delete cell.fill; else cell.fill = true;
              persist(); renderQuestions(); var b = document.getElementById(id + '-art'); if (b) b.focus();
            } })]));
        }));
      }))]);
    return [
      h('div', { class: 'tabellen-werkzeug' }, [
        num(p + '-spalten', 'Spalten', cols, MAX_COLS, function (v) { resizeTable(q, v, t.rows.length); }),
        num(p + '-zeilen', 'Zeilen', t.rows.length, MAX_ROWS, function (v) { resizeTable(q, cols, v); }),
        h('div', { class: 'feld' }, [h('span', { class: 'etikett', text: 'Wahrheitstabelle' }), h('div', { class: 'zeile' }, [vars,
          h('button', { class: 'btn klein', type: 'button', id: p + '-wt', text: 'Erzeugen', onclick: function () {
            var w = truthTable(Number(vars.value)); q.table = w.table; q.choices = w.choices; persist(); renderQuestions();
          } })])])]),
      h('p', { class: 'hinweis', text: 'Gelbe Zellen füllen Schüler aus. Trag dort die Lösung ein, weitere richtige Lösungen trennst du mit |. Darunter wählst du die Art: Text vergleicht die Schreibweise, bin, hex, dez und bytes vergleichen den Wert. Mit dem Knopf unter jeder Zelle wechselst du zwischen vorgegeben und ausfüllen.' }),
      h('div', { class: 'tabelle' }, [grid]),
      field(p + '-auswahl', 'Auswahl für Schüler (optional)', bindText(p + '-auswahl', q, 'choices', { placeholder: 'z. B. 0, 1' }), 'Mit Komma getrennt. Dann wählen Schüler in jeder Zelle aus dieser Liste. Leer lassen für freie Eingabe.'),
      h('div', { class: 'schalter' }, [bindCheck(p + '-gk', q, 'caseSensitive', 'Groß- und Kleinschreibung beachten'), bindCheck(p + '-typo', q, 'typo', 'Einen Tippfehler dulden')])];
  }

  /* ---------- Python-Aufgabe ---------- */
  var KOPF = 'Jede Datei beginnt mit einer Zeile "# === datei: ordner/name.py ===".';
  var pyEditorLauf = null;
  function codeFeld(id, wert, zeilen, setzen) {
    var t = h('textarea', { id: id, class: 'code-feld', rows: zeilen, spellcheck: 'false', wrap: 'off', oninput: function (e) { setzen(e.target.value); persist(); } });
    t.value = wert;
    return t;
  }
  /* Beim Wechsel der Art bleibt die andere Fassung bis zum Neuladen erhalten */
  var pyAblage = {};
  function pyArtWechsel(q, art) {
    var alt = q.py;
    pyAblage[q.id + ':' + C.pyArt(q)] = alt;
    var neu = pyAblage[q.id + ':' + art] || PY_STANDARD[art]();
    ['vervoll', 'punkteZeigen'].forEach(function (k) { if (alt[k] !== undefined) neu[k] = alt[k]; });
    q.py = neu; persist(); renderQuestions();
  }
  function pyHaken(id, an, text, setzen) {
    return h('div', { class: 'schalter' }, [h('label', { class: 'haken' }, [h('input', { type: 'checkbox', id: id, checked: an, onchange: function (e) { setzen(e.target.checked); persist(); } }), h('span', { text: text })])]);
  }
  /* Bilder und Datendateien zur Aufgabe: liegen beim Ausführen neben dem Code, z. B. Image.open('frame_1.png').
     Sie werden nicht verkleinert, damit Rechenergebnisse pixelgenau stimmen. */
  var ANHANG_MAX = 8 * 1024 * 1024;
  function pyAnhangFeld(q, p) {
    var y = q.py, liste = h('ul', { class: 'py-anhang', id: p + '-py-anhang' });
    (y.anhang || []).forEach(function (a, i) {
      var kb = Math.round(a.b64.length * 3 / 4 / 1024);
      liste.append(h('li', {}, [h('code', { text: a.name }), h('span', { class: 'hinweis', text: ' ' + kb + ' KB ' }),
        h('button', { class: 'btn still icon rot', type: 'button', title: 'Datei entfernen', 'aria-label': a.name + ' entfernen', text: '×', onclick: function () { y.anhang.splice(i, 1); persist(); renderQuestions(); } })]));
    });
    var wahl = h('input', { type: 'file', id: p + '-py-anhang-wahl', multiple: true, hidden: true, onchange: function (e) {
      var dateien = Array.prototype.slice.call(e.target.files || []);
      Promise.all(dateien.map(function (f) {
        if (f.size > ANHANG_MAX) { dialog('Datei zu groß', [h('p', { text: f.name + ' ist größer als 8 MB.' })], [h('button', { class: 'btn', type: 'button', text: 'OK', onclick: closeDialog })]); return null; }
        return f.arrayBuffer().then(function (b) {
          var u = new Uint8Array(b), s = '';
          for (var i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
          return { name: C.pyAnhangName(f.name.replace(/\s+/g, '_')), b64: btoa(s) };
        });
      })).then(function (neu) {
        y.anhang = (y.anhang || []).filter(function (a) { return !neu.some(function (n) { return n && n.name === a.name; }); });
        neu.forEach(function (n) { if (n && n.name) y.anhang.push(n); });
        persist(); renderQuestions();
      });
    } });
    return field(p + '-py-anhang-wahl', 'Bilder und Datendateien (sehen die Schüler, nur lesen, optional)', h('div', {}, [liste, wahl,
      h('button', { class: 'btn klein', type: 'button', id: p + '-py-anhang-neu', text: '+ Dateien', onclick: function () { wahl.click(); } })]),
      'Liegen beim Ausführen neben dem Code, z. B. np.array(Image.open("frame_1.png")). Bilder bleiben unverändert (nicht verkleinert). Mit zeige(feld) oder display(bild) erscheint ein Bild in der Ausgabe.');
  }
  function pythonEditor(q) {
    var p = 'q-' + q.id, y = q.py, art = C.pyArt(q);
    var artWahl = h('div', { class: 'schalter', role: 'radiogroup', 'aria-label': 'Art der Python-Aufgabe' }, [
      ['code', 'Schüler schreiben Code, deine Tests prüfen ihn'], ['test', 'Schüler schreiben einen Unit-Test gegen fehlerhaften Code']].map(function (o) {
      return h('label', { class: 'haken' }, [h('input', { type: 'radio', name: p + '-py-art', id: p + '-py-art-' + o[0], checked: art === o[0], onchange: function () { pyArtWechsel(q, o[0]); } }), h('span', { text: o[1] })]);
    }));
    var aus = h('div', { id: p + '-py-ergebnis', class: 'py-pruefung', 'aria-live': 'polite' });
    var zeile = function (ok, text) { aus.append(h('div', { class: ok ? 'gut' : 'schlecht', text: (ok ? '✓ ' : '✗ ') + text })); };
    var vervoll = pyHaken(p + '-py-vervoll', y.vervoll !== false, 'Autovervollständigung für Schüler (Vorschläge beim Tippen, wie in einer IDE)', function (v) { y.vervoll = v; });
    var muster = field(p + '-py-muster', 'Musterlösung (nur zum Prüfen der Aufgabe, optional)', codeFeld(p + '-py-muster', y.muster, 12, function (v) { y.muster = v; }));
    function knopf(text, los) {
      var b = h('button', { class: 'btn klein', type: 'button', id: p + '-py-pruefen', text: text, onclick: function () {
        b.disabled = true; aus.textContent = 'Läuft …';
        var l = pyEditorLauf || (pyEditorLauf = window.SMU_PYRUN.neu());
        los(l).then(null, function (x) { aus.textContent = 'Python startet nicht: ' + (x && x.message || x); }).then(function () { b.disabled = false; });
      } });
      return h('div', {}, [b]);
    }

    if (art === 'code') {
      var stand = function (name, e) { return name + ': ' + (e.abbruch ? 'Tests lassen sich nicht ausführen' : e.bestanden + ' von ' + e.gelaufen + ' Tests bestanden') + ', ' + C.fmt(e.punkte) + ' von ' + C.fmt(q.points) + ' Punkten'; };
      return [artWahl,
        field(p + '-py-datei', 'Datei der Schüler', bindText(p + '-py-datei', y, 'datei', { placeholder: 'loesung.py', class: 'kurz' }), 'Diesen Namen importieren deine Tests, z. B. from loesung import ist_schaltjahr.'),
        field(p + '-py-start', 'Vorlage (sehen die Schüler, darf leer sein)', codeFeld(p + '-py-start', y.start, 8, function (v) { y.start = v; })),
        field(p + '-py-dateien', 'Weitere Dateien (sehen die Schüler, nur lesen, optional)', codeFeld(p + '-py-dateien', y.dateien, 5, function (v) { y.dateien = v; }), KOPF + ' Leer lassen: Dann ist es eine einfache Code-Zelle.'),
        pyAnhangFeld(q, p),
        field(p + '-py-tests', 'Tests (unittest), die den Code der Schüler prüfen', codeFeld(p + '-py-tests', y.tests, 14, function (v) { y.tests = v; }),
          'Punkte: Anteil der bestandenen Tests, volle Punkte nur, wenn alle bestehen. Mehr kleine Tests geben feinere Teilpunkte.'),
        pyHaken(p + '-py-zeigen', !!y.testsZeigen, 'Tests für Schüler sichtbar (als Datei ' + C.pyTestName(q) + ', nur lesen, mit der vollen Ausgabe)', function (v) { y.testsZeigen = v; }),
        pyHaken(p + '-py-punkte', y.punkteZeigen !== false, 'Nach dem Ausführen zeigen, wie viele Tests bestehen und wie viele Punkte das gibt (die Tests kommen dafür versiegelt in die Schüler-Datei)', function (v) { y.punkteZeigen = v; }),
        vervoll, muster,
        knopf('Aufgabe testen (Musterlösung und Vorlage)', function (l) {
          var m = null;
          return (y.muster.trim() ? C.pyPruefen(q, y.muster, l.lauf) : Promise.resolve(null)).then(function (e) {
            m = e;
            return C.pyPruefen(q, y.start, l.lauf);
          }).then(function (v) {
            aus.textContent = '';
            if (m) zeile(m.gelaufen > 0 && m.bestanden === m.gelaufen, stand('Musterlösung', m));
            else aus.append(h('div', { text: 'Ohne Musterlösung lässt sich nur die Vorlage prüfen.' }));
            zeile(v.punkte === 0, stand('Vorlage', v) + (v.punkte ? ' – schon die Vorlage bringt Punkte' : ''));
            if (m && !(m.gelaufen > 0 && m.bestanden === m.gelaufen)) aus.append(h('pre', { class: 'py-aus', text: m.ausgabe }));
          });
        }), aus];
    }

    var mutanten = y.mutanten.map(function (m, i) {
      var id = p + '-mut' + i;
      return h('div', { class: 'mutant' }, [
        h('div', { class: 'zeile' }, [h('input', { type: 'text', id: id + '-name', value: m.name, placeholder: 'Was ist an dieser halben Reparatur falsch?', 'aria-label': 'Mutant ' + (i + 1) + ' Beschreibung', oninput: function (e) { m.name = e.target.value; persist(); } }),
          h('button', { class: 'btn still icon rot', type: 'button', title: 'Mutant löschen', 'aria-label': 'Mutant ' + (i + 1) + ' löschen', text: '×', onclick: function () { y.mutanten.splice(i, 1); persist(); renderQuestions(); } })]),
        codeFeld(id + '-code', m.dateien, 8, function (v) { m.dateien = v; })]);
    });
    return [artWahl,
      field(p + '-py-dateien', 'Programmcode mit Fehler (sehen die Schüler)', codeFeld(p + '-py-dateien', y.dateien, 14, function (v) { y.dateien = v; }), KOPF + ' Fehlende __init__.py legt das Programm an.'),
      pyAnhangFeld(q, p),
      field(p + '-py-start', 'Vorlage für den Test (sehen die Schüler)', codeFeld(p + '-py-start', y.start, 12, function (v) { y.start = v; })),
      field(p + '-py-fix', 'Reparierte Dateien (Lösung)', codeFeld(p + '-py-fix', y.fix, 10, function (v) { y.fix = v; }), 'Nur die geänderten Dateien, mit derselben Kopfzeile.'),
      h('div', { class: 'feld' }, [h('span', { class: 'etikett', text: 'Mutanten: halbe Reparaturen, die der Test entlarven soll' })].concat(mutanten, [
        h('div', {}, [h('button', { class: 'btn klein', type: 'button', id: p + '-mut-neu', text: '+ Mutant', onclick: function () { y.mutanten.push({ name: '', dateien: y.fix }); persist(); renderQuestions(); } })])])),
      vervoll,
      pyHaken(p + '-py-punkte', y.punkteZeigen !== false, 'Punkte nach dem Ausführen zeigen (Reparatur und Mutanten kommen dafür versiegelt in die Schüler-Datei, wie die Lösungen der anderen Fragen)', function (v) { y.punkteZeigen = v; }),
      field(p + '-py-anteil', 'Davon Punkte für Mutanten', h('input', { type: 'number', id: p + '-py-anteil', min: 0, step: 0.5, value: y.anteil, oninput: function (e) { y.anteil = Number(e.target.value); persist(); } }),
        'Der Rest gibt es, wenn der Test am Fehler rot und an der Reparatur grün ist. Sonst 0 Punkte.'),
      muster,
      knopf('Aufgabe testen (mit Musterlösung)', function (l) {
        return C.pyPruefen(q, y.muster, l.lauf).then(function (e) {
          aus.textContent = '';
          zeile(e.rot, 'Fehlerhafter Code: Musterlösung ist ' + (e.rot ? 'ROT' : 'nicht rot'));
          zeile(e.gruen, 'Reparatur: Musterlösung ist ' + (e.gruen ? 'GRÜN' : 'nicht grün'));
          y.mutanten.forEach(function (m, i) { zeile(e.mutanten[i], 'Mutant „' + (m.name || i + 1) + '“ ' + (e.mutanten[i] ? 'wird entlarvt' : 'überlebt')); });
          aus.append(h('div', { text: 'Punkte für die Musterlösung: ' + C.fmt(e.punkte) + ' von ' + C.fmt(q.points) }));
          if (!e.rot || !e.gruen) aus.append(h('pre', { class: 'py-aus', text: !e.rot ? e.ausgabe : e.fixAusgabe }));
        });
      }), aus];
  }

  /* ---------- MegaCard-Aufgabe (C): Schüler schreiben main.c, megasim-web vergleicht Prüfpunkte mit der Musterlösung ---------- */
  function mcSollFuer(y) { return C.hash(JSON.stringify([y.muster, y.ablauf, y.dateien, megasimVersion()])); }
  function megasimVersion() { return window.MEGASIM ? window.MEGASIM.version + '/' + window.MEGASIM.megalib : ''; }
  function megacardEditor(q) {
    var p = 'q-' + q.id, y = q.mc, aus = h('div', { id: p + '-mc-ergebnis', class: 'py-pruefung mc-lehrer', 'aria-live': 'polite' });
    function haken(id, an, text, setzen) {
      return h('div', { class: 'schalter' }, [h('label', { class: 'haken' }, [h('input', { type: 'checkbox', id: id, checked: an, onchange: function (e) { setzen(e.target.checked); persist(); } }), h('span', { text: text })])]);
    }
    function sollZeigen() {
      var aktuell = y.soll.length && y.sollFuer === mcSollFuer(y);
      return h('div', { id: p + '-mc-soll', class: 'mc-soll-lehrer' }, [
        h('p', { class: 'hinweis', text: !y.soll.length ? 'Noch keine Sollbilder. Sie entstehen aus der Musterlösung.' : aktuell ? y.soll.length + ' Sollbilder, passend zur Musterlösung:' : 'Die Sollbilder passen nicht mehr zu Musterlösung, Dateien oder Ablauf. Bitte neu erzeugen.' }),
        h('div', { class: 'mc-paar' }, y.soll.map(function (s) {
          return h('div', {}, [h('span', { class: 'k', text: s.name + ' (' + C.fmt(s.zeit) + ' s' + (y.leds ? ', LEDs ' + ('00000000' + s.portc.toString(2)).slice(-8) : '') + ')' }), window.SMU_MEGACARD.bild(C.mcBytes(s.bild), 1, y.leds ? s.portc : null)]);
        }))]);
    }
    var sollBox = h('div', {}, [sollZeigen()]);
    var knopf = h('button', { class: 'btn klein', type: 'button', id: p + '-mc-erzeugen', text: 'Sollbilder erzeugen und Aufgabe testen', onclick: function () {
      aus.textContent = '';
      var zeile = function (ok, text) { aus.append(h('div', { class: ok ? 'gut' : 'schlecht', text: (ok ? '✓ ' : '✗ ') + text })); };
      if (!window.MEGASIM) { zeile(false, 'Der Simulator fehlt in diesem Lehrer-Programm.'); return; }
      var a = C.mcAblauf(y.ablauf);
      if (a.fehler.length) { a.fehler.forEach(function (f) { zeile(false, f); }); return; }
      var l = C.mcLauf(q, y.muster, window.MEGASIM);
      if (!l.uebersetzt) { zeile(false, 'Die Musterlösung lässt sich nicht übersetzen:'); aus.append(h('pre', { class: 'py-aus', text: l.fehler })); return; }
      if (l.absturz) { zeile(false, 'Die Musterlösung stürzt ab: ' + l.absturz); return; }
      y.soll = l.ergebnisse.map(function (e) { return { name: e.name, zeit: e.zeit, bild: C.mcB64(e.bild), portc: e.portc }; });
      y.sollFuer = mcSollFuer(y); persist();
      sollBox.textContent = ''; sollBox.append(sollZeigen());
      var leer = y.soll.filter(function (s) { return !C.mcBytes(s.bild).some(function (b) { return b; }); }).length;
      zeile(true, 'Musterlösung: ' + y.soll.length + ' Sollbilder erzeugt' + (leer ? ', davon ' + leer + ' mit leerem Display' : '') + '.');
      var v = C.mcPruefen(q, y.start, window.MEGASIM);
      zeile(v.punkte === 0, 'Vorlage: ' + (v.uebersetzt ? v.gleich + ' von ' + v.anzahl + ' Prüfpunkten stimmen schon, ' + C.fmt(v.punkte) + ' Punkte' : 'lässt sich nicht übersetzen') + (v.punkte ? ' – schon die Vorlage bringt Punkte' : ''));
      /* Zeigen alle Prüfpunkte dasselbe, prüft der Ablauf nur ein Bild (oft fehlt ein Tastendruck oder der Pull-up) */
      if (y.soll.length > 1 && y.soll.every(function (s) { return s.bild === y.soll[0].bild && (!y.leds || s.portc === y.soll[0].portc); }))
        zeile(false, 'Alle Prüfpunkte zeigen dasselbe. Wirken die Taster in der Musterlösung (Eingang mit Pull-up)?');
    } });
    return [
      field(p + '-mc-start', 'Vorlage main.c (sehen die Schüler)', codeFeld(p + '-mc-start', y.start, 14, function (v) { y.start = v; })),
      field(p + '-mc-dateien', 'Weitere Dateien (sehen die Schüler, nur lesen, optional)', codeFeld(p + '-mc-dateien', y.dateien, 5, function (v) { y.dateien = v; }),
        'Jede Datei beginnt mit einer Zeile "// === datei: name.c ===", z. B. Bilder als Tabellen in bilder.c und bilder.h. Die megalib ist immer dabei: #include "megalib/display/display_draw.h".'),
      field(p + '-mc-muster', 'Musterlösung main.c (nur im Lehrer-Programm, aus ihr entstehen die Sollbilder)', codeFeld(p + '-mc-muster', y.muster, 14, function (v) { y.muster = v; })),
      field(p + '-mc-ablauf', 'Ablauf und Prüfpunkte', codeFeld(p + '-mc-ablauf', y.ablauf, 6, function (v) { y.ablauf = v; }),
        'Je Zeile eine Zeit in Sekunden und was passiert: „1 prüfen Start“ vergleicht das Display mit der Musterlösung, „1.2 S0 drücken“, „1.5 S0 loslassen“, „2 poti 512“ (0 bis 1023). Taster wirken wie auf der Karte nur mit Pull-up. Punkte: Anteil der Prüfpunkte, die genau stimmen.'),
      haken(p + '-mc-leds', !!y.leds, 'Auch die LEDs (PORTC) vergleichen', function (v) { y.leds = v; }),
      haken(p + '-mc-zeigen', y.zeigen !== false, 'Sollbilder und Ablauf den Schülern zeigen („So soll es aussehen“)', function (v) { y.zeigen = v; }),
      haken(p + '-mc-punkte', y.punkteZeigen !== false, 'Beim Vergleichen der Prüfpunkte die Punkte zeigen', function (v) { y.punkteZeigen = v; }),
      haken(p + '-mc-vervoll', y.vervoll !== false, 'Autovervollständigung für Schüler (megalib, Register, eigene Namen)', function (v) { y.vervoll = v; }),
      h('div', {}, [knopf]), aus, sollBox];
  }

  /* Markdown im Fragetext: Schalter und Vorschau unter dem Textfeld */
  function mdVorschau(q) {
    var box = document.getElementById('q-' + q.id + '-md-vorschau');
    if (!box) return;
    box.hidden = !q.md; box.textContent = '';
    if (q.md) C.mdDom(q.prompt).forEach(function (k) { box.append(k); });
  }
  function mdTeile(q) {
    var p = 'q-' + q.id, box = h('div', { id: p + '-md-vorschau', class: 'frage md md-vorschau', 'aria-label': 'Vorschau des Fragetexts', hidden: !q.md });
    if (q.md) C.mdDom(q.prompt).forEach(function (k) { box.append(k); });
    return [h('div', { class: 'schalter' }, [bindCheck(p + '-md', q, 'md', 'Text mit Markdown formatieren: **fett**, *kursiv*, `Code`, Listen mit - oder 1., # Überschrift, ``` für Codeblöcke, | für Tabellen', function () { mdVorschau(q); })]), box];
  }

  function typeEditor(q) {
    var p = 'q-' + q.id;
    switch (q.type) {
      case 'text':
        var th = h('div', { id: p + '-richtig-hinweis', class: 'typ-hinweis', 'aria-live': 'polite', hidden: true });
        zeigeHinweis(th, q.accepted || []);
        return [field(p + '-richtig', 'Richtige Antworten, eine pro Zeile', h('textarea', { id: p + '-richtig', rows: 3, value: (q.accepted || []).join('\n'), oninput: function (e) {
          q.accepted = e.target.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean); persist(); zeigeHinweis(th, q.accepted);
        } }), 'Für Zahlen in Binär oder Hex einen Typ davor schreiben: bin:, bin7:, hex:, dez: oder bytes:.'), th,
        field(p + '-falsch', 'Falsche Antworten zur Auswahl (optional), eine pro Zeile', h('textarea', { id: p + '-falsch', rows: 3, value: (q.distractors || []).join('\n'), oninput: function (e) {
          q.distractors = e.target.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean); persist();
        } }), 'Leer lassen für freie Eingabe. Sonst wählen Schüler aus einer Liste, die aus deiner ersten richtigen Antwort und diesen falschen besteht.'),
        h('div', { class: 'schalter' }, [bindCheck(p + '-gk', q, 'caseSensitive', 'Groß- und Kleinschreibung beachten'), bindCheck(p + '-typo', q, 'typo', 'Einen Tippfehler dulden')])];
      case 'number':
        return [h('div', { class: 'paar', style: 'grid-template-columns:repeat(auto-fit,minmax(120px,1fr))' }, [
          field(p + '-wert', 'Richtiger Wert', bindText(p + '-wert', q, 'value', { placeholder: 'z. B. 3,5' })),
          field(p + '-tol', 'Abweichung ±', bindText(p + '-tol', q, 'tol', { placeholder: '0' })),
          field(p + '-einheit', 'Einheit', bindText(p + '-einheit', q, 'unit', { placeholder: 'z. B. km' }))])];
      case 'single': case 'multi': return [optionsEditor(q)];
      case 'tf':
        return [h('div', { class: 'schalter', role: 'radiogroup', 'aria-label': 'Richtige Lösung' }, [true, false].map(function (v) {
          return h('label', { class: 'haken' }, [h('input', { type: 'radio', name: p + '-wf', id: p + '-wf-' + v, checked: q.answer === v, onchange: function () { q.answer = v; persist(); } }), h('span', { text: v ? 'Die Aussage ist richtig' : 'Die Aussage ist falsch' })]);
        }))];
      case 'table': return tableEditor(q);
      case 'python': return pythonEditor(q);
      case 'megacard': return megacardEditor(q);
      case 'cloze':
        return [h('div', { class: 'schalter' }, [bindCheck(p + '-gk', q, 'caseSensitive', 'Groß- und Kleinschreibung beachten'), bindCheck(p + '-typo', q, 'typo', 'Einen Tippfehler dulden')])];
    }
    return [];
  }

  function renderQuestions() {
    var box = document.getElementById('fragen');
    box.textContent = '';
    summary();
    if (!D.questions.length) {
      box.append(h('div', { class: 'tafel' }, [h('h2', { text: 'Noch keine Fragen' }), h('p', { class: 'hinweis', text: 'Wähle unten eine Fragenart aus, um die erste Frage anzulegen.' })]));
      return;
    }
    D.questions.forEach(function (q, i) {
      var p = 'q-' + q.id, list = problems[q.id];
      var isCloze = q.type === 'cloze';
      box.append(h('section', { class: 'posten' + (list ? ' fehlerhaft' : ''), id: 'frage-' + q.id, 'aria-label': 'Frage ' + (i + 1) }, [
        h('div', { class: 'rand' }, [h('span', { class: 'nr', text: (i + 1) + '.' }), h('span', { class: 'pkt', text: C.fmt(Number(q.points) || 0) + ' P.' })]),
        h('div', { class: 'inhalt' }, [
          h('div', { class: 'frage-kopf' }, [
            h('div', { class: 'feld typ' }, [h('label', { for: p + '-typ', text: 'Fragenart' }),
              h('select', { id: p + '-typ', onchange: function (e) { changeType(q, e.target.value); } }, Object.keys(TYPES).map(function (k) {
                return h('option', { value: k, selected: k === q.type, text: TYPES[k] });
              }))]),
            h('div', { class: 'feld punkte' }, [h('label', { for: p + '-pkt', text: 'Punkte' }),
              h('input', { type: 'number', id: p + '-pkt', min: 0.5, step: 0.5, value: q.points, oninput: function (e) { q.points = Number(e.target.value); persist(); e.target.closest('.posten').querySelector('.pkt').textContent = C.fmt(q.points || 0) + ' P.'; } })]),
            h('div', { class: 'werkzeuge' }, [
              h('button', { class: 'btn still icon', type: 'button', title: 'Nach oben', 'aria-label': 'Frage ' + (i + 1) + ' nach oben', text: '↑', disabled: i === 0, onclick: function () { move(i, -1); } }),
              h('button', { class: 'btn still icon', type: 'button', title: 'Nach unten', 'aria-label': 'Frage ' + (i + 1) + ' nach unten', text: '↓', disabled: i === D.questions.length - 1, onclick: function () { move(i, 1); } }),
              h('button', { class: 'btn still icon', type: 'button', title: 'Kopieren', 'aria-label': 'Frage ' + (i + 1) + ' kopieren', text: '⧉', onclick: function () {
                var c = JSON.parse(JSON.stringify(q)); c.id = uid(); D.questions.splice(i + 1, 0, c); persist(); renderQuestions();
              } }),
              h('button', { class: 'btn still icon rot', type: 'button', title: 'Löschen', 'aria-label': 'Frage ' + (i + 1) + ' löschen', text: '×', onclick: function () {
                var removed = D.questions.splice(i, 1)[0]; delete problems[q.id]; persist(); renderQuestions();
                offerUndo(removed, i);
              } })])]),
          field(p + '-text', isCloze ? 'Text mit Lücken' : 'Frage', h('textarea', { id: p + '-text', rows: isCloze ? 5 : 3, value: q.prompt, oninput: function (e) { q.prompt = e.target.value; persist(); mdVorschau(q); } }),
            isCloze ? 'Setze die Lösung in geschwungene Klammern: Wien liegt an der {Donau}. Mit | trennst du weitere richtige Lösungen: {Fahrrad|Rad}. Für eine Auswahlliste schreibst du falsche Antworten mit ~ dazu: {Donau|~Inn|~Mur}.' : null)
        ].concat(isCloze ? [] : mdTeile(q), [imageEditor(q)], typeEditor(q), list ? list.map(function (t) { return h('p', { class: 'problem', text: t }); }) : []))]));
    });
  }

  function offerUndo(q, i) {
    var el = document.getElementById('meldung');
    el.textContent = '';
    el.append('Frage gelöscht. ', h('button', { class: 'btn klein', type: 'button', text: 'Rückgängig', onclick: function () {
      D.questions.splice(i, 0, q); persist(); renderQuestions(); el.hidden = true;
    } }));
    el.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(function () { el.hidden = true; }, 6000);
  }

  function summary() {
    var t = D.questions.reduce(function (s, q) { return s + (Number(q.points) || 0); }, 0), n = D.questions.length;
    document.getElementById('bilanz-titel').textContent = D.title || 'Neuer Test';
    document.getElementById('bilanz-zahlen').textContent = n + (n === 1 ? ' Frage · ' : ' Fragen · ') + C.fmt(t) + ' Punkte · ' + (D.minutes || 0) + ' Minuten';
    document.getElementById('beispiel').hidden = !D.sample;
  }

  function renderAdd() {
    var box = document.getElementById('hinzufuegen');
    Object.keys(TYPES).forEach(function (k) {
      box.append(h('button', { class: 'btn', type: 'button', id: 'neu-' + k, text: '+ ' + TYPES[k], onclick: function () {
        var q = newQuestion(k); D.questions.push(q); persist(); renderQuestions();
        var el = document.getElementById('q-' + q.id + '-text');
        if (el) { el.focus(); el.closest('.posten').scrollIntoView({ block: 'center' }); }
      } }));
    });
  }

  /* ---------- Prüfen und Erzeugen ---------- */
  function validate() {
    var g = [], per = {};
    if (!D.title.trim()) g.push('Gib dem Test einen Titel.');
    if (!(D.minutes >= 1 && D.minutes <= 600)) g.push('Die Zeit muss zwischen 1 und 600 Minuten liegen.');
    if (!String(D.pin || '').trim()) g.push('Lege eine Lehrer-PIN fest.');
    if (D.single && !(Number.isInteger(D.skipZahl) && D.skipZahl >= 0 && D.skipZahl <= 99)) g.push('Die Anzahl fürs Überspringen muss eine ganze Zahl von 0 bis 99 sein.');
    if (D.pruefAn && !(Number.isInteger(D.pruefZahl) && D.pruefZahl >= 1 && D.pruefZahl <= 99)) g.push('Die Anzahl der Prüfungen muss eine ganze Zahl von 1 bis 99 sein.');
    if (!D.questions.length) g.push('Lege mindestens eine Frage an.');
    if (D.grading.on) {
      var t = D.grading.thresholds;
      if (!(t[0] > t[1] && t[1] > t[2] && t[2] > t[3])) g.push('Die Notengrenzen müssen von Note 1 bis Note 4 kleiner werden.');
      if (!(t[0] <= 100 && t[3] >= 0)) g.push('Die Notengrenzen müssen zwischen 0 und 100 Prozent liegen.');
    }
    D.questions.forEach(function (q) {
      var e = [];
      if (!q.prompt.trim()) e.push(q.type === 'cloze' ? 'Der Lückentext fehlt.' : 'Der Fragetext fehlt.');
      if (!(q.points > 0)) e.push('Die Punkte müssen größer als 0 sein.');
      else if (Math.round(q.points * 2) !== q.points * 2) e.push('Punkte gehen nur in halben Schritten, zum Beispiel 1 oder 1,5.');
      if (q.type === 'text' && !(q.accepted || []).length) e.push('Trag mindestens eine richtige Antwort ein.');
      if (q.type === 'number') {
        if (isNaN(C.parseNum(q.value))) e.push('Trag als richtigen Wert eine Zahl ein.');
        if (String(q.tol || '').trim() && isNaN(C.parseNum(q.tol))) e.push('Die Abweichung muss eine Zahl sein.');
        else if (C.parseNum(q.tol) < 0) e.push('Die Abweichung darf nicht negativ sein.');
      }
      if (q.type === 'single' || q.type === 'multi') {
        var filled = q.options.filter(function (o) { return o.text.trim(); });
        if (filled.length < 2) e.push('Trag mindestens zwei Antworten ein.');
        if (!q.options.some(function (o) { return o.correct && o.text.trim(); })) e.push('Markiere die richtige Antwort.');
      }
      if (q.type === 'python' && C.pyArt(q) === 'code') {
        var vorgabe = Object.keys(C.pyDateien(q.py.dateien));
        if (!C.pyName(q.py.datei)) e.push('Gib der Datei der Schüler einen Namen wie loesung.py (Buchstaben, Ziffern, _ und /).');
        if (!q.py.tests.trim()) e.push('Trag die Tests ein, die den Code der Schüler prüfen.');
        if (q.py.dateien.trim() && !vorgabe.length) e.push('Bei den weiteren Dateien fehlt die Zeile "# === datei: name.py ===".');
        if (vorgabe.indexOf(C.pyEigene(q)) >= 0 || (q.py.testsZeigen && vorgabe.indexOf(C.pyTestName(q)) >= 0)) e.push('Eine weitere Datei heißt wie die Datei der Schüler oder wie die Tests.');
      } else if (q.type === 'python') {
        var kern = Object.keys(C.pyDateien(q.py.dateien));
        if (!kern.length) e.push('Beim Programmcode fehlt die Zeile "# === datei: name.py ===".');
        if (!q.py.start.trim()) e.push('Die Vorlage für den Test fehlt.');
        if (!Object.keys(C.pyDateien(q.py.fix)).length) e.push('Trag die reparierten Dateien ein (mit "# === datei: … ===").');
        if (q.py.mutanten.some(function (m) { return !Object.keys(C.pyDateien(m.dateien)).length; })) e.push('Jeder Mutant braucht mindestens eine Datei.');
      }
      if (q.type === 'megacard') {
        var ab = C.mcAblauf(q.mc.ablauf);
        if (!q.mc.muster.trim()) e.push('Die Musterlösung fehlt. Aus ihr entstehen die Sollbilder.');
        ab.fehler.forEach(function (f) { e.push('Ablauf, ' + f); });
        if (!ab.fehler.length && q.mc.muster.trim() && (!q.mc.soll.length || q.mc.sollFuer !== mcSollFuer(q.mc))) e.push('Erzeuge die Sollbilder (Knopf „Sollbilder erzeugen“). Musterlösung, Dateien oder Ablauf haben sich geändert.');
        if (Object.keys(C.mcDateien(q.mc.dateien)).indexOf('main.c') >= 0) e.push('Eine weitere Datei heißt main.c. Diese Datei schreiben die Schüler.');
        if (q.mc.dateien.trim() && !Object.keys(C.mcDateien(q.mc.dateien)).length) e.push('Bei den weiteren Dateien fehlt die Zeile "// === datei: name.c ===".');
      }
      if (q.type === 'table') {
        var cells = C.tableGaps(q), ch = C.tableChoices(q);
        if (!cells.length) e.push('Markiere mindestens eine Zelle zum Ausfüllen.');
        if (cells.some(function (g) { return !g.acc.length; })) e.push('Trag in jede gelbe Zelle die Lösung ein.');
        else if (ch.length && cells.some(function (g) { return !g.acc.some(function (x) { return ch.some(function (c) { return C.textMatches(c, [x], q); }); }); })) e.push('Jede Lösung muss in der Auswahl für Schüler vorkommen.');
      }
      var loes = q.type === 'text' ? (q.accepted || []) : q.type === 'table' ? [].concat.apply([], C.tableGaps(q).map(function (g) { return g.acc; }))
        : q.type === 'cloze' ? [].concat.apply([], C.gapsOf(q).map(function (x) { return x.gap; })) : [];
      loes.forEach(function (x) { var i = C.loesungInfo(x); if (i && i.fehler) e.push('Lösung „' + x + '“: ' + i.fehler); });
      if (q.type === 'cloze' && q.prompt.trim() && !C.gapsOf(q).length) e.push('Setze mindestens eine Lücke in {geschwungene Klammern}.');
      if (q.type === 'cloze' && C.gapsOf(q).some(function (x) { return !x.gap.length; })) e.push('Jede Lücke braucht eine richtige Antwort ohne ~.');
      if (e.length) per[q.id] = e;
    });
    problems = per;
    return { general: g, count: Object.keys(per).length };
  }

  function cleanQuestion(q) {
    var c = JSON.parse(JSON.stringify(q));
    if (c.options) c.options = c.options.filter(function (o) { return o.text.trim(); });
    return c;
  }

  function decodeTemplate() {
    var b = atob(document.getElementById('smu-vorlage').textContent.trim());
    var u = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return new TextDecoder().decode(u);
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  /* lc: { code, salz, runden, schluessel } für den Lehrer-Code, sonst null (Vorschau: immer ohne) */
  function buildStudent(preview, lc) {
    if (preview) lc = null;
    var id = 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    var code = preview ? '' : String(D.startCode || '').trim();
    var questions = D.questions.map(cleanQuestion);
    var secret = Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(16)), function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join('');
    var meta = {
      id: id, title: D.title.trim(), subject: D.subject.trim(), cls: D.cls.trim(), teacher: D.teacher.trim(),
      minutes: D.minutes, count: questions.length, total: questions.reduce(function (s, q) { return s + Number(q.points); }, 0),
      needCode: !!code, pinHash: C.hash(id + ':' + String(D.pin).trim()), preview: !!preview,
      shuffleQ: D.shuffleQ, shuffleO: D.shuffleO, showSolutions: D.showSolutions, logBlur: D.logBlur,
      fullscreen: !preview && !!D.fullscreen, lock: !!D.lock,
      reveal: !!D.reveal, selfRestart: !!D.selfRestart, single: !!D.single, skips: D.single ? D.skipZahl : 0, scoreOnly: !!D.scoreOnly, browserCheck: !!D.browserCheck, zwischen: !!D.zwischen, lc: lc ? { salz: lc.salz, runden: lc.runden, pruef: C.lcPruefwert(lc.schluessel) } : null, pdfMode: D.pdfMode,
      checks: D.pruefAn ? { mode: D.pruefArt === 'frage' ? 'frage' : 'gesamt', n: D.pruefZahl } : null,
      grading: D.grading.on ? D.grading : null
    };
    var html = decodeTemplate();
    /* pdf.js (rund 1,4 MB) nur, wenn eine Unterlage ein PDF ist; die Unterlagen selbst bleiben stehen */
    if (!DOCS.some(function (d) { return d.art !== 'html'; })) html = html.replace(/<!--SMU_PDFJS-->[\s\S]*?<!--\/SMU_PDFJS-->/, DOCS.length ? '@@SMU_DOCS@@' : '');
    var docsHtml = DOCS.map(function (d) { return '<script type="text/plain" class="smu-doc"' + (d.art === 'html' ? ' data-art="html"' : '') + ' data-name="' + esc(d.name.trim() || 'Unterlage').replace(/"/g, '&quot;') + '">' + d.data + '</' + 'script>'; }).join('\n');
    var jsonMeta = JSON.stringify(meta).replace(/</g, '\\u003c');
    /* Die Musterlösung kommt nie in die Schüler-Datei. Reparatur und Mutanten nur, wenn Schüler ihre Punkte nach dem
       Ausführen sehen sollen – dann versiegelt wie die Lösungen der anderen Fragen, ohne die Namen der Mutanten. */
    var fuerSchueler = questions.map(function (q) {
      if (q.type === 'megacard') {
        var m = JSON.parse(JSON.stringify(q));
        m.mc = { start: q.mc.start, dateien: q.mc.dateien, ablauf: q.mc.ablauf, soll: q.mc.soll, leds: !!q.mc.leds, zeigen: q.mc.zeigen !== false, punkteZeigen: q.mc.punkteZeigen !== false, vervoll: q.mc.vervoll !== false };
        return m;
      }
      if (q.type !== 'python') return q;
      var c = JSON.parse(JSON.stringify(q));
      if (C.pyArt(q) === 'code') {
        /* Die Tests nur, wenn Schüler sie sehen oder ihre Punkte nach dem Ausführen bekommen; die Musterlösung nie */
        c.py = { art: 'code', datei: C.pyEigene(q), dateien: q.py.dateien, start: q.py.start, vervoll: q.py.vervoll !== false, testsZeigen: !!q.py.testsZeigen, punkteZeigen: q.py.punkteZeigen !== false, anhang: q.py.anhang || [] };
        if (c.py.testsZeigen || c.py.punkteZeigen) c.py.tests = q.py.tests;
        return c;
      }
      c.py = { dateien: c.py.dateien, start: c.py.start, vervoll: c.py.vervoll !== false, anhang: q.py.anhang || [] };
      if (q.py.punkteZeigen !== false) {
        c.py.fix = q.py.fix; c.py.anteil = q.py.anteil;
        c.py.mutanten = (q.py.mutanten || []).map(function (m) { return { dateien: m.dateien }; });
      }
      return c;
    });
    var editorJs = function () { return new TextDecoder().decode(Uint8Array.from(atob(document.getElementById('smu-editor').textContent.trim()), function (c) { return c.charCodeAt(0); })); };
    /* Jedi nur mitgeben, wenn mindestens eine Python-Aufgabe Vorschläge anbietet */
    var mitVorschlag = questions.some(function (q) { return q.type === 'python' && q.py.vervoll !== false; });
    /* numpy, Pillow und pandas (je rund 1–6 MB) nur, wenn eine Python-Aufgabe sie verwendet */
    var pyCode = questions.filter(function (q) { return q.type === 'python'; }).map(function (q) {
      return [q.py.start, q.py.dateien, q.py.tests, q.py.muster, q.py.fix].concat((q.py.mutanten || []).map(function (m) { return m.dateien; })).join('\n');
    }).join('\n');
    var PAK = window.SMU_PYRUN.PAKETE;
    var mitPy = questions.some(function (q) { return q.type === 'python'; }), mitMc = questions.some(function (q) { return q.type === 'megacard'; });
    /* MegaCard: Editor, megasim-web (Compiler und Simulator, rund 1 MB) und die Karte nur, wenn eine Aufgabe sie braucht */
    var mcHtml = mitMc ? ['smu-megasim', 'smu-megacard'].map(function (id) { return '<script>' + document.getElementById(id).textContent + '</' + 'script>'; }).join('\n') + '\n' : '';
    var pyHtml = (mitPy || mitMc ? '<script>' + editorJs() + '</' + 'script>\n' : '') + mcHtml + (!mitPy ? '' : window.SMU_PYRUN.TEILE.filter(function (t) {
      if (PAK[t]) return PAK[t].test(pyCode) || (t === 'numpy' && PAK.pillow.test(pyCode));   // zeige() und Pillow-Bilder brauchen numpy
      return mitVorschlag || (t !== 'jedi' && t !== 'parso');
    }).map(function (t) {
      return '<script type="text/plain" id="smu-py-' + t + '">' + document.getElementById('smu-py-' + t).textContent + '</' + 'script>';
    }).join('\n'));
    /* Ein einziger Durchlauf: Eingesetzter Text wird nicht noch einmal nach Platzhaltern durchsucht */
    var fill = { TITLE: esc(meta.title), META: jsonMeta, DATA: C.seal({ questions: fuerSchueler, secret: secret }, id, code), DOCS: docsHtml, PY: pyHtml };
    html = html.replace(/@@SMU_(TITLE|META|DATA|DOCS|PY)@@/g, function (m, k) { return fill[k]; });
    var parsed = new DOMParser().parseFromString(html, 'text/html');
    var fp = C.fingerprint(['smu-meta', 'smu-data', 'smu-core', 'smu-code'].map(function (i) { return parsed.getElementById(i).textContent; }));
    return { html: html, kontrolle: { art: 'smue-kontrolle', v: 1, id: id, secret: secret, fp: fp, title: meta.title, cls: meta.cls, minutes: meta.minutes, grading: meta.grading,
      abgabecode: lc ? lc.code : undefined, lcSalz: lc ? lc.salz : undefined, lcRunden: lc ? lc.runden : undefined,
      questions: questions.map(function (q) { var c = JSON.parse(JSON.stringify(q)); delete c.image; return c; }) } };
  }

  var dlCap;
  function capability() {
    if (dlCap !== undefined) return Promise.resolve(dlCap);
    if (!window.claude || !window.claude.use) { dlCap = null; return Promise.resolve(null); }
    return window.claude.use('downloads').then(function (d) { dlCap = d; return d; }, function () { dlCap = null; return null; });
  }
  function saveFile(name, text, mime) {
    return capability().then(function (d) {
      if (d) return d.save({ filename: name, data: text }).then(function () { return true; }, function () { return false; });
      var url = URL.createObjectURL(new Blob([text], { type: mime }));
      var a = h('a', { href: url, download: name });
      document.body.append(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
      return true;
    });
  }
  function slug(s) { return String(s).slice(0, 80).replace(/[äÄöÖüÜß]/g, function (c) { return { ä: 'ae', Ä: 'Ae', ö: 'oe', Ö: 'Oe', ü: 'ue', Ü: 'Ue', ß: 'ss' }[c]; }).normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '') || 'Test'; }

  function dialog(title, body, actions) {
    closeDialog();
    var box = h('div', { class: 'abdeckung', id: 'dialog' }, [h('div', { class: 'blatt dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, [h('h2', { text: title })].concat(body, [h('div', { class: 'zeile' }, actions)]))]);
    document.body.append(box);
    var b = box.querySelector('button'); if (b) b.focus();
  }
  function closeDialog() { var d = document.getElementById('dialog'); if (d) d.remove(); }

  function check() {
    var r = validate();
    renderQuestions();
    if (!r.general.length && !r.count) return true;
    var first = Object.keys(problems)[0];
    var items = r.general.slice();
    if (r.count) items.push(r.count === 1 ? 'Bei einer Frage fehlt noch etwas. Sie ist rot markiert.' : 'Bei ' + r.count + ' Fragen fehlt noch etwas. Sie sind rot markiert.');
    dialog('Das fehlt noch', [h('ul', {}, items.map(function (t) { return h('li', { text: t }); }))], [
      h('button', { class: 'btn voll', type: 'button', text: 'Zur Bearbeitung', onclick: function () {
        closeDialog();
        var el = first && document.getElementById('frage-' + first);
        if (el) el.scrollIntoView({ block: 'center' });
      } })]);
    return false;
  }

  /* Ziel für Schüler-Datei und Kontrolldatei: der Ordner des geöffneten Entwurfs (Chrome/Edge), sonst der Download-Ordner.
     Den Ordner bestätigt man einmal im Ordner-Dialog, der im Ordner des Entwurfs startet; danach merkt sich das Programm ihn. */
  function zielOrdner() {
    if (!fsApi() || !window.showDirectoryPicker || !ENTWURF || !ENTWURF.handle) return Promise.resolve(null);
    var alt = ENTWURF.dir ? permitted(ENTWURF.dir).then(function (ok) { return ok ? ENTWURF.dir : null; }) : Promise.resolve(null);
    return alt.then(function (dir) {
      if (dir) return dir;
      return window.showDirectoryPicker({ mode: 'readwrite', startIn: ENTWURF.handle }).then(function (neu) {
        ENTWURF.dir = neu; merkeEntwurf(ENTWURF); return neu;
      });
    });
  }
  function gibtEs(dir, name) { return dir.getFileHandle(name).then(function () { return true; }, function () { return false; }); }
  /* Nie überschreiben: Eine ersetzte Kontrolldatei macht die Abgaben zur alten Schüler-Datei unprüfbar. Belegt → _2, _3 … für beide Dateien. */
  function freierName(dir, basis, n) {
    var b = basis + (n > 1 ? '_' + n : '');
    return Promise.all([gibtEs(dir, b + '.html'), gibtEs(dir, b + '_Kontrolle.json')]).then(function (x) {
      return x[0] || x[1] ? freierName(dir, basis, n + 1) : b;
    });
  }
  function inOrdner(dir, name, text) {
    return dir.getFileHandle(name, { create: true }).then(function (fh) { return writeHandle(fh, text); });
  }
  /* Neuer Lehrer-Code samt abgeleitetem Schlüssel (dauert einen Moment) */
  function neuerLehrercode() {
    if (!D.lehrercode) return Promise.resolve(null);
    var lc = { code: C.lcNeu(), salz: C.hex(crypto.getRandomValues(new Uint8Array(16))), runden: C.LC_RUNDEN };
    return C.lcSchluessel(lc.code, lc.salz, lc.runden).then(function (k) { lc.schluessel = k; return lc; });
  }
  function generate() {
    if (!check()) return;
    neuerLehrercode().then(erzeugen, function (e) { toast(e && e.message || 'Der Lehrer-Code konnte nicht erzeugt werden.'); });
  }
  function erzeugen(lc) {
    var basis = 'Smue_' + slug(D.title) + (D.cls.trim() ? '_' + slug(D.cls) : '');
    var built = buildStudent(false, lc), name = basis + '.html', kname = basis + '_Kontrolle.json', ordner = '';
    var kText = JSON.stringify(built.kontrolle, null, 2);
    var download = function () {
      return saveFile(name, built.html, 'text/html').then(function (ok) {
        if (!ok) { toast('Die Schüler-Datei wurde nicht gespeichert.'); return false; }
        return new Promise(function (res) { setTimeout(res, 500); }).then(function () { return saveFile(kname, kText, 'application/json'); }).then(function (k) { return k ? 'ok' : 'ohne'; });
      });
    };
    zielOrdner().then(function (dir) {
      if (!dir) return download();
      return freierName(dir, basis, 1).then(function (b) {
        name = b + '.html'; kname = b + '_Kontrolle.json'; ordner = dir.name;
        return inOrdner(dir, name, built.html).then(function () {
          return inOrdner(dir, kname, kText).then(function () { return 'ok'; }, function () { return 'ohne'; });
        });
      }).catch(function () { ordner = ''; return download(); });
    }, function (err) {
      if (err && err.name === 'AbortError') { toast('Abgebrochen, es wurde nichts gespeichert.'); return false; }
      return download();
    }).then(function (ok) {
      if (!ok) return;
      var code = String(D.startCode || '').trim();
      dialog('Schüler-Datei gespeichert', [
        h('p', { text: (ordner ? 'Ordner „' + ordner + '“: ' : 'Download-Ordner: ') + name }),
        h('div', { class: 'codes' }, [
          h('span', { text: 'Startcode' }), h('b', { text: code || 'keiner' }),
          h('span', { text: 'Lehrer-PIN' }), h('b', { text: String(D.pin).trim() })].concat(lc ? [
          h('span', { text: 'Lehrer-Code für die Abgabe' }), h('b', { id: 'abgabecode', text: lc.code })] : [])),
        lc ? h('p', { class: 'hinweis', text: 'Den Lehrer-Code tippst du nach dem Abgeben an jedem Schüler-Gerät ein. Sag ihn nicht laut an und lass niemanden zusehen. Er steht auch in der Kontrolldatei und gilt nur für diese Schüler-Datei.' }) : null,
        h('p', { class: ok === 'ok' ? 'hinweis' : 'problem', text: ok === 'ok' ? 'Die Kontrolldatei ' + kname + ' ist ebenfalls gespeichert. Gib sie nie weiter: Sie enthält die Lösungen und den Schlüssel zum Prüfen der Abgaben.' : 'Die Kontrolldatei wurde nicht gespeichert. Ohne sie kannst du die Abgaben nicht prüfen. Erzeuge die Schüler-Datei noch einmal.' }),
        h('p', { class: 'hinweis', text: 'Notiere dir Startcode und PIN' + (lc ? ' und den Lehrer-Code' : '') + '. Schüler brauchen nur die Schüler-Datei und einen Browser, auch ohne Internet.' })
      ], [h('button', { class: 'btn voll', type: 'button', text: 'Fertig', onclick: closeDialog })]);
    });
  }

  function preview() {
    if (!check()) return;
    var f = h('iframe', { title: 'Vorschau der Schüler-Ansicht' });
    f.srcdoc = buildStudent(true).html;
    var box = h('div', { class: 'vorschau', id: 'vorschau' }, [
      h('div', { class: 'vorschau-kopf' }, [h('span', { text: 'Vorschau wie bei Schülern' }), h('button', { class: 'btn klein', type: 'button', id: 'vorschau-zu', text: 'Vorschau schließen', onclick: function () { box.remove(); } })]), f]);
    document.body.append(box);
  }

  function exportPdf() {
    if (!check()) return;
    var make = function (mode) {
      var bytes = window.SMU_EXPORT.make(D, mode), name = 'Smue_' + slug(D.title) + (D.cls.trim() ? '_' + slug(D.cls) : '') + (mode === 'loesung' ? '_Loesung' : '_Angabe') + '.pdf';
      saveFile(name, bytes, 'application/pdf').then(function (ok) { if (ok) toast(mode === 'loesung' ? 'Lösungsblatt gespeichert.' : 'Angabe gespeichert.'); });
    };
    dialog('PDF exportieren', [
      h('p', { text: 'Die Angabe enthält alle Fragen mit Platz für die Antworten, zum Ausdrucken oder fürs Archiv. Das Lösungsblatt zeigt zusätzlich die richtigen Antworten und den Notenschlüssel.' }),
      h('p', { class: 'hinweis', text: 'Die Fragen stehen in der Reihenfolge des Entwurfs, auch wenn der Test sie mischt.' })
    ], [
      h('button', { class: 'btn', type: 'button', id: 'export-angabe', text: 'Angabe', onclick: function () { make('angabe'); } }),
      h('button', { class: 'btn', type: 'button', id: 'export-loesung', text: 'Lösungsblatt', onclick: function () { make('loesung'); } }),
      h('button', { class: 'btn still', type: 'button', text: 'Schließen', onclick: closeDialog })]);
  }

  /* Entwurfsdatei: In Chrome und Edge merkt sich das Programm die geladene oder gespeicherte Datei (FileSystemFileHandle, in IndexedDB).
     „Entwurf speichern“ überschreibt sie dann direkt. Ohne Datei oder mit geändertem Titel öffnet sich der Speichern-Dialog,
     im Ordner der bisherigen Datei. Andere Browser und die eingebettete Version laden weiter über ein Dateifeld und speichern als Download. */
  var JSON_TYP = [{ description: 'Smü-Entwurf', accept: { 'application/json': ['.json'] } }];
  var ENTWURF = null; // { handle, title }
  function fsApi() {
    var eingebettet = false;
    try { eingebettet = window.top !== window.self; } catch (e) { eingebettet = true; }
    return !!(window.showOpenFilePicker && window.showSaveFilePicker && !eingebettet);
  }
  function merkeEntwurf(e) {
    ENTWURF = e;
    docsDb('readwrite', function (s) { if (e) s.put(e, 'entwurf'); else s.delete('entwurf'); }).catch(function () { /* nur im Speicher */ });
  }
  function draftText() {
    var out = JSON.parse(JSON.stringify(D));
    if (DOCS.length) out.docs = DOCS;
    return JSON.stringify(out, null, 2);
  }
  function draftName() { return 'Smue-Entwurf_' + slug(D.title) + '.json'; }
  function writeHandle(handle, text) {
    return handle.createWritable().then(function (w) { return w.write(text).then(function () { return w.close(); }); });
  }
  function permitted(handle) {
    var o = { mode: 'readwrite' };
    if (!handle.queryPermission) return Promise.resolve(true);
    return handle.queryPermission(o).then(function (p) { return p === 'granted' || handle.requestPermission(o).then(function (q) { return q === 'granted'; }); })
      .catch(function () { return false; });
  }
  function saveAs(text) {
    var opt = { suggestedName: draftName(), types: JSON_TYP };
    if (ENTWURF && ENTWURF.handle) opt.startIn = ENTWURF.handle; else opt.id = 'smue-entwurf';
    return window.showSaveFilePicker(opt).then(function (handle) {
      return writeHandle(handle, text).then(function () { merkeEntwurf({ handle: handle, title: D.title }); return handle.name; });
    });
  }
  function exportDraft() {
    var text = draftText();
    if (!fsApi()) {
      saveFile(draftName(), text, 'application/json').then(function (ok) { if (ok) toast('Entwurf gespeichert.'); });
      return;
    }
    var e = ENTWURF, gleich = e && e.handle && e.title === D.title;
    (gleich ? permitted(e.handle).then(function (ok) {
      if (!ok) return saveAs(text);
      // Datei verschoben oder gelöscht: dann doch der Dialog
      return writeHandle(e.handle, text).then(function () { return e.handle.name; }, function () { return saveAs(text); });
    }) : saveAs(text)).then(function (name) {
      toast('Entwurf gespeichert: ' + name);
    }, function (err) {
      if (err && err.name === 'AbortError') return;
      toast('Der Entwurf wurde nicht gespeichert.');
    });
  }
  function loadDraft() {
    if (!fsApi()) { fileInput.click(); return; }
    var opt = { types: JSON_TYP, excludeAcceptAllOption: false };
    if (ENTWURF && ENTWURF.handle) opt.startIn = ENTWURF.handle; else opt.id = 'smue-entwurf';
    window.showOpenFilePicker(opt).then(function (a) {
      var handle = a[0];
      return handle.getFile().then(function (f) { importDraft(f, handle); });
    }, function (err) { if (!err || err.name !== 'AbortError') fileInput.click(); });
  }
  function importDraft(file, handle) {
    var rd = new FileReader();
    rd.onload = function () {
      try {
        var raw = JSON.parse(rd.result), d = cleanDraft(raw);
        if (!d) throw new Error('form');
        DOCS = cleanDocs(raw.docs); saveDocs();
        d.sample = false; D = d; problems = {}; persist(); renderSettings(); renderQuestions();
        merkeEntwurf(handle ? { handle: handle, title: D.title } : null);
        toast('Entwurf geladen' + (handle ? ': ' + handle.name : '.'));
      } catch (e) { toast('Diese Datei ist kein Smü-Entwurf.'); }
    };
    rd.readAsText(file);
  }
  function startNew() {
    dialog('Neuen Test beginnen?', [h('p', { text: D.sample ? 'Der Beispiel-Test wird geleert.' : 'Der aktuelle Entwurf wird geleert. Speichere ihn vorher, wenn du ihn noch brauchst.' })], [
      h('button', { class: 'btn', type: 'button', text: 'Abbrechen', onclick: closeDialog }),
      h('button', { class: 'btn voll', type: 'button', id: 'wirklich-neu', text: 'Leeren', onclick: function () {
        D = emptyDraft(); DOCS = []; saveDocs(); merkeEntwurf(null); problems = {}; persist(); renderSettings(); renderQuestions(); closeDialog();
        var t = document.getElementById('titel'); if (t) t.focus();
      } })]);
  }

  /* ---------- Bilder: Datei wählen, ziehen, einfügen ---------- */
  var bildInput = document.getElementById('datei-bild');
  bildInput.addEventListener('change', function () { if (bildInput.files[0] && imageFor) addImage(imageFor, bildInput.files[0]); bildInput.value = ''; });
  function questionAt(el) {
    var sec = el && el.closest ? el.closest('section[id^="frage-"]') : null;
    return sec ? D.questions.filter(function (q) { return 'frage-' + q.id === sec.id; })[0] : null;
  }
  document.getElementById('fragen').addEventListener('dragover', function (e) { if (questionAt(e.target)) e.preventDefault(); });
  document.getElementById('fragen').addEventListener('drop', function (e) {
    var q = questionAt(e.target), f = e.dataTransfer && e.dataTransfer.files[0];
    if (q && f) { e.preventDefault(); addImage(q, f); }
  });
  document.addEventListener('paste', function (e) {
    var q = questionAt(document.activeElement), items = e.clipboardData ? e.clipboardData.files : [];
    if (q && items[0] && /^image\//.test(items[0].type)) { e.preventDefault(); addImage(q, items[0]); }
  });

  /* ---------- Abgaben prüfen ---------- */
  var K = null, rows = [];
  var LABEL = { echt: 'echt', auffaellig: 'auffällig', veraendert: 'verändert', ohne: 'nicht prüfbar', fremd: 'anderer Test' };
  function zeit(ms) { return new Date(ms).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); }
  function logText(e) {
    if (e.type === 'switch') return zeit(e.at) + (e.q ? ' Frage ' + e.q + ': ' : ': ') + 'Testfenster verlassen' + (e.back ? ' bis ' + zeit(e.back) : '');
    return zeit(e.at) + (e.q ? ' Frage ' + e.q + ': ' : ': ') + e.text;
  }
  function renderCheck() {
    document.getElementById('pruef-kontrolle').textContent = K ? 'Geladen: ' + K.title + (K.cls ? ', Klasse ' + K.cls : '') : 'Noch keine Kontrolldatei geladen.';
    document.getElementById('knopf-pdf').disabled = !K;
    var box = document.getElementById('pruef-liste');
    box.textContent = '';
    if (!rows.length) return;
    var names = {};
    rows.forEach(function (r) { var k = r.name.trim().toLowerCase(); if (k) names[k] = (names[k] || 0) + 1; });
    var ok = rows.filter(function (r) { return r.status === 'echt'; }).length;
    box.append(h('p', { class: 'hinweis', id: 'pruef-summe', text: rows.length + (rows.length === 1 ? ' Abgabe' : ' Abgaben') + ', davon ' + ok + ' echt.' }));
    if (rows.some(function (r) { return r.fragen; })) box.append(h('div', { class: 'zeile' }, [
      h('button', { class: 'btn klein', type: 'button', id: 'knopf-auswertung', text: 'Einzelauswertung drucken', onclick: drucken }),
      h('span', { class: 'hinweis', text: 'Alle Abgaben mit jeder Frage, Antwort und Punkten, je Schüler eine Seite. Im Druckdialog auch „Als PDF speichern“.' })]));
    box.append(h('div', { class: 'tabelle' }, [h('table', {}, [
      h('thead', {}, [h('tr', {}, ['Datei', 'Name', 'Punkte', 'Note', 'Status', 'Antworten', 'Protokoll'].map(function (t) { return h('th', { text: t }); }))]),
      h('tbody', {}, rows.map(function (r) {
        var notes = r.hinweise.slice();
        if (names[r.name.trim().toLowerCase()] > 1) notes.push('Mehrere Abgaben mit diesem Namen.');
        return h('tr', { 'data-status': r.status }, [
          h('td', { class: 'umbruch', text: r.datei }), h('td', { class: 'umbruch', text: r.name || '–' }),
          h('td', { text: r.earned === null ? '–' : C.fmt(r.earned) + ' von ' + C.fmt(r.max) }),
          h('td', { text: r.note ? String(r.note.nr) : '–' }),
          h('td', {}, [h('b', { class: 'status ' + r.status, text: LABEL[r.status] })].concat(r.bestaetigt ? [h('div', { class: 'hinweis bestaetigt', text: 'Mit Lehrer-Code bestätigt um ' + zeit(r.bestaetigt) })] : [], notes.map(function (t) { return h('div', { class: 'hinweis', text: t }); }))),
          h('td', {}, r.fragen ? [h('details', { class: 'antworten' }, [h('summary', { text: r.fragen.length + ' Fragen' }), fragenTabelle(r)])] : [h('span', { text: '–' })]),
          h('td', {}, r.log.length ? [h('details', { class: 'protokoll' }, [h('summary', { text: r.log.length + (r.log.length === 1 ? ' Eintrag' : ' Einträge') }),
            h('ul', {}, r.log.map(function (e) { return h('li', { text: logText(e) }); }))])] : [h('span', { text: 'keine' })])]);
      }))])]));
  }
  /* Einzelauswertung aus den Prüfdaten: auch wenn das Schüler-PDF nur eine Abgabebestätigung ist */
  var MARKE = { full: '✓', partial: '±', wrong: '✗', empty: '✗', revealed: '–', offen: '?' };
  function pyText(f, r) {
    var e = f.py, q = K && K.questions.filter(function (x) { return x.id === f.id; })[0];
    if (e.art === 'code') return (e.zeit ? 'Abgebrochen, der Code läuft zu lange. ' : e.abbruch ? 'Die Tests lassen sich mit diesem Code nicht ausführen. ' : '') + e.bestanden + ' von ' + e.gelaufen + ' Tests bestanden.';
    var offen = q ? (q.py.mutanten || []).filter(function (m, i) { return !e.mutanten[i]; }).map(function (m) { return m.name; }) : [];
    return 'Am Fehler ' + (e.rot ? 'rot' : 'nicht rot') + ', an der Reparatur ' + (e.gruen ? 'grün' : 'nicht grün') +
      (e.mutanten.length ? ', ' + e.mutanten.filter(Boolean).length + ' von ' + e.mutanten.length + ' Mutanten entlarvt' : '') +
      (e.rot && e.gruen && offen.length ? ' (übersieht: ' + offen.join('; ') + ')' : '') + '.';
  }
  function mcText(f) {
    var e = f.mc;
    if (!e.uebersetzt) return 'Lässt sich nicht übersetzen: ' + String(e.fehler).split('\n')[0];
    var falsch = e.punkteListe.filter(function (p) { return !p.gleich; }).map(function (p) { return p.name + (p.abweichung && p.abweichung < 8192 ? ' (' + p.abweichung + ' Pixel anders' + (p.leds === false ? ', LEDs anders' : '') + ')' : p.leds === false ? ' (LEDs anders)' : ''); });
    return (e.absturz ? 'Stürzt ab: ' + e.absturz + ' ' : '') + e.gleich + ' von ' + e.anzahl + ' Prüfpunkten stimmen' + (falsch.length ? '. Anders: ' + falsch.join('; ') : '') + '.';
  }
  function fragenTabelle(r) {
    return h('table', { class: 'einzel' }, [
      h('thead', {}, [h('tr', {}, ['', 'Frage', 'Antwort', 'Punkte'].map(function (t) { return h('th', { text: t }); }))]),
      h('tbody', {}, r.fragen.map(function (f, i) {
        return h('tr', { 'data-status': f.status }, [
          h('td', { class: 'marke ' + f.status, text: (i + 1) + ' ' + MARKE[f.status] }),
          h('td', { class: 'umbruch', text: f.prompt }),
          h('td', { class: 'umbruch' }, [h(f.type === 'python' || f.type === 'megacard' ? 'pre' : 'div', { class: f.type === 'python' || f.type === 'megacard' ? 'py-code' : '', text: f.given || 'keine Antwort' }),
            f.mc ? h('div', { class: 'py-urteil', text: mcText(f) }) : null,
            f.py ? h('div', { class: 'py-urteil', text: pyText(f, r) }) : null,
            f.py && f.py.art === 'code' && f.py.ausgabe ? h('details', { class: 'py-details' }, [h('summary', { text: 'Ausgabe der Tests' }), h('pre', { class: 'py-aus', text: f.py.ausgabe })]) : null,
            f.status !== 'full' && f.solution ? h('div', { class: 'loesung', text: 'Richtig: ' + f.solution }) : null,
            f.status === 'revealed' ? h('div', { class: 'hinweis', text: 'aufgelöst' }) : null]),
          h('td', { class: 'ziffern', text: C.fmt(f.earned) + ' / ' + C.fmt(f.max) })]);
      }))]);
  }
  function drucken() {
    var alt = document.getElementById('druck-auswertung'); if (alt) alt.remove();
    var teile = rows.filter(function (r) { return r.fragen; }).map(function (r) {
      return h('section', { class: 'druck-schueler' }, [
        h('h2', { text: r.name + (r.cls ? ' · ' + r.cls : '') }),
        h('p', { text: (K ? K.title + ' · ' : '') + C.fmt(r.earned) + ' von ' + C.fmt(r.max) + ' Punkten (' + C.fmt(r.pct) + ' %)' + (r.note ? ' · Note ' + r.note.nr : '') + ' · ' + LABEL[r.status] + ' · Datei: ' + r.datei }),
        r.hinweise.length ? h('p', { class: 'hinweis', text: r.hinweise.join(' ') }) : null,
        fragenTabelle(r)]);
    });
    var box = h('div', { id: 'druck-auswertung' }, teile);
    document.body.append(box);
    document.body.classList.add('drucke-auswertung');
    var fertig = function () { document.body.classList.remove('drucke-auswertung'); box.remove(); window.removeEventListener('afterprint', fertig); };
    window.addEventListener('afterprint', fertig);
    window.print();
  }
  function readAll(files) {
    return Promise.all(Array.prototype.map.call(files, function (f) {
      return new Promise(function (res) {
        var rd = new FileReader();
        rd.onload = function () { var r = C.pruefen(new Uint8Array(rd.result), K); r.datei = f.name; res(r); };
        rd.onerror = function () { res({ datei: f.name, status: 'ohne', hinweise: ['Die Datei konnte nicht gelesen werden.'], name: '', earned: null, note: null, log: [] }); };
        rd.readAsArrayBuffer(f);
      });
    }));
  }
  var pruefPanel = document.getElementById('pruefen');
  document.getElementById('knopf-pruefen').addEventListener('click', function () { pruefPanel.hidden = false; renderCheck(); document.getElementById('pruefen-zu').focus(); });
  document.getElementById('pruefen-zu').addEventListener('click', function () { pruefPanel.hidden = true; document.getElementById('knopf-pruefen').focus(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pruefPanel.hidden) pruefPanel.hidden = true; });
  var kInput = document.getElementById('datei-kontrolle'), pInput = document.getElementById('datei-abgaben');
  document.getElementById('knopf-kontrolle').addEventListener('click', function () { kInput.click(); });
  document.getElementById('knopf-pdf').addEventListener('click', function () { pInput.click(); });
  kInput.addEventListener('change', function () {
    var f = kInput.files[0]; if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      try {
        var k = JSON.parse(rd.result);
        if (k.art !== 'smue-kontrolle' || !Array.isArray(k.questions) || !k.secret) throw new Error('art');
      } catch (e) { document.getElementById('pruef-kontrolle').textContent = 'Das ist keine Kontrolldatei. Sie endet auf _Kontrolle.json.'; return; }
      K = null; rows = []; renderCheck();
      /* Mit Lehrer-Code: Schlüssel einmal ableiten, bevor Abgaben geprüft werden */
      var fertig = function () { K = k; renderCheck(); };
      if (!k.abgabecode) return fertig();
      document.getElementById('pruef-kontrolle').textContent = 'Kontrolldatei wird geladen …';
      C.lcSchluessel(k.abgabecode, k.lcSalz, k.lcRunden).then(function (s) { k.lcSchluessel = s; fertig(); }, fertig);
    };
    rd.readAsText(f); kInput.value = '';
  });
  pInput.addEventListener('change', function () {
    if (!K || !pInput.files.length) return;
    readAll(pInput.files).then(function (neu) {
      /* MegaCard-Aufgaben gleich nachrechnen: megasim-web läuft synchron */
      neu.forEach(function (r) { C.megacardNachtragen(r, K, window.MEGASIM); });
      rows = rows.concat(neu); renderCheck();
      /* Python-Aufgaben nacheinander ausführen, die Liste füllt sich dabei */
      neu.reduce(function (kette, r, i) {
        return kette.then(function () {
          if (!(r.fragen || []).some(function (f) { return f.type === 'python' && f.status === 'offen'; })) return;
          toast('Python-Tests werden ausgeführt: Abgabe ' + (i + 1) + ' von ' + neu.length + ' …');
          return C.pythonNachtragen(r, K, window.SMU_PYRUN.neu).then(renderCheck);
        });
      }, Promise.resolve());
    });
    pInput.value = '';
  });

  document.getElementById('knopf-erzeugen').addEventListener('click', generate);
  document.getElementById('knopf-vorschau').addEventListener('click', preview);
  document.getElementById('knopf-export').addEventListener('click', exportPdf);
  document.getElementById('knopf-speichern').addEventListener('click', exportDraft);
  document.getElementById('knopf-neu').addEventListener('click', startNew);
  document.getElementById('knopf-beispiel-neu').addEventListener('click', startNew);
  var fileInput = document.getElementById('datei-laden');
  document.getElementById('knopf-laden').addEventListener('click', loadDraft);
  fileInput.addEventListener('change', function () { if (fileInput.files[0]) importDraft(fileInput.files[0]); fileInput.value = ''; });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeDialog(); var v = document.getElementById('vorschau'); if (v) v.remove(); } });

  var pdfInput = h('input', { type: 'file', id: 'datei-unterlage', accept: 'application/pdf,.pdf,text/html,.html,.htm', multiple: true, hidden: true });
  document.body.append(pdfInput);
  pdfInput.addEventListener('change', function () {
    Array.prototype.forEach.call(pdfInput.files, function (f) {
      var rd = new FileReader();
      rd.onload = function () {
        var data = String(rd.result).replace(/^data:[^,]*,/, '');
        if (/\.html?$/i.test(f.name) || f.type === 'text/html') {
          var text = '';
          try { text = new TextDecoder().decode(Uint8Array.from(atob(data), function (c) { return c.charCodeAt(0); })); } catch (x) { text = ''; }
          if (!/<html[\s>]|<!doctype html/i.test(text)) { toast(f.name + ' ist keine HTML-Seite.'); return; }
          DOCS.push({ name: f.name.replace(/\.html?$/i, '').slice(0, 60), data: data, art: 'html' }); saveDocs(); renderSettings();
          toast('HTML-Seite hinzugefügt. Sie läuft bei Schülern abgeschottet vom Test. Nimm trotzdem nur Seiten, denen du vertraust.');
          return;
        }
        if (!/^JVBER/.test(data)) { toast(f.name + ' ist keine PDF- oder HTML-Datei.'); return; }
        DOCS.push({ name: f.name.replace(/\.pdf$/i, '').slice(0, 60), data: data }); saveDocs(); renderSettings();
      };
      rd.readAsDataURL(f);
    });
    pdfInput.value = '';
  });
  docsDb('readonly', function (s) { return s.get('docs'); }).then(function (a) { DOCS = cleanDocs(a); if (DOCS.length) renderSettings(); }, function () {});
  docsDb('readonly', function (s) { return s.get('entwurf'); }).then(function (e) { if (e && e.handle && typeof e.handle.createWritable === 'function') ENTWURF = e; }, function () {});

  /* ---------- Versionscheck beim Start ----------
     Nur in der heruntergeladenen Datei (file://), nicht online und nicht eingebettet. Fragt die Doku-Seite nach der neuesten
     geprüften Version (version.json). Ist sie neuer, erscheint oben ein Hinweis. „Jetzt aktualisieren“:
     - Chrome und Edge: Die neue Datei wird über diese Datei geschrieben (einmal im Speichern-Dialog bestätigen, danach gemerkt),
       dann lädt die Seite neu und die neue Version läuft. Entwurf und Unterlagen bleiben im Browser erhalten.
     - Andere Browser: Die neue Datei kommt in den Download-Ordner, öffnen muss man sie selbst.
     Ohne Internet passiert nichts. */
  var UPDATE_URL = 'https://hif-applications.github.io/smue_programm/';
  var VERSION = window.__SMU_VERSION || '0.0.0';
  var PROGRAMM = null; // gemerkte Programmdatei (FileSystemFileHandle)
  var HTML_TYP = [{ description: 'Smü-Programm', accept: { 'text/html': ['.html'] } }];
  function istNeuer(a, b) {
    var x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
    for (var i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
  }
  function holen(url, ms, art) {
    var ctl = window.AbortController ? new AbortController() : null;
    var t = ctl ? setTimeout(function () { ctl.abort(); }, ms) : 0;
    return fetch(url, { cache: 'no-store', signal: ctl ? ctl.signal : undefined }).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r[art]();
    }).then(function (x) { clearTimeout(t); return x; }, function (e) { clearTimeout(t); throw e; });
  }
  function dateiName() {
    try { return decodeURIComponent(location.pathname.split('/').pop()) || 'Smue-Programm.html'; } catch (e) { return 'Smue-Programm.html'; }
  }
  function updateBanner(v) {
    var b = document.getElementById('update');
    b.textContent = '';
    b.append(
      h('span', { text: 'Neue Version ' + v + ' verfügbar (du hast ' + VERSION + ').' }),
      h('span', { class: 'zeile' }, [
        h('a', { class: 'btn klein still', href: UPDATE_URL + 'changelog.html', target: '_blank', rel: 'noopener', text: 'Was ist neu?' }),
        h('button', { class: 'btn klein still', type: 'button', id: 'knopf-update-spaeter', text: 'Später', onclick: function () { b.hidden = true; } }),
        h('button', { class: 'btn klein voll', type: 'button', id: 'knopf-update', text: 'Jetzt aktualisieren', onclick: function () { aktualisieren(v); } })
      ]));
    b.hidden = false;
  }
  function aktualisieren(v) {
    persist();
    if (!fsApi()) { laden(v, null); return; }
    if (PROGRAMM) {
      // Gemerkte Datei: Erlaubnis holen (braucht den Klick), sonst wie beim ersten Mal
      permitted(PROGRAMM).then(function (ok) { if (ok) laden(v, PROGRAMM); else erklaeren(v); });
      return;
    }
    erklaeren(v);
  }
  function erklaeren(v) {
    var name = dateiName();
    dialog('Auf Version ' + v + ' aktualisieren', [
      h('p', { text: 'Im nächsten Fenster wählst du die Datei, die gerade offen ist, und bestätigst „Ersetzen“:' }),
      h('p', {}, [h('code', { text: name })]),
      h('p', { class: 'hinweis', text: 'Dann lädt das Programm die neue Version herunter, schreibt sie über diese Datei und startet neu. Dein Entwurf bleibt erhalten. Das Programm merkt sich die Datei, beim nächsten Mal geht es ohne dieses Fenster.' })
    ], [
      h('button', { class: 'btn', type: 'button', text: 'Abbrechen', onclick: closeDialog }),
      h('button', { class: 'btn voll', type: 'button', id: 'update-weiter', text: 'Datei wählen', onclick: function () {
        closeDialog();
        // Der Dialog muss direkt im Klick öffnen, daher vor dem Herunterladen
        window.showSaveFilePicker({ suggestedName: name, types: HTML_TYP, id: 'smue-programm', startIn: 'downloads' })
          .then(function (handle) { laden(v, handle); }, function (err) {
            if (!err || err.name !== 'AbortError') toast('Der Speichern-Dialog ließ sich nicht öffnen.');
          });
      } })
    ]);
  }
  function updateKnopf(an) {
    var k = document.getElementById('knopf-update');
    if (k) { k.disabled = !an; k.textContent = an ? 'Jetzt aktualisieren' : 'Wird geladen …'; }
  }
  function laden(v, handle) {
    updateKnopf(false);
    holen(UPDATE_URL + 'app/Smue-Programm.html', 180000, 'text').then(function (html) {
      // Nur eine vollständige Datei mit genau dieser Version schreiben
      if (!/^<!doctype html>/i.test(html) || html.indexOf('window.__SMU_VERSION="' + v + '"') < 0 || !/<\/html>\s*$/.test(html)) throw new Error('inhalt');
      if (!handle) return saveFile('Smue-Programm.html', html, 'text/html').then(function () {
        updateKnopf(true);
        dialog('Version ' + v + ' heruntergeladen', [
          h('p', { text: 'Die neue Datei liegt im Download-Ordner (eventuell mit einer Zahl im Namen). Öffne sie per Doppelklick und schließe dieses Fenster.' }),
          h('p', { class: 'hinweis', text: 'Speichere vorher deinen Entwurf mit „Entwurf speichern“, falls die neue Datei ihn nicht von selbst zeigt.' })
        ], [h('button', { class: 'btn voll', type: 'button', text: 'Verstanden', onclick: closeDialog })]);
      });
      return writeHandle(handle, html).then(function () {
        if (handle.name !== dateiName()) {
          updateKnopf(true);
          dialog('Version ' + v + ' gespeichert', [
            h('p', { text: 'Die neue Version liegt jetzt in „' + handle.name + '“, nicht in dieser Datei. Öffne sie per Doppelklick und schließe dieses Fenster.' })
          ], [h('button', { class: 'btn voll', type: 'button', text: 'Verstanden', onclick: closeDialog })]);
          return;
        }
        PROGRAMM = handle;
        try { sessionStorage.setItem('smue-update', v); } catch (e) { /* nur Hinweis nach dem Neustart */ }
        return docsDb('readwrite', function (s) { try { s.put(handle, 'programm'); } catch (e) { /* nicht speicherbar: beim nächsten Mal wieder wählen */ } })
          .catch(function () {}).then(function () { location.reload(); });
      });
    }).catch(function (err) {
      updateKnopf(true);
      toast(err && err.message === 'inhalt' ? 'Die neue Version kam unvollständig an. Bitte später nochmal versuchen.'
        : 'Die neue Version ließ sich nicht laden. Ist der Computer online?');
    });
  }
  function versionPruefen() {
    if (location.protocol !== 'file:') return;
    var erwartet = null;
    try { erwartet = sessionStorage.getItem('smue-update'); sessionStorage.removeItem('smue-update'); } catch (e) { /* egal */ }
    if (erwartet === VERSION) toast('Aktualisiert auf Version ' + VERSION + '.');
    else if (erwartet) {
      // Geschrieben wurde in eine andere Datei mit gleichem Namen: Datei vergessen, beim nächsten Mal neu wählen
      PROGRAMM = null; docsDb('readwrite', function (s) { s.delete('programm'); }).catch(function () {});
      dialog('Diese Datei ist noch die alte Version', [
        h('p', { text: 'Version ' + erwartet + ' wurde in eine andere Datei namens „' + dateiName() + '“ gespeichert, zum Beispiel in einem anderen Ordner. Öffne diese per Doppelklick oder aktualisiere nochmal und wähle genau diese Datei.' })
      ], [h('button', { class: 'btn voll', type: 'button', text: 'Verstanden', onclick: closeDialog })]);
    }
    holen(UPDATE_URL + 'version.json', 8000, 'json').then(function (d) {
      if (d && /^\d+\.\d+\.\d+$/.test(d.version) && istNeuer(d.version, VERSION)) updateBanner(d.version);
    }).catch(function () { /* offline: kein Hinweis */ });
  }
  docsDb('readonly', function (s) { return s.get('programm'); }).then(function (p) {
    if (p && typeof p.createWritable === 'function') PROGRAMM = p;
  }, function () {}).then(versionPruefen);

  renderSettings(); renderAdd(); renderQuestions();
  window.SMU_HILFE.init();
  /* Die Kopfleiste kann umbrechen; die Seitenleiste richtet sich nach ihrer echten Höhe */
  var kopf = document.querySelector('.oben');
  var setKopf = function () { document.documentElement.style.setProperty('--kopf', kopf.offsetHeight + 'px'); };
  setKopf();
  if (window.ResizeObserver) new ResizeObserver(setKopf).observe(kopf); else window.addEventListener('resize', setKopf);
  var guide = document.getElementById('anleitung'), guideBack = null;
  function closeGuide() { guide.hidden = true; if (guideBack) guideBack.focus(); }
  document.getElementById('knopf-anleitung').addEventListener('click', function (e) {
    guideBack = e.currentTarget; guide.hidden = false; document.getElementById('anleitung-zu').focus();
  });
  document.getElementById('anleitung-zu').addEventListener('click', closeGuide);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !guide.hidden) closeGuide(); });
})();
