"""Verkleinert das Jedi-Wheel für die Einbettung: Typangaben für Fremdbibliotheken (typeshed/stubs, Django)
entfallen, Standardbibliothek und Lizenzen bleiben. Aufruf im Ordner vendor:

    python -m pip download --no-deps --only-binary=:all: jedi==0.20.1 parso==0.8.7
    python schlank.py
"""
import os
import zipfile

WEG = ('jedi/third_party/typeshed/stubs/', 'jedi/third_party/django-stubs/django-stubs/')
for quelle, ziel in (('jedi-0.20.1-py2.py3-none-any.whl', 'jedi.zip'), ('parso-0.8.7-py2.py3-none-any.whl', 'parso.zip')):
    with zipfile.ZipFile(quelle) as ein, zipfile.ZipFile(ziel, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as aus:
        for eintrag in ein.infolist():
            if eintrag.filename.startswith(WEG) or eintrag.filename.endswith('/RECORD'):
                continue
            aus.writestr(eintrag, ein.read(eintrag), zipfile.ZIP_DEFLATED, 9)
    os.remove(quelle)
    print(ziel, os.path.getsize(ziel) // 1024, 'KB')
