/* MEGACARD für MegaCard-Aufgaben (C): Anzeige wie megasim, gebraucht von Schüler-Datei, Lehrer-Programm und „Abgaben prüfen“.
   Braucht window.MEGASIM (megasim-web, vendor/megasim-web.js).
     SMU_MEGACARD.bild(bytes, massstab)  -> <canvas> mit dem Display (1024 Byte Bildspeicher), für Soll und Ist
     SMU_MEGACARD.karte(name)            -> { el, starten(wasm), stopp(), laeuft(), fertig } zum Ausprobieren (braucht JSPI)
   Bedienung der Karte wie in megasim: Taster 1–4 oder Pfeile (auch per Klick), R oder RESET, Poti mit Mausrad oder auf dem Balken. */
(function () {
  'use strict';
  var F = { RAND: '#1e50dc', BG: '#050c05', AN: '#50ff78', PANEL: '#141414', LED_AN: '#ff3232', LED_SCHWACH: '#641414', LED_AUS: '#3c3c3c',
    T_AN: '#ff5050', T_AUS: '#323232', RESET: '#b43c3c', TEXT: '#a0a0a0', POTI: '#e6b428' };
  var FONT = '11px Consolas, "Lucida Console", monospace';

  function oled(ctx, b, x0, y0, s) {
    ctx.fillStyle = F.BG; ctx.fillRect(x0, y0, 128 * s, 64 * s);
    if (!b) return;
    ctx.fillStyle = F.AN;
    for (var y = 0; y < 64; y++) for (var x = 0; x < 128; x++) if ((b[(y >> 3) * 128 + x] >> (y & 7)) & 1) ctx.fillRect(x0 + x * s, y0 + y * s, s, s);
  }
  function leinwand(w, h) {
    var c = document.createElement('canvas'), d = window.devicePixelRatio || 1;
    c.width = w * d; c.height = h * d; c.style.width = w + 'px'; c.style.height = h + 'px';
    var ctx = c.getContext('2d'); ctx.scale(d, d);
    return { c: c, ctx: ctx };
  }

  /* Ein Display-Bild, z. B. Soll und Ist eines Prüfpunkts. Mit portc (0–255) darunter die LEDs L7 … L0. */
  function bild(bytes, massstab, portc) {
    var s = massstab || 2, w = 128 * s + 4, hd = 64 * s + 4, leds = typeof portc === 'number', l = leinwand(w, hd + (leds ? 16 : 0));
    l.ctx.fillStyle = F.RAND; l.ctx.fillRect(0, 0, w, hd);
    oled(l.ctx, bytes, 2, 2, s);
    if (leds) {
      l.ctx.fillStyle = F.PANEL; l.ctx.fillRect(0, hd, w, 16);
      for (var i = 0; i < 8; i++) {
        l.ctx.fillStyle = (portc >> i) & 1 ? F.LED_AN : F.LED_AUS;
        l.ctx.beginPath(); l.ctx.arc(w / 2 + (3.5 - i) * 14, hd + 8, 5, 0, 2 * Math.PI); l.ctx.fill();
      }
    }
    l.c.className = 'mc-bild'; l.c.setAttribute('role', 'img');
    l.c.setAttribute('aria-label', 'Display' + (leds ? ', LEDs L7 bis L0: ' + ('00000000' + portc.toString(2)).slice(-8) : ''));
    return l.c;
  }

  var S = 3, R = 4, W = 128 * S + 2 * R, OBEN = 64 * S + 2 * R, PANEL = 62, POTI_H = 24, H = OBEN + PANEL + POTI_H;
  var TW = 36, TH = 26, TX0 = W - 4 * (TW + 4) - 4, TY = OBEN + (PANEL - TH) / 2 + 4;
  var RST = { x: 8 * 20 + 8, y: OBEN + (PANEL - 22) / 2 + 4, w: 50, h: 22 }, POTI = { x: 92, y: OBEN + PANEL + 4, w: W - 100, h: 14 };
  var TASTER = [['S3', 3], ['S2', 2], ['S1', 1], ['S0', 0]], TASTEN = { '1': 0, '2': 1, '3': 2, '4': 3, ArrowRight: 0, ArrowLeft: 1, ArrowDown: 2, ArrowUp: 3 };

  /* Die Karte zum Ausprobieren: zeichnet 15-mal je Sekunde, solange ein Programm läuft */
  function karte(name) {
    var l = leinwand(W, H), cv = l.c, ctx = l.ctx, lauf = null, wasm = null, eeprom = null, poti = 512, gedrueckt = {}, uhr = null, zieht = false, klick = null;
    cv.tabIndex = 0; cv.className = 'mc-karte';
    cv.setAttribute('aria-label', 'MEGACARD: Display, LEDs, Taster S0 bis S3 und Poti. Taster 1 bis 4, R für Reset, Poti mit Mausrad.');
    function zeichnen() {
      ctx.fillStyle = F.RAND; ctx.fillRect(0, 0, W, OBEN);
      oled(ctx, lauf ? lauf.bild() : null, R, R, S);
      ctx.fillStyle = F.PANEL; ctx.fillRect(0, OBEN, W, PANEL + POTI_H);
      var portc = lauf ? lauf.portc() : 0, ddrc = lauf ? lauf.ddrc() : 0;
      ctx.font = FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      for (var i = 0; i < 8; i++) {
        var cx = 12 + (7 - i) * 20, cy = OBEN + PANEL / 2 - 2, b = 1 << i;
        ctx.fillStyle = !(portc & b) ? F.LED_AUS : (ddrc & b) ? F.LED_AN : F.LED_SCHWACH;
        ctx.beginPath(); ctx.arc(cx, cy, 8, 0, 2 * Math.PI); ctx.fill();
        ctx.fillStyle = F.TEXT; ctx.fillText('L' + i, cx, cy + 10);
      }
      ctx.fillStyle = F.RESET; ctx.fillRect(RST.x, RST.y, RST.w, RST.h);
      ctx.fillStyle = '#fff'; ctx.fillText('RESET', RST.x + RST.w / 2, RST.y + 5);
      TASTER.forEach(function (t, i) {
        var x = TX0 + i * (TW + 4);
        ctx.fillStyle = gedrueckt[t[1]] ? F.T_AN : F.T_AUS; ctx.fillRect(x, TY, TW, TH);
        ctx.fillStyle = '#fff'; ctx.fillText(t[0], x + TW / 2, TY + 3);
        ctx.fillStyle = '#c8c8c8'; ctx.fillText(String(t[1] + 1), x + TW / 2, TY + 14);
      });
      ctx.textAlign = 'left'; ctx.fillStyle = F.TEXT; ctx.fillText('Poti ' + String(poti).padStart(4), 8, POTI.y + 1);
      ctx.fillStyle = F.T_AUS; ctx.fillRect(POTI.x, POTI.y, POTI.w, POTI.h);
      ctx.fillStyle = F.POTI; ctx.fillRect(POTI.x, POTI.y, Math.round(POTI.w * poti / 1023), POTI.h);
    }
    function taste(bit, an) { if (!!gedrueckt[bit] === an) return; gedrueckt[bit] = an; if (lauf) lauf.taste(bit, an); zeichnen(); }
    function potiSetzen(w) { poti = Math.max(0, Math.min(1023, Math.round(w))); if (lauf) lauf.poti(poti); zeichnen(); }
    function stelle(e) { var b = cv.getBoundingClientRect(); return { x: (e.clientX - b.left) * W / b.width, y: (e.clientY - b.top) * H / b.height }; }
    function drin(p, r) { return p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h; }
    cv.addEventListener('pointerdown', function (e) {
      var p = stelle(e); cv.focus();
      if (drin(p, RST)) { reset(); return; }
      if (drin(p, POTI)) { zieht = true; cv.setPointerCapture(e.pointerId); potiSetzen((p.x - POTI.x) / POTI.w * 1023); return; }
      TASTER.forEach(function (t, i) { if (drin(p, { x: TX0 + i * (TW + 4), y: TY, w: TW, h: TH })) { klick = t[1]; taste(t[1], true); cv.setPointerCapture(e.pointerId); } });
    });
    cv.addEventListener('pointermove', function (e) { if (zieht) potiSetzen((stelle(e).x - POTI.x) / POTI.w * 1023); });
    function los() { zieht = false; if (klick !== null) { taste(klick, false); klick = null; } }
    cv.addEventListener('pointerup', los); cv.addEventListener('pointercancel', los);
    cv.addEventListener('wheel', function (e) { e.preventDefault(); potiSetzen(poti + (e.deltaY < 0 ? 16 : -16)); }, { passive: false });
    cv.addEventListener('keydown', function (e) {
      if (e.key in TASTEN) { e.preventDefault(); taste(TASTEN[e.key], true); }
      else if ((e.key === 'r' || e.key === 'R') && !e.repeat) { e.preventDefault(); reset(); }
      else if (e.key === '+' || e.key === '-') { e.preventDefault(); potiSetzen(poti + (e.key === '+' ? 16 : -16)); }
    });
    cv.addEventListener('keyup', function (e) { if (e.key in TASTEN) taste(TASTEN[e.key], false); });
    cv.addEventListener('blur', function () { Object.keys(gedrueckt).forEach(function (b) { taste(Number(b), false); }); });

    var api = { el: cv, fertig: null, laeuft: function () { return !!lauf; }, zeit: function () { return lauf ? lauf.zeit() : 0; } };
    function stopp() {
      if (lauf) { eeprom = lauf.eeprom(); lauf.stopp(); }
      lauf = null; clearInterval(uhr); uhr = null; zeichnen();
    }
    function starten(neu) {
      stopp(); wasm = neu || wasm;
      if (!wasm || !window.MEGASIM.jspi) return null;
      var l = lauf = window.MEGASIM.starten(wasm, { eeprom: eeprom });
      l.poti(poti); Object.keys(gedrueckt).forEach(function (b) { if (gedrueckt[b]) l.taste(Number(b), true); });
      uhr = setInterval(zeichnen, 1000 / 15);
      api.fertig = l.fertig.then(function (e) { if (lauf === l) { lauf = null; clearInterval(uhr); zeichnen(); } return e; });
      return api.fertig;
    }
    /* Wie RESET in megasim: von vorn, das EEPROM bleibt */
    function reset() { if (wasm && api.onreset) api.onreset(starten()); }
    api.starten = starten; api.stopp = stopp;
    zeichnen();
    return api;
  }

  window.SMU_MEGACARD = { bild: bild, karte: karte };
})();
