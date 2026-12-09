/* Gemeinsamer PDF-Baukasten für die Handwerker-Wiki-Werkzeuge (Lagerplaner, Holzarten, Schiffe, Fundorte).
   Nutzung: const P = await WIKI.pdf.start({format:"a4", orient:"l", title:"…", sub:"…"});
            P.h2("…"); P.p("…"); P.table(cols, rows); await P.svg(svgString, x, y, w, h); await P.save("datei.pdf"); */
(function(){
  var W = window.WIKI = window.WIKI || {};
  var JSPDF = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
  var SVG2PDF = "https://cdn.jsdelivr.net/npm/svg2pdf.js@2.2.3/dist/svg2pdf.umd.min.js";
  var loadScript = function(src){ return new Promise(function(res, rej){ var s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); };
  var en = function(){ return (document.documentElement.lang || "de").slice(0, 2) === "en"; };
  // Standard-Schriften von jsPDF kennen nur Latin-1: typografische Zeichen ersetzen
  var plain = function(s){
    return String(s == null ? "" : s).replace(/[–—−‑]/g, "-").replace(/[“”„«»]/g, '"').replace(/[‘’‹›]/g, "'").replace(/…/g, "...")
      .replace(/≈/g, "~").replace(/→/g, "->").replace(/←/g, "<-").replace(/↗/g, "").replace(/[☐□]/g, "").replace(/ /g, " ")
      .replace(/[^\u0000-ÿ]/g, "");
  };

  function download(filename, blob){
    return window.claude.use("downloads").then(function(d){ return d.save({filename: filename, data: blob}); });
  }

  W.pdf = {
    plain: plain, en: en,
    libs: async function(){
      if(!window.jspdf) await loadScript(JSPDF);
      if(!window.jspdf.jsPDF.API.svg) await loadScript(SVG2PDF);
    },
    start: async function(o){
      o = o || {};
      await W.pdf.libs();
      var jsPDF = window.jspdf.jsPDF;
      var doc = new jsPDF({unit: "mm", format: o.format || "a4", orientation: o.orient === "l" ? "landscape" : "portrait"});
      var PW = doc.internal.pageSize.getWidth(), PH = doc.internal.pageSize.getHeight(), m = o.margin || 14, y = m;
      var holder = document.createElement("div"); holder.style.cssText = "position:absolute;left:-9999px;top:0"; document.body.appendChild(holder);
      var GREEN = [63, 112, 48], INK = [38, 32, 24], MUTED = [110, 98, 80];
      var P = {doc: doc, W: PW, H: PH, m: m, GREEN: GREEN, INK: INK, MUTED: MUTED};
      Object.defineProperty(P, "y", {get: function(){ return y; }, set: function(v){ y = v; }});

      P.ensure = function(h){ if(y + h > PH - m - 4){ doc.addPage(); y = m + 4; return true; } return false; };
      P.head = function(title, sub){
        doc.setFont("times", "bold"); doc.setFontSize(o.titleSize || 22); doc.setTextColor.apply(doc, INK);
        doc.text(plain(title), m, y + 7);
        y += 11;
        if(sub){ doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor.apply(doc, MUTED); doc.text(plain(sub), m, y + 1); y += 5; }
        doc.setDrawColor.apply(doc, GREEN); doc.setLineWidth(0.6); doc.line(m, y, PW - m, y); y += 5;
        doc.setTextColor.apply(doc, INK);
      };
      P.h2 = function(text){
        P.ensure(12);
        doc.setFont("times", "bold"); doc.setFontSize(13); doc.setTextColor.apply(doc, INK);
        doc.text(plain(text), m, y + 4); y += 7.5;
      };
      P.p = function(text, size, color){
        size = size || 9.5; var lh = size * 0.45;
        doc.setFont("helvetica", "normal"); doc.setFontSize(size); doc.setTextColor.apply(doc, color || INK);
        var lines = doc.splitTextToSize(plain(text), PW - 2 * m);
        for(var i = 0; i < lines.length; i++){ P.ensure(lh + 1); doc.text(lines[i], m, y + lh); y += lh + 0.6; }
        y += 1.5;
      };
      /* Tabelle. cols: [{h:"Kopf", w:Gewicht, align:"left|center|right"}]
         Zellen: Text | {dots:n, of:5} (Bewertung) | {box:true} (Kästchen zum Abhaken) | {text:"…", bold:true, color:[r,g,b]} */
      P.table = function(cols, rows, t){
        t = t || {};
        var size = t.size || 8.5, lh = size * 0.42, pad = 1.6, total = cols.reduce(function(s, c){ return s + (c.w || 1); }, 0), avail = PW - 2 * m;
        var cw = cols.map(function(c){ return avail * (c.w || 1) / total; });
        var header = function(){
          doc.setFont("helvetica", "bold"); doc.setFontSize(size);
          var hl = cols.map(function(c, i){ return doc.splitTextToSize(plain(c.h), cw[i] - 2 * pad); });
          var hh = Math.max.apply(null, hl.map(function(l){ return l.length; })) * lh + 2.6;
          P.ensure(hh + 2);
          doc.setFillColor(232, 226, 210); doc.rect(m, y, avail, hh, "F");
          doc.setTextColor.apply(doc, INK);
          var x = m;
          cols.forEach(function(c, i){
            var tx = c.align === "center" ? x + cw[i] / 2 : c.align === "right" ? x + cw[i] - pad : x + pad;
            hl[i].forEach(function(ln, li){ doc.text(ln, tx, y + 1.3 + lh * 0.95 + li * lh, {align: c.align || "left"}); });
            x += cw[i];
          });
          y += hh;
        };
        header();
        rows.forEach(function(row, ri){
          doc.setFont("helvetica", "normal"); doc.setFontSize(size);
          var cells = row.map(function(c, i){
            var obj = (c !== null && typeof c === "object") ? c : {text: c};
            var lines = (obj.dots != null || obj.box) ? [""] : doc.splitTextToSize(plain(obj.text), cw[i] - 2 * pad);
            return {obj: obj, lines: lines};
          });
          var rh = Math.max(t.minRow || 6, Math.max.apply(null, cells.map(function(c){ return c.lines.length; })) * lh + 2 * pad - 0.4);
          if(P.ensure(rh + 1)) header();
          if(ri % 2 === 1){ doc.setFillColor(246, 243, 235); doc.rect(m, y, avail, rh, "F"); }
          var x = m;
          cells.forEach(function(c, i){
            var obj = c.obj, align = cols[i].align || "left";
            if(obj.dots != null){
              var of = obj.of || 5, r = 0.95, gap = 2.6, x0 = x + (cw[i] - (of - 1) * gap) / 2;
              for(var k = 0; k < of; k++){
                doc.setDrawColor.apply(doc, GREEN); doc.setLineWidth(0.25);
                if(k < obj.dots){ doc.setFillColor.apply(doc, GREEN); doc.circle(x0 + k * gap, y + rh / 2, r, "FD"); }
                else { doc.setFillColor(255, 255, 255); doc.circle(x0 + k * gap, y + rh / 2, r, "FD"); }
              }
            } else if(obj.box){
              doc.setDrawColor.apply(doc, INK); doc.setLineWidth(0.3); doc.rect(x + cw[i] / 2 - 1.8, y + rh / 2 - 1.8, 3.6, 3.6);
            } else {
              doc.setFont("helvetica", obj.bold ? "bold" : "normal"); doc.setTextColor.apply(doc, obj.color || INK);
              var tx = align === "center" ? x + cw[i] / 2 : align === "right" ? x + cw[i] - pad : x + pad;
              c.lines.forEach(function(ln, li){ doc.text(ln, tx, y + pad + lh * 0.9 + li * lh, {align: align}); });
            }
            x += cw[i];
          });
          doc.setDrawColor(215, 208, 190); doc.setLineWidth(0.15); doc.line(m, y + rh, m + avail, y + rh);
          y += rh;
        });
        y += 3;
      };
      P.svg = async function(svgStr, x, yy, w, h){
        var el = new DOMParser().parseFromString(svgStr, "image/svg+xml").documentElement;
        holder.appendChild(el);
        try{ await doc.svg(el, {x: x, y: yy, width: w, height: h}); } finally { el.remove(); }
      };
      P.save = async function(filename){
        var n = doc.getNumberOfPages();
        for(var i = 1; i <= n; i++){
          doc.setPage(i);
          doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor.apply(doc, MUTED);
          doc.text(plain("Jörmuntösk · " + (en() ? "Craft Wiki" : "Handwerker-Wiki") + " · jormuntosk.ch"), m, PH - 7);
          doc.text(plain((en() ? "Page " : "Seite ") + i + " / " + n), PW - m, PH - 7, {align: "right"});
        }
        if(W.decoratePdf) W.decoratePdf(doc);
        doc.setProperties({title: plain(o.title || "Jörmuntösk"), author: "Jörmuntösk"});
        holder.remove();
        await download(filename, doc.output("blob"));
      };
      P.discard = function(){ holder.remove(); };
      if(o.title) P.head(o.title, o.sub);
      return P;
    },
    /* Knopf-Helfer: führt fn aus, zeigt Status und fängt Fehler ab */
    run: async function(btn, statusEl, fn){
      var de = !en(), old = btn ? btn.disabled : false;
      var say = function(txt, err){ if(statusEl){ statusEl.textContent = txt; statusEl.classList.toggle("err", !!err); } };
      if(btn) btn.disabled = true;
      say(de ? "PDF wird erstellt …" : "Creating PDF …");
      try{ await fn(); say(de ? "PDF gespeichert." : "PDF saved."); }
      catch(e){
        if(e && e.code === "declined") say("");
        else say(de ? "PDF konnte nicht erstellt werden (Internetverbindung für die PDF-Bibliothek nötig)." : "Could not create the PDF (internet connection needed for the PDF library).", true);
        if(window.console) console.warn(e);
      }
      finally{ if(btn) btn.disabled = old; }
    }
  };
})();
