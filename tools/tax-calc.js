/*
 * 부업 3.3% vs 8.8% 실수령·신고 계산기 — 순수 계산 로직 (서버·외부 요청 없음)
 * 2026-12-27 확인 기준. 브라우저에서는 window.TaxCalc, Node에서는 require()로 씁니다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TaxCalc = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MAX_AMOUNT = 1000000000; // 10억 원 (입력 상한)

  // 인적용역 사업소득 원천징수세율 (소득세 + 지방소득세 10%)
  var BUSINESS_RATES = {
    2026: { incomeRate: 0.03, localRate: 0.003, rateLabel: '3.3%', incomeLabel: '소득세 3%', localLabel: '지방소득세 0.3%' },
    2027: { incomeRate: 0.02, localRate: 0.002, rateLabel: '2.2%', incomeLabel: '소득세 2%', localLabel: '지방소득세 0.2%' }
  };

  // 기타소득 (강연료·원고료 등 필요경비 60% 인정 유형) 가정
  var OTHER = {
    expenseRate: 0.6,
    incomeRate: 0.4,
    withholdingRate: 0.2,
    localRate: 0.1,
    thresholdIncome: 50000,       // 건별 기타소득금액 5만 원 이하 과세최저한
    thresholdPayment: 125000,     // 필요경비 60% 기준 지급액 125,000원 이하
    splitLimit: 3000000,          // 연 기타소득금액 300만 원 이하 분리과세 선택 가능
    splitPaymentBoundary: 7500000 // 지급액 750만 원 = 기타소득금액 300만 원 경계
  };

  // 소득세법 제55조 기본세율 (과세표준 1,400만 원 이하 6% 포함)
  var BRACKETS = [
    { limit: 14000000, rate: 0.06, deduction: 0 },
    { limit: 50000000, rate: 0.15, deduction: 1260000 },
    { limit: 88000000, rate: 0.24, deduction: 5760000 },
    { limit: 150000000, rate: 0.35, deduction: 15440000 },
    { limit: 300000000, rate: 0.38, deduction: 19940000 },
    { limit: 500000000, rate: 0.40, deduction: 25940000 },
    { limit: 1000000000, rate: 0.42, deduction: 35940000 },
    { limit: Infinity, rate: 0.45, deduction: 65940000 }
  ];

  function basicIncomeTax(taxable) {
    if (!(taxable > 0)) return 0;
    for (var i = 0; i < BRACKETS.length; i++) {
      if (taxable <= BRACKETS[i].limit) {
        return Math.max(0, Math.round(taxable * BRACKETS[i].rate - BRACKETS[i].deduction));
      }
    }
    return 0;
  }

  function marginalRateLabel(taxable) {
    if (!(taxable > 0)) return '6%';
    for (var i = 0; i < BRACKETS.length; i++) {
      if (taxable <= BRACKETS[i].limit) return Math.round(BRACKETS[i].rate * 100) + '%';
    }
    return '45%';
  }

  // 다른 소득·공제 없음 가정의 간이 정산(지방소득세 10% 포함)
  function settle(taxableBase, alreadyPaid) {
    var incomeTax = basicIncomeTax(taxableBase);
    var localTax = Math.round(incomeTax * 0.1);
    var totalTax = incomeTax + localTax;
    var diff = totalTax - alreadyPaid;
    return {
      taxableBase: taxableBase,
      marginalRateLabel: marginalRateLabel(taxableBase),
      incomeTax: incomeTax,
      localTax: localTax,
      totalTax: totalTax,
      alreadyPaid: alreadyPaid,
      diff: diff,
      status: diff > 0 ? 'additional' : (diff < 0 ? 'refund' : 'even')
    };
  }

  function normalizeAmount(value) {
    var n = Number(value);
    if (!isFinite(n) || n < 0) return 0;
    n = Math.round(n);
    if (n > MAX_AMOUNT) n = MAX_AMOUNT;
    return n;
  }

  function calculate(options) {
    var opts = options || {};
    var year = Number(opts.year) === 2027 ? 2027 : 2026;
    var mode = opts.mode === 'single' ? 'single' : 'annual';
    var rawAmount = Number(opts.amount);
    var amount = normalizeAmount(opts.amount);

    // ---------- 인적용역 사업소득 (3.3% / 2027년 2.2%) ----------
    var br = BUSINESS_RATES[year];
    var bIncomeTax = Math.round(amount * br.incomeRate);
    var bLocalTax = Math.round(bIncomeTax * 0.1);
    var bWithholding = bIncomeTax + bLocalTax;
    var business = {
      year: year,
      rateLabel: br.rateLabel,
      incomeLabel: br.incomeLabel,
      localLabel: br.localLabel,
      gross: amount,
      incomeTax: bIncomeTax,
      localTax: bLocalTax,
      withholding: bWithholding,
      net: amount - bWithholding,
      mustFile: true,
      filingYear: year === 2026 ? 2027 : 2028,
      estimate: settle(amount, bWithholding),
      alternative33: null
    };
    if (year === 2027) {
      // 일부 용역(의료보건·보험모집인·방문판매원·음료품 계약배달 판매원 등)은 3.3% 유지
      var altIncomeTax = Math.round(amount * 0.03);
      var altLocalTax = Math.round(altIncomeTax * 0.1);
      var altWithholding = altIncomeTax + altLocalTax;
      business.alternative33 = {
        rateLabel: '3.3%',
        incomeTax: altIncomeTax,
        localTax: altLocalTax,
        withholding: altWithholding,
        net: amount - altWithholding
      };
    }

    // ---------- 기타소득 (필요경비 60% → 소득금액 × 20% + 지방세 10%) ----------
    var otherIncome = Math.round(amount * OTHER.incomeRate);
    var expense = amount - otherIncome;
    var belowThreshold = otherIncome <= OTHER.thresholdIncome;
    var oIncomeTax = 0;
    var oLocalTax = 0;
    var oWithholding = 0;
    if (!belowThreshold) {
      oIncomeTax = Math.round(otherIncome * OTHER.withholdingRate);
      oLocalTax = Math.round(oIncomeTax * OTHER.localRate);
      oWithholding = oIncomeTax + oLocalTax;
    }
    var splitEligible = otherIncome <= OTHER.splitLimit;
    var other = {
      expenseRate: OTHER.expenseRate,
      gross: amount,
      expense: expense,
      income: otherIncome,
      incomeTax: oIncomeTax,
      localTax: oLocalTax,
      withholding: oWithholding,
      net: amount - oWithholding,
      belowThreshold: belowThreshold,
      thresholdIncome: OTHER.thresholdIncome,
      thresholdPayment: OTHER.thresholdPayment,
      splitEligible: splitEligible,
      splitLimit: OTHER.splitLimit,
      splitPaymentBoundary: OTHER.splitPaymentBoundary,
      isSplitBoundary: amount === OTHER.splitPaymentBoundary,
      isThresholdBoundary: amount === OTHER.thresholdPayment,
      estimate: belowThreshold ? null : settle(otherIncome, oWithholding)
    };

    return {
      year: year,
      mode: mode,
      amount: amount,
      clamped: rawAmount > MAX_AMOUNT,
      isZero: amount === 0,
      business: business,
      other: other
    };
  }

  return {
    MAX_AMOUNT: MAX_AMOUNT,
    BUSINESS_RATES: BUSINESS_RATES,
    OTHER: OTHER,
    BRACKETS: BRACKETS,
    basicIncomeTax: basicIncomeTax,
    calculate: calculate,
    normalizeAmount: normalizeAmount
  };
});
