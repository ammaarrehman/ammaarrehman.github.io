/* The two entrances share one bounded load. The terminal already has the orb.
   world.js takes over orb clicks and hash changes after it initializes. */
(function () {
  if (!document.getElementById("world")) return;
  var orb = document.querySelector(".orb-btn"), hint = document.querySelector(".orb-hint");
  var doors = document.querySelectorAll("[data-door=island], .orb-btn");
  var hintText = hint && hint.textContent, waiting = null;

  function busy(value) {
    doors.forEach(function (a) {
      if (value) a.setAttribute("aria-busy", "true");
      else a.removeAttribute("aria-busy");
    });
  }
  function load() {
    if (window.islandEnter) return Promise.resolve(true);
    if (waiting) return waiting;
    busy(true);
    waiting = new Promise(function (resolve) {
      var files = [];
      if (!window.Orb) files.push("/js/orb.js?v=2026122008");
      if (!window.Sound) files.push("/js/audio.js?v=2026122008");
      files.push("/js/maps/home.js?v=20261129", "/js/world.js?v=2026122008");
      var pending, done = false, timer = setTimeout(function () { finish(false); }, 20000);
      function finish(ok) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (pending) {
          pending.onload = pending.onerror = null;
          // Removing a script does not guarantee the browser won't execute it.
          if (!ok) { pending.dataset.cancelled = "true"; pending.remove(); }
        }
        resolve(ok);
      }
      function next() {
        if (done) return;
        if (!files.length) return finish(typeof window.islandEnter === "function");
        pending = document.createElement("script");
        pending.src = files.shift();
        pending.onload = next;
        pending.onerror = function () { finish(false); };
        document.body.appendChild(pending);
      }
      next();
    }).then(function (ok) {
      busy(false); waiting = null;
      if (hint) hint.textContent = ok ? hintText : "[ the island didn't load. try again ]";
      if (!ok && window.ENV_SAY) window.ENV_SAY("The island didn't load. Try again.");
      return ok;
    });
    return waiting;
  }
  window.ENV_ISLAND = { load: load };
  ["pointerenter", "focus", "touchstart"].forEach(function (ev) {
    doors.forEach(function (a) { a.addEventListener(ev, load, { passive: true }); });
  });
  function requestEntry(hash) {
    if (window.islandEnter || document.documentElement.classList.contains("in-world")) return;
    if (hint) hint.textContent = "[ loading pi's island… ]";
    load().then(function (ok) {
      if (ok && (!hash || location.hash === hash)) window.islandEnter();
      else if (hash) document.dispatchEvent(new Event("island:cancelled"));
    });
  }
  if (orb) orb.addEventListener("click", function () { requestEntry(); });
  function fromHash() {
    if (location.hash.indexOf("#island") === 0) requestEntry(location.hash);
  }
  addEventListener("hashchange", fromHash);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fromHash);
  else fromHash();
})();
