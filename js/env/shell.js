/* env/shell: the page around the room, on every Environment page. Everything it touches is already in the HTML and
   works without it: the nav is plain links, every section is plain text, the résumé is a link to the PDF. This
   script adds the settings (time of day, rain, the 3D room on or off), the phone menu, the section marker, the
   repo links, copy-to-clipboard, the photo strip, Selected work, the entrances to pi's island and the
   terminal, and the live room itself, which it loads only when the 3D setting is on and WebGL is there. */
(function () {
  var html = document.documentElement, body = document.body, HOME = body.classList.contains("home");
  var motion = matchMedia("(prefers-reduced-motion: reduce)"), REDUCED = motion.matches;
  motion.addEventListener("change", function () { REDUCED = motion.matches; });
  var V = "2026122203";
  var ARROW = '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>';
  var PREV = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3L5 8l5 5"/></svg>', NEXT = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5"/></svg>';
  var store = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  // the focus ring is for keyboards: a click or tap that moves focus for you shouldn't draw one
  var lastInput = "pointer";
  addEventListener("keydown", function (e) { if (e.key === "Tab" || e.key === "Enter" || e.key === " " || e.key.indexOf("Arrow") === 0) lastInput = "key"; }, true);
  addEventListener("pointerdown", function () { lastInput = "pointer"; }, true);
  var focus = function (el) { if (el) el.focus({ preventScroll: true, focusVisible: lastInput === "key" }); };

  // a short spoken and shown note, for things like "copied" or "the island didn't load"
  var msg = document.createElement("div"); msg.className = "live-msg"; msg.setAttribute("role", "status"); body.appendChild(msg);
  var msgT = 0; function say(t) { msg.textContent = t; msg.classList.add("on"); clearTimeout(msgT); msgT = setTimeout(function () { msg.classList.remove("on"); }, 2600); }
  window.ENV_SAY = say;

  /* ---------- repo links: the same rule as the original site (js/site.js). A repo path becomes a link only
     while js/head.js marks that repo public; otherwise it stays plain text and its buttons stay hidden ---------- */
  var HOST = window.SITE && window.SITE.CODE_HOST;
  if (HOST) {
    $$("a[data-repo]").forEach(function (a) {
      var url = window.SITE.hostUrl(a.getAttribute("data-repo")); if (!url) return;
      a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer";
      var gate = a.closest("[data-gh]"); if (gate) gate.setAttribute("data-gh", "show");
    });
    $$("[data-host-only]").forEach(function (e) { if (!e.querySelector("a[data-repo]:not([href])")) e.hidden = false; });
    $$("[data-host-name]").forEach(function (e) { e.textContent = HOST.name; });
  }

  /* ---------- settings: time of day, rain, and whether the room runs in 3D ---------- */
  var S = { time: html.classList.contains("light") ? "day" : "night", rain: html.getAttribute("data-rain"), scene: html.getAttribute("data-scene") };
  var meta = $('meta[name="theme-color"]');
  function paintMeta() { if (meta) meta.setAttribute("content", S.time === "day" ? "#e9e6e0" : "#0b0b0c"); }
  function sync() {
    $$("[data-set]").forEach(function (b) { b.setAttribute("aria-pressed", String(S[b.getAttribute("data-set")] === b.getAttribute("data-val"))); });
    // the Room button says what is set now, so the settings need not stay open to be read
    var now = (S.time === "day" ? "Day" : "Night") + " · " + (S.rain === "off" ? "Clear" : "Rain") + " · " + (S.scene === "still" ? "Still" : "3D");
    $$(".set-now").forEach(function (e) { e.textContent = now; });
    $$(".set-btn").forEach(function (b) { b.setAttribute("aria-label", "Room settings: " + now.replace(/ · /g, ", ")); });
  }
  // auto: the room fell back by itself. That holds for this tab's session (js/env/head.js reads it) and is never
  // saved as the visitor's choice. Pressing Still or 3D is a choice, even when it is what already shows
  function keepScene(val, auto) {
    if (!auto) store("env-scene", val);
    try { if (auto) sessionStorage.setItem("env-scene-fallback", "1"); else sessionStorage.removeItem("env-scene-fallback"); } catch (e) {}
  }
  function set(key, val, auto) {
    if (S[key] === val) { if (key === "scene" && !auto) keepScene(val); return; }
    S[key] = val;
    if (key === "time") { html.classList.toggle("light", val === "day"); html.setAttribute("data-theme", val === "day" ? "light" : "dark"); store("theme", val === "day" ? "light" : "dark"); paintMeta(); document.dispatchEvent(new CustomEvent("themechange")); }
    if (key === "rain") { html.setAttribute("data-rain", val); store("env-rain", val); document.dispatchEvent(new CustomEvent("raintoggle")); }
    if (key === "scene") { html.setAttribute("data-scene", val); keepScene(val, auto); if (val === "live") startRoom(); else stopRoom(); }
    sync();
  }
  window.ENV_SET = set;
  // the footer's year follows the calendar (the html carries the year the page was written, for no-JS)
  $$("[data-year]").forEach(function (e) { e.textContent = String(new Date().getFullYear()); });
  // page to page, the browser crossfades (css: @view-transition). The terminal page doesn't take part, and the
  // laptop flight has already covered that change, so skip it there; and never leave its promises unhandled
  addEventListener("pageswap", function (e) {
    var vt = e.viewTransition; if (!vt) return;
    [vt.ready, vt.finished, vt.updateCallbackDone].forEach(function (p) { if (p && p.catch) p.catch(function () {}); });
    try { if (e.activation && /^\/terminal\/?$/.test(new URL(e.activation.entry.url).pathname)) vt.skipTransition(); } catch (err) {}
  });
  $$(".settings").forEach(function (g) { g.hidden = false; });
  // the Room settings open in a small panel over the rail. Escape or a click elsewhere closes it, and focus goes back to the button
  var setBtn = $(".set-btn"), setPop = $("#room-sets");
  function sets(open, back) {
    if (!setBtn) return;
    setPop.hidden = !open; refreshMedia(); setBtn.setAttribute("aria-expanded", String(open));
    if (open) focus($('[aria-pressed="true"]', setPop) || $("button", setPop)); else if (back) focus(setBtn);
  }
  if (setBtn) {
    setBtn.addEventListener("click", function () { sets(setPop.hidden); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !setPop.hidden) { e.preventDefault(); e.stopImmediatePropagation(); sets(false, true); } }, true);
    document.addEventListener("click", function (e) { if (!setPop.hidden && !e.target.closest(".settings")) sets(false); });
    setPop.addEventListener("focusout", function (e) { if (e.relatedTarget && !e.relatedTarget.closest(".settings")) sets(false); });
  }
  document.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-set]"); if (b) set(b.getAttribute("data-set"), b.getAttribute("data-val")); });
  sync(); paintMeta();
  // another tab changed a setting: follow it
  addEventListener("storage", function (e) {
    if (e.key === "theme" && e.newValue) set("time", e.newValue === "light" ? "day" : "night");
    if (e.key === "env-rain" && e.newValue) set("rain", e.newValue);
  });

  /* ---------- phones: the rail is the menu. Focus goes in and stays in; Escape or the button closes ---------- */
  var rail = $("#rail"), mbtn = $(".menu-btn"), main = $("#main");
  var phone = matchMedia("(max-width: 900px)");
  // Only the topmost layer can release the page. world.js owns it while playing.
  function fitRail() {
    if (html.classList.contains("in-world")) return;
    if (!phone.matches) html.classList.remove("menu-open");
    var sheet = html.classList.contains("menu-open");
    rail.inert = phone.matches && !sheet;
    main.inert = sheet;
    $(".skip").inert = sheet;
    mbtn.setAttribute("aria-expanded", String(sheet)); mbtn.textContent = sheet ? "Close" : "Menu";
  }
  function menu(open) {
    html.classList.toggle("menu-open", open);
    fitRail();
    focus(open ? $(".nav a", rail) : mbtn);
  }
  fitRail(); phone.addEventListener("change", fitRail);
  document.addEventListener("island:closed", fitRail);
  document.addEventListener("island:opening", function () {
    if (html.classList.contains("menu-open")) menu(false);
  });
  mbtn.addEventListener("click", function () { menu(!html.classList.contains("menu-open")); });
  rail.addEventListener("click", function (e) { if (html.classList.contains("menu-open") && e.target.closest("a")) menu(false); });
  document.addEventListener("keydown", function (e) {
    if (!html.classList.contains("menu-open")) return;
    if (e.key === "Escape") { menu(false); return; }
    if (e.key === "Tab") {
      var f = [mbtn].concat($$("a[href], button:not([disabled])", rail).filter(function (el) { return el.getClientRects().length; }));
      var i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  });
  html.classList.toggle("scrolled", scrollY > 40);
  addEventListener("scroll", function () { html.classList.toggle("scrolled", scrollY > 40); }, { passive: true });

  /* ---------- copy the email address ---------- */
  $$(".copy").forEach(function (c) {
    if (!navigator.clipboard) return; c.hidden = false;
    c.addEventListener("click", function () {
      navigator.clipboard.writeText(c.getAttribute("data-copy")).then(function () { c.textContent = "Copied"; say("Email address copied"); setTimeout(function () { c.textContent = "Copy"; }, 1800); },
        function () { say("Couldn't copy. The address is " + c.getAttribute("data-copy")); });
    });
  });

  /* ---------- the room ---------- */
  var envEl = $("#env"), room = null, roomLoading = null;
  var supported;
  function webgl() {
    // A temporary context allocation failure must not disable the 3D retry button.
    if (supported) return true;
    try {
      var gl = document.createElement("canvas").getContext("webgl2");
      supported = !!gl;
      var lose = gl && gl.getExtension("WEBGL_lose_context");
      if (lose) lose.loseContext();
    } catch (e) { supported = false; }
    return supported;
  }
  var roomAttempt = 0, pageGone = false, roomRetry = 0, roomDeferred = false;
  function startRoom() {
    if (!HOME || room || roomLoading || pageGone || islandOpening || S.scene !== "live") return;
    // A background tab should not compete for a WebGL context before its first frame.
    roomDeferred = document.hidden;
    if (roomDeferred) return;
    if (!webgl()) { set("scene", "still", true); say("3D isn't available in this browser, so the room is a still picture."); return; }
    var attempt = ++roomAttempt;
    var valid = function () { return attempt === roomAttempt && S.scene === "live" && !pageGone; };
    function fallback() {
      if (!valid()) return;
      set("scene", "still", true);
      say("The 3D room stopped. Still is available. Choose 3D to retry.");
    }
    var timeout = setTimeout(fallback, 20000);
    roomLoading = { timeout: timeout };
    // Retry a failed import with a new URL. A successful module can be reused.
    import("/js/env/room.js?v=" + V + (roomRetry ? "&retry=" + roomRetry : "")).then(function (m) {
      if (!valid()) return;
      return m.mount(envEl, valid, fallback);
    }).then(function (r) {
      clearTimeout(timeout);
      if (!valid()) { if (r) r.dispose(); return; }
      roomLoading = null;
      if (!r) { fallback(); return; }
      room = r;
    }).catch(function () { clearTimeout(timeout); if (valid()) { roomRetry = attempt + 1; fallback(); } });
  }
  function stopRoom() {
    roomAttempt++;
    if (roomLoading) { clearTimeout(roomLoading.timeout); roomLoading = null; roomRetry = roomAttempt; }
    if (room) { room.dispose(); room = null; }
  }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden && roomLoading) {
      stopRoom();
      roomDeferred = true;
    } else if (!document.hidden && roomDeferred) startRoom();
  });
  addEventListener("pagehide", function () { pageGone = true; stopRoom(); });
  addEventListener("pageshow", function (e) { pageGone = false; if (e.persisted) startRoom(); });
  // the still picture is a way in too: pointer shortcuts over its monitor, MacBook and rack, where css/env.css (written by
  // tools/env/stills.cjs) says they are. The named links in the rail stay the route for keyboards and screen readers
  var still = HOME && $(".still", envEl);
  if (still) {
    var plate = document.createElement("div"); plate.className = "plate"; still.appendChild(plate);
    [["homelab", "Homelab, in Work"], ["island", "pi's island"], ["terminal", "The terminal"]].forEach(function (s) {
      var d = document.createElement("div"); d.className = "spot"; d.setAttribute("data-spot", s[0]); d.title = s[1]; plate.appendChild(d);
      d.addEventListener("click", function () { if (s[0] === "homelab") openWork("homelab"); else enter(s[0]); });
    });
  }
  // first paint is the HTML and the still picture; the 3D comes after. Its code is far bigger than the picture, so on a
  // slow line it waits until the picture (asked for by css/env.css) is in, or 5 s at most, then for the browser to be idle
  var stillIn = new Promise(function (ok) {
    setTimeout(ok, 5000);
    try { new PerformanceObserver(function (l, o) { if (l.getEntries().some(function (e) { return /\/img\/env\/(night|day)-/.test(e.name); })) { o.disconnect(); ok(); } }).observe({ type: "resource", buffered: true }); } catch (e) { ok(); }
  });
  // Fallback images, when present, can wait for the initial still.
  var held = HOME ? $$(".wmedia img").filter(function (im) { return !im.complete; }) : [];
  held.forEach(function (im) { im.setAttribute("data-src", im.getAttribute("src")); im.removeAttribute("src"); if (im.srcset) { im.setAttribute("data-srcset", im.srcset); im.removeAttribute("srcset"); } });
  stillIn.then(function () { held.forEach(function (im) { if (im.hasAttribute("data-srcset")) { im.srcset = im.getAttribute("data-srcset"); im.removeAttribute("data-srcset"); } im.src = im.getAttribute("data-src"); im.removeAttribute("data-src"); }); });
  // Direct island links need the game first. Compiling the room behind the
  // opening warp can stall the first game frame on software WebGL.
  function scheduleRoom() {
    if (HOME && S.scene === "live") stillIn.then(function () {
      (window.requestIdleCallback || function (f) { setTimeout(f, 200); })(startRoom, { timeout: 1200 });
    });
  }
  if (HOME && location.hash.indexOf("#island") === 0) {
    document.addEventListener("DOMContentLoaded", function () {
      if (!window.ENV_ISLAND || location.hash.indexOf("#island") !== 0) scheduleRoom();
    }, { once: true });
    document.addEventListener("island:cancelled", scheduleRoom);
  } else scheduleRoom();
  document.addEventListener("island:closed", scheduleRoom);

  /* ---------- the demos ---------- */
  // Keep native controls and sources for no-script readers. With JS, arbitrate all
  // media through the same visibility rules, including overlays that don't scroll.
  var players = [], away = false, islandOpening = false;
  var selected = null, preferred = null, settling = 0;
  function refreshMedia() {
    var covered = away || going || document.hidden || islandOpening || main.inert ||
      html.classList.contains("menu-open") || html.classList.contains("in-world") ||
      html.classList.contains("entering") || html.classList.contains("revealing") || (setPop && !setPop.hidden);
    // Several rows can clear 35% together. Keep explicit Play until that row
    // leaves view, otherwise choose the most visible preview (first on ties).
    var next = null;
    if (!covered) {
      if (preferred && preferred.ratio >= .35) next = preferred;
      else if (settling) next = selected && selected.ratio >= .35 ? selected : null;
      else players.forEach(function (player) {
        if (player.ratio >= .35 && (!next || player.ratio > next.ratio)) next = player;
      });
    }
    // Stop the previous stream before requesting another, in either scroll direction.
    selected = next;
    players.forEach(function (player) { if (player !== next) player.update(true); });
    if (next) next.update(false);
  }
  // Don't fetch every row crossed during a jump to a later project. Intersection
  // changes still pause playback immediately while scrolling.
  function settleMedia() {
    clearTimeout(settling);
    settling = setTimeout(function () { settling = 0; refreshMedia(); }, 120);
  }
  var observer = "IntersectionObserver" in window && new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      var player = players.find(function (item) { return item.video === entry.target; });
      player.ratio = entry.isIntersecting ? entry.intersectionRatio : 0;
      if (player === preferred && player.ratio < .35) preferred = null;
    });
    refreshMedia();
  }, { threshold: [0, .35, .4, .5, .6, .7, .8, .9, 1] });
  $$(".wmedia video").forEach(function (v) {
    if (!observer) return;
    var b = v.closest("figure").querySelector(".wplay");
    var what = b.getAttribute("aria-label").replace(/^Pause /, "");
    var held = REDUCED, failed = false, wanted = false, ticket = 0;
    var sourceErrors = new Set();
    var sources = $$("source", v), detached = false, resumeAt = 0;
    v.removeAttribute("controls"); b.hidden = false;
    function label() {
      var paused = v.paused;
      b.firstChild.textContent = paused ? "Play" : "Pause";
      b.setAttribute("data-state", paused ? "paused" : "playing");
      b.setAttribute("aria-label", (paused ? "Play " : "Pause ") + what);
    }
    function fallback() {
      if (failed || detached) return;
      failed = true; wanted = false; ticket++; v.pause();
      b.firstChild.textContent = "Unavailable";
      b.removeAttribute("aria-label"); b.setAttribute("aria-disabled", "true");
      b.setAttribute("data-state", "paused");
      say("Could not play " + what + ". The project details remain available.");
    }
    function rejected(err, id) {
      if (ticket !== id || !wanted) return; // an intervening pause superseded this attempt
      if (err && (err.name === "NotAllowedError" || err.name === "AbortError")) {
        held = true; wanted = false; label(); // allow a user gesture to retry
      } else fallback();
    }
    function update(covered) {
      if (failed) return;
      if (covered || held) {
        if (wanted) { ticket++; wanted = false; }
        if (!v.paused) v.pause();
        // pause() alone can leave a download running. Cancel incomplete hidden
        // streams. Keep fully buffered loops and deliberate pauses at their frame.
        if (covered && !detached && v.networkState === v.NETWORK_LOADING) {
          resumeAt = v.currentTime || resumeAt;
          detached = true;
          sources.forEach(function (src) { src.remove(); });
          v.load();
        }
        label();
        return;
      }
      if (wanted) return;
      wanted = true;
      var id = ++ticket;
      if (detached) {
        sourceErrors.clear();
        detached = false;
        sources.forEach(function (src) { v.appendChild(src); });
        v.load();
      }
      try {
        var p = v.play();
        if (p) p.catch(function (err) { rejected(err, id); });
      } catch (err) { rejected(err, id); }
    }
    var player = { video: v, ratio: 0, update: update };
    players.push(player);
    v.addEventListener("loadedmetadata", function () {
      if (resumeAt && !detached) { v.currentTime = resumeAt; resumeAt = 0; }
    });
    // Some engines report exhaustion on individual sources and leave play() pending.
    sources.forEach(function (src) {
      src.addEventListener("error", function () {
        if (detached) return;
        sourceErrors.add(src);
        if (sourceErrors.size === sources.length) fallback();
      });
    });
    v.addEventListener("error", fallback);
    v.addEventListener("play", function () { if (!wanted) v.pause(); if (!failed) label(); });
    v.addEventListener("pause", function () { if (!failed) label(); });
    label();
    b.addEventListener("click", function () {
      if (failed) return;
      held = !v.paused;
      if (!held) {
        wanted = false;
        preferred = player;
        if (player.ratio < .35) v.scrollIntoView({ block: "center", behavior: "instant" });
      }
      refreshMedia();
    });
    motion.addEventListener("change", function () {
      if (motion.matches) { held = true; refreshMedia(); }
    });
    observer.observe(v);
  });
  if (players.length > 1) addEventListener("scroll", settleMedia, { passive: true });
  addEventListener("pageswap", function () { away = true; refreshMedia(); });
  new MutationObserver(refreshMedia).observe(html, { attributes: true, attributeFilter: ["class"] });
  document.addEventListener("visibilitychange", refreshMedia);
  document.addEventListener("island:opening", function () { islandOpening = true; refreshMedia(); });
  document.addEventListener("island:closed", function () { islandOpening = false; refreshMedia(); });
  addEventListener("pagehide", function () { away = true; refreshMedia(); });
  addEventListener("pageshow", function () { away = false; refreshMedia(); });

  if (!HOME) return; // project pages: the rest is the home page's

  /* ---------- where you are: the nav marks the section in view ---------- */
  var spyLinks = $$(".nav a[data-spy]");
  var spyIds = []; spyLinks.forEach(function (a) { a.getAttribute("data-spy").split(" ").forEach(function (id) { if (document.getElementById(id) && spyIds.indexOf(id) < 0) spyIds.push(id); }); });
  function mark() {
    var cur = null;
    var line = innerHeight * .42; spyIds.forEach(function (id) { var r = document.getElementById(id).getBoundingClientRect(); if (r.top < line && r.bottom > 0) cur = id; });
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4 && scrollY > 0) cur = "contact";
    spyLinks.forEach(function (a) { var on = cur && a.getAttribute("data-spy").split(" ").indexOf(cur) >= 0; if (on) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
  }
  addEventListener("scroll", mark, { passive: true }); addEventListener("resize", mark); mark();

  // the Work links and the room's homelab: plain scrolling to the section (or to one project)
  function showWork(id) {
    var t = document.getElementById(id || "projects") || document.getElementById("projects");
    t.scrollIntoView({ behavior: REDUCED ? "auto" : "smooth" });
  }

  /* ---------- photographs: a slow drift along the list (twice, for a seamless loop) that stops on hover, focus or
     Pause; Previous and Next step one frame. Reduced motion: no drift, one copy, the arrows only. An empty list leaves the section hidden ---------- */
  var ph = $("#photos"), strip = ph && $(".strip", ph), P = window.PHOTOS || [];
  var showPhotos = P.filter(function (p) { return !!p.src; });
  if (strip && showPhotos.length) {
    $("#photographs").hidden = false;
    var frame = function (p, dup) {
      var f = document.createElement("li"); f.className = "ph";
      f.style.aspectRatio = p.w + " / " + p.h; if (dup) { f.setAttribute("aria-hidden", "true"); f.inert = true; }
      var im = document.createElement("img"); im.src = p.src; im.alt = dup ? "" : p.alt || ""; im.loading = "lazy"; im.decoding = "async"; f.appendChild(im);
      var c = document.createElement("span"); c.textContent = p.caption || ""; f.appendChild(c); return f;
    };
    showPhotos.forEach(function (p) { strip.appendChild(frame(p)); });
    if (!REDUCED) showPhotos.forEach(function (p) { strip.appendChild(frame(p, true)); });
    var tg = $(".toggle", ph), stopped = REDUCED, over = false, onScreen = false, last = 0, half = 0, pos = 0, quietUntil = 0;
    if (REDUCED) tg.hidden = true;
    var measure = function () { half = REDUCED ? 0 : strip.scrollWidth / 2; };
    // the drift keeps its own position: browsers round scrollLeft to device pixels, which would swallow a slow step
    var tick = function (t) {
      var dt = last ? Math.min(.05, (t - last) / 1000) : 0; last = t;
      if (!stopped && !over && onScreen && !document.hidden && t > quietUntil) {
        pos += 28 * dt; if (half && pos >= half) pos -= half; strip.scrollLeft = pos;
      }
      if (onScreen) requestAnimationFrame(tick); else last = 0;
    };
    var step = function (dir) {
      var figs = $$(".ph", strip), x = strip.scrollLeft, pad = parseFloat(getComputedStyle(strip).paddingLeft) || 0, to = null;
      figs.forEach(function (f) { var l = f.offsetLeft - pad; if (dir > 0 && to === null && l > x + 4) to = l; if (dir < 0 && l < x - 4) to = l; });
      if (to === null) to = dir > 0 ? x + strip.clientWidth * .6 : 0;
      quietUntil = performance.now() + 1400; // let the smooth scroll finish before the drift picks up from there
      strip.scrollTo({ left: to, behavior: REDUCED ? "auto" : "smooth" });
    };
    $(".pprev", ph).addEventListener("click", function () { if (half && strip.scrollLeft < 8) { strip.scrollLeft += half; pos = strip.scrollLeft; } step(-1); });
    $(".pnext", ph).addEventListener("click", function () { step(1); });
    tg.addEventListener("click", function () { stopped = !stopped; tg.textContent = stopped ? "Play" : "Pause"; tg.setAttribute("aria-pressed", String(stopped)); });
    strip.addEventListener("pointerenter", function () { over = true; }); strip.addEventListener("pointerleave", function () { over = false; });
    strip.addEventListener("focusin", function () { over = true; }); strip.addEventListener("focusout", function () { over = false; });
    // a hand scroll or a step moves the drift's position with it; past the first copy, jump back by one copy (seamless)
    strip.addEventListener("scroll", function () {
      if (Math.abs(strip.scrollLeft - pos) > 2) pos = strip.scrollLeft;
      if (half && performance.now() > quietUntil && strip.scrollLeft >= half) { strip.scrollLeft -= half; pos = strip.scrollLeft; }
    }, { passive: true });
    strip.addEventListener("keydown", function (e) { if (e.key === "ArrowRight") { e.preventDefault(); step(1); } else if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); } });
    addEventListener("resize", measure); measure();
    if ("IntersectionObserver" in window) new IntersectionObserver(function (en) { var was = onScreen; onScreen = en[0].isIntersecting; if (onScreen && !was) { measure(); requestAnimationFrame(tick); } }).observe(ph);
  }

  /* ---------- Work: openWork is the room's
     way in: the rack and the still's homelab spot call it, and it scrolls to the project ---------- */
  function openWork(id) { if (html.classList.contains("in-world")) return; if (html.classList.contains("menu-open")) menu(false); showWork(id); }
  function closeWork() {}
  window.openWork = openWork; window.closeWork = closeWork;

  /* ---------- the doors: pi's island and the terminal. With the room running, the camera flies into the
     monitor or the laptop first; otherwise they open straight away ---------- */
  var veil = document.createElement("div"); veil.className = "veil"; veil.setAttribute("aria-hidden", "true"); body.appendChild(veil);
  var going = false;
  function enter(kind) {
    if (going) return;
    var flying = !REDUCED && room && scrollY < innerHeight * .6;
    // The loader can spend seconds fetching the game before island:opening.
    going = true; refreshMedia();
    if (kind === "terminal") {
      if (!flying) { location.href = "/terminal"; return; }
      veil.className = "veil terminal"; veil.innerHTML = "<p>ammaar@rehman ~ %</p>";
      room.enter("terminal"); html.classList.add("entering");
      setTimeout(function () { veil.classList.add("on"); }, 620);
      setTimeout(function () { location.href = "/terminal"; }, 1180);
      return;
    }
    // the island lives in this page (js/world.js, the original game): load it during the flight, then hand over
    var opener = document.activeElement;
    function failed() {
      reset();
      if (opener && opener.isConnected && !opener.closest("[inert]") && opener !== body) focus(opener);
      else focus(phone.matches ? mbtn : $(".rail [data-door=island]"));
    }
    if (!window.ENV_ISLAND) { failed(); say("The island is unavailable. Reload to try again."); return; }
    var ready = window.ENV_ISLAND.load();
    if (!flying) { ready.then(function (ok) { if (!ok) return failed(); going = false; window.islandEnter(); }); return; }
    veil.className = "veil island"; veil.innerHTML = "";
    room.enter("island"); html.classList.add("entering");
    var t0 = performance.now();
    ready.then(function (ok) {
      if (!ok) return failed();
      var wait = Math.max(0, 900 - (performance.now() - t0));
      setTimeout(function () {
        veil.classList.add("on");
        window.islandEnter();
      }, wait);
    });
  }
  function reset() { going = false; veil.className = "veil"; html.classList.remove("entering"); if (room && room.reset) room.reset(); refreshMedia(); }
  window.enterDoor = enter;
  // the island takes over the page: once it is open, lift the veil and put the camera back behind it
  new MutationObserver(function () { if (html.classList.contains("in-world") && going) setTimeout(reset, 700); })
    .observe(html, { attributes: true, attributeFilter: ["class"] });
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[data-door]"); if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault(); if (html.classList.contains("menu-open")) menu(false); enter(a.getAttribute("data-door"));
  });
  // back from the terminal with the browser's back button: the page comes from cache, so undo the flight
  addEventListener("pageshow", function (e) { if (e.persisted) reset(); });

  /* ---------- deep links: #work, kept from the collection's time, goes to Selected work; #oathx and the rest are plain anchors ---------- */
  function route() {
    var h = location.hash.slice(1);
    if (h === "work") { history.replaceState(null, "", "#projects"); showWork(); }
  }
  route(); addEventListener("hashchange", route);
})();
