/* Rundgang durch das Handwerker-Wiki: hebt Elemente der aktuellen Seite nacheinander hervor und erklärt sie.
   Wird von wiki.js (Knopf «Hilfe») oder der Startseite bei Bedarf nachgeladen. Start: WIKI.startTour() */
(function(){
  var W = window.WIKI = window.WIKI || {};
  var de = function(){ return (document.documentElement.lang || "de").slice(0, 2) !== "en"; };
  var $ = function(s){ return document.querySelector(s); };
  var vis = function(el){ if(!el) return false; var r = el.getBoundingClientRect(); var cs = getComputedStyle(el); return r.width > 2 && r.height > 2 && cs.visibility !== "hidden" && cs.display !== "none"; };
  var first = function(sel){ var all = document.querySelectorAll(sel); for(var i = 0; i < all.length; i++) if(vis(all[i])) return all[i]; return null; };
  var exportBtn = function(){
    var b = document.querySelectorAll("button, a.btn");
    for(var i = 0; i < b.length; i++){ var x = b[i]; if(x.id === "wikiPrint" || !vis(x)) continue; if(/PDF|SVG|PNG|1:1|Schablone|Vorlage|Checkliste|Word/i.test(x.textContent)) return x; }
    return null;
  };

  /* Schritte: el = Selektor oder Funktion; fehlt das Element, wird der Schritt übersprungen */
  var START = [
    {el:"input#q", de:["Suchen", "Durchsucht das ganze Wiki auf einmal: Werkzeuge, Glossar, Fundorte, Schiffe, Namen und mehr."],
                  en:["Search", "Searches the whole wiki at once: tools, glossary, find sites, ships, names and more."]},
    {el:"#cats", de:["Bereiche", "Filtert die Werkzeuge nach Handwerk, Lager und Darstellung oder Wissen und Sprache."],
                en:["Categories", "Filters the tools by crafts, camp and re-enactment, or knowledge and language."]},
    {el:"#list", de:["Werkzeuge", "Eine Kachel anklicken öffnet das Werkzeug. Die meisten erzeugen Vorlagen, Pläne oder Listen zum Ausdrucken."],
                en:["Tools", "Click a tile to open the tool. Most of them create templates, plans or lists you can print."]},
    {el:".guide", de:["Anleitungen", "Alle Werkzeuge Schritt für Schritt erklärt, auch als PDF zum Mitnehmen."],
                  en:["Guides", "All tools explained step by step, also as a PDF to take along."]}
  ];
  var TOOLPAGE = [
    {el:"aside.left", de:["Auswahl und Einstellungen", "Hier legst du fest, was du brauchst: Masse, Filter, Auswahl. Eingaben bleiben auf deinem Gerät gespeichert."],
                     en:["Selection and settings", "Set what you need here: measurements, filters, choices. Your input stays on your device."]},
    {el:"section.stage, .stagewrap", de:["Ergebnis", "Hier siehst du das Ergebnis sofort. Änderungen links wirken direkt."],
                                    en:["Result", "The result appears here immediately. Changes on the left take effect right away."]},
    {el:"aside.right", de:["Details", "Übersicht, Hinweise oder Details zum gewählten Eintrag."],
                       en:["Details", "Overview, notes or details for the selected entry."]},
    {el:".lang", de:["Sprache", "Deutsch oder Englisch. Die Wahl bleibt beim Seitenwechsel erhalten."],
                 en:["Language", "German or English. Your choice is kept when you switch pages."]},
    {el:exportBtn, de:["Exporte", "PDF in Originalgrösse, Schnittbogen, Bilder oder Listen zum Mitnehmen. Beim Drucken «Tatsächliche Grösse / 100 %» wählen, damit die Masse stimmen."],
                   en:["Exports", "Actual-size PDFs, pattern sheets, images or lists to take along. When printing choose “Actual size / 100 %” so the measurements are right."]},
    {el:".wk-gl", de:["Wörter erklären", "Gestrichelt unterstrichene Wörter erklären sich per Klick. Dahinter steckt das Glossar Altnordisch."],
                 en:["Word hints", "Click words with a dotted underline to see what they mean. They come from the Old Norse glossary."]}
  ];
  var BAR = [
    {el:"#wikiHome", de:["Zurück zur Startseite", "Von jeder Seite aus kommst du hier zur Übersicht aller Werkzeuge."],
                    en:["Back to the start page", "From every page this takes you to the overview of all tools."]},
    {el:"#wikiPortal", de:["Vereinsportal", "Zurück zum Portal der Sippe (Schichtplanung, Mitgliederbereich)."],
                      en:["Club portal", "Back to the kindred's portal (shift planning, member area)."]},
    {el:"#wikiTheme", de:["Hell oder Dunkel", "Hell eignet sich für Sonne und fürs Drucken. Die Wahl bleibt gespeichert."],
                     en:["Light or dark", "Light is good in bright sun and for printing. Your choice is saved."]},
    {el:"#wikiPrint", de:["Seite drucken", "Druckt die ganze Seite oder speichert sie als PDF. Für einzelne Vorlagen gibt es die Export-Knöpfe im Werkzeug."],
                     en:["Print page", "Prints the whole page or saves it as a PDF. For single templates use the export buttons in the tool."]},
    {el:"#wikiFb", de:["Fehler gefunden?", "Meldungen an den Vorstand: Fehler, Wünsche und Fragen. Sie erscheinen direkt im Adminbereich der Sippe."],
                  en:["Found a mistake?", "Send the board a message: bugs, wishes and questions. They show up directly in the kindred's admin area."]}
  ];

  function steps(){
    var onStart = !!$("input#q") && !!$("#cats");
    var list = (onStart ? START : TOOLPAGE).concat(BAR), out = [];
    list.forEach(function(s){
      var el = typeof s.el === "function" ? s.el() : first(s.el);
      if(vis(el)) out.push({el: el, t: (de() ? s.de : s.en)});
    });
    return out;
  }

  var T = function(a, b){ return de() ? a : b; };

  W.startTour = function(){
    if(document.querySelector(".wk-tour-card")) return;
    var list = steps(); if(!list.length) return;
    var i = 0;
    var block = document.createElement("div"); block.className = "wk-tour-block";
    var hl = document.createElement("div"); hl.className = "wk-tour-hl";
    var card = document.createElement("div"); card.className = "wk-tour-card"; card.setAttribute("role", "dialog"); card.setAttribute("aria-live", "polite");
    document.body.appendChild(block); document.body.appendChild(hl); document.body.appendChild(card);

    var end = function(){
      try{ localStorage.setItem("wiki-tour-seen", "1"); }catch(e){}
      window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); document.removeEventListener("keydown", key, true);
      block.remove(); hl.remove(); card.remove();
    };
    var place = function(){
      var s = list[i], r = s.el.getBoundingClientRect(), vw = innerWidth, vh = innerHeight, pad = 6;
      var x0 = Math.max(4, r.left - pad), y0 = Math.max(4, r.top - pad), x1 = Math.min(vw - 4, r.right + pad), y1 = Math.min(vh - 4, r.bottom + pad);
      hl.style.cssText = "left:" + x0 + "px;top:" + y0 + "px;width:" + (x1 - x0) + "px;height:" + (y1 - y0) + "px";
      var cw = Math.min(340, vw - 16); card.style.width = cw + "px";
      var ch = card.offsetHeight, below = vh - y1, above = y0, top;
      if(below >= ch + 14) top = y1 + 12; else if(above >= ch + 14) top = y0 - ch - 12; else top = vh - ch - 12;
      var left = Math.min(Math.max(8, x0 + (x1 - x0) / 2 - cw / 2), vw - cw - 8);
      card.style.left = left + "px"; card.style.top = Math.max(8, top) + "px";
    };
    var show = function(){
      var s = list[i], last = i === list.length - 1;
      s.el.scrollIntoView({block: "center", inline: "nearest"});
      card.innerHTML = '<div class="wk-tour-n">' + T("Schritt ", "Step ") + (i + 1) + " / " + list.length + '</div><h3></h3><p></p>' +
        '<div class="wk-tour-b"><button type="button" class="wk-tour-skip"></button><span class="wk-tour-sp"></span><button type="button" class="wk-tour-prev"></button><button type="button" class="wk-tour-next"></button></div>';
      card.querySelector("h3").textContent = s.t[0]; card.querySelector("p").textContent = s.t[1];
      var sk = card.querySelector(".wk-tour-skip"), pv = card.querySelector(".wk-tour-prev"), nx = card.querySelector(".wk-tour-next");
      sk.textContent = T("Beenden", "Close"); pv.textContent = T("Zurück", "Back"); nx.textContent = last ? T("Fertig", "Done") : T("Weiter", "Next");
      pv.disabled = i === 0; sk.hidden = last;
      sk.onclick = end; pv.onclick = function(){ if(i > 0){ i--; show(); } }; nx.onclick = function(){ if(last) end(); else { i++; show(); } };
      requestAnimationFrame(function(){ place(); nx.focus({preventScroll: true}); });
    };
    var key = function(e){
      if(e.key === "Escape"){ e.preventDefault(); end(); }
      else if(e.key === "ArrowRight" || e.key === "Enter"){ if(e.target && e.target.tagName === "BUTTON" && e.key === "Enter") return; e.preventDefault(); if(i < list.length - 1){ i++; show(); } else end(); }
      else if(e.key === "ArrowLeft"){ e.preventDefault(); if(i > 0){ i--; show(); } }
    };
    block.onclick = end;
    window.addEventListener("resize", place); window.addEventListener("scroll", place, true); document.addEventListener("keydown", key, true);
    show();
  };
})();
