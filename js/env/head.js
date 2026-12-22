/* env/head: runs before first paint on the Environment's pages (after js/head.js, which marks js on and holds the
   repo switches). It decides these things, so the first frame is already right:
     time   night or day. The same saved choice as the original site's theme toggle (localStorage "theme"),
            so a visitor who picked light there gets day here and back again. No choice yet: the system setting.
     rain   on or off (localStorage "env-rain").
     scene  "live" (the 3D room) or "still" (a picture of it, no 3D at all). Reduced motion or Save-Data start
            on still; a visitor's own choice (localStorage "env-scene") wins over that. If 3D failed earlier in this
            tab's session (sessionStorage "env-scene-fallback"), still, until they choose 3D again.
     shape  which of the room's three framings this window gets. css/env.css asks the same two questions.
   ?time=, ?rain= and ?scene= in the URL preview a setting without saving it. */
(function () {
  var d = document.documentElement, q = location.search;
  // A navigation can start its crossfade before the footer script loads.
  // The same class observer that suspends media for overlays handles both edges.
  addEventListener("pagereveal", function (e) {
    if (!e.viewTransition) return;
    d.classList.add("revealing");
    function done() { d.classList.remove("revealing"); }
    e.viewTransition.finished.then(done, done);
  });
  var get = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var arg = function (k) { var m = new RegExp("[?&]" + k + "=([a-z]+)").exec(q); return m && m[1]; };
  var mm = function (s) { return !!(window.matchMedia && matchMedia(s).matches); };
  var theme = get("theme"), t = arg("time");
  var day = t ? t === "day" : theme ? theme === "light" : mm("(prefers-color-scheme: light)");
  d.classList.toggle("light", day);
  d.setAttribute("data-theme", day ? "light" : "dark");
  var rain = arg("rain") || get("env-rain"); d.setAttribute("data-rain", rain === "off" ? "off" : "on");
  var saveData = navigator.connection && navigator.connection.saveData;
  var fell = false; try { fell = sessionStorage.getItem("env-scene-fallback") === "1"; } catch (e) {}
  var scene = arg("scene") || (fell && "still") || get("env-scene") || (mm("(prefers-reduced-motion: reduce)") || saveData ? "still" : "live");
  d.setAttribute("data-scene", scene === "still" ? "still" : "live");
  // tall: phones and upright tablets. mid: windows with room for the rail or for the wide desk, but not both
  window.ENV_SHAPE = function () {
    return mm("(min-width: 901px) and (max-width: calc(109vh + 280px)), (max-width: 900px) and (min-aspect-ratio: 901/1000) and (max-aspect-ratio: 28/25)") ? "mid" : mm("(max-aspect-ratio: 9/10)") ? "tall" : "wide";
  };
  d.classList.remove("booting"); // the vintage boot screen belongs to the original terminal page only
})();
