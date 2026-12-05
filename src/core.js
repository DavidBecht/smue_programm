/* Gemeinsame Logik: Kontrolle der Antworten, Verschleierung der Fragen. */
(function (root) {
  'use strict';

  function roundHalf(x) { return Math.round(x * 2 + 1e-9) / 2; }
  function fmt(n) { return String(n).replace('.', ','); }
  /* Teilpunkte: Die volle Punktzahl gibt es nur, wenn alles stimmt. Sonst bleibt mindestens ein halber Punkt Abstand. */
  function partialPoints(ratio, max, complete) {
    if (complete) return max;
    return Math.min(roundHalf(Math.max(0, ratio) * max), Math.max(0, max - 0.5));
  }

  function norm(s, cs) {
    var t = String(s == null ? '' : s).normalize('NFC')
      .replace(/[‘’ʼ]/g, "'")
      .replace(/[‐-―−]/g, '-')
      .trim().replace(/\s+/g, ' ');
    return cs ? t : t.toLocaleLowerCase('de');
  }

  function lev(a, b) {
    if (Math.abs(a.length - b.length) > 1) return 2;
    var prev = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      var cur = [i];
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[b.length];
  }

  /* Lösungen mit Typ: Verglichen wird der Wert, nicht der Text.
     bin:1001000   binär; führende Nullen, Leerzeichen, 0b und ₂ sind egal
     bin7:1001000  binär mit mindestens 7 Stellen (mehr nur mit führenden Nullen)
     hex:U+2605    hex; U+, 0x, #, h, ₁₆ und Gruppen sind egal, lange Bitmuster (ab 8 Stellen) zählen auch
     dez:104       Dezimalzahl, auch mit „Byte“ dahinter oder als Bitmuster ab 8 Stellen
     bytes:E2 86 92  Bytefolge in hex oder binär (ganze Bytes), führende Null-Bytes zählen mit
     Angezeigt wird nur der Teil nach dem Doppelpunkt. */
  var TYP = /^(bin\d{0,2}|hex|dez|bytes)\s*:\s*/i, BASIS = { bin: 2, hex: 16, dez: 10 };
  function typed(acc) {
    var s = String(acc == null ? '' : acc).trim(), m = TYP.exec(s);
    if (!m) return null;
    var art = m[1].toLowerCase(), b = /^bin(\d+)$/.exec(art);
    return { art: b ? 'bin' : art, breite: b ? Number(b[1]) : 0, wert: s.slice(m[0].length).trim() };
  }
  function showSolution(acc) { var t = typed(acc); return t ? t.wert : String(acc); }
  function zerlege(s, art) {
    var t = norm(s, false).replace(/[\s_'\-–.]/g, ''), base = 0, m;
    if (art === 'dez' || art === 'bytes') t = t.replace(/(bytes?|bits?)$/, '');
    if ((m = /(₂|₁₆|₁₀)$/.exec(t))) { base = { '₂': 2, '₁₆': 16, '₁₀': 10 }[m[1]]; t = t.slice(0, -m[1].length); }
    if (/^(0x|u\+|#)/.test(t)) { base = 16; t = t.replace(/0x|u\+/g, '').replace(/^#/, ''); }
    else if (/^0b/.test(t)) { base = 2; t = t.replace(/0b/g, ''); }
    else if (!base && /^[0-9a-f]+h$/.test(t)) { base = 16; t = t.slice(0, -1); }
    return { d: t, base: base };
  }
  function zuBin(d, base) {
    if (!d) return null;
    if (base === 2) return /^[01]+$/.test(d) ? d : null;
    if (base === 16) return /^[0-9a-f]+$/.test(d) ? d.split('').map(function (c) { return ('000' + parseInt(c, 16).toString(2)).slice(-4); }).join('') : null;
    if (base === 10) return /^\d{1,15}$/.test(d) ? Number(d).toString(2) : null;
    return null;
  }
  function ohneNull(b) { return b.replace(/^0+/, '') || '0'; }
  function binHex(b) { var out = ''; for (var i = 0; i < b.length; i += 4) out += parseInt(b.slice(i, i + 4), 2).toString(16); return out; }
  function bytesLesarten(z) {
    var out = [];
    if ((z.base === 2 || !z.base) && /^[01]+$/.test(z.d) && z.d.length % 8 === 0) out.push(binHex(z.d));
    if ((z.base === 16 || !z.base) && /^[0-9a-f]+$/.test(z.d) && z.d.length % 2 === 0) out.push(z.d);
    return out;
  }
  function wertGleich(given, t) {
    var g = zerlege(given, t.art), soll = zerlege(t.wert, t.art);
    if (!g.d) return false;
    if (t.art === 'bytes') {
      var s = bytesLesarten(soll)[0];
      return !!s && bytesLesarten(g).indexOf(s) >= 0;
    }
    var sb = zuBin(soll.d, soll.base || BASIS[t.art]);
    if (sb === null) return false;
    sb = ohneNull(sb);
    var basen = g.base ? [g.base] : [BASIS[t.art]];
    if (!g.base && t.art !== 'bin' && /^[01]{8,}$/.test(g.d)) basen.push(2);
    return basen.some(function (b) {
      var x = zuBin(g.d, b);
      return x !== null && ohneNull(x) === sb && (!t.breite || b !== 2 || x.length >= t.breite);
    });
  }

  /* Für den Editor: Ist eine Lösung mit Typ gültig, und welche Schreibweisen gelten als richtig? */
  function gruppe(s, n) { var out = []; for (var i = s.length; i > 0; i -= n) out.unshift(s.slice(Math.max(0, i - n), i)); return out.join(' '); }
  function loesungInfo(acc) {
    var t = typed(acc);
    if (!t) return null;
    var r = { art: t.art, breite: t.breite, fehler: '', warnung: '', gilt: [] }, z = zerlege(t.wert, t.art);
    if (!z.d) { r.fehler = 'Nach dem Doppelpunkt fehlt der Wert.'; return r; }
    if (t.art === 'bytes') {
      var hx = bytesLesarten(z)[0];
      if (!hx) { r.fehler = 'Keine ganzen Bytes: hex mit 2 Stellen je Byte (E2 86 92) oder binär mit 8 Bit je Byte.'; return r; }
      if (z.base !== 16 && /^[01]+$/.test(z.d) && z.d.length % 8) r.warnung = 'Wird als hex gelesen: ' + gruppe(hx.toUpperCase(), 2) + '. Für ein Bitmuster nimm bin:.';
      var bin = zuBin(hx, 16);
      r.gilt = [gruppe(hx.toUpperCase(), 2), hx.toUpperCase(), gruppe(bin, 8)];
      return r;
    }
    var b = zuBin(z.d, z.base || BASIS[t.art]);
    if (b === null) {
      r.fehler = { bin: 'Binär sind nur 0 und 1 erlaubt.', hex: 'Hex sind nur 0–9 und A–F erlaubt.', dez: 'Dezimal sind nur die Ziffern 0–9 erlaubt.' }[t.art];
      return r;
    }
    b = ohneNull(b);
    var voll = b.length < t.breite ? ('0'.repeat(t.breite) + b).slice(-t.breite) : b,
      h4 = ('000' + b).slice(-Math.ceil(b.length / 4) * 4), hx2 = binHex(h4).replace(/^0+(?=.)/, '').toUpperCase();
    var nibbles = gruppe(('000' + voll).slice(-Math.ceil(voll.length / 4) * 4), 4);
    if (t.art === 'bin') r.gilt = [voll, nibbles, '0b' + voll];
    else if (t.art === 'hex') r.gilt = [hx2, '0x' + hx2, hx2 + 'h'].concat(b.length >= 8 ? [nibbles] : []);
    else r.gilt = [String(parseInt(b, 2)), '0x' + hx2].concat([('0000000' + b).slice(-Math.max(8, b.length))]);
    if (t.breite) r.gilt.push('mind. ' + t.breite + ' Stellen');
    r.gilt = r.gilt.filter(function (x, i, a) { return a.indexOf(x) === i; });
    return r;
  }

  function textMatches(given, accepted, opt) {
    var g = norm(given, opt.caseSensitive);
    if (!g) return false;
    return accepted.some(function (a) {
      var t = typed(a);
      if (t) return wertGleich(given, t);
      var x = norm(a, opt.caseSensitive);
      if (!x) return false;
      if (x === g) return true;
      return !!opt.typo && x.length >= 5 && lev(x, g) <= 1;
    });
  }

  function parseNum(raw, unit) {
    var s = String(raw == null ? '' : raw).trim().replace(/−/g, '-');
    if (unit) {
      var u = String(unit).trim();
      if (u && s.toLowerCase().slice(-u.length) === u.toLowerCase()) s = s.slice(0, -u.length);
    }
    s = s.replace(/[\s'  ]/g, '').replace(/^\+/, '');
    var fr = s.match(/^(-?\d+)\/(\d+)$/);
    if (fr) return +fr[2] === 0 ? NaN : +fr[1] / +fr[2];
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '');
    s = s.replace(',', '.');
    if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
    return Number(s);
  }

  /* 1.234 kann 1234 oder 1,234 heißen; beide Lesarten gelten */
  function numReadings(raw, unit) {
    var first = parseNum(raw, unit), out = isNaN(first) ? [] : [first];
    var s = String(raw == null ? '' : raw).trim().replace(/\u2212/g, '-');
    if (unit) {
      var u = String(unit).trim();
      if (u && s.toLowerCase().slice(-u.length) === u.toLowerCase()) s = s.slice(0, -u.length).trim();
    }
    if (/^[+-]?\d{1,3}\.\d{3}$/.test(s)) out.push(Number(s));
    return out;
  }

  /* Lückentext zerlegen: "Die {Antwort|Alternative} ist" -> Text und Lücken im Wechsel */
  function parseCloze(text) {
    var parts = [], re = /\{([^{}]+)\}/g, last = 0, m;
    text = String(text || '');
    while ((m = re.exec(text))) {
      if (m.index > last) parts.push({ t: text.slice(last, m.index) });
      var all = m[1].split('|').map(function (x) { return x.trim(); }).filter(Boolean);
      var isWrong = function (x) { return x.charAt(0) === '~'; };
      parts.push({
        gap: all.filter(function (x) { return !isWrong(x); }),
        wrong: all.filter(isWrong).map(function (x) { return x.slice(1).trim(); }).filter(Boolean)
      });
      last = m.index + m[0].length;
    }
    if (last < text.length) parts.push({ t: text.slice(last) });
    return parts;
  }
  function gapsOf(q) { return parseCloze(q.prompt).filter(function (p) { return p.gap; }); }

  /* Tabelle: Zellen mit fill:true füllen Schüler aus; t enthält dort die Lösungen, getrennt mit | */
  function tableGaps(q) {
    var out = [];
    ((q.table && q.table.rows) || []).forEach(function (row, r) {
      row.forEach(function (cell, c) {
        if (cell && cell.fill) out.push({ r: r, c: c, acc: String(cell.t || '').split('|').map(function (x) { return x.trim(); }).filter(Boolean) });
      });
    });
    return out;
  }
  function tableChoices(q) {
    return String(q.choices || '').split(/[,;]/).map(function (x) { return x.trim(); }).filter(Boolean);
  }

  /* Auswahlliste: erste richtige Antwort plus falsche, alphabetisch, damit die Reihenfolge nichts verrät */
  function choiceList(correct, wrong) {
    var seen = {}, out = [];
    (correct.length ? [showSolution(correct[0])] : []).concat(wrong).forEach(function (x) {
      var k = norm(x, true);
      if (k && !seen[k]) { seen[k] = 1; out.push(x); }
    });
    return out.sort(function (a, b) { return a.localeCompare(b, 'de'); });
  }

  function maxPoints(q) { return Number(q.points) || 0; }

  /* Python-Aufgaben: Mehrere Dateien stehen in einem Text, jede beginnt mit "# === datei: pfad/name.py ===" */
  var PY_KOPF = /^#\s*===\s*datei:\s*(.+?)\s*===\s*$/i;
  function pyDateien(text) {
    var out = {}, name = null, zeilen = [];
    function ende() { if (name) out[name] = zeilen.join('\n').replace(/\n*$/, '\n'); zeilen = []; }
    String(text || '').replace(/\r\n?/g, '\n').split('\n').forEach(function (z) {
      var m = PY_KOPF.exec(z);
      if (m) { ende(); name = m[1]; } else zeilen.push(z);
    });
    ende();
    return out;
  }
  /* Binäre Dateien einer Aufgabe (Bilder, Daten): [{ name, b64 }]. Sie liegen beim Ausführen neben dem Code. */
  function pyAnhangName(n) {
    var t = String(n || '').trim().replace(/\\/g, '/').split('/').filter(function (x) { return x && x !== '.' && x !== '..'; }).join('/');
    return /^[\w\-./ ]+$/.test(t) && !/\.py$/i.test(t) ? t : '';
  }
  function pyMitAnhang(q, d) {
    (q.py.anhang || []).forEach(function (a) { var n = pyAnhangName(a.name); if (n && !(n in d)) d[n] = { b64: String(a.b64 || '') }; });
    return d;
  }
  /* Eine Version (Reparatur oder Mutant) ersetzt nur die Dateien, die sie nennt */
  function pyVersion(q, text) {
    var d = pyDateien(q.py.dateien), n = pyDateien(text);
    Object.keys(n).forEach(function (k) { d[k] = n[k]; });
    return pyMitAnhang(q, d);
  }
  /* Zwei Arten: 'test' (Schüler schreiben einen Unit-Test gegen fehlerhaften Code) und
     'code' (Schüler schreiben Code, die Tests der Lehrkraft prüfen ihn). Ältere Entwürfe kennen nur 'test'. */
  function pyArt(q) { return q && q.py && q.py.art === 'code' ? 'code' : 'test'; }
  function pyName(n) {
    var t = String(n || '').trim().replace(/\\/g, '/').split('/').filter(function (x) { return x && x !== '.' && x !== '..'; }).join('/');
    return /^[A-Za-z_][\w\-/]*\.py$/.test(t) ? t : '';
  }
  /* Die Datei, die Schüler bearbeiten, und (bei Code-Aufgaben) wie die Tests heißen, wenn Schüler sie sehen */
  function pyEigene(q) { return pyArt(q) === 'code' ? pyName(q.py.datei) || 'loesung.py' : 'test.py'; }
  function pyTestName(q) { return 'test_' + pyEigene(q).split('/').pop(); }
  function pyCodeDateien(q, code) { var d = pyDateien(q.py.dateien); d[pyEigene(q)] = String(code == null ? '' : code); return pyMitAnhang(q, d); }
  /* Code-Aufgabe: Anteil der bestandenen Tests; volle Punkte nur, wenn alle bestehen */
  function pyCodePunkte(q, e) {
    if (e.abbruch || !e.gelaufen) return 0;
    return partialPoints(e.bestanden / e.gelaufen, maxPoints(q), e.bestanden === e.gelaufen);
  }
  function pyMutantenPunkte(q) {
    var max = maxPoints(q), n = (q.py.mutanten || []).length, a = Number(q.py.anteil);
    return n ? Math.max(0, Math.min(max, isNaN(a) ? max / 2 : a)) : 0;
  }
  /* Punkte wie in der Einsatzzentrale: Der Test muss am fehlerhaften Code rot und an der Reparatur grün sein,
     sonst 0. Jeder Mutant, den er nicht entlarvt, kostet seinen Anteil an den Mutantenpunkten. */
  function pyPunkte(q, e) {
    var max = maxPoints(q), anteil = pyMutantenPunkte(q), n = (q.py.mutanten || []).length;
    if (!e.rot || !e.gruen) return 0;
    var k = e.mutanten.filter(Boolean).length;
    /* Anteil 0: Mutanten zählen nicht, ein übersehener kostet also auch keinen halben Punkt */
    if (k >= n || anteil <= 0) return max;
    return Math.min(roundHalf(max - anteil + anteil * k / n), Math.max(0, max - 0.5));
  }
  function pyRot(r) { return !r.zeit && (r.abbruch || r.fehlgeschlagen > 0); }
  function pyGruen(r) { return !r.abbruch && r.gelaufen > 0 && r.fehlgeschlagen === 0; }
  /* lauf(dateien, test) führt Python aus. Liefert, was der Test an jeder Version zeigt, und die Punkte. */
  function pyPruefen(q, test, lauf) {
    if (pyArt(q) === 'code') {
      /* test ist hier der Code der Schüler; geprüft wird mit den Tests der Lehrkraft */
      return lauf(pyCodeDateien(q, test), String(q.py.tests || '')).then(function (r) {
        var x = { art: 'code', gelaufen: r.gelaufen, bestanden: r.abbruch ? 0 : Math.max(0, r.gelaufen - r.fehlgeschlagen), abbruch: !!r.abbruch, zeit: !!r.zeit, ausgabe: r.ausgabe };
        x.punkte = pyCodePunkte(q, x);
        return x;
      });
    }
    var e = { rot: false, gruen: false, mutanten: [], ausgabe: '' };
    return lauf(pyMitAnhang(q, pyDateien(q.py.dateien)), test).then(function (r) {
      e.rot = pyRot(r) && r.fehlgeschlagen > 0; e.ausgabe = r.ausgabe;
      return lauf(pyVersion(q, q.py.fix), test);
    }).then(function (r) {
      e.gruen = pyGruen(r); e.fixAusgabe = r.ausgabe;
      return (q.py.mutanten || []).reduce(function (kette, m) {
        return kette.then(function () {
          /* ein Mutant ist entlarvt, wenn der Test an ihm scheitert (auch durch Zeitüberschreitung) */
          return lauf(pyVersion(q, m.dateien), test).then(function (x) { e.mutanten.push(!pyGruen(x)); });
        });
      }, Promise.resolve());
    }).then(function () { e.punkte = pyPunkte(q, e); return e; });
  }

  /* ---------- MegaCard-Aufgaben (C): Schüler schreiben main.c, megasim-web (MEGASIM) führt es aus ----------
     q.mc = { start, dateien, muster, ablauf, soll: [{ name, zeit, bild, portc }], leds, zeigen, punkteZeigen, vervoll }
     dateien: vorgegebene Dateien in einem Text, jede beginnt mit "// === datei: pfad/name.c ===".
     ablauf: je Zeile "Zeit Aktion", z. B. "0.5 prüfen Start", "1 S0 drücken", "1.2 S0 loslassen", "2 poti 512".
     soll: was die Musterlösung an jedem Prüfpunkt zeigt (Bildspeicher Base64, 1024 Byte), vom Lehrer-Programm erzeugt. */
  var MC_KOPF = /^\/\/\s*===\s*datei:\s*(.+?)\s*===\s*$/i;
  function mcDateien(text) {
    var out = {}, name = null, zeilen = [];
    function ende() { if (name) out[name] = zeilen.join('\n').replace(/\n*$/, '\n'); zeilen = []; }
    String(text || '').replace(/\r\n?/g, '\n').split('\n').forEach(function (z) {
      var m = MC_KOPF.exec(z);
      if (m) { ende(); name = m[1].replace(/\\/g, '/').replace(/^\/+/, ''); } else zeilen.push(z);
    });
    ende();
    return out;
  }
  function mcProjekt(q, code) { var d = mcDateien(q.mc.dateien); d['main.c'] = String(code == null ? '' : code); return d; }
  function mcAblauf(text) {
    var r = { schritte: [], namen: [], bis: 0, fehler: [] };
    String(text || '').replace(/\r\n?/g, '\n').split('\n').forEach(function (roh, i) {
      var z = roh.replace(/#.*$/, '').trim();
      if (!z) return;
      var m = /^(\d+(?:[.,]\d+)?)\s*s?\s+(.*)$/.exec(z), was = m ? m[2].trim() : '', zeit = m ? Number(m[1].replace(',', '.')) : NaN, t;
      if (!m || !(zeit >= 0) || zeit > 60) { r.fehler.push('Zeile ' + (i + 1) + ': Am Anfang steht die Zeit in Sekunden (0 bis 60), z. B. „1.5 S0 drücken“.'); return; }
      if ((t = /^pr(ü|ue)fen\b\s*(.*)$/i.exec(was))) {
        var name = t[2].trim() || 'Prüfpunkt ' + (r.namen.length + 1);
        if (r.namen.indexOf(name) >= 0) { r.fehler.push('Zeile ' + (i + 1) + ': Den Prüfpunkt „' + name + '“ gibt es schon.'); return; }
        r.namen.push(name); r.schritte.push({ zeit: zeit, pruefen: name });
      } else if ((t = /^S([0-3])\s+(dr(ü|ue)cken|loslassen|los)$/i.exec(was))) {
        r.schritte.push({ zeit: zeit, taste: Number(t[1]), gedrueckt: /^dr/i.test(t[2]) });
      } else if ((t = /^poti\s+(\d+)$/i.exec(was)) && Number(t[1]) <= 1023) {
        r.schritte.push({ zeit: zeit, poti: Number(t[1]) });
      } else { r.fehler.push('Zeile ' + (i + 1) + ': „' + was + '“ verstehe ich nicht. Möglich: prüfen [Name], S0 drücken, S0 loslassen, poti 0 bis 1023.'); return; }
      r.bis = Math.max(r.bis, zeit);
    });
    if (!r.namen.length && !r.fehler.length) r.fehler.push('Es fehlt mindestens eine Zeile mit „prüfen“, z. B. „1 prüfen“.');
    return r;
  }
  function mcB64(bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s); }
  function mcBytes(b64) { var s = atob(String(b64 || '')), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  function mcAbweichung(a, b) {
    var n = 0;
    for (var i = 0; i < 1024; i++) for (var x = (a[i] ^ b[i]) & 255; x; x &= x - 1) n++;
    return n;
  }
  /* Führt code mit den vorgegebenen Dateien aus und vergleicht jeden Prüfpunkt mit der Musterlösung.
     M = MEGASIM (megasim-web). Synchron: Übersetzen und virtuelle Zeit brauchen keine Wartezeit. */
  function mcLauf(q, code, M) {
    var a = mcAblauf(q.mc.ablauf), u = M.uebersetzen(mcProjekt(q, code));
    if (!u.ok) return { uebersetzt: false, fehler: u.fehler, meldungen: u.meldungen, ergebnisse: [] };
    var e = M.ablauf(u.wasm, { schritte: a.schritte, bis: a.bis });
    return { uebersetzt: true, absturz: e.fehler || '', ergebnisse: e.pruefungen.map(function (p) { return { name: p.name, zeit: p.zeit, bild: p.bild, portc: p.portc }; }) };
  }
  function mcPruefen(q, code, M) {
    var l = mcLauf(q, code, M), soll = q.mc.soll || [], max = maxPoints(q);
    var x = { uebersetzt: l.uebersetzt, fehler: l.fehler || '', meldungen: l.meldungen || [], absturz: l.absturz || '', punkte: 0, gleich: 0, anzahl: soll.length, punkteListe: [] };
    soll.forEach(function (s) {
      var ist = l.ergebnisse.filter(function (p) { return p.name === s.name; })[0];
      var bild = ist ? mcAbweichung(ist.bild, mcBytes(s.bild)) : 1024 * 8, leds = !q.mc.leds || (ist && ist.portc === s.portc);
      var ok = !!ist && bild === 0 && leds;
      if (ok) x.gleich++;
      x.punkteListe.push({ name: s.name, gleich: ok, abweichung: bild, leds: q.mc.leds ? !!(ist && ist.portc === s.portc) : null, ist: ist ? mcB64(ist.bild) : '', portc: ist ? ist.portc : null });
    });
    x.punkte = x.anzahl && l.uebersetzt ? partialPoints(x.gleich / x.anzahl, max, x.gleich === x.anzahl) : 0;
    return x;
  }
  /* Nach pruefen(): rechnet MegaCard-Antworten mit megasim-web nach (synchron) */
  function megacardNachtragen(r, K, M) {
    var offen = (r.fragen || []).filter(function (f) { return f.type === 'megacard' && f.status === 'offen'; });
    if (!offen.length) return r;
    if (!M) { r.note = null; r.hinweise.push('Die MegaCard-Aufgaben konnten nicht ausgeführt werden: Der Simulator fehlt.'); return r; }
    offen.forEach(function (f) {
      var q = K.questions.filter(function (x) { return x.id === f.id; })[0], e = mcPruefen(q, String(f.antwort), M);
      f.mc = e; f.earned = e.punkte; f.status = e.punkte >= f.max ? 'full' : e.punkte > 0 ? 'partial' : 'wrong';
      var alt = r.pyAngezeigt && r.pyAngezeigt[f.id];
      if (typeof alt === 'number' && Math.abs(alt - e.punkte) > 1e-9) r.hinweise.push('Frage ' + (r.fragen.indexOf(f) + 1) + ' (MegaCard): Im Schüler-PDF standen ' + fmt(alt) + ' Punkte, nachgerechnet sind es ' + fmt(e.punkte) + '. Es gilt der nachgerechnete Wert.');
    });
    if (!(r.fragen || []).some(function (f) { return f.status === 'offen'; })) {
      r.earned = r.fragen.reduce(function (s, f) { return s + f.earned; }, 0);
      r.pct = r.max ? Math.floor(r.earned / r.max * 1000 + 1e-6) / 10 : 0;
      r.note = r.status === 'fremd' ? null : gradeLabel(r.pct, K.grading);
    }
    return r;
  }

  /* ---------- Markdown für Fragetexte: eine kleine Auswahl, HTML bleibt Text ----------
     Absätze (jeder Zeilenumbruch bleibt), # Überschriften, - und 1. Listen, > Zitate, ``` Codeblöcke ```,
     | Tabellen |, --- Linie, **fett**, *kursiv*, `Code`. Unterstriche bleiben Text, damit __init__ stehen bleibt.
     \ vor einem Zeichen nimmt ihm die Bedeutung. */
  var MD_INLINE = /\\([\\`*#|>+\-.!_~\[\]()])|(`+)([\s\S]+?)\2(?!`)|\*\*([^\s*](?:[\s\S]*?[^\s])?)\*\*|\*([^\s*](?:[^*\n]*?[^\s*])?)\*/g;
  function mdInline(s) {
    var out = [], last = 0, m, re = new RegExp(MD_INLINE.source, 'g');
    s = String(s);
    while ((m = re.exec(s))) {
      if (m.index > last) out.push({ t: s.slice(last, m.index) });
      if (m[1] !== undefined) out.push({ t: m[1] });
      else if (m[2]) out.push({ code: m[3].replace(/^ (.*\S.*) $/, '$1') });
      else if (m[4] !== undefined) out.push({ b: mdInline(m[4]) });
      else out.push({ i: mdInline(m[5]) });
      last = re.lastIndex;
    }
    if (last < s.length) out.push({ t: s.slice(last) });
    return out;
  }
  function mdZeilen(zeilen) {
    var r = [];
    zeilen.forEach(function (l, k) { if (k) r.push({ br: true }); r = r.concat(mdInline(l.replace(/^\s+/, '').replace(/\s+$/, ''))); });
    return r;
  }
  function mdBloecke(text) {
    var z = String(text || '').replace(/\r\n?/g, '\n').split('\n'), out = [], i = 0, m;
    var ZAUN = /^\s{0,3}(`{3,}|~{3,})\s*([\w+#.-]*)\s*$/, KOPF = /^\s{0,3}(#{1,4})\s+(.*?)\s*#*\s*$/, LINIE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
    var LISTE = /^\s{0,3}([-*•+])\s+(.*)$/, NUM = /^\s{0,3}(\d{1,9})[.)]\s+(.*)$/, ZITAT = /^\s{0,3}>\s?(.*)$/;
    var TRENN = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
    function tabelle(k) { return /^\s*\|/.test(z[k]) && k + 1 < z.length && TRENN.test(z[k + 1]); }
    function zellen(l) {
      return l.trim().replace(/\\\|/g, '\u0000').replace(/^\|/, '').replace(/\|$/, '').split('|').map(function (c) { return mdInline(c.trim().replace(/\u0000/g, '\\|')); });
    }
    function neuerBlock(k) { var l = z[k]; return /^\s*$/.test(l) || ZAUN.test(l) || KOPF.test(l) || LINIE.test(l) || LISTE.test(l) || NUM.test(l) || ZITAT.test(l) || tabelle(k); }
    while (i < z.length) {
      var l = z[i];
      if (/^\s*$/.test(l)) { i++; continue; }
      if ((m = ZAUN.exec(l))) {
        var ende = new RegExp('^\\s{0,3}' + (m[1][0] === '`' ? '`' : '~') + '{' + m[1].length + ',}\\s*$'), code = [];
        for (i++; i < z.length && !ende.test(z[i]); i++) code.push(z[i]);
        i++;
        out.push({ art: 'code', sprache: m[2].toLowerCase(), text: code.join('\n') });
        continue;
      }
      if (LINIE.test(l)) { out.push({ art: 'linie' }); i++; continue; }
      if ((m = KOPF.exec(l))) { out.push({ art: 'kopf', stufe: m[1].length, inhalt: mdInline(m[2]) }); i++; continue; }
      if (ZITAT.test(l)) {
        var zitat = [];
        for (; i < z.length && (m = ZITAT.exec(z[i])); i++) zitat.push(m[1]);
        out.push({ art: 'zitat', kinder: mdBloecke(zitat.join('\n')) });
        continue;
      }
      if (LISTE.test(l) || NUM.test(l)) {
        var nummern = !LISTE.test(l), RE = nummern ? NUM : LISTE, punkte = [];
        var start = nummern ? parseInt(NUM.exec(l)[1], 10) : 1;
        for (; i < z.length; i++) {
          if ((m = RE.exec(z[i]))) punkte.push([m[2]]);
          else if (/^\s{2,}\S/.test(z[i]) && !LISTE.test(z[i]) && !NUM.test(z[i])) punkte[punkte.length - 1].push(z[i]);
          else break;
        }
        out.push({ art: nummern ? 'nummern' : 'liste', start: start, punkte: punkte.map(mdZeilen) });
        continue;
      }
      if (tabelle(i)) {
        var kopf = zellen(z[i]), zeilen = [];
        for (i += 2; i < z.length && /^\s*\|/.test(z[i]); i++) zeilen.push(zellen(z[i]));
        out.push({ art: 'tabelle', kopf: kopf, zeilen: zeilen });
        continue;
      }
      var absatz = [l];
      for (i++; i < z.length && !neuerBlock(i); i++) absatz.push(z[i]);
      out.push({ art: 'absatz', inhalt: mdZeilen(absatz) });
    }
    return out;
  }
  function mdInlineText(t) { return t.map(function (x) { return x.br ? '\n' : x.t != null ? x.t : x.code != null ? x.code : mdInlineText(x.b || x.i); }).join(''); }
  /* Als schlichter Text, z. B. fürs PDF */
  function mdText(text) {
    return mdBloecke(text).map(function block(b) {
      switch (b.art) {
        case 'code': return b.text;
        case 'linie': return '────────';
        case 'zitat': return b.kinder.map(block).join('\n\n').replace(/^/gm, '   ');
        case 'liste': return b.punkte.map(function (p) { return '• ' + mdInlineText(p); }).join('\n');
        case 'nummern': return b.punkte.map(function (p, k) { return (b.start + k) + '. ' + mdInlineText(p); }).join('\n');
        case 'tabelle': return [b.kopf].concat(b.zeilen).map(function (r) { return r.map(mdInlineText).join(' | '); }).join('\n');
        default: return mdInlineText(b.inhalt);
      }
    }).join('\n\n');
  }
  /* Als DOM-Knoten (nur createElement und Textknoten). faerben(el, code) färbt Python-Codeblöcke, wenn vorhanden. */
  function mdDom(text, faerben) {
    function el(tag, cls, kinder) {
      var e = document.createElement(tag);
      if (cls) e.className = cls;
      (kinder || []).forEach(function (k) { e.appendChild(k); });
      return e;
    }
    function inline(t) {
      return t.map(function (x) {
        if (x.br) return document.createElement('br');
        if (x.t != null) return document.createTextNode(x.t);
        if (x.code != null) { var c = el('code'); c.textContent = x.code; return c; }
        return el(x.b ? 'strong' : 'em', '', inline(x.b || x.i));
      });
    }
    function block(b) {
      switch (b.art) {
        case 'code':
          var code = el('code');
          if (faerben && /^(py|python3?|)$/.test(b.sprache)) faerben(code, b.text); else code.textContent = b.text;
          return el('pre', 'md-code', [code]);
        case 'linie': return el('hr');
        case 'kopf': return el('h' + (b.stufe + 2), 'md-kopf', inline(b.inhalt));
        case 'zitat': return el('blockquote', '', b.kinder.map(block));
        case 'liste': case 'nummern':
          var l = el(b.art === 'liste' ? 'ul' : 'ol', '', b.punkte.map(function (p) { return el('li', '', inline(p)); }));
          if (b.art === 'nummern' && b.start !== 1) l.setAttribute('start', String(b.start));
          return l;
        case 'tabelle':
          return el('div', 'md-tabelle', [el('table', '', [
            el('thead', '', [el('tr', '', b.kopf.map(function (c) { return el('th', '', inline(c)); }))]),
            el('tbody', '', b.zeilen.map(function (r) { return el('tr', '', r.map(function (c) { return el('td', '', inline(c)); })); }))])]);
        default: return el('p', '', inline(b.inhalt));
      }
    }
    return mdBloecke(text).map(block);
  }
  /* Fragetext als schlichter Text: Lücken als Striche, Markdown ohne Zeichen */
  function promptText(q) {
    if (q.type === 'cloze') return q.prompt.replace(/\{[^{}]*\}/g, '_____');
    return q.md ? mdText(q.prompt) : q.prompt;
  }

  function isAnswered(q, a) {
    if (a === undefined || a === null) return false;
    switch (q.type) {
      case 'multi': return Array.isArray(a) && a.length > 0;
      case 'cloze': case 'table': return Array.isArray(a) && a.some(function (x) { return String(x || '').trim(); });
      case 'single': return typeof a === 'number';
      case 'tf': return typeof a === 'boolean';
      case 'python': return String(a).trim() !== '' && String(a).trim() !== String(q.py.start || '').trim();
      case 'megacard': return String(a).trim() !== '' && String(a).trim() !== String(q.mc.start || '').trim();
      default: return String(a).trim() !== '';
    }
  }

  /* Bewertet eine Frage. status: full | partial | wrong | empty */
  function grade(q, a) {
    var max = maxPoints(q), earned = 0, given = '', solution = '', answered = isAnswered(q, a);
    switch (q.type) {
      case 'megacard': /* wie Python: bewertet beim Abgeben und unter „Abgaben prüfen“ mit megasim-web */
      case 'python': /* bewertet erst „Abgaben prüfen“: Dort läuft der Code in einem frischen Python */
        return { earned: 0, max: max, given: answered ? String(a) : '', solution: '', status: answered ? 'offen' : 'empty' };
      case 'text':
        given = answered ? String(a).trim() : '';
        solution = q.accepted.map(showSolution).join(' / ');
        if (textMatches(a, q.accepted, q)) earned = max;
        break;
      case 'number':
        given = answered ? String(a).trim() : '';
        var vs = numReadings(q.value), gs = numReadings(a, q.unit), tol = parseNum(q.tol || '0') || 0;
        solution = fmt(q.value) + (q.unit ? ' ' + q.unit : '') + (tol ? ' (± ' + fmt(q.tol) + ')' : '');
        if (answered && gs.some(function (g) { return vs.some(function (v) { return Math.abs(g - v) <= tol + 1e-9; }); })) earned = max;
        break;
      case 'single':
        given = answered && q.options[a] ? q.options[a].text : '';
        solution = q.options.filter(function (o) { return o.correct; }).map(function (o) { return o.text; }).join(' / ');
        if (answered && q.options[a] && q.options[a].correct) earned = max;
        break;
      case 'tf':
        given = answered ? (a ? 'Richtig' : 'Falsch') : '';
        solution = q.answer ? 'Richtig' : 'Falsch';
        if (answered && a === !!q.answer) earned = max;
        break;
      case 'multi':
        var picked = answered ? a : [];
        var nCorrect = q.options.filter(function (o) { return o.correct; }).length;
        var hit = 0, miss = 0;
        picked.forEach(function (i) { if (q.options[i]) { if (q.options[i].correct) hit++; else miss++; } });
        given = picked.slice().sort(function (x, y) { return x - y; })
          .map(function (i) { return q.options[i] ? q.options[i].text : ''; }).join(', ');
        solution = q.options.filter(function (o) { return o.correct; }).map(function (o) { return o.text; }).join(', ');
        earned = nCorrect ? partialPoints((hit - miss) / nCorrect, max, hit === nCorrect && miss === 0) : 0;
        break;
      case 'cloze':
        var gaps = gapsOf(q), arr = Array.isArray(a) ? a : [], ok = 0;
        gaps.forEach(function (g, i) { if (textMatches(arr[i], g.gap, q)) ok++; });
        given = answered ? gaps.map(function (g, i) { return String(arr[i] || '').trim() || '–'; }).join(' | ') : '';
        solution = gaps.map(function (g) { return g.gap.map(showSolution).join(' / '); }).join(' | ');
        earned = gaps.length ? partialPoints(ok / gaps.length, max, ok === gaps.length) : 0;
        break;
      case 'table':
        var cells = tableGaps(q), ta = Array.isArray(a) ? a : [], hit = 0;
        cells.forEach(function (g, i) { if (textMatches(ta[i], g.acc, q)) hit++; });
        given = answered ? cells.map(function (g, i) { return String(ta[i] || '').trim() || '–'; }).join(' | ') : '';
        solution = cells.map(function (g) { return g.acc.map(showSolution).join(' / '); }).join(' | ');
        earned = cells.length ? partialPoints(hit / cells.length, max, hit === cells.length) : 0;
        break;
    }
    earned = Math.min(earned, max);
    return {
      earned: earned, max: max, given: given, solution: solution,
      status: !answered ? 'empty' : earned >= max ? 'full' : earned > 0 ? 'partial' : 'wrong'
    };
  }

  /* Wie grade, aber eine aufgelöste Frage bringt 0 Punkte und hat den Status „revealed“ */
  function gradeRevealed(q, a, revealed) {
    var g = grade(q, a);
    if (revealed && revealed[q.id]) { g.earned = 0; g.status = 'revealed'; }
    return g;
  }

  function gradeLabel(pct, grading) {
    if (!grading || !grading.on) return null;
    var names = ['Sehr gut', 'Gut', 'Befriedigend', 'Genügend'], t = grading.thresholds;
    for (var i = 0; i < 4; i++) if (pct >= Number(t[i])) return { nr: i + 1, name: names[i] };
    return { nr: 5, name: 'Nicht genügend' };
  }

  function hash(str) {
    var h = 0x811c9dc5, s = String(str);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
  }

  function stream(key) {
    var s = parseInt(hash(key), 36) | 0;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) & 255;
    };
  }

  function b64FromBytes(b) {
    var out = '';
    for (var i = 0; i < b.length; i += 0x6000) out += String.fromCharCode.apply(null, b.subarray(i, i + 0x6000));
    return btoa(out);
  }
  function bytesFromB64(s) {
    var bin = atob(s), b = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    return b;
  }

  function codeKey(id, code) { return id + ':' + String(code || '').trim().toUpperCase(); }

  function seal(obj, id, code) {
    var body = new TextEncoder().encode('SMU1' + JSON.stringify(obj));
    var next = stream(codeKey(id, code)), out = new Uint8Array(body.length);
    for (var i = 0; i < body.length; i++) out[i] = body[i] ^ next();
    return b64FromBytes(out);
  }
  function unseal(b64, id, code) {
    try {
      var data = bytesFromB64(b64), next = stream(codeKey(id, code));
      var out = new Uint8Array(data.length);
      for (var i = 0; i < data.length; i++) out[i] = data[i] ^ next();
      var txt = new TextDecoder('utf-8', { fatal: true }).decode(out);
      return txt.slice(0, 4) === 'SMU1' ? JSON.parse(txt.slice(4)) : null;
    } catch (e) { return null; }
  }

  /* ---------- SHA-256 und HMAC, ohne Browser-Schnittstellen, damit sie auch in lokalen Dateien laufen ---------- */
  var K256 = (function () {
    var k = [], n = 0, c = 2;
    function frac(x) { return ((x - Math.floor(x)) * 4294967296) | 0; }
    for (; n < 64; c++) {
      var prime = true;
      for (var i = 2; i * i <= c; i++) if (c % i === 0) { prime = false; break; }
      if (prime) k[n++] = frac(Math.pow(c, 1 / 3));
    }
    return k;
  })();
  function utf8(s) { return new TextEncoder().encode(s); }
  function sha256(bytes) {
    if (typeof bytes === 'string') bytes = utf8(bytes);
    var h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var len = bytes.length, total = ((len + 9 + 63) >> 6) << 6;
    var m = new Uint8Array(total);
    m.set(bytes); m[len] = 0x80;
    var dv = new DataView(m.buffer);
    dv.setUint32(total - 8, Math.floor(len / 536870912), false);
    dv.setUint32(total - 4, (len * 8) >>> 0, false);
    var w = new Int32Array(64);
    for (var o = 0; o < total; o += 64) {
      for (var t = 0; t < 16; t++) w[t] = dv.getInt32(o + t * 4, false);
      for (t = 16; t < 64; t++) {
        var a0 = w[t - 15], a1 = w[t - 2];
        var s0 = ((a0 >>> 7) | (a0 << 25)) ^ ((a0 >>> 18) | (a0 << 14)) ^ (a0 >>> 3);
        var s1 = ((a1 >>> 17) | (a1 << 15)) ^ ((a1 >>> 19) | (a1 << 13)) ^ (a1 >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
      }
      var A = h[0], B = h[1], C = h[2], D = h[3], E = h[4], F = h[5], G = h[6], H = h[7];
      for (t = 0; t < 64; t++) {
        var S1 = ((E >>> 6) | (E << 26)) ^ ((E >>> 11) | (E << 21)) ^ ((E >>> 25) | (E << 7));
        var ch = (E & F) ^ (~E & G);
        var T1 = (H + S1 + ch + K256[t] + w[t]) | 0;
        var S0 = ((A >>> 2) | (A << 30)) ^ ((A >>> 13) | (A << 19)) ^ ((A >>> 22) | (A << 10));
        var maj = (A & B) ^ (A & C) ^ (B & C);
        var T2 = (S0 + maj) | 0;
        H = G; G = F; F = E; E = (D + T1) | 0; D = C; C = B; B = A; A = (T1 + T2) | 0;
      }
      h[0] = (h[0] + A) | 0; h[1] = (h[1] + B) | 0; h[2] = (h[2] + C) | 0; h[3] = (h[3] + D) | 0;
      h[4] = (h[4] + E) | 0; h[5] = (h[5] + F) | 0; h[6] = (h[6] + G) | 0; h[7] = (h[7] + H) | 0;
    }
    var out = new Uint8Array(32), odv = new DataView(out.buffer);
    h.forEach(function (x, i) { odv.setInt32(i * 4, x, false); });
    return out;
  }
  function hex(b) { var s = ''; for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16); return s; }
  function hmac(key, msg) {
    if (typeof key === 'string') key = utf8(key);
    if (typeof msg === 'string') msg = utf8(msg);
    if (key.length > 64) key = sha256(key);
    var ik = new Uint8Array(64 + msg.length), ok = new Uint8Array(96);
    for (var i = 0; i < 64; i++) { var b = i < key.length ? key[i] : 0; ik[i] = b ^ 0x36; ok[i] = b ^ 0x5c; }
    ik.set(msg, 64); ok.set(sha256(ik), 64);
    return hex(sha256(ok));
  }
  function b64Text(s) { return b64FromBytes(utf8(s)); }
  function textB64(b) { return new TextDecoder().decode(bytesFromB64(b)); }

  /* ---------- Lehrer-Code: Die Lehrkraft bestätigt jede Abgabe am Schüler-Gerät ----------
     Der Code steht nur in der Kontrolldatei. Die Schüler-Datei kennt nur einen Prüfwert, aus dem sich der Code nicht
     zurückrechnen lässt. Aus dem Code wird langsam (PBKDF2) ein Schlüssel abgeleitet, mit dem die Abgabe signiert wird.
     8 Zeichen aus 31 und 600 000 Runden: Durchprobieren dauert auch mit Grafikkarte Monate. */
  var LC_ZEICHEN = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', LC_RUNDEN = 600000;
  function lcNeu() {
    var z = new Uint8Array(8), s = '';
    for (var i = 0; i < 8; i++) {
      do { crypto.getRandomValues(z.subarray(i, i + 1)); } while (z[i] >= 248); /* 248 = 8 · 31: gleich verteilt */
      s += LC_ZEICHEN[z[i] % 31] + (i === 3 ? '-' : '');
    }
    return s;
  }
  function lcNorm(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function lcSchluessel(code, salz, runden) {
    var sub = typeof crypto !== 'undefined' && crypto.subtle;
    if (!sub) return Promise.reject(new Error('Dieser Browser kann den Lehrer-Code nicht prüfen.'));
    return sub.importKey('raw', utf8(lcNorm(code)), 'PBKDF2', false, ['deriveBits']).then(function (k) {
      return sub.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: utf8('smue-lehrercode:' + salz), iterations: runden || LC_RUNDEN }, k, 256);
    }).then(function (b) { return hex(new Uint8Array(b)); });
  }
  function lcPruefwert(schluessel) { return hex(sha256('smue-pruefwert:' + schluessel)); }
  /* Was die Bestätigung festhält: wer, wann, welche Antworten. Gleich gebaut aus dem Schüler-Stand und aus den Prüfdaten. */
  function lcNachricht(P) {
    return JSON.stringify([P.test, P.first, P.last, P.cls || '', P.startedAt, P.submittedAt, !!P.auto, P.answers || {}, P.revealed || {}, P.lc ? P.lc.at : 0]);
  }

  /* Fingerabdruck einer Schüler-Datei: Einstellungen, Fragen und Programmcode */
  function fingerprint(parts) { return hex(sha256(parts.join('\n--\n'))); }

  /* ---------- Prüfdaten im PDF ---------- */
  var MARK_A = 'SMUPRUEF1:', MARK_B = ':SMUENDE', ZERO = new Array(65).join('0');
  function pruefBlock(payloadB64, sig) { return MARK_A + payloadB64 + ':' + sig + ':' + ZERO + MARK_B; }
  function find(bytes, text, from) {
    var n = text.charCodeAt(0), len = text.length;
    outer: for (var i = from || 0; i <= bytes.length - len; i++) {
      if (bytes[i] !== n) continue;
      for (var j = 1; j < len; j++) if (bytes[i + j] !== text.charCodeAt(j)) continue outer;
      return i;
    }
    return -1;
  }
  /* Liegt die 64-stellige Datei-Signatur in den Bytes, liefert das ihre Position */
  function pruefStelle(bytes) {
    var a = find(bytes, MARK_A);
    if (a < 0) return null;
    var b = find(bytes, MARK_B, a);
    if (b < 0) return null;
    return { payloadAt: a + MARK_A.length, sigFileAt: b - 64, end: b };
  }
  function siegeln(bytes, secret) {
    var p = pruefStelle(bytes), sig = utf8(hmac(secret, bytes));
    bytes.set(sig, p.sigFileAt);
    return bytes;
  }
  /* Einzelauswertung für die Lehrkraft (das Schüler-PDF kann sie weglassen); liefert die erreichten Punkte */
  function bewerte(r, K, P) {
    var e = 0, m = 0, antworten = P.answers || {};
    r.fragen = [];
    K.questions.forEach(function (q) {
      var g = gradeRevealed(q, antworten[q.id], P.revealed); e += g.earned; m += g.max;
      r.fragen.push({ id: q.id, antwort: antworten[q.id], aufgeloest: !!(P.revealed && P.revealed[q.id]), prompt: promptText(q), type: q.type,
        earned: g.earned, max: g.max, status: g.status, given: g.given, solution: g.solution });
    });
    r.earned = e; r.max = m; r.pct = m ? Math.floor(e / m * 1000 + 1e-6) / 10 : 0; r.note = gradeLabel(r.pct, K.grading);
    return e;
  }
  function pruefen(bytes, K) {
    var r = { status: 'ohne', hinweise: [], name: '', cls: '', earned: null, max: null, pct: null, note: null, log: [], dauer: null };
    var p = pruefStelle(bytes);
    if (!p) { r.hinweise.push('Keine Prüfdaten im PDF. Es wurde neu gespeichert, gedruckt oder nicht mit dem Test erstellt.'); return r; }
    var teile = '';
    for (var i = p.payloadAt; i < p.sigFileAt - 1; i++) teile += String.fromCharCode(bytes[i]);
    var cut = teile.lastIndexOf(':'), b64 = teile.slice(0, cut), sigPayload = teile.slice(cut + 1), P;
    try { P = JSON.parse(textB64(b64)); } catch (e) { r.status = 'veraendert'; r.hinweise.push('Die Prüfdaten sind beschädigt.'); return r; }
    r.name = String(P.first || '') + ' ' + String(P.last || ''); r.cls = P.cls || ''; r.log = Array.isArray(P.log) ? P.log : [];
    r.startedAt = P.startedAt; r.submittedAt = P.submittedAt;
    if (P.test !== K.id) {
      r.status = 'fremd'; r.hinweise.push('Dieses PDF gehört zu einem anderen Test.');
      /* Antworten trotzdem zeigen, wenn die Fragen dieselben sind (z. B. Vorschau oder neu erzeugte Datei aus demselben Entwurf) */
      var ids = Object.keys(P.answers || {}), passt = K.questions.some(function (q) { return ids.indexOf(q.id) >= 0; });
      if (passt) {
        bewerte(r, K, P);
        r.note = null;
        r.hinweise.push('Antworten und Punkte nur zur Ansicht: bewertet mit den Lösungen dieser Kontrolldatei, Echtheit nicht geprüft.');
      } else if (ids.length) r.hinweise.push('Die Fragen passen nicht zu dieser Kontrolldatei, die Antworten können nicht angezeigt werden.');
      return r;
    }
    var filesig = '';
    for (i = p.sigFileAt; i < p.end; i++) filesig += String.fromCharCode(bytes[i]);
    var kopie = bytes.slice();
    kopie.set(utf8(ZERO), p.sigFileAt);
    var okPayload = hmac(K.secret, b64) === sigPayload, okDatei = hmac(K.secret, kopie) === filesig;
    r.status = 'echt';
    if (!okPayload) { r.status = 'veraendert'; r.hinweise.push('Die Prüfdaten wurden verändert.'); }
    if (!okDatei) { r.status = 'veraendert'; r.hinweise.push('Das PDF wurde nach der Abgabe verändert.'); }
    if (P.fp !== K.fp) { r.status = 'veraendert'; r.hinweise.push('Die Schüler-Datei wurde vor oder während des Tests verändert.'); }
    if (K.abgabecode) {
      if (!P.lc || !P.lc.mac) { r.status = 'veraendert'; r.hinweise.push('Die Abgabe wurde nicht mit dem Lehrer-Code bestätigt.'); }
      else if (!K.lcSchluessel) r.hinweise.push('Die Bestätigung mit dem Lehrer-Code konnte nicht geprüft werden.');
      else if (hmac(K.lcSchluessel, lcNachricht(P)) !== P.lc.mac) { r.status = 'veraendert'; r.hinweise.push('Die Bestätigung mit dem Lehrer-Code passt nicht zu dieser Abgabe.'); }
      else if (!(P.lc.at >= P.submittedAt)) { r.status = 'veraendert'; r.hinweise.push('Die Bestätigung liegt vor der Abgabe.'); }
      else r.bestaetigt = P.lc.at;
    }
    r.grading = K.grading;
    var e = bewerte(r, K, P), m = r.max;
    /* Python-Punkte, die die Schüler-Datei bei der Abgabe selbst gerechnet hat, stecken in den angezeigten Punkten.
       Verbindlich sind die von pythonNachtragen, die Abweichung meldet es dort. */
    r.pyAngezeigt = {};
    var pyA = (r.fragen || []).reduce(function (s, f) {
      var v = P.py && P.py[f.id];
      if ((f.type !== 'python' && f.type !== 'megacard') || f.status !== 'offen' || typeof v !== 'number') return s;
      r.pyAngezeigt[f.id] = v; return s + v;
    }, 0);
    if (!P.shown || Math.abs(P.shown.earned - e - pyA) > 1e-9 || P.shown.max !== m) { r.status = 'veraendert'; r.hinweise.push('Die angezeigten Punkte (' + fmt(P.shown ? P.shown.earned : 0) + ') stimmen nicht mit den nachgerechneten überein.'); }
    r.dauer = P.submittedAt - P.startedAt;
    if (!(r.dauer <= K.minutes * 60000 + 5000)) { r.hinweise.push('Die Bearbeitungszeit liegt über der erlaubten Zeit.'); if (r.status === 'echt') r.status = 'auffaellig'; }
    if (!(r.dauer >= 0)) { r.status = 'veraendert'; r.hinweise.push('Die Zeitangaben sind unmöglich.'); }
    return r;
  }

  /* Nach pruefen(): führt die Python-Antworten aus und trägt Punkte und Note nach. neuerLaeufer() liefert {lauf, stopp}. */
  function pythonNachtragen(r, K, neuerLaeufer) {
    var offen = (r.fragen || []).filter(function (f) { return f.type === 'python' && f.status === 'offen'; });
    if (!offen.length) return Promise.resolve(r);
    var l = neuerLaeufer(); /* je Abgabe ein frisches Python, damit keine Abgabe die nächste beeinflusst */
    return offen.reduce(function (kette, f) {
      return kette.then(function () {
        var q = K.questions.filter(function (x) { return x.id === f.id; })[0];
        return pyPruefen(q, String(f.antwort), l.lauf).then(function (e) {
          f.py = e; f.earned = e.punkte; f.status = e.punkte >= f.max ? 'full' : e.punkte > 0 ? 'partial' : 'wrong';
          var alt = r.pyAngezeigt && r.pyAngezeigt[f.id];
          if (typeof alt === 'number' && Math.abs(alt - e.punkte) > 1e-9) r.hinweise.push('Frage ' + (r.fragen.indexOf(f) + 1) + ' (Python): Im Schüler-PDF standen ' + fmt(alt) + ' Punkte, nachgerechnet sind es ' + fmt(e.punkte) + '. Es gilt der nachgerechnete Wert.');
        });
      });
    }, Promise.resolve()).then(function () {
      l.stopp();
      r.earned = r.fragen.reduce(function (s, f) { return s + f.earned; }, 0);
      r.pct = r.max ? Math.floor(r.earned / r.max * 1000 + 1e-6) / 10 : 0;
      r.note = r.status === 'fremd' ? null : gradeLabel(r.pct, K.grading);
      return r;
    }, function (x) {
      l.stopp();
      r.note = null; r.hinweise.push('Die Python-Aufgaben konnten nicht ausgeführt werden: ' + (x && x.message || x));
      return r;
    });
  }

  var api = {
    mdBloecke: mdBloecke, mdText: mdText, mdDom: mdDom, promptText: promptText,
    pyArt: pyArt, pyName: pyName, pyEigene: pyEigene, pyTestName: pyTestName, pyCodeDateien: pyCodeDateien, pyCodePunkte: pyCodePunkte,
    pyDateien: pyDateien, pyMitAnhang: pyMitAnhang, pyAnhangName: pyAnhangName, pyVersion: pyVersion, pyPunkte: pyPunkte, pyMutantenPunkte: pyMutantenPunkte, pyRot: pyRot, pyGruen: pyGruen, pyPruefen: pyPruefen, pythonNachtragen: pythonNachtragen,
    roundHalf: roundHalf, partialPoints: partialPoints, numReadings: numReadings, fmt: fmt, norm: norm, textMatches: textMatches, showSolution: showSolution, typed: typed, loesungInfo: loesungInfo, parseNum: parseNum,
    parseCloze: parseCloze, gapsOf: gapsOf, tableGaps: tableGaps, tableChoices: tableChoices, choiceList: choiceList, maxPoints: maxPoints, isAnswered: isAnswered,
    grade: grade, gradeRevealed: gradeRevealed, gradeLabel: gradeLabel, hash: hash, seal: seal, unseal: unseal,
    sha256: sha256, hex: hex, hmac: hmac, b64Text: b64Text, textB64: textB64, fingerprint: fingerprint, pruefBlock: pruefBlock, pruefStelle: pruefStelle, siegeln: siegeln, pruefen: pruefen, utf8: utf8,
    mcDateien: mcDateien, mcProjekt: mcProjekt, mcAblauf: mcAblauf, mcLauf: mcLauf, mcPruefen: mcPruefen, mcB64: mcB64, mcBytes: mcBytes, mcAbweichung: mcAbweichung, megacardNachtragen: megacardNachtragen,
    lcNeu: lcNeu, lcNorm: lcNorm, lcSchluessel: lcSchluessel, lcPruefwert: lcPruefwert, lcNachricht: lcNachricht, LC_RUNDEN: LC_RUNDEN
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SMU = api;
})(typeof window !== 'undefined' ? window : globalThis);
