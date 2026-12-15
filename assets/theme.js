// Light and dark mode. The page starts from the visitor's system setting.
// The toggle button saves the choice in this browser (localStorage, wrapped
// in try/catch because storage can be blocked). Charts and the map listen
// for the "site-theme-change" event and redraw with the new colors.
(function () {
  "use strict";

  var KEY = "site-theme";
  var root = document.documentElement;
  var media = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  var SUN = "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0-5a1 1 0 0 1 1 1v2a1 1 0 1 1-2 0V3a1 1 0 0 1 1-1zm0 17a1 1 0 0 1 1 1v2a1 1 0 1 1-2 0v-2a1 1 0 0 1 1-1zM3 11h2a1 1 0 1 1 0 2H3a1 1 0 1 1 0-2zm16 0h2a1 1 0 1 1 0 2h-2a1 1 0 1 1 0-2zM5.6 4.2l1.4 1.4a1 1 0 0 1-1.4 1.4L4.2 5.6a1 1 0 0 1 1.4-1.4zm12.8 12.8 1.4 1.4a1 1 0 0 1-1.4 1.4l-1.4-1.4a1 1 0 0 1 1.4-1.4zM4.2 18.4l1.4-1.4A1 1 0 0 1 7 18.4l-1.4 1.4a1 1 0 0 1-1.4-1.4zM17 5.6l1.4-1.4a1 1 0 0 1 1.4 1.4L18.4 7A1 1 0 0 1 17 5.6z";
  var MOON = "M21 14.5A9 9 0 0 1 9.5 3a1 1 0 0 0-1.3-1.2A10 10 0 1 0 22.2 15.8a1 1 0 0 0-1.2-1.3z";

  function current() {
    var t = root.getAttribute("data-theme");
    if (t === "light" || t === "dark") return t;
    return media && media.matches ? "dark" : "light";
  }
  window.siteTheme = current;

  function showButton() {
    var btn = document.getElementById("theme-toggle");
    if (!btn) return;
    var dark = current() === "dark";
    // The button names the mode it switches to; aria-pressed says dark mode is on.
    document.getElementById("theme-label").textContent = dark ? "Light mode" : "Dark mode";
    document.getElementById("theme-icon-path").setAttribute("d", dark ? SUN : MOON);
    btn.setAttribute("aria-pressed", dark ? "true" : "false");
    btn.title = dark ? "Switch to light mode" : "Switch to dark mode";
  }

  function announce() {
    showButton();
    window.dispatchEvent(new CustomEvent("site-theme-change", { detail: { theme: current() } }));
  }

  function setTheme(theme) {
    // Every color changes at once: hover fades are turned off for the switch.
    root.classList.add("theme-switching");
    root.setAttribute("data-theme", theme);
    void root.offsetWidth;   // apply the new colors before fades come back
    window.requestAnimationFrame(function () { root.classList.remove("theme-switching"); });
    try { window.localStorage.setItem(KEY, theme); } catch (e) { /* not saved; still switches */ }
    announce();
  }

  // Follow the system setting while the visitor has not chosen.
  if (media) {
    var onSystem = function () { if (!root.hasAttribute("data-theme")) announce(); };
    if (media.addEventListener) media.addEventListener("change", onSystem);
    else if (media.addListener) media.addListener(onSystem);
  }

  function init() {
    showButton();
    document.getElementById("theme-toggle").addEventListener("click", function () {
      setTheme(current() === "dark" ? "light" : "dark");
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
