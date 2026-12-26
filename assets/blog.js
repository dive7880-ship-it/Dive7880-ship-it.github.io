/* /blog/ 카테고리 필터 — 여행·정산 / 엑셀·부업 / AI·자동화 */
(function () {
  var buttons = Array.prototype.slice.call(document.querySelectorAll("[data-filter]"));
  var cards = Array.prototype.slice.call(document.querySelectorAll("[data-category]"));
  var count = document.getElementById("filter-count");
  if (!buttons.length || !cards.length) return;

  function apply(filter) {
    var shown = 0;
    cards.forEach(function (card) {
      var on = filter === "all" || card.getAttribute("data-category") === filter;
      card.hidden = !on;
      if (on) shown += 1;
    });
    buttons.forEach(function (btn) {
      btn.setAttribute("aria-pressed", btn.getAttribute("data-filter") === filter ? "true" : "false");
    });
    if (count) count.textContent = "글 " + shown + "편";
  }

  buttons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      apply(btn.getAttribute("data-filter"));
    });
  });

  apply("all");
})();
