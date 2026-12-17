/* Python im Browser (Pyodide in einem Web Worker). Ganz offline: Alle Teile stecken gzip+Base64 in der Seite
   (<script type="text/plain" id="smu-py-…">). Gemeinsam für Schüler-Datei und Lehrer-Programm. */
(function (root) {
  'use strict';
  var TEILE = ['asm', 'loader', 'wasm', 'stdlib', 'lock', 'jedi', 'parso', 'numpy', 'pillow', 'pandas', 'python-dateutil', 'pytz', 'six'];
  /* Fertig übersetzte Pakete (Wheels aus der Pyodide-Verteilung). Sie kommen nur in Schüler-Dateien, deren
     Python-Aufgaben sie importieren, und werden beim Start mit loadPackage geladen. */
  var PANDAS = /\bpandas\b/; /* python-dateutil, pytz und six braucht pandas, loadPackage holt sie nicht aus dem Netz */
  var PAKETE = { numpy: /\bnumpy\b|\bzeige\s*\(|\bpandas\b/, pillow: /\bPIL\b/, pandas: PANDAS, 'python-dateutil': PANDAS, pytz: PANDAS, six: PANDAS };
  var START_MS = 60000, LAUF_MS = 10000;

  function da(t) { return !!document.getElementById('smu-py-' + t); }
  function roh(t) { return document.getElementById('smu-py-' + t).textContent.trim(); }
  function bytes(b64) { var s = atob(b64), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  function entpacken(t) { return new Response(new Blob([bytes(roh(t))]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }

  /* Läuft in Python: Dateien frisch anlegen, Test ausführen, Ergebnis als JSON */
  var LAEUFER = [
    'import sys, io, os, re, json, shutil, types, unittest, importlib, traceback, contextlib',
    'sys.dont_write_bytecode = True',
    'wurzel = "/tmp/smu"',
    'def _smu_dateien(dateien_json):',
    '    os.chdir("/")  # der Ordner des letzten Laufs ist noch das Arbeitsverzeichnis und ließe sich sonst nicht löschen',
    '    shutil.rmtree(wurzel, ignore_errors=True)',
    '    os.makedirs(wurzel)',
    '    for name, code in json.loads(dateien_json).items():',
    '        if isinstance(code, dict):',
    '            code = __import__("base64").b64decode(code.get("b64", ""))',
    '        teile = [t for t in name.replace(chr(92), "/").split("/") if t not in ("", ".", "..")]',
    '        ordner = wurzel',
    '        for t in teile[:-1]:',
    '            ordner = os.path.join(ordner, t)',
    '            os.makedirs(ordner, exist_ok=True)',
    '            init = os.path.join(ordner, "__init__.py")',
    '            if not os.path.exists(init):',
    '                open(init, "w").close()',
    '        if isinstance(code, bytes):',
    '            with open(os.path.join(ordner, teile[-1]), "wb") as f:',
    '                f.write(code)',
    '            continue',
    '        with open(os.path.join(ordner, teile[-1]), "w", encoding="utf-8") as f:',
    '            f.write(code)',
    '    for name, modul in list(sys.modules.items()):',
    '        if name == "smu_test" or str(getattr(modul, "__file__", "") or "").startswith(wurzel):',
    '            del sys.modules[name]',
    '    if wurzel not in sys.path:',
    '        sys.path.insert(0, wurzel)',
    '    importlib.invalidate_caches()',
    '# Jedi kennt den Typ eines Parameters nicht, also gäbe es in def aufgabe(cursor) keine Vorschläge. Nur für die',
    '# Vorschläge wird er nach dem üblichen Namen ergänzt, wenn die Datei sqlite3 importiert. Die Zeile mit dem Cursor',
    '# bleibt unverändert, damit die Spalte stimmt.',
    '_SMU_TYPEN = {"connection": "Connection", "conn": "Connection", "con": "Connection", "cursor": "Cursor", "cur": "Cursor"}',
    '# Ebenso wäre das Ergebnis von pd.read_sql(…) ohne Vorschläge: Für die Vorschläge gilt es als leeres DataFrame.',
    'def _smu_tabellen(code, zeile):',
    '    zeilen = code.split(chr(10))',
    '    for i, z in enumerate(zeilen):',
    '        if i + 1 != zeile:',
    '            zeilen[i] = re.sub(r"^([ \\t]*\\w+[ \\t]*=[ \\t]*)(pd|pandas)\\.read_\\w+\\(.*\\)[ \\t]*$", r"\\1\\2.DataFrame()", z)',
    '    return chr(10).join(zeilen)',
    'def _smu_typen(code, zeile):',
    '    if not re.search(r"(?m)^[ \\t]*import[ \\t]+sqlite3\\b", code):',
    '        return code',
    '    zeilen = code.split(chr(10))',
    '    for i, z in enumerate(zeilen):',
    '        kopf = re.match(r"([ \\t]*(?:async[ \\t]+)?def[ \\t]+\\w+[ \\t]*\\()(.*)", z)',
    '        if i + 1 != zeile and kopf:',
    '            zeilen[i] = kopf[1] + re.sub(r"(?<![\\w.])(connection|conn|con|cursor|cur)(?=[ \\t]*[,)=])", lambda m: m[1] + ": sqlite3." + _SMU_TYPEN[m[1]], kopf[2])',
    '    return chr(10).join(zeilen)',
    'def _smu_skript(dateien_json, code):',
    '    import jedi',
    '    # pandas und numpy am geladenen Modul auswerten: Der Quelltext braucht im Browser über eine halbe Minute',
    '    jedi.settings.auto_import_modules = ["gi", "pandas", "numpy"]',
    '    _smu_dateien(dateien_json)',
    '    projekt = jedi.Project(wurzel, sys_path=[wurzel] + sys.path, smart_sys_path=False, load_unsafe_extensions=False)',
    '    return jedi.Script(code, path=os.path.join(wurzel, "test.py"), project=projekt, environment=jedi.api.environment.InterpreterEnvironment())',
    'def _smu_vorschlag(dateien_json, code, zeile, spalte):',
    '    skript = _smu_skript(dateien_json, _smu_typen(_smu_tabellen(code, zeile), zeile))',
    '    namen = [[c.name, c.type] for c in skript.complete(zeile, spalte) if not c.name.startswith("__")]',
    '    return json.dumps(namen[:300])',
    'def _smu_signatur(dateien_json, code, zeile, spalte):',
    '    signaturen = _smu_skript(dateien_json, _smu_typen(code, zeile)).get_signatures(zeile, spalte)',
    '    if not signaturen:',
    '        return "null"',
    '    s = signaturen[0]',
    '    return json.dumps({"name": s.name, "params": [p.to_string() for p in s.params][:30], "aktiv": s.index})',
    'import builtins',
    'def _smu_input(prompt=""):',
    '    raise EOFError("input() geht hier nicht: Es gibt keine Tastatureingabe. Übergib Werte als Parameter.")',
    'builtins.input = _smu_input',
    '# Bilder in der Ausgabe wie in Jupyter: zeige(feld) und display(bild). Nur beim Ausführen als Programm,',
    '# in der Ausgabe steht an ihrer Stelle eine Marke, die Seite setzt dort das Bild ein.',
    '_smu_bilder = []',
    '_smu_zeigen = [False]',
    'def zeige(feld, titel=None):',
    '    """Zeigt ein Zahlenfeld als Bild an: 0 bis 255 (Graustufen oder RGB) oder True/False."""',
    '    import numpy as np',
    '    a = np.asarray(feld)',
    '    if a.dtype == bool:',
    '        a = a.astype(np.uint8) * 255',
    '    else:',
    '        a = np.nan_to_num(np.asarray(a, dtype=float))',
    '        if a.size and a.max() <= 1.0:',
    '            a = a * 255',
    '        a = np.clip(a, 0, 255).astype(np.uint8)',
    '    if a.ndim == 3 and a.shape[2] in (1, 4):',
    '        a = a[:, :, 0] if a.shape[2] == 1 else a[:, :, :3]',
    '    if a.ndim not in (2, 3) or (a.ndim == 3 and a.shape[2] != 3) or 0 in a.shape:',
    '        raise ValueError("zeige() braucht die Form (Höhe, Breite) oder (Höhe, Breite, 3), nicht " + str(a.shape))',
    '    if titel is not None:',
    '        print(titel)',
    '    if not _smu_zeigen[0]:',
    '        return',
    '    if len(_smu_bilder) >= 12:',
    '        print("(Weitere Bilder werden nicht angezeigt.)")',
    '        return',
    '    _smu_bilder.append({"h": int(a.shape[0]), "w": int(a.shape[1]), "k": 1 if a.ndim == 2 else 3,',
    '                        "d": __import__("base64").b64encode(np.ascontiguousarray(a).tobytes()).decode()})',
    '    sys.stdout.write("\\x00bild:%d\\x00\\n" % (len(_smu_bilder) - 1))',
    'def display(*objekte, **_):',
    '    for o in objekte:',
    '        if type(o).__module__.startswith("PIL."):',
    '            import numpy as np',
    '            zeige(np.asarray(o if o.mode in ("L", "RGB") else o.convert("RGB")))',
    '        else:',
    '            print(repr(o))',
    '_smu_ip = types.ModuleType("IPython")',
    '_smu_ip.display = types.ModuleType("IPython.display")',
    '_smu_ip.display.display = display',
    'sys.modules["IPython"] = _smu_ip',
    'sys.modules["IPython.display"] = _smu_ip.display',
    'builtins.zeige = zeige',
    'builtins.display = display',
    '# Fehlermeldung nur mit den Zeilen aus den Dateien der Schüler, ohne die des Programms, mit der Codezeile und ^^^.',
    'import linecache',
    'def _smu_fehler(x):',
    '    def eigen(f):',
    '        return f.filename.startswith(wurzel + "/") or f.filename in ("main.py", "test.py")',
    '    rahmen = [f for f in traceback.extract_tb(x.__traceback__) if eigen(f)]',
    '    text = "Traceback (most recent call last):" + chr(10) if rahmen else ""',
    '    text += "".join(traceback.StackSummary.from_list(rahmen).format())',
    '    text += "".join(traceback.format_exception_only(type(x), x))',
    '    return text.replace(wurzel + "/", "")',
    '# haupt: als Hauptprogramm ausführen (__name__ == "__main__"). Gezählt werden nur Tests, die im ausgeführten Code selbst stehen.',
    'def _smu_lauf(dateien_json, test, haupt=False):',
    '    _smu_dateien(dateien_json)',
    '    os.chdir(wurzel)',
    '    _smu_bilder.clear()',
    '    _smu_zeigen[0] = bool(haupt)',
    '    aus = io.StringIO()',
    '    erg = {"gelaufen": 0, "fehlgeschlagen": 0, "abbruch": False}',
    '    with contextlib.redirect_stdout(aus), contextlib.redirect_stderr(aus):',
    '        try:',
    '            name = "__main__" if haupt else "smu_test"',
    '            modul = types.ModuleType(name)',
    '            sys.modules["smu_test"] = modul',
    '            datei = "main.py" if haupt else "test.py"',
    '            linecache.cache[datei] = (len(test), None, test.splitlines(True), datei)  # damit die Meldung die Codezeile zeigt',
    '            exec(compile(test, datei, "exec"), modul.__dict__)',
    '            suite = unittest.TestSuite()',
    '            for obj in list(modul.__dict__.values()):',
    '                if isinstance(obj, type) and issubclass(obj, unittest.TestCase) and obj.__module__ == name:',
    '                    suite.addTests(unittest.defaultTestLoader.loadTestsFromTestCase(obj))',
    '            if suite.countTestCases() or not haupt:',
    '                r = unittest.TextTestRunner(stream=aus, verbosity=2).run(suite)',
    '                erg["gelaufen"] = r.testsRun - len(r.skipped)',
    '                erg["fehlgeschlagen"] = len(r.failures) + len(r.errors) + len(r.unexpectedSuccesses)',
    '        except SystemExit as x:',
    '            if x.code not in (None, 0):',
    '                erg["abbruch"] = True',
    '                aus.write("SystemExit: " + str(x.code) + chr(10))',
    '        except BaseException as x:',
    '            erg["abbruch"] = True',
    '            aus.write(_smu_fehler(x))',
    '    erg["ausgabe"] = aus.getvalue()[-6000:]',
    '    erg["bilder"] = list(_smu_bilder)',
    '    _smu_bilder.clear()',
    '    return json.dumps(erg)'
  ].join('\n');

  /* Läuft im Worker. Netz und Speicher werden nach dem Start abgeschaltet: Ausgeführter Code kommt nicht nach außen. */
  function worker() {
    self.onmessage = function (e) {
      var d = e.data, senden = self.postMessage.bind(self), lauf, vorschlag, signatur;
      var typ = { 'pyodide.asm.wasm': [d.wasm, 'application/wasm'], 'python_stdlib.zip': [d.stdlib, 'application/zip'] };
      /* Eingebettete Wheels unter dem Namen anbieten, den die Lockdatei nennt; loadPackage prüft ihre SHA-256 */
      var lock = JSON.parse(d.lock), wheels = Object.keys(d.wheels || {});
      wheels.forEach(function (n) { typ[lock.packages[n].file_name] = [d.wheels[n], 'application/zip']; });
      self.fetch = function (u) {
        var n = decodeURIComponent(String(u && u.url || u).split('/').pop());
        return typ[n] ? Promise.resolve(new Response(typ[n][0], { headers: { 'Content-Type': typ[n][1] } })) : Promise.reject(new Error('Netz gesperrt'));
      };
      self.loadPyodide({ indexURL: 'https://smu.invalid/', packageBaseUrl: 'https://smu.invalid/', lockFileContents: d.lock, createPyodideModule: self._createPyodideModule, stdout: function () {}, stderr: function () {} })
        .then(function (py) {
          return wheels.length ? py.loadPackage(wheels, { messageCallback: function () {}, errorCallback: function () {} }).then(function () { return py; }) : py;
        })
        .then(function (py) {
          py.runPython(d.laeufer);
          /* Schon beim Start importieren: Sonst zählt das beim ersten Ausführen gegen die Zeitgrenze */
          if (wheels.indexOf('pandas') >= 0) py.runPython('import pandas');
          lauf = py.globals.get('_smu_lauf');
          vorschlag = py.globals.get('_smu_vorschlag');
          signatur = py.globals.get('_smu_signatur');
          var ziel = py.runPython('import sysconfig; sysconfig.get_paths()["purelib"]');
          var pakete = function (liste) { liste.forEach(function (p) { py.unpackArchive(p, 'zip', { extractDir: ziel }); }); py.runPython('import importlib; importlib.invalidate_caches()'); };
          ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'indexedDB', 'caches', 'importScripts', 'BroadcastChannel', 'Worker', 'postMessage'].forEach(function (k) {
            try { Object.defineProperty(self, k, { value: undefined, configurable: false }); } catch (x) { }
          });
          self.onmessage = function (m) {
            var j = m.data;
            if (j.vorschlag || j.signatur) {
              var fn = j.signatur ? signatur : vorschlag;
              try { if (j.pakete) pakete(j.pakete); senden({ id: j.id, erg: JSON.parse(fn(j.dateien, j.code, j.zeile, j.spalte)) }); }
              catch (x) { senden({ id: j.id, erg: j.signatur ? null : [] }); }
              return;
            }
            try { senden({ id: j.id, erg: JSON.parse(lauf(j.dateien, j.test, !!j.haupt)) }); }
            catch (x) { senden({ id: j.id, erg: { gelaufen: 0, fehlgeschlagen: 0, abbruch: true, ausgabe: String(x && x.message || x).slice(-2000) } }); }
          };
          senden({ bereit: true });
        }).catch(function (x) { senden({ fehler: String(x && x.message || x) }); });
    };
  }

  var teile = null;
  function laden() {
    var namen = Object.keys(PAKETE).filter(da);
    if (!teile) teile = Promise.all([entpacken('asm'), entpacken('loader'), entpacken('wasm'), entpacken('stdlib'), entpacken('lock')].concat(namen.map(entpacken))).then(function (t) {
      var text = function (b) { return new TextDecoder().decode(b); }, wheels = {};
      namen.forEach(function (n, i) { wheels[n] = t[5 + i]; });
      /* Die erste Zeile lässt Pyodide den klassischen Worker nicht erkennen (module-Worker gehen aus file:// nicht verlässlich) */
      var quelle = ['self.importScripts=function(){throw new Error()};', text(t[0]), ';', text(t[1]), ';(' + worker.toString() + ')();'];
      return { url: URL.createObjectURL(new Blob(quelle, { type: 'text/javascript' })), wasm: t[2], stdlib: t[3], lock: text(t[4]), wheels: wheels };
    });
    return teile;
  }

  /* Ein Läufer = ein Worker. lauf(dateien, test, haupt) → {gelaufen, fehlgeschlagen, abbruch, zeit, ausgabe} */
  function neu() {
    var w = null, bereit = null, nr = 0, kette = Promise.resolve(), mitJedi = false;
    function stopp() { if (w) w.terminate(); w = null; bereit = null; mitJedi = false; }
    function start() {
      if (bereit) return bereit;
      bereit = laden().then(function (t) {
        return new Promise(function (ok, nein) {
          var uhr = setTimeout(function () { stopp(); nein(new Error('Python startet nicht.')); }, START_MS);
          w = new Worker(t.url);
          w.onmessage = function (e) { if (e.data.id) return; clearTimeout(uhr); if (e.data.bereit) ok(); else { stopp(); nein(new Error(e.data.fehler || 'Python startet nicht.')); } };
          w.onerror = function (e) { clearTimeout(uhr); stopp(); nein(new Error(e.message || 'Python startet nicht.')); };
          w.postMessage({ wasm: t.wasm, stdlib: t.stdlib, lock: t.lock, wheels: t.wheels, laeufer: LAEUFER });
        });
      });
      bereit.catch(function () { bereit = null; });
      return bereit;
    }
    function einer(dateien, test, haupt) {
      return start().then(function () {
        return new Promise(function (ok) {
          var id = ++nr + ':' + Math.random().toString(36).slice(2);
          var uhr = setTimeout(function () {
            stopp(); ok({ gelaufen: 0, fehlgeschlagen: 0, abbruch: true, zeit: true, ausgabe: 'Abgebrochen: Der Test lief länger als ' + LAUF_MS / 1000 + ' Sekunden (Endlosschleife?).' });
          }, LAUF_MS);
          w.onmessage = function (e) { if (e.data.id !== id) return; clearTimeout(uhr); ok(e.data.erg); };
          w.postMessage({ id: id, dateien: JSON.stringify(dateien), test: String(test), haupt: !!haupt });
        });
      });
    }
    /* Jedi: Vorschläge (art 'vorschlag') oder die Parameter des Aufrufs um den Cursor (art 'signatur').
       Eigenen Läufer dafür verwenden, damit ein hängender Test sie nicht blockiert. */
    function jedi(art, dateien, code, zeile, spalte) {
      var leer = art === 'signatur' ? null : [];
      return start().then(function () {
        return (mitJedi ? Promise.resolve(null) : Promise.all([entpacken('jedi'), entpacken('parso')])).then(function (pakete) {
          return new Promise(function (ok) {
            var id = ++nr + ':' + Math.random().toString(36).slice(2), arbeiter = w, frage = { id: id, pakete: pakete, dateien: JSON.stringify(dateien), code: code, zeile: zeile, spalte: spalte };
            var uhr = setTimeout(function () { stopp(); ok(leer); }, 60000);
            arbeiter.addEventListener('message', function antwort(e) { if (e.data.id !== id) return; arbeiter.removeEventListener('message', antwort); clearTimeout(uhr); ok(e.data.erg); });
            frage[art] = true;
            arbeiter.postMessage(frage);
            mitJedi = true;
          });
        });
      });
    }
    function eingereiht(art) {
      return function (dateien, code, zeile, spalte) { var p = kette.then(function () { return jedi(art, dateien, code, zeile, spalte); }); kette = p.catch(function () {}); return p; };
    }
    return {
      start: start, stopp: stopp,
      vorschlag: eingereiht('vorschlag'),
      /* signatur(...) → Promise<{name, params: [text], aktiv: Nummer|null} | null> */
      signatur: eingereiht('signatur'),
      /* lauf(dateien, code, haupt): haupt führt den Code als Hauptprogramm aus (print-Ausgabe, eigene Tests) */
      lauf: function (dateien, test, haupt) { var p = kette.then(function () { return einer(dateien, test, haupt); }); kette = p.catch(function () {}); return p; }
    };
  }

  /* Ausgabe in ein Element schreiben: Text, und an den Marken von zeige()/display() die Bilder (wie in Jupyter) */
  var MARKE = /\u0000bild:(\d+)\u0000\n?/;
  function bildElement(b) {
    var c = document.createElement('canvas'), roh = atob(b.d), n = b.w * b.h;
    c.width = b.w; c.height = b.h; c.className = 'py-bild';
    c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Bild ' + b.w + ' × ' + b.h);
    var ctx = c.getContext('2d'), img = ctx.createImageData(b.w, b.h), p = img.data;
    for (var i = 0; i < n; i++) {
      var j = i * b.k;
      p[i * 4] = roh.charCodeAt(j); p[i * 4 + 1] = roh.charCodeAt(b.k === 3 ? j + 1 : j); p[i * 4 + 2] = roh.charCodeAt(b.k === 3 ? j + 2 : j); p[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    if (b.w < 200) c.style.width = Math.min(b.w * Math.floor(200 / b.w), 400) + 'px';   // kleine Felder vergrößert, Pixel bleiben scharf
    return c;
  }
  function ausgabe(el, text, bilder, anhaengen) {
    if (!anhaengen) el.textContent = '';
    var teile = String(text || '').split(MARKE);
    teile.forEach(function (t, i) {
      if (i % 2 === 0) { if (t) el.append(document.createTextNode(t)); return; }
      var b = bilder && bilder[Number(t)];
      if (b) el.append(bildElement(b));
    });
  }
  /* Ausgabe ohne Bild-Marken, z. B. für Protokoll oder PDF */
  function nurText(text) { return String(text || '').split(MARKE).filter(function (t, i) { return i % 2 === 0; }).join(''); }

  root.SMU_PYRUN = { neu: neu, TEILE: TEILE, PAKETE: PAKETE, ausgabe: ausgabe, nurText: nurText };
})(typeof window !== 'undefined' ? window : globalThis);
