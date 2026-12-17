# Bestandteile von Dritten

Diese Bestandteile werden beim Bauen in `Smue-Programm.html` und die Schüler-Datei eingebettet.

| Bestandteil | Version | Lizenz | Zweck |
| --- | --- | --- | --- |
| [jsPDF](https://github.com/parallax/jsPDF) | 2.5.2 | MIT | PDF-Auswertung |
| [PDF.js](https://github.com/mozilla/pdf.js) (pdfjs-dist) | 3.11.174 | Apache 2.0 | Unterlagen im Test anzeigen (nur in Schüler-Dateien mit Unterlagen) |
| [Pyodide](https://pyodide.org/) | 314.0.8 | MPL 2.0 (Python selbst: PSF License) | Python im Browser (nur in Schüler-Dateien mit Python-Aufgaben) |
| [CodeMirror](https://codemirror.net/) (state, view, language, commands, autocomplete, lang-python) und [Lezer](https://lezer.codemirror.net/) | 6.x, Versionen in `package.json` | MIT | Code-Editor der Python-Aufgaben |
| [Jedi](https://github.com/davidhalter/jedi) | 0.20.1 (`vendor/jedi.zip`, ohne Typangaben für Fremdbibliotheken) | MIT, enthaltene typeshed-Angaben Apache 2.0 | Autovervollständigung |
| [parso](https://github.com/davidhalter/parso) | 0.8.7 (`vendor/parso.zip`) | MIT | von Jedi benötigt |
| [NumPy](https://numpy.org/) | 2.4.6 (Pyodide-Wheel in `vendor/`) | BSD 3-Clause (enthaltene Teile: siehe Wheel) | nur in Schüler-Dateien, deren Python-Aufgaben numpy verwenden |
| [pandas](https://pandas.pydata.org/) mit python-dateutil, pytz, six | 3.0.2, 2.9.0, 2026.1, 1.17.0 (Pyodide-Wheels in `vendor/`) | BSD 3-Clause, Apache 2.0 / BSD, MIT, MIT | nur in Schüler-Dateien, deren Python-Aufgaben pandas verwenden |
| [Pillow](https://python-pillow.org/) | 12.2.0 (Pyodide-Wheel in `vendor/`) | MIT-CMU (HPND) | nur in Schüler-Dateien, deren Python-Aufgaben PIL verwenden |
| [Atkinson Hyperlegible](https://fontsource.org/fonts/atkinson-hyperlegible) | 5.3.0 (Fontsource) | SIL Open Font License 1.1 | Schrift der Oberfläche |
| [Barlow Condensed](https://fontsource.org/fonts/barlow-condensed) | 5.3.0 (Fontsource) | SIL Open Font License 1.1 | Punktezahlen |
| [JetBrains Mono](https://fontsource.org/fonts/jetbrains-mono) | 5.3.0 (Fontsource) | SIL Open Font License 1.1 | Timer und Ziffern |
| [Caveat](https://fontsource.org/fonts/caveat) | 5.3.0 (Fontsource) | SIL Open Font License 1.1 | Schriftzug im Lehrer-Programm |
| [DejaVu Sans Condensed](https://dejavu-fonts.github.io/) | Teilmenge in `fonts/` | DejaVu Fonts License (frei, auf Bitstream Vera basierend) | Schrift im PDF |

Zum Testen wird [Playwright](https://playwright.dev/) (Apache 2.0) verwendet. Es ist nicht im Programm enthalten.
