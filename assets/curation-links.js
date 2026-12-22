/* 정하나 AI 룩북 — 쿠팡 상품 링크 설정 (2026-12-22)
 *
 * 쿠팡 파트너스 가입·승인 후 제휴 링크로 전환할 때는
 * 아래 HANA_CURATION 각 항목의 url 을 파트너스 링크로 바꾸고
 * affiliate 를 true 로 바꾸면 됩니다.
 *   - 카드의 배지/버튼 href·rel(noopener sponsored nofollow)이 자동 교체되고
 *   - 큐레이션 상단과 푸터의 고지 문구가 "쿠팡 파트너스 활동의 일환으로
 *     일정액의 수수료를 받을 수 있습니다" 로 자동 전환됩니다.
 * 지금은 affiliate: false (일반 상품 참고 링크) 상태입니다.
 */
window.HANA_CURATION = {
  "mixxo-coat": {
    url: "https://www.coupang.com/vp/products/9765850612",
    affiliate: false,
    name: "미쏘 여성용 울블렌디드 테일러드 롱코트 MIWJHGV0PB"
  },
  "bluecity-scarf": {
    url: "https://www.coupang.com/vp/products/7677418831",
    affiliate: false,
    name: "블루씨티 보들 체크 겨울 머플러"
  },
  "baworguest-ring": {
    url: "https://www.coupang.com/vp/products/8118366661",
    affiliate: false,
    name: "비아워게스트 여성용 14K 도금 큐빅 라운드 원터치 링 귀걸이, 골드"
  }
};

(function () {
  var data = window.HANA_CURATION || {};
  var anyAffiliate = false;

  Object.keys(data).forEach(function (key) {
    var item = data[key];
    var links = document.querySelectorAll('[data-product-link="' + key + '"]');
    links.forEach(function (a) {
      if (item.url) a.setAttribute("href", item.url);
      a.setAttribute("rel", item.affiliate ? "noopener sponsored nofollow" : "noopener nofollow");
    });
    if (item.affiliate) anyAffiliate = true;
  });

  document.querySelectorAll("[data-notice-prep]").forEach(function (el) {
    el.hidden = anyAffiliate;
  });
  document.querySelectorAll("[data-notice-affiliate]").forEach(function (el) {
    el.hidden = !anyAffiliate;
  });
})();
