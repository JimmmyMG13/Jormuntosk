/* Kleine Überraschungen im Wiki. Wird von wiki.js nach dem Laden nachgeladen, stört nichts und druckt nichts. */
(function(){
  var de = function(){ return (document.documentElement.lang || "de").slice(0, 2) !== "en"; };
  var T = function(a, b){ return de() ? a : b; };
  var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Gemeinsame Hülle für Effekte und Sprüche */
  var layer = function(){
    var l = document.createElement("div"); l.className = "wk-egg"; document.body.appendChild(l); return l;
  };
  var toast = function(text, ms){
    var t = document.createElement("div"); t.className = "wk-egg-toast"; t.setAttribute("role", "status"); t.textContent = text;
    document.body.appendChild(t); requestAnimationFrame(function(){ t.classList.add("on"); });
    setTimeout(function(){ t.classList.remove("on"); setTimeout(function(){ t.remove(); }, 400); }, ms || 4500);
  };

  if(window.WIKI) window.WIKI.toast = toast;

  /* 1. Konami-Code: Raben */
  var KON = ["ArrowUp","ArrowUp","ArrowDown","ArrowDown","ArrowLeft","ArrowRight","ArrowLeft","ArrowRight","b","a"], kp = 0;
  var ravens = function(){
    toast(T("Hugin und Munin haben dich gesehen.", "Huginn and Muninn have seen you."), 5000);
    if(still) return;
    var l = layer(), n = 9;
    for(var i = 0; i < n; i++){
      var r = document.createElement("div"); r.className = "wk-raven";
      r.innerHTML = '<svg viewBox="0 0 64 40" width="' + (34 + (i % 3) * 12) + '" fill="currentColor"><path d="M2 22c8-2 14-8 20-16 2 6 6 9 12 10 6-2 12-6 18-12-1 8-5 15-12 19 4 0 8-1 12-3-4 6-11 9-19 9l-7 7-2-8C14 28 8 26 2 22z"/></svg>';
      r.style.top = (6 + Math.random() * 62) + "vh";
      r.style.animationDuration = (5 + Math.random() * 3) + "s";
      r.style.animationDelay = (i * 0.35) + "s";
      l.appendChild(r);
    }
    setTimeout(function(){ l.remove(); }, 10500);
  };

  /* 2. Logo 7x anklicken (nur das grosse Logo der Startseite): Hávamál-Spruch (eigene, kurze Wiedergabe) */
  var SAYINGS = [
    ["Vieh stirbt, Sippen sterben, du selbst stirbst wie sie. Doch eines weiss ich, das nie stirbt: das Urteil über jeden Toten.", "Cattle die, kinsmen die, you yourself will die. But one thing I know that never dies: the verdict on each dead man."],
    ["Ein Gast braucht Wasser, ein Handtuch und freundliches Wort, wenn er ins Haus kommt.", "A guest needs water, a towel and a friendly word when he enters the house."],
    ["Wer weit gereist ist, weiss, welcher Geist in jedem Mann wohnt.", "He who has travelled far knows what spirit lives in each man."],
    ["Besser ein kleines Haus als gar keines: Daheim ist man Herr.", "Better a small house than none: at home a man is master."],
    ["Mit Waffen auf dem Feld gehe keinen Schritt vom Weg: Man weiss nie, wann der Speer nötig wird.", "Do not step a pace from your weapons in the field: you never know when the spear is needed."],
    ["Ein kluger Mann schweigt meist, und wenn er redet, hat er etwas zu sagen.", "A wise man mostly keeps silent, and when he speaks he has something to say."],
    ["Der Unkluge liegt wach und grübelt, der Kluge schläft und ist am Morgen frisch.", "The foolish lies awake and broods, the wise sleeps and is fresh by morning."],
    ["Mit Freunden soll man Geschenke tauschen: Wer gibt, bekommt zurück.", "Exchange gifts with friends: who gives, receives."]
  ];
  var sayIdx = -1, spin = function(el){ if(!still && el.animate) el.animate([{transform:"rotate(0)"},{transform:"rotate(720deg)"}], {duration: 1200, easing: "cubic-bezier(.3,.7,.3,1)"}); };
  var logoClicks = 0, logoLast = 0;
  var logoImg = document.querySelector(".hero .logo img");
  if(logoImg){
    logoImg.style.cursor = "pointer";
    logoImg.addEventListener("click", function(){
      var now = Date.now(); if(now - logoLast > 1500) logoClicks = 0; logoLast = now; logoClicks++;
      if(logoClicks < 7) return;
      logoClicks = 0; spin(logoImg);
      var k; do { k = Math.floor(Math.random() * SAYINGS.length); } while(k === sayIdx && SAYINGS.length > 1); sayIdx = k;
      toast("„" + T(SAYINGS[k][0], SAYINGS[k][1]) + "“ (Hávamál)", 8000);
    });
  }

  /* 3. Wörter tippen: thor, odin, jormuntosk */
  var WORDS = {
    thor: function(){
      toast(T("Mjölnir trifft!", "Mjölnir strikes!"), 2500);
      if(still) return;
      var l = layer(); l.classList.add("wk-flash"); setTimeout(function(){ l.remove(); }, 900);
      if(document.body.animate) document.body.animate([{transform:"translate(0,0)"},{transform:"translate(-6px,3px)"},{transform:"translate(5px,-4px)"},{transform:"translate(-3px,2px)"},{transform:"translate(0,0)"}], {duration: 420});
    },
    odin: function(){
      toast(T("Allvater sieht mit einem Auge, doch er sieht weit.", "The Allfather sees with one eye, yet sees far."), 3500);
      if(still) return;
      var l = layer();
      for(var i = 0; i < 44; i++){
        var s = document.createElement("i"); s.className = "wk-spark";
        s.style.left = (10 + Math.random() * 80) + "vw"; s.style.bottom = "-10px";
        s.style.animationDuration = (2 + Math.random() * 2.5) + "s"; s.style.animationDelay = (Math.random() * 0.8) + "s";
        s.style.setProperty("--dx", (Math.random() * 120 - 60) + "px");
        l.appendChild(s);
      }
      setTimeout(function(){ l.remove(); }, 6000);
    },
    jormuntosk: function(){
      toast(T("Die Welt­schlange regt sich.", "The World Serpent stirs."), 3500);
      if(still) return;
      var l = layer(); l.classList.add("wk-waves");
      l.innerHTML = '<svg viewBox="0 0 1200 120" preserveAspectRatio="none"><path d="M0 60c100-40 200 40 300 0s200-40 300 0 200 40 300 0 200-40 300 0v60H0z"/></svg><svg viewBox="0 0 1200 120" preserveAspectRatio="none"><path d="M0 70c100 40 200-40 300 0s200 40 300 0 200-40 300 0 200 40 300 0v50H0z"/></svg>';
      setTimeout(function(){ l.remove(); }, 4200);
    }
  };
  var buf = "", maxW = 10;
  document.addEventListener("keydown", function(e){
    var el = e.target, tag = el && el.tagName;
    if(tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (el && el.isContentEditable)) { buf = ""; kp = 0; return; }
    if(e.ctrlKey || e.metaKey || e.altKey) return;
    var k = e.key;
    /* Konami */
    var want = KON[kp];
    if(k === want || (k.length === 1 && want.length === 1 && k.toLowerCase() === want)){ kp++; if(kp === KON.length){ kp = 0; ravens(); } }
    else kp = (k === KON[0]) ? 1 : 0;
    /* Wörter */
    if(k.length === 1 && /[a-z]/i.test(k)){
      buf = (buf + k.toLowerCase()).slice(-maxW);
      for(var w in WORDS){ if(buf.slice(-w.length) === w){ buf = ""; WORDS[w](); break; } }
    }
  });

  /* 4. Konsole: beim Laden und erneut, sobald F12 / Strg+Umschalt+I/J/C gedrückt wird */
  var hello = function(){
    try{
      var art = [
        "            |    |    |",
        "           )_)  )_)  )_)",
        "          )___))___))___)\\",
        "         )____)____)_____)\\\\",
        "       _____|____|____|____\\\\\\__",
        "  ---\\                   /---",
        "      \\_________________/",
        "  ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~"
      ].join("\n");
      console.log("%c" + art, "color:#7fb069;font-family:monospace");
      console.log("%cHandwerker-Wiki der Sippe Jörmuntösk", "font:600 14px Georgia;color:#7fb069");
      console.log(T("Du suchst Fehler? Dann melde sie bei uns: ", "Looking for bugs? Report them to us: ") + new URL("rueckmeldung.html", document.baseURI).href);
    }catch(e){}
  };
  hello();
  document.addEventListener("keydown", function(e){
    var dev = e.key === "F12" || ((e.ctrlKey || e.metaKey) && e.shiftKey && /^[ijc]$/i.test(e.key)) || (e.metaKey && e.altKey && /^[ijc]$/i.test(e.key));
    if(dev){ setTimeout(hello, 400); setTimeout(hello, 1500); }
  }, true);

  /* 5. Tab-Titel */
  var orig = document.title;
  document.addEventListener("visibilitychange", function(){
    if(document.hidden){ orig = document.title; document.title = T("Die Sippe vermisst dich ᚠ", "The kindred misses you ᚠ"); }
    else document.title = orig;
  });

  /* 6. Suche (Startseite): «Hörnerhelm» und «Sinn des Lebens» */
  var q = document.getElementById("q"), hitsBox = document.getElementById("hits");
  if(q && hitsBox){
    var note = document.createElement("div"); note.className = "wk-egg-note"; note.hidden = true;
    hitsBox.parentNode.insertBefore(note, hitsBox);
    var NOTES = [
      [/h[öo]e?rner\s*-?helm|horned\s*-?helm/i,
        ["Nicht Wikinger: Hörnerhelme", "Die Wikinger trugen keine Hörnerhelme. Das Bild stammt vor allem aus den Bühnenkostümen für Wagners «Ring» (1876). Der einzige weitgehend erhaltene Helm der Wikingerzeit, der Gjermundbu-Helm aus Norwegen (10. Jahrhundert), ist eine schlichte Eisenhaube mit Brillenschutz um die Augen.",
         "Not Vikings: horned helmets", "Vikings did not wear horned helmets. The image comes mostly from the stage costumes for Wagner's “Ring” (1876). The only largely preserved Viking-Age helmet, the Gjermundbu helmet from Norway (10th century), is a plain iron cap with a spectacle guard around the eyes."]],
      [/sinn\s+des\s+lebens|meaning\s+of\s+life/i,
        ["Frag Mimir", "Mimirs Brunnen kennt die Antwort, doch er kostet ein Auge. Odin hat es bezahlt. Für alle anderen gilt: gutes Handwerk, gute Gesellschaft und ein Feuer im Winter.",
         "Ask Mimir", "Mimir's well knows the answer, but it costs an eye. Odin paid it. For everyone else: good craft, good company and a fire in winter."]]
    ];
    /* Datum (TT.MM.JJJJ ab 1900): Mondphase und Alter in Wikingerzeit */
    var MONTHS = [["Januar","Hartung"],["Februar","Hornung"],["März","Lenzing"],["April","Ostermond"],["Mai","Wonnemond"],["Juni","Brachet"],["Juli","Heuert"],["August","Ernting"],["September","Scheiding"],["Oktober","Gilbhart"],["November","Nebelung"],["Dezember","Julmond"]];
    var MONTHS_EN = ["January","February","March","April","May","June","July","August","September","October","November","December"];
    var PHASES = [[1.85,"🌑","Neumond","new moon"],[5.54,"🌒","zunehmende Sichel","waxing crescent"],[9.23,"🌓","erstes Viertel","first quarter"],[12.92,"🌔","zunehmender Mond","waxing gibbous"],[16.61,"🌕","Vollmond","full moon"],[20.30,"🌖","abnehmender Mond","waning gibbous"],[23.99,"🌗","letztes Viertel","last quarter"],[27.68,"🌘","abnehmende Sichel","waning crescent"],[99,"🌑","Neumond","new moon"]];
    var SYN = 29.530588853;
    var fmt = function(n){ return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "\u2019"); };
    var dateNote = function(v){
      var m = /^\s*(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})\s*$/.exec(v); if(!m) return null;
      var d = +m[1], mo = +m[2], y = +m[3];
      if(y < 1900 || y > 2200) return null;
      var t = Date.UTC(y, mo - 1, d, 12);
      var chk = new Date(t); if(chk.getUTCFullYear() !== y || chk.getUTCMonth() !== mo - 1 || chk.getUTCDate() !== d) return null;
      var en = !de();
      /* Mondalter nach mittlerem Mondmonat (Neumond 6.1.2000 18:14 UT), Genauigkeit etwa ± 1 Tag */
      var jd = t / 86400000 + 2440587.5, age = (((jd - 2451550.1) % SYN) + SYN) % SYN, lit = Math.round((1 - Math.cos(2 * Math.PI * age / SYN)) / 2 * 100), ph;
      for(var i = 0; i < PHASES.length; i++) if(age < PHASES[i][0]){ ph = PHASES[i]; break; }
      var moon = ph[1] + " " + (en ? ph[3] : ph[2]) + " (" + lit + " %)";
      var now = new Date(), today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 12), days = Math.round((today - t) / 86400000);
      var title = en ? (MONTHS_EN[mo - 1] + " " + d + ", " + y) : (d + ". " + MONTHS[mo - 1][0] + " " + y + " (" + MONTHS[mo - 1][1] + ")");
      var head = en ? ["Moon and age: ", ""] : ["Mond und Alter: ", ""];
      var body;
      if(days < 0){
        body = en ? "This day lies " + fmt(-days) + " nights ahead: the Norns have not woven it yet." : "Dieser Tag liegt noch " + fmt(-days) + " Nächte in der Zukunft: Die Nornen haben ihn noch nicht gewoben.";
      } else if(days === 0){
        body = en ? "Born today: welcome to Midgard!" : "Heute geboren: willkommen in Midgard!";
      } else {
        var ny = now.getFullYear() - y, nm = now.getMonth() - (mo - 1), nd = now.getDate() - d;
        if(nd < 0){ nm--; nd += new Date(now.getFullYear(), now.getMonth(), 0).getDate(); }
        if(nm < 0){ ny--; nm += 12; }
        var rank = ny < 7 ? ["barn", "Kind", "child"] : ny < 16 ? ["sveinn / mær", "Junge oder Mädchen, noch in der Lehre", "lad or maiden, still learning"] : ny < 40 ? ["drengr", "tapfer und in der Blüte der Kraft", "valiant and in your prime"] : ny < 60 ? ["bóndi / húsfreyja", "erfahrene Hand mit eigenem Hof", "seasoned hand with a farm of your own"] : ["gamall", "Ehrwürdiger Ältester, dessen Rat man am Feuer sucht", "honoured elder whose counsel is sought by the fire"];
        body = en
          ? "Age in Viking terms: " + ny + " winters, " + nm + " moons and " + nd + " days, that is " + fmt(days) + " nights. Rank around the fire: " + rank[0] + " (" + rank[2] + ")."
          : "Alter in Wikingerzeit: " + ny + " Winter, " + nm + " Monde und " + nd + " Tage, das sind " + fmt(days) + " Nächte. Rang am Feuer: " + rank[0] + " (" + rank[1] + ").";
      }
      return [head[0] + title, body + "\n" + (en ? "Moon that day: " : "Mond an diesem Tag: ") + moon + (en ? ", approx." : ", ungefähr."), head[0] + title, body + "\n" + (en ? "Moon that day: " : "Mond an diesem Tag: ") + moon + (en ? ", approx." : ", ungefähr.")];
    };
    q.addEventListener("input", function(){
      var v = q.value, hit = dateNote(v);
      if(!hit) for(var i = 0; i < NOTES.length; i++) if(NOTES[i][0].test(v)){ hit = NOTES[i][1]; break; }
      if(!hit){ note.hidden = true; return; }
      var en = !de();
      note.innerHTML = "<b></b><span></span>";
      note.firstChild.textContent = en ? hit[2] : hit[0]; note.lastChild.textContent = en ? hit[3] : hit[1];
      note.hidden = false;
    });
  }

  /* 7. Auf-der-Stelle-Zeichen: nach einer Minute ohne Eingabe blinzelt ein Rabenauge in der Ecke */
  var idleT = null, eye = null;
  var wake = function(){
    if(eye){ eye.remove(); eye = null; }
    clearTimeout(idleT);
    idleT = setTimeout(function(){
      if(document.hidden || document.querySelector(".wk-tour-card")) { wake(); return; }
      eye = document.createElement("div"); eye.className = "wk-eye"; eye.setAttribute("aria-hidden", "true");
      eye.innerHTML = '<svg viewBox="0 0 48 28" width="56"><path d="M2 14C10 3 38 3 46 14 38 25 10 25 2 14z" fill="#0b0907" stroke="#7fb069" stroke-width="2"/><g class="wk-eye-i"><circle cx="24" cy="14" r="6" fill="#f0c040"/><circle cx="24" cy="14" r="2.6" fill="#000"/></g></svg>';
      document.body.appendChild(eye);
    }, 60000);
  };
  var lastWake = 0;
  ["mousemove","keydown","scroll","touchstart","click","wheel"].forEach(function(ev){
    window.addEventListener(ev, function(){ var n = Date.now(); if(!eye && n - lastWake < 1000) return; lastWake = n; wake(); }, {passive:true, capture:true});
  });
  wake();
})();
