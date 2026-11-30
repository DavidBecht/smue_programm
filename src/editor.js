/* Code-Editor (CodeMirror 6) für Python-Aufgaben. build.js bündelt diese Datei mit esbuild zu window.SMU_EDITOR. */
import { EditorState, StateField, StateEffect } from '@codemirror/state';
import { EditorView, ViewPlugin, showTooltip, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection } from '@codemirror/view';
import { history, historyKeymap, defaultKeymap, indentWithTab } from '@codemirror/commands';
import { syntaxHighlighting, syntaxTree, HighlightStyle, indentUnit, indentOnInput, bracketMatching } from '@codemirror/language';
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap, acceptCompletion } from '@codemirror/autocomplete';
import { python, pythonLanguage } from '@codemirror/lang-python';
import { tags as t, highlightTree } from '@lezer/highlight';

/* Farben stehen in student.css (.tok-…), damit sie dem hellen und dunklen Aussehen folgen */
const farben = HighlightStyle.define([
  { tag: [t.keyword, t.modifier, t.operatorKeyword, t.controlKeyword, t.definitionKeyword, t.moduleKeyword], class: 'tok-wort' },
  { tag: [t.string, t.special(t.string)], class: 'tok-text' },
  { tag: [t.number, t.bool, t.null], class: 'tok-zahl' },
  { tag: t.comment, class: 'tok-kommentar' },
  { tag: [t.function(t.variableName), t.function(t.definition(t.variableName)), t.function(t.propertyName)], class: 'tok-funktion' },
  { tag: [t.className, t.definition(t.className), t.typeName], class: 'tok-klasse' },
  { tag: [t.meta, t.self], class: 'tok-meta' }
]);
const ART = { function: 'function', class: 'class', module: 'namespace', instance: 'variable', statement: 'variable', param: 'variable', keyword: 'keyword', property: 'property', path: 'text' };

/* Vorschläge kommen von außen (Jedi): vorschlag(code, zeile, spalte) → Promise<[[name, art]]> */
function quelle(vorschlag) {
  return async (ctx) => {
    const wort = ctx.matchBefore(/\w*/), punkt = ctx.state.sliceDoc(Math.max(0, wort.from - 1), wort.from) === '.';
    if (!ctx.explicit && !punkt && wort.from === wort.to) return null;
    await new Promise((r) => setTimeout(r, 120)); /* beim schnellen Tippen nicht jede Zwischenstufe fragen */
    if (ctx.aborted) return null;
    const zeile = ctx.state.doc.lineAt(ctx.pos);
    let liste;
    try { liste = await vorschlag(ctx.state.doc.toString(), zeile.number, ctx.pos - zeile.from); } catch (e) { return null; }
    if (ctx.aborted || !liste.length) return null;
    return { from: wort.from, validFor: /^\w*$/, options: liste.map(([name, art]) => ({ label: name, type: ART[art] || 'variable', boost: name.startsWith('_') ? -50 : 0 })) };
  };
}

/* Parameterhilfe: Steht der Cursor in den Klammern eines Aufrufs wie Track(…), zeigt ein Hinweis darüber die
   Parameter (von Jedi), der gerade getippte fett. signatur(code, zeile, spalte) → Promise<{name, params, aktiv}|null> */
const sigSetzen = StateEffect.define();
const sigFeld = StateField.define({
  create: () => null,
  update(wert, tr) {
    for (const e of tr.effects) if (e.is(sigSetzen)) wert = e.value;
    if (wert && tr.docChanged) wert = Object.assign({}, wert, { pos: tr.changes.mapPos(wert.pos) });
    return wert;
  },
  provide: (feld) => showTooltip.compute([feld], (state) => {
    const w = state.field(feld);
    if (!w) return null;
    return { pos: w.pos, above: true, create: () => {
      const dom = document.createElement('div');
      dom.className = 'cm-signatur';
      dom.setAttribute('role', 'status');
      dom.append(w.s.name + '(');
      w.s.params.forEach((p, i) => {
        if (i) dom.append(', ');
        const teil = document.createElement(i === w.s.aktiv ? 'b' : 'span');
        teil.textContent = p;
        dom.append(teil);
      });
      dom.append(')');
      return { dom };
    } };
  })
});
/* Position der öffnenden Klammer, wenn der Cursor in den Argumenten eines Aufrufs steht, sonst null */
function aufrufKlammer(state, pos) {
  for (let n = syntaxTree(state).resolveInner(pos, -1); n; n = n.parent) {
    if (n.name === 'ArgList' && n.parent && n.parent.name === 'CallExpression' && pos > n.from) {
      const zu = state.sliceDoc(n.to - 1, n.to) === ')';
      if (pos < n.to || !zu) return n.from;
    }
  }
  return null;
}
function sigHilfe(frage) {
  return [sigFeld, ViewPlugin.fromClass(class {
    constructor(view) { this.view = view; this.uhr = null; this.nr = 0; }
    update(u) {
      if (!u.docChanged && !u.selectionSet && !u.focusChanged) return;
      const st = u.state, pos = st.selection.main.head, k = u.view.hasFocus ? aufrufKlammer(st, pos) : null, nr = ++this.nr;
      clearTimeout(this.uhr);
      if (k === null) {
        if (st.field(sigFeld)) setTimeout(() => { if (nr === this.nr) this.view.dispatch({ effects: sigSetzen.of(null) }); }, 0);
        return;
      }
      this.uhr = setTimeout(async () => {
        const zeile = st.doc.lineAt(pos);
        let s = null;
        try { s = await frage(st.doc.toString(), zeile.number, pos - zeile.from); } catch (e) { s = null; }
        if (nr !== this.nr) return;
        this.view.dispatch({ effects: sigSetzen.of(s && s.name && Array.isArray(s.params) ? { pos: k, s } : null) });
      }, 180);
    }
    destroy() { clearTimeout(this.uhr); this.nr++; }
  }), keymap.of([{ key: 'Escape', run: (v) => { if (!v.state.field(sigFeld)) return false; v.dispatch({ effects: sigSetzen.of(null) }); return true; } }])];
}

/* Färbt Python-Code in einem Element (für Codeblöcke im Fragetext), ohne Editor */
export function faerben(el, code) {
  let pos = 0;
  highlightTree(pythonLanguage.parser.parse(code), farben, (von, bis, klasse) => {
    if (von > pos) el.append(code.slice(pos, von));
    const s = document.createElement('span');
    s.className = klasse;
    s.textContent = code.slice(von, bis);
    el.append(s);
    pos = bis;
  });
  if (pos < code.length) el.append(code.slice(pos));
}

/* Für Tests: die Editor-Ansicht zu einem DOM-Element (öffentliche API von CodeMirror) */
export function finde(dom) { return EditorView.findFromDOM(dom); }

export function erstellen(eltern, o) {
  const teile = [
    lineNumbers(), highlightActiveLineGutter(), drawSelection(), highlightActiveLine(), bracketMatching(),
    python(), syntaxHighlighting(farben), indentUnit.of('    '), EditorState.tabSize.of(4),
    EditorView.contentAttributes.of({ 'aria-label': o.label || 'Code', spellcheck: 'false', autocorrect: 'off', autocapitalize: 'off', translate: 'no' })
  ];
  if (o.nurLesen) {
    teile.push(EditorState.readOnly.of(true), keymap.of(defaultKeymap));
  } else {
    teile.push(history(), closeBrackets(), indentOnInput());
    if (o.vorschlag) teile.push(autocompletion({ override: [quelle(o.vorschlag)], icons: false }));
    if (o.signatur) teile.push(sigHilfe(o.signatur));
    teile.push(keymap.of([{ key: 'Tab', run: acceptCompletion }, ...closeBracketsKeymap, ...(o.vorschlag ? completionKeymap : []), ...historyKeymap, indentWithTab, ...defaultKeymap]));
    teile.push(EditorView.updateListener.of((u) => { if (u.docChanged && o.aendern) o.aendern(u.state.doc.toString()); }));
  }
  const ansicht = new EditorView({ parent: eltern, state: EditorState.create({ doc: o.text || '', extensions: teile }) });
  return {
    text: () => ansicht.state.doc.toString(),
    setzen: (text) => ansicht.dispatch({ changes: { from: 0, to: ansicht.state.doc.length, insert: text } }),
    fokus: () => ansicht.focus()
  };
}
