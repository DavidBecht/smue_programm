/* Python im Browser (Pyodide in einem Web Worker). Ganz offline: Alle Teile stecken gzip+Base64 in der Seite
   (<script type="text/plain" id="smu-py-…">). Gemeinsam für Schüler-Datei und Lehrer-Programm. */
(function (root) {
  'use strict';
  var TEILE = ['asm', 'loader', 'wasm', 'stdlib', 'lock', 'jedi', 'parso'];
  var START_MS = 60000, LAUF_MS = 10000;

  function roh(t) { return document.getElementById('smu-py-' + t).textContent.trim(); }
  function bytes(b64) { var s = atob(b64), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  function entpacken(t) { return new Response(new Blob([bytes(roh(t))]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }

  /* Läuft in Python: Dateien frisch anlegen, Test ausführen, Ergebnis als JSON */
  var LAEUFER = [
    'import sys, io, os, json, shutil, types, unittest, importlib, traceback, contextlib',
    'sys.dont_write_bytecode = True',
    'wurzel = "/tmp/smu"',
    'def _smu_dateien(dateien_json):',
    '    shutil.rmtree(wurzel, ignore_errors=True)',
    '    os.makedirs(wurzel)',
    '    for name, code in json.loads(dateien_json).items():',
    '        teile = [t for t in name.replace(chr(92), "/").split("/") if t not in ("", ".", "..")]',
    '        ordner = wurzel',
    '        for t in teile[:-1]:',
    '            ordner = os.path.join(ordner, t)',
    '            os.makedirs(ordner, exist_ok=True)',
    '            init = os.path.join(ordner, "__init__.py")',
    '            if not os.path.exists(init):',
    '                open(init, "w").close()',
    '        with open(os.path.join(ordner, teile[-1]), "w", encoding="utf-8") as f:',
    '            f.write(code)',
    '    for name, modul in list(sys.modules.items()):',
    '        if name == "smu_test" or str(getattr(modul, "__file__", "") or "").startswith(wurzel):',
    '            del sys.modules[name]',
    '    if wurzel not in sys.path:',
    '        sys.path.insert(0, wurzel)',
    '    importlib.invalidate_caches()',
    'def _smu_skript(dateien_json, code):',
    '    import jedi',
    '    _smu_dateien(dateien_json)',
    '    projekt = jedi.Project(wurzel, sys_path=[wurzel] + sys.path, smart_sys_path=False, load_unsafe_extensions=False)',
    '    return jedi.Script(code, path=os.path.join(wurzel, "test.py"), project=projekt, environment=jedi.api.environment.InterpreterEnvironment())',
    'def _smu_vorschlag(dateien_json, code, zeile, spalte):',
    '    skript = _smu_skript(dateien_json, code)',
    '    namen = [[c.name, c.type] for c in skript.complete(zeile, spalte) if not c.name.startswith("__")]',
    '    return json.dumps(namen[:300])',
    'def _smu_signatur(dateien_json, code, zeile, spalte):',
    '    signaturen = _smu_skript(dateien_json, code).get_signatures(zeile, spalte)',
    '    if not signaturen:',
    '        return "null"',
    '    s = signaturen[0]',
    '    return json.dumps({"name": s.name, "params": [p.to_string() for p in s.params][:30], "aktiv": s.index})',
    'import builtins',
    'def _smu_input(prompt=""):',
    '    raise EOFError("input() geht hier nicht: Es gibt keine Tastatureingabe. Übergib Werte als Parameter.")',
    'builtins.input = _smu_input',
    '# haupt: als Hauptprogramm ausführen (__name__ == "__main__"). Gezählt werden nur Tests, die im ausgeführten Code selbst stehen.',
    'def _smu_lauf(dateien_json, test, haupt=False):',
    '    _smu_dateien(dateien_json)',
    '    aus = io.StringIO()',
    '    erg = {"gelaufen": 0, "fehlgeschlagen": 0, "abbruch": False}',
    '    with contextlib.redirect_stdout(aus), contextlib.redirect_stderr(aus):',
    '        try:',
    '            name = "__main__" if haupt else "smu_test"',
    '            modul = types.ModuleType(name)',
    '            sys.modules["smu_test"] = modul',
    '            exec(compile(test, "main.py" if haupt else "test.py", "exec"), modul.__dict__)',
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
    '        except BaseException:',
    '            erg["abbruch"] = True',
    '            aus.write(traceback.format_exc(limit=-3))',
    '    erg["ausgabe"] = aus.getvalue()[-6000:]',
    '    return json.dumps(erg)'
  ].join('\n');

  /* Läuft im Worker. Netz und Speicher werden nach dem Start abgeschaltet: Ausgeführter Code kommt nicht nach außen. */
  function worker() {
    self.onmessage = function (e) {
      var d = e.data, senden = self.postMessage.bind(self), lauf, vorschlag, signatur;
      var typ = { 'pyodide.asm.wasm': [d.wasm, 'application/wasm'], 'python_stdlib.zip': [d.stdlib, 'application/zip'] };
      self.fetch = function (u) {
        var n = String(u && u.url || u).split('/').pop();
        return typ[n] ? Promise.resolve(new Response(typ[n][0], { headers: { 'Content-Type': typ[n][1] } })) : Promise.reject(new Error('Netz gesperrt'));
      };
      self.loadPyodide({ indexURL: 'https://smu.invalid/', lockFileContents: d.lock, createPyodideModule: self._createPyodideModule, stdout: function () {}, stderr: function () {} })
        .then(function (py) {
          py.runPython(d.laeufer);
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
    if (!teile) teile = Promise.all([entpacken('asm'), entpacken('loader'), entpacken('wasm'), entpacken('stdlib'), entpacken('lock')]).then(function (t) {
      var text = function (b) { return new TextDecoder().decode(b); };
      /* Die erste Zeile lässt Pyodide den klassischen Worker nicht erkennen (module-Worker gehen aus file:// nicht verlässlich) */
      var quelle = ['self.importScripts=function(){throw new Error()};', text(t[0]), ';', text(t[1]), ';(' + worker.toString() + ')();'];
      return { url: URL.createObjectURL(new Blob(quelle, { type: 'text/javascript' })), wasm: t[2], stdlib: t[3], lock: text(t[4]) };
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
          w.postMessage({ wasm: t.wasm, stdlib: t.stdlib, lock: t.lock, laeufer: LAEUFER });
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
            var uhr = setTimeout(function () { stopp(); ok(leer); }, 30000);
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

  root.SMU_PYRUN = { neu: neu, TEILE: TEILE };
})(typeof window !== 'undefined' ? window : globalThis);
