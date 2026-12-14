// Sticky navigation. On narrow screens the links open from a "Sections"
// button. On every screen the link of the section being read is marked
// with aria-current, so readers can see where they are.
(function () {
  "use strict";

  var root = document.documentElement;
  root.classList.add("js-nav");   // CSS hides the phone link panel only when this script runs

  function init() {
    var toggle = document.getElementById("nav-toggle");
    var list = document.getElementById("toc");
    var current = document.getElementById("nav-current");
    var links = Array.prototype.slice.call(list.querySelectorAll("a"));

    function setOpen(open) {
      list.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    }
    toggle.addEventListener("click", function () { setOpen(!list.classList.contains("is-open")); });
    links.forEach(function (a) { a.addEventListener("click", function () { setOpen(false); }); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && list.classList.contains("is-open")) { setOpen(false); toggle.focus(); }
    });
    document.addEventListener("click", function (e) {
      if (list.classList.contains("is-open") && !list.contains(e.target) && !toggle.contains(e.target)) setOpen(false);
    });

    // The section being read: the last one whose top has passed the nav bar.
    var sections = links.map(function (a) { return document.getElementById(a.getAttribute("href").slice(1)); });
    function mark() {
      var navBottom = document.querySelector(".site-nav").getBoundingClientRect().bottom;
      var active = -1;
      sections.forEach(function (sec, i) {
        if (sec && sec.getBoundingClientRect().top <= navBottom + 80) active = i;
      });
      links.forEach(function (a, i) {
        if (i === active) a.setAttribute("aria-current", "true");
        else a.removeAttribute("aria-current");
      });
      current.textContent = active >= 0 ? ": " + links[active].textContent : "";
    }
    var queued = false;
    window.addEventListener("scroll", function () {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(function () { queued = false; mark(); });
    }, { passive: true });
    window.addEventListener("resize", mark);
    mark();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
