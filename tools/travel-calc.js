/*
 * 해외여행 다통화 경비·더치페이 계산기 — 순수 계산 로직 (서버·외부 요청 없음)
 * 2026-12-27 기준. 브라우저에서는 window.TravelCalc, Node/QuickJS에서는 require()로 씁니다.
 * 환율은 "기준단위당 원화" — JPY·VND는 100단위(100엔=910원, 100동=5.5원), 나머지는 1단위.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TravelCalc = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MAX_ROWS = 50;              // 지출 항목 최대 행 수
  var MAX_PARTICIPANTS = 6;       // 참여자 최대 인원
  var MIN_PARTICIPANTS = 2;       // 참여자 최소 인원 (더치페이)
  var MAX_LOCAL_AMOUNT = 1e10;    // 현지 금액 입력 상한
  var MAX_RATE = 1e5;             // 환율 입력 상한
  var MAX_BILLED_KRW = 1e12;      // 청구확정(KRW) 상한

  // 통화 마스터 — 순서가 드롭다운 순서 (JPY가 기본 1순위)
  var CURRENCIES = [
    { code: 'JPY', name: '일본 엔', symbol: '¥', localUnitName: '엔', unit: 100, decimals: 0, defaultRate: 910, rateUnit: '100엔' },
    { code: 'VND', name: '베트남 동', symbol: '₫', localUnitName: '동', unit: 100, decimals: 0, defaultRate: 5.5, rateUnit: '100동' },
    { code: 'THB', name: '태국 바트', symbol: '฿', localUnitName: '바트', unit: 1, decimals: 2, defaultRate: 40, rateUnit: '1바트' },
    { code: 'USD', name: '미국 달러', symbol: '$', localUnitName: '달러', unit: 1, decimals: 2, defaultRate: 1400, rateUnit: '1달러' },
    { code: 'EUR', name: '유럽 유로', symbol: '€', localUnitName: '유로', unit: 1, decimals: 2, defaultRate: 1500, rateUnit: '1유로' },
    { code: 'CNY', name: '중국 위안', symbol: '元', localUnitName: '위안', unit: 1, decimals: 2, defaultRate: 195, rateUnit: '1위안' },
    { code: 'TWD', name: '대만 달러', symbol: 'NT$', localUnitName: '대만달러', unit: 1, decimals: 2, defaultRate: 43, rateUnit: '1대만달러' },
    { code: 'KRW', name: '한국 원', symbol: '₩', localUnitName: '원', unit: 1, decimals: 0, defaultRate: 1, rateUnit: '1원' }
  ];

  var CURRENCY_MAP = {};
  for (var ci = 0; ci < CURRENCIES.length; ci++) CURRENCY_MAP[CURRENCIES[ci].code] = CURRENCIES[ci];

  var DEFAULT_RATES = {};
  for (var ri = 0; ri < CURRENCIES.length; ri++) {
    if (CURRENCIES[ri].code !== 'KRW') DEFAULT_RATES[CURRENCIES[ri].code] = CURRENCIES[ri].defaultRate;
  }

  // 기본 예시 3줄 — 도쿄 라멘 + 베트남 투어 + 방콕 마사지 (모두 2인 분담)
  // 기본 환율 기준: 27,300 + 55,000 + 40,000 = 122,300원 · A +6,150원 / B −6,150원
  var DEFAULT_EXPENSES = [
    { memo: '도쿄 라멘', currency: 'JPY', amount: 3000, payer: 0, sharers: [0, 1], billedKrw: null },
    { memo: '베트남 투어', currency: 'VND', amount: 1000000, payer: 1, sharers: [0, 1], billedKrw: null },
    { memo: '방콕 마사지', currency: 'THB', amount: 1000, payer: 0, sharers: [0, 1], billedKrw: null }
  ];

  function copyRates(src) {
    var out = {};
    for (var k in DEFAULT_RATES) {
      if (Object.prototype.hasOwnProperty.call(DEFAULT_RATES, k)) {
        out[k] = (src && src[k] !== undefined && src[k] !== null && src[k] !== '') ? src[k] : DEFAULT_RATES[k];
      }
    }
    return out;
  }

  function defaultExample() {
    return {
      rates: copyRates(DEFAULT_RATES),
      participants: ['A', 'B'],
      expenses: DEFAULT_EXPENSES.map(function (e) {
        return { memo: e.memo, currency: e.currency, amount: e.amount, payer: e.payer, sharers: e.sharers.slice(), billedKrw: null };
      })
    };
  }

  // ---------- 숫자 파싱·서식 ----------
  function toNumber(value) {
    if (typeof value === 'number') return isFinite(value) ? value : NaN;
    if (value === null || value === undefined) return NaN;
    var s = String(value).replace(/,/g, '').replace(/\s+/g, '').trim();
    if (!s) return NaN;
    if (!/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(s)) return NaN;
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  }

  function groupDigits(intStr) {
    return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  // 고정 소수자리 서식 (예: fmtFixed(122300, 0) → "122,300")
  function fmtFixed(n, decimals) {
    n = Number(n);
    if (!isFinite(n)) n = 0;
    var neg = n < 0;
    var abs = Math.abs(n);
    var s = abs.toFixed(decimals || 0);
    var parts = s.split('.');
    return (neg ? '-' : '') + groupDigits(parts[0]) + (parts[1] ? '.' + parts[1] : '');
  }

  // 뒤쪽 0을 떼는 서식 (환율 표시용: 5.5 → "5.5", 1400 → "1,400")
  function fmtTrim(n, maxDecimals) {
    n = Number(n);
    if (!isFinite(n)) n = 0;
    var neg = n < 0;
    var abs = Math.abs(n);
    var s = abs.toFixed(maxDecimals === undefined ? 4 : maxDecimals);
    if (s.indexOf('.') >= 0) s = s.replace(/\.?0+$/, '');
    var parts = s.split('.');
    return (neg ? '-' : '') + groupDigits(parts[0]) + (parts[1] ? '.' + parts[1] : '');
  }

  // 현지 금액 서식: 소수자리 통화는 뒤쪽 0을 떼어 보여 준다 (THB 1,000 / 480.5)
  function fmtLocal(n, decimals) {
    return decimals ? fmtTrim(n, decimals) : fmtFixed(n, 0);
  }

  function rateText(code, rate) {
    var c = CURRENCY_MAP[code];
    if (!c) return '';
    if (c.code === 'KRW') return '1원 = 1원 (환산 없음)';
    return c.rateUnit + ' = ' + fmtTrim(rate, 4) + '원';
  }

  function defaultName(index) {
    var letters = 'ABCDEF';
    return letters.charAt(index % letters.length) || ('참여자 ' + (index + 1));
  }

  // ---------- 입력 정리 ----------
  function sanitizeRates(input) {
    var given = input || {};
    var rates = {};
    var fallback = {};
    for (var i = 0; i < CURRENCIES.length; i++) {
      var c = CURRENCIES[i];
      if (c.code === 'KRW') { rates.KRW = 1; continue; }
      var v = toNumber(given[c.code]);
      if (isFinite(v) && v > 0 && v <= MAX_RATE) {
        rates[c.code] = v;
      } else {
        rates[c.code] = c.defaultRate;
        fallback[c.code] = true;
      }
    }
    return { rates: rates, fallback: fallback };
  }

  function sanitizeParticipants(list) {
    var arr = Array.isArray(list) ? list.slice(0, MAX_PARTICIPANTS) : [];
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      var raw = arr[i] === null || arr[i] === undefined ? '' : String(arr[i]).trim();
      out.push(raw ? raw.slice(0, 20) : ('참여자 ' + (i + 1)));
    }
    while (out.length < MIN_PARTICIPANTS) out.push(defaultName(out.length));
    return out;
  }

  // ---------- 최소 송금 매칭 (가장 큰 채무자 ↔ 가장 큰 채권자) ----------
  function matchTransfers(people) {
    var debtors = [];
    var creditors = [];
    for (var i = 0; i < people.length; i++) {
      var p = people[i];
      if (p.diff < 0) debtors.push({ index: i, remaining: -p.diff });
      else if (p.diff > 0) creditors.push({ index: i, remaining: p.diff });
    }
    function desc(a, b) { return (b.remaining - a.remaining) || (a.index - b.index); }
    debtors.sort(desc);
    creditors.sort(desc);

    var transfers = [];
    var di = 0;
    var cj = 0;
    var guard = 0;
    while (di < debtors.length && cj < creditors.length && guard < 1000) {
      guard++;
      var d = debtors[di];
      var c = creditors[cj];
      var amt = Math.min(d.remaining, c.remaining);
      if (amt > 0) {
        transfers.push({
          from: d.index,
          to: c.index,
          fromName: people[d.index].name,
          toName: people[c.index].name,
          amount: amt
        });
      }
      d.remaining -= amt;
      c.remaining -= amt;
      if (d.remaining <= 0) di++;
      if (c.remaining <= 0) cj++;
    }
    return transfers;
  }

  // ---------- 핵심 계산 ----------
  function calculate(options) {
    var opts = options || {};
    var rateInfo = sanitizeRates(opts.rates);
    var rates = rateInfo.rates;
    var participants = sanitizeParticipants(opts.participants);
    var inputExpenses = Array.isArray(opts.expenses) ? opts.expenses : [];
    var expenses = inputExpenses.slice(0, MAX_ROWS);
    var droppedCount = Math.max(0, inputExpenses.length - MAX_ROWS);

    var people = [];
    for (var pi = 0; pi < participants.length; pi++) {
      people.push({ index: pi, name: participants[pi], paid: 0, burden: 0, diff: 0 });
    }

    var rows = [];
    var byCurrencyMap = {};
    var totalKrw = 0;
    var count = 0;
    var ignoredCount = 0;
    var unassignedCount = 0;

    for (var i = 0; i < expenses.length; i++) {
      var raw = expenses[i] || {};
      var curCode = String(raw.currency === undefined || raw.currency === null ? 'JPY' : raw.currency).toUpperCase().trim();
      var cur = CURRENCY_MAP[curCode];

      var payer = Number(raw.payer);
      var payerValid = isFinite(payer) && Math.floor(payer) === payer && payer >= 0 && payer < participants.length;

      var amt = toNumber(raw.amount);

      // 유효하지 않은 행: 계산에서 제외하고 이유를 남긴다
      if (!cur || !payerValid) {
        ignoredCount++;
        rows.push({
          index: i, valid: false, reason: !cur ? 'currency' : 'payer',
          memo: raw.memo ? String(raw.memo) : '', currency: cur ? cur.code : curCode
        });
        continue;
      }
      if (!isFinite(amt) || amt <= 0) {
        ignoredCount++;
        rows.push({
          index: i, valid: false, reason: 'amount',
          memo: raw.memo ? String(raw.memo) : '', currency: cur.code, amount: isFinite(amt) ? amt : null
        });
        continue;
      }
      if (amt > MAX_LOCAL_AMOUNT) amt = MAX_LOCAL_AMOUNT;

      // 자동 환산 (원 단위 반올림) · KRW는 환율을 곱하지 않는다
      var computedKrw = cur.code === 'KRW' ? Math.round(amt) : Math.round(amt * rates[cur.code] / cur.unit);

      // 청구확정(KRW)이 있으면 그 금액으로 대체 (해외결제 수수료·DCC 차이 보정)
      var usedBilled = false;
      var billedIgnored = false;
      var billedRaw = raw.billedKrw;
      if (billedRaw !== null && billedRaw !== undefined && String(billedRaw).trim() !== '') {
        var billed = toNumber(billedRaw);
        if (isFinite(billed) && billed >= 0 && billed <= MAX_BILLED_KRW) {
          usedBilled = true;
        } else {
          billedIgnored = true;
        }
      }
      var krw = usedBilled ? Math.round(toNumber(billedRaw)) : computedKrw;

      // 부담자 정리 (중복 제거·참여자 순서 정렬)
      var sharers = [];
      if (Array.isArray(raw.sharers)) {
        for (var si = 0; si < raw.sharers.length; si++) {
          var s = Number(raw.sharers[si]);
          if (isFinite(s) && Math.floor(s) === s && s >= 0 && s < participants.length && sharers.indexOf(s) < 0) sharers.push(s);
        }
      }
      sharers.sort(function (a, b) { return a - b; });

      // 부담자 0명 → 결제자 본인 부담으로 처리 (차액 합계 0 유지)
      var unassigned = sharers.length === 0;
      if (unassigned) {
        unassignedCount++;
        sharers = [payer];
      }

      // 원 단위 나눗셈: 내림 후 나머지 1원씩을 부담자 순서대로 배분 → 합계가 정확히 krw
      var n = sharers.length;
      var base = Math.floor(krw / n);
      var rem = krw - base * n;
      var shares = [];
      for (var k = 0; k < n; k++) {
        var share = base + (k < rem ? 1 : 0);
        shares.push({ person: sharers[k], amount: share });
        people[sharers[k]].burden += share;
      }

      people[payer].paid += krw;
      totalKrw += krw;
      count++;

      if (!byCurrencyMap[cur.code]) {
        byCurrencyMap[cur.code] = { code: cur.code, name: cur.name, symbol: cur.symbol, localUnitName: cur.localUnitName, decimals: cur.decimals, unit: cur.unit, count: 0, localAmount: 0, krw: 0, rate: rates[cur.code] };
      }
      var bc = byCurrencyMap[cur.code];
      bc.count += 1;
      bc.localAmount += amt;
      bc.krw += krw;

      var sharerNames = [];
      for (var sn = 0; sn < sharers.length; sn++) sharerNames.push(participants[sharers[sn]]);

      rows.push({
        index: i,
        valid: true,
        memo: raw.memo ? String(raw.memo).slice(0, 60) : '',
        currency: cur.code,
        currencyName: cur.name,
        symbol: cur.symbol,
        localUnitName: cur.localUnitName,
        decimals: cur.decimals,
        rate: rates[cur.code],
        amount: amt,
        computedKrw: computedKrw,
        usedBilled: usedBilled,
        billedIgnored: billedIgnored,
        krw: krw,
        payer: payer,
        payerName: participants[payer],
        sharers: sharers,
        sharerNames: sharerNames,
        shares: shares,
        unassigned: unassigned
      });
    }

    // 통화별 소계: 통화 마스터 순서(JPY 1순위)로 정렬
    var byCurrency = [];
    for (var c2 = 0; c2 < CURRENCIES.length; c2++) {
      var code = CURRENCIES[c2].code;
      if (byCurrencyMap[code]) byCurrency.push(byCurrencyMap[code]);
    }

    // 참여자별 차액 = 낸 돈 − 부담액
    var diffSum = 0;
    for (var p2 = 0; p2 < people.length; p2++) {
      people[p2].diff = people[p2].paid - people[p2].burden;
      diffSum += people[p2].diff;
    }

    var transfers = matchTransfers(people);
    var transferTotal = 0;
    for (var t = 0; t < transfers.length; t++) transferTotal += transfers[t].amount;

    return {
      totalKrw: totalKrw,
      count: count,
      inputCount: inputExpenses.length,
      ignoredCount: ignoredCount,
      unassignedCount: unassignedCount,
      droppedCount: droppedCount,
      isEmpty: count === 0,
      byCurrency: byCurrency,
      people: people,
      transfers: transfers,
      transferTotal: transferTotal,
      diffSum: diffSum,
      reconciled: diffSum === 0,
      rows: rows,
      ratesUsed: rates,
      rateFallback: rateInfo.fallback
    };
  }

  function signedWon(diff) {
    if (diff > 0) return '+' + fmtFixed(diff, 0) + '원';
    if (diff < 0) return '−' + fmtFixed(Math.abs(diff), 0) + '원';
    return '0원';
  }

  // 카톡 붙여넣기용 요약 텍스트
  function buildSummaryText(result) {
    if (!result || result.isEmpty) return '정산할 지출 내역이 없습니다.';
    var lines = [];
    lines.push('🌏 해외여행 경비 정산 요약');
    lines.push('총 지출: ' + fmtFixed(result.totalKrw, 0) + '원 (' + result.count + '건 · ' + result.people.length + '명)');
    lines.push('');
    lines.push('[지출 내역]');
    var n = 0;
    for (var i = 0; i < result.rows.length; i++) {
      var r = result.rows[i];
      if (!r.valid) continue;
      n++;
      var head = n + '. ' + (r.memo ? r.memo + ' — ' : '');
      var money = r.currency + ' ' + fmtLocal(r.amount, r.decimals) + ' → ';
      if (r.usedBilled) money += '청구확정 ' + fmtFixed(r.krw, 0) + '원';
      else money += fmtFixed(r.krw, 0) + '원';
      var line = head + money + ' · ' + r.payerName + ' 결제 · ' + r.sharerNames.join('·') + ' 부담';
      if (r.unassigned) line += ' (부담자 미선택 → 결제자 부담)';
      lines.push(line);
    }
    lines.push('');
    lines.push('[통화별 합계]');
    for (var c = 0; c < result.byCurrency.length; c++) {
      var bc = result.byCurrency[c];
      lines.push('· ' + bc.code + ' ' + fmtLocal(bc.localAmount, bc.decimals) + bc.localUnitName + ' → ' + fmtFixed(bc.krw, 0) + '원 (' + rateText(bc.code, bc.rate) + ')');
    }
    lines.push('');
    lines.push('[참여자별 정산] 낸 돈 / 부담액 / 차액');
    for (var p = 0; p < result.people.length; p++) {
      var pe = result.people[p];
      var tag = pe.diff > 0 ? ' (받을)' : (pe.diff < 0 ? ' (보낼)' : ' (정산 완료)');
      lines.push('· ' + pe.name + ': ' + fmtFixed(pe.paid, 0) + '원 / ' + fmtFixed(pe.burden, 0) + '원 / ' + signedWon(pe.diff) + tag);
    }
    lines.push('검산: 차액 합계 ' + fmtFixed(result.diffSum, 0) + '원 ' + (result.reconciled ? '✓ OK' : '⚠ 확인 필요'));
    lines.push('');
    lines.push('[최소 송금]');
    if (!result.transfers.length) {
      lines.push('· 정산할 송금이 없습니다.');
    } else {
      for (var t = 0; t < result.transfers.length; t++) {
        var tr = result.transfers[t];
        lines.push('· ' + tr.fromName + '가 ' + tr.toName + '에게 ' + fmtFixed(tr.amount, 0) + '원 송금');
      }
    }
    if (result.unassignedCount > 0) {
      lines.push('');
      lines.push('※ 부담자를 고르지 않은 항목 ' + result.unassignedCount + '건은 결제자 본인 부담으로 계산했습니다.');
    }
    lines.push('');
    lines.push('※ 환율은 참고용 가정 예시입니다. 실제 환전·카드 청구 금액과 다를 수 있습니다.');
    return lines.join('\n');
  }

  return {
    MAX_ROWS: MAX_ROWS,
    MAX_PARTICIPANTS: MAX_PARTICIPANTS,
    MIN_PARTICIPANTS: MIN_PARTICIPANTS,
    MAX_LOCAL_AMOUNT: MAX_LOCAL_AMOUNT,
    CURRENCIES: CURRENCIES,
    CURRENCY_MAP: CURRENCY_MAP,
    DEFAULT_RATES: DEFAULT_RATES,
    DEFAULT_EXPENSES: DEFAULT_EXPENSES,
    defaultExample: defaultExample,
    sanitizeRates: sanitizeRates,
    sanitizeParticipants: sanitizeParticipants,
    matchTransfers: matchTransfers,
    calculate: calculate,
    buildSummaryText: buildSummaryText,
    rateText: rateText,
    toNumber: toNumber,
    fmtFixed: fmtFixed,
    fmtTrim: fmtTrim,
    fmtLocal: fmtLocal,
    signedWon: signedWon
  };
});
