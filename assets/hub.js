/* 2트랙 허브 — 스크롤 위치에 따라 상단 트랙 탭(엑셀 / 룩북) 활성 상태를 바꿉니다. */
(function () {
  var tabs = Array.prototype.slice.call(document.querySelectorAll(".track-tab"));
  var excel = document.getElementById("excel");
  var lookbook = document.getElementById("lookbook");
  if (!tabs.length || !excel || !lookbook) return;

  function setActive(track) {
    tabs.forEach(function (tab) {
      var on = tab.getAttribute("data-track") === track;
      tab.classList.toggle("is-active", on);
      if (on) tab.setAttribute("aria-current", "true");
      else tab.removeAttribute("aria-current");
    });
  }

  function update() {
    var y = window.scrollY + 170;
    var hanaTop = lookbook.getBoundingClientRect().top + window.scrollY;
    var excelTop = excel.getBoundingClientRect().top + window.scrollY;
    if (y >= hanaTop - 20) setActive("lookbook");
    else if (y >= excelTop - 20) setActive("excel");
    else setActive(null);
  }

  var ticking = false;
  window.addEventListener(
    "scroll",
    function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        update();
        ticking = false;
      });
    },
    { passive: true }
  );
  window.addEventListener("resize", update);
  update();
})();
