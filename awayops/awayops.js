/* AwayOps — free calculators (cert-expiry checker + away-days counter)
 * Runs entirely in the browser. Nothing is sent to a server.
 * Pure logic lives on window.AwayOpsCalc; DOM wiring only runs in a browser.
 */
(function (global) {
  'use strict';

  var MS_DAY = 86400000;
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DEFAULT_THRESHOLD = 183;
  var STORE_CERT = 'awayops.cert.v1';
  var STORE_AWAY = 'awayops.away.v1';

  // ------------------------------------------------------------------ date helpers
  function parseDate(str) {
    if (typeof str !== 'string') return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str.trim());
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    var t = Date.UTC(y, mo - 1, d);
    var dt = new Date(t);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return t;
  }

  function todayUTC(now) {
    var n = now || new Date();
    return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());
  }

  function fmtISO(t) {
    var d = new Date(t);
    var m = d.getUTCMonth() + 1, day = d.getUTCDate();
    return d.getUTCFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
  }

  function fmtDate(t) {
    var d = new Date(t);
    return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
  }

  function diffDays(a, b) { return Math.round((b - a) / MS_DAY); }
  function daysInYear(y) { return diffDays(Date.UTC(y, 0, 1), Date.UTC(y + 1, 0, 1)); }
  function daysInMonth(y, m) { return diffDays(Date.UTC(y, m - 1, 1), Date.UTC(y, m, 1)); }

  function plural(n, word) {
    var abs = Math.abs(n);
    return n + ' ' + word + (abs === 1 ? '' : 's');
  }

  // ------------------------------------------------------------------ cert-expiry checker (pure)
  function checkCertificates(input) {
    input = input || {};
    var today = input.today != null ? input.today : todayUTC();
    var embark = parseDate(input.embark);
    var ret = parseDate(input.returnDate);
    var certs = Array.isArray(input.certs) ? input.certs : [];
    var errors = [];
    if (embark == null) errors.push('Enter your next embarkation date.');
    if (ret == null) errors.push('Enter your return (disembark) date.');
    if (embark != null && ret != null && ret < embark) {
      errors.push('The return date is before the embarkation date — swap the dates or check the year.');
    }
    var datesOk = errors.length === 0;
    var out = {
      ok: datesOk,
      errors: errors,
      today: today,
      embark: embark,
      returnDate: ret,
      daysToEmbark: null,
      hitchDays: null,
      daysAfterReturn: null,
      results: [],
      counts: { ok: 0, warn: 0, danger: 0, incomplete: 0 },
      level: 'empty',
      headline: '',
      sub: ''
    };

    if (embark != null && ret != null && ret >= embark) {
      out.daysToEmbark = diffDays(today, embark);
      out.hitchDays = diffDays(embark, ret) + 1;
      out.daysAfterReturn = diffDays(ret, today); // days since the return date (positive after landing)
    }

    certs.forEach(function (c) {
      var name = c && c.name ? String(c.name).trim() : '';
      var expStr = c && c.expiry ? String(c.expiry).trim() : '';
      if (!name && !expStr) return; // empty row
      var exp = parseDate(expStr);
      if (!name || exp == null) { out.counts.incomplete++; return; }
      var res = {
        name: name,
        expiry: exp,
        expiryText: fmtDate(exp),
        daysToExpiry: diffDays(today, exp),
        code: '',
        label: '',
        message: '',
        severity: 'ok',
        dayOfHitch: null,
        daysAfterReturn: null
      };
      if (!datesOk) {
        res.severity = 'muted';
        res.code = 'WAITING';
        res.label = 'WAITING FOR DATES';
        res.message = 'Add your embark and return dates above to check this certificate.';
        out.results.push(res);
        return;
      }
      res.dayOfHitch = diffDays(embark, exp) + 1;
      res.daysAfterReturn = diffDays(ret, exp);
      if (res.daysToExpiry < 0) {
        res.severity = 'danger';
        res.code = 'EXPIRED';
        res.label = 'EXPIRED';
        res.message = 'Expired ' + plural(-res.daysToExpiry, 'day') + ' ago — renew before you sail.';
      } else if (exp < embark) {
        res.severity = 'danger';
        res.code = 'BEFORE';
        res.label = 'EXPIRES BEFORE YOU LEAVE';
        res.message = 'Expires in ' + plural(res.daysToExpiry, 'day') + ' — ' + plural(diffDays(exp, embark), 'day') + ' before you embark.';
      } else if (exp <= ret) {
        res.severity = 'danger';
        res.code = 'DURING';
        res.label = 'EXPIRES DURING HITCH';
        res.message = 'Day ' + res.dayOfHitch + ' of ' + out.hitchDays + ' away — ' + plural(diffDays(exp, ret), 'day') + ' before you\'re back.';
      } else if (res.daysAfterReturn <= 30) {
        res.severity = 'warn';
        res.code = 'SOON';
        res.label = 'EXPIRES SOON AFTER RETURN';
        res.message = 'Expires ' + plural(res.daysAfterReturn, 'day') + ' after you\'re back — renew before you sail or straight after landing.';
      } else {
        res.severity = 'ok';
        res.code = 'OK';
        res.label = 'VALID THROUGH HITCH';
        res.message = 'Still valid through your hitch — ' + plural(res.daysAfterReturn, 'day') + ' left when you return.';
      }
      out.counts[res.severity]++;
      out.results.push(res);
    });

    if (!datesOk) {
      if (embark == null && ret == null) {
        out.level = 'empty';
        out.headline = 'Enter your hitch dates to check your certificates.';
        out.sub = 'Add your next embarkation and return dates above — or press Load example.';
      } else {
        out.level = 'danger';
        out.headline = errors[0];
        out.sub = errors.length > 1 ? errors.slice(1).join(' ') : 'Fix the dates above to run the check.';
      }
      return out;
    }
    if (out.results.length === 0) {
      out.level = 'empty';
      out.headline = 'Add at least one certificate with an expiry date.';
      out.sub = out.counts.incomplete > 0
        ? plural(out.counts.incomplete, 'incomplete row') + ' — add a certificate name and an expiry date.'
        : 'Type a document name and its expiry date to see whether it survives your hitch.';
      return out;
    }
    if (out.counts.danger > 0) {
      out.level = 'danger';
      out.headline = 'Warning: ' + plural(out.counts.danger, 'certificate') + ' won\'t stay valid through your hitch.';
      var subs = [];
      var during = out.results.filter(function (r) { return r.code === 'DURING'; }).length;
      var expired = out.results.filter(function (r) { return r.code === 'EXPIRED'; }).length;
      var before = out.results.filter(function (r) { return r.code === 'BEFORE'; }).length;
      if (during) subs.push(during + ' expire' + (during === 1 ? 's' : '') + ' while you\'re away');
      if (expired) subs.push(expired + ' already expired');
      if (before) subs.push(before + ' expires' + (before === 1 ? 's' : '') + ' before you leave');
      if (out.counts.warn) subs.push(out.counts.warn + ' expires within 30 days after you return');
      if (out.counts.incomplete) subs.push(out.counts.incomplete + ' incomplete row' + (out.counts.incomplete === 1 ? '' : 's'));
      out.sub = 'Renew or replace them before you sail. ' + subs.join(' · ') + '.';
    } else if (out.counts.warn > 0) {
      out.level = 'warn';
      out.headline = 'All certificates stay valid through your hitch.';
      out.sub = plural(out.counts.warn, 'certificate') + ' expire' + (out.counts.warn === 1 ? 's' : '') + ' within 30 days of your return — plan the renewal before you sail.';
      if (out.counts.incomplete) out.sub += ' ' + out.counts.incomplete + ' incomplete row' + (out.counts.incomplete === 1 ? '' : 's') + ' skipped.';
    } else {
      out.level = 'ok';
      out.headline = 'All certificates stay valid through your hitch.';
      out.sub = out.results.length + ' checked · none expire during your ' + plural(out.hitchDays, 'day') + ' away.';
      if (out.counts.incomplete) out.sub += ' ' + out.counts.incomplete + ' incomplete row' + (out.counts.incomplete === 1 ? '' : 's') + ' skipped.';
    }
    return out;
  }

  // ------------------------------------------------------------------ away-days counter (pure)
  function awayDays(input) {
    input = input || {};
    var threshold = input.threshold != null ? parseInt(input.threshold, 10) : DEFAULT_THRESHOLD;
    if (!isFinite(threshold) || threshold < 1) threshold = DEFAULT_THRESHOLD;
    var rawYear = input.year;
    var year = typeof rawYear === 'number' ? Math.floor(rawYear) : parseInt(String(rawYear == null ? '' : rawYear).trim(), 10);
    var errors = [];
    if (!isFinite(year) || year < 2000 || year > 2100) errors.push('Enter a calendar year between 2000 and 2100.');
    var out = {
      ok: errors.length === 0,
      errors: errors,
      year: year,
      threshold: threshold,
      daysInYear: null,
      awayDays: 0,
      homeDays: 0,
      pct: 0,
      periodsUsed: 0,
      level: 'empty',
      status: '',
      headline: '',
      warnings: [],
      byMonth: []
    };
    var periods = Array.isArray(input.periods) ? input.periods : [];
    if (!out.ok) {
      out.level = 'danger';
      out.headline = errors[0];
      out.status = 'Check the year';
      return out;
    }
    var diy = daysInYear(year);
    out.daysInYear = diy;
    var jan1 = Date.UTC(year, 0, 1);
    var flags = new Uint8Array(diy);
    var used = 0;
    periods.forEach(function (p, idx) {
      var hasS = !!(p && p.start), hasE = !!(p && p.end);
      if (!hasS && !hasE) return;
      var s = parseDate(p && p.start), e = parseDate(p && p.end);
      if (s == null || e == null) {
        out.warnings.push('Row ' + (idx + 1) + ' is missing a date and was left out.');
        return;
      }
      if (e < s) {
        out.warnings.push('Row ' + (idx + 1) + ' returns before it leaves — check the dates.');
        return;
      }
      used++;
      var cs = Math.max(s, jan1);
      var ce = Math.min(e, Date.UTC(year + 1, 0, 1) - MS_DAY);
      if (ce < cs) return; // period falls outside the selected year
      var a = Math.round((cs - jan1) / MS_DAY);
      var b = Math.round((ce - jan1) / MS_DAY);
      for (var i = a; i <= b; i++) flags[i] = 1;
    });
    var away = 0;
    for (var d = 0; d < diy; d++) away += flags[d];
    out.awayDays = away;
    out.homeDays = diy - away;
    out.pct = away / diy;
    out.periodsUsed = used;
    var byMonth = [];
    var cursor = 0;
    for (var m = 1; m <= 12; m++) {
      var dm = daysInMonth(year, m);
      var cnt = 0;
      for (var k = 0; k < dm; k++) cnt += flags[cursor++];
      byMonth.push({ month: m, label: MONTHS[m - 1], longLabel: MONTHS_LONG[m - 1], days: dm, away: cnt, pct: cnt / dm });
    }
    out.byMonth = byMonth;
    if (used === 0) {
      out.level = 'empty';
      out.status = 'No away periods yet';
      out.headline = 'Add at least one away period (leave home → return home) for ' + year + '.';
      return out;
    }
    if (away > threshold) {
      out.level = 'danger';
      out.status = 'OVER the ' + threshold + '-day reference threshold';
      out.headline = plural(away, 'day') + ' away in ' + year + ' — over the ' + threshold + '-day reference.';
    } else if (away === threshold) {
      out.level = 'warn';
      out.status = 'AT the ' + threshold + '-day reference threshold';
      out.headline = 'Exactly ' + threshold + ' days away in ' + year + ' — at the ' + threshold + '-day reference.';
    } else if (away >= threshold - 30) {
      out.level = 'warn';
      out.status = 'Approaching the ' + threshold + '-day reference threshold';
      out.headline = plural(away, 'day') + ' away in ' + year + ' — within 30 days of the ' + threshold + '-day reference.';
    } else {
      out.level = 'ok';
      out.status = 'Below the ' + threshold + '-day reference threshold';
      out.headline = plural(away, 'day') + ' away in ' + year + ' — below the ' + threshold + '-day reference.';
    }
    return out;
  }

  var api = {
    MS_DAY: MS_DAY,
    MONTHS: MONTHS,
    DEFAULT_THRESHOLD: DEFAULT_THRESHOLD,
    parseDate: parseDate,
    todayUTC: todayUTC,
    fmtISO: fmtISO,
    fmtDate: fmtDate,
    diffDays: diffDays,
    daysInYear: daysInYear,
    daysInMonth: daysInMonth,
    checkCertificates: checkCertificates,
    awayDays: awayDays
  };
  global.AwayOpsCalc = api;

  if (typeof document === 'undefined') return; // unit-test / non-browser context

  // ------------------------------------------------------------------ DOM helpers
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function storeGet(key) {
    try {
      var raw = global.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function storeSet(key, val) {
    try { global.localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; }
  }
  function storeDel(key) {
    try { global.localStorage.removeItem(key); } catch (e) { /* ignore */ }
  }
  function nowUTC() { return todayUTC(new Date()); }

  // ------------------------------------------------------------------ CERT CHECKER app
  function certExample() {
    var t = nowUTC();
    var embark = t + 13 * MS_DAY;
    var ret = embark + 130 * MS_DAY;
    return {
      embark: fmtISO(embark),
      returnDate: fmtISO(ret),
      certs: [
        { id: 1, name: 'Seafarer Medical (ENG1)', expiry: fmtISO(embark + 31 * MS_DAY) },
        { id: 2, name: 'US B1/B2 Crew Visa (C1/D)', expiry: fmtISO(embark + 15 * MS_DAY) },
        { id: 3, name: 'STCW Basic Safety Refresher', expiry: fmtISO(ret + 41 * MS_DAY) },
        { id: 4, name: 'Passport', expiry: fmtISO(ret + 400 * MS_DAY) },
        { id: 5, name: 'Certificate of Competency (CoC)', expiry: fmtISO(t - 8 * MS_DAY) },
        { id: 6, name: 'Yellow Fever Vaccination', expiry: fmtISO(ret + 12 * MS_DAY) }
      ],
      seq: 7
    };
  }
  function certBlank() {
    return { embark: '', returnDate: '', certs: [{ id: 1, name: '', expiry: '' }], seq: 2 };
  }
  function certNormalize(s) {
    if (!s || typeof s !== 'object' || !Array.isArray(s.certs)) return null;
    var seq = isFinite(s.seq) ? s.seq : 1;
    var certs = s.certs.map(function (c) {
      var id = c && isFinite(c.id) ? c.id : seq++;
      if (id >= seq) seq = id + 1;
      return { id: id, name: c && typeof c.name === 'string' ? c.name : '', expiry: c && typeof c.expiry === 'string' ? c.expiry : '' };
    });
    if (certs.length === 0) certs.push({ id: seq++, name: '', expiry: '' });
    return {
      embark: typeof s.embark === 'string' ? s.embark : '',
      returnDate: typeof s.returnDate === 'string' ? s.returnDate : '',
      certs: certs,
      seq: seq
    };
  }

  var certState = null;

  function initCert() {
    if (!$('certForm')) return;
    certState = certNormalize(storeGet(STORE_CERT)) || certExample();
    $('certEmbark').value = certState.embark || '';
    $('certReturn').value = certState.returnDate || '';
    renderCertRows();
    updateCert();
  }
  function saveCert() { storeSet(STORE_CERT, certState); }

  function renderCertRows() {
    var wrap = $('certRows');
    wrap.innerHTML = '';
    certState.certs.forEach(function (c) {
      var row = document.createElement('div');
      row.className = 'cert-row';
      row.setAttribute('data-id', c.id);
      row.innerHTML =
        '<input type="text" class="cert-name" aria-label="Certificate or document name" placeholder="e.g. Seafarer Medical (ENG1)" maxlength="80" autocomplete="off" value="' + esc(c.name) + '">' +
        '<input type="date" class="cert-expiry" aria-label="Expiry date" value="' + esc(c.expiry) + '">' +
        '<button type="button" class="row-remove" aria-label="Remove this certificate" title="Remove">×</button>';
      wrap.appendChild(row);
    });
  }

  function updateCert() {
    var res = checkCertificates({
      today: nowUTC(),
      embark: $('certEmbark').value,
      returnDate: $('certReturn').value,
      certs: certState.certs
    });
    // summary
    var summary = $('certSummary');
    var icon = res.level === 'danger' ? '!' : res.level === 'warn' ? '!' : res.level === 'ok' ? '✓' : 'i';
    summary.className = 'summary summary-' + res.level;
    summary.innerHTML =
      '<span class="summary-icon" aria-hidden="true">' + icon + '</span>' +
      '<div class="summary-text"><strong>' + esc(res.headline) + '</strong>' +
      (res.sub ? '<span>' + esc(res.sub) + '</span>' : '') + '</div>';

    // stats
    var stats = $('certStats');
    if (res.daysToEmbark != null && res.hitchDays != null) {
      var dte;
      if (res.daysToEmbark < 0) dte = Math.abs(res.daysToEmbark) + ' days ago';
      else if (res.daysToEmbark === 0) dte = 'Today';
      else dte = 'D-' + res.daysToEmbark;
      stats.innerHTML =
        '<div class="stat"><span>Embark in</span><b>' + esc(dte) + '</b></div>' +
        '<div class="stat"><span>Hitch length</span><b>' + res.hitchDays + ' <small>days</small></b></div>' +
        '<div class="stat"><span>Embark</span><b>' + esc(fmtDate(res.embark)) + '</b></div>' +
        '<div class="stat"><span>Return</span><b>' + esc(fmtDate(res.returnDate)) + '</b></div>';
      stats.style.display = '';
    } else {
      stats.innerHTML = '';
      stats.style.display = 'none';
    }

    // list
    var list = $('certList');
    var html = '';
    res.results.forEach(function (r) {
      var sev = r.severity === 'muted' ? 'muted' : r.severity;
      var expNote = (r.severity !== 'muted')
        ? 'expires ' + esc(r.expiryText) + ' · ' + (r.daysToExpiry < 0 ? Math.abs(r.daysToExpiry) + ' days ago' : 'in ' + plural(r.daysToExpiry, 'day'))
        : 'expires ' + esc(r.expiryText);
      html +=
        '<li class="res-item res-' + sev + '">' +
        '<div class="res-main">' +
        '<div class="res-name">' + esc(r.name) + ' <span class="res-exp">' + expNote + '</span></div>' +
        '<div class="res-msg">' + esc(r.message) + '</div>' +
        '</div>' +
        '<span class="badge badge-' + sev + '">' + esc(r.label) + '</span>' +
        '</li>';
    });
    if (res.results.length === 0) {
      html = '<li class="res-empty">No certificates to show yet — add a name and expiry date on the left, or press <b>Load example</b>.</li>';
    }
    if (res.counts.incomplete > 0 && res.ok) {
      html += '<li class="res-empty">' + res.counts.incomplete + ' row' + (res.counts.incomplete === 1 ? '' : 's') + ' with a missing name or expiry date ' + (res.counts.incomplete === 1 ? 'was' : 'were') + ' skipped.</li>';
    }
    list.innerHTML = html;
    $('certResult').setAttribute('data-level', res.level);
  }

  function bindCert() {
    if (!$('certForm')) return;
    $('certEmbark').addEventListener('input', function () {
      certState.embark = this.value; saveCert(); updateCert();
    });
    $('certReturn').addEventListener('input', function () {
      certState.returnDate = this.value; saveCert(); updateCert();
    });
    $('certRows').addEventListener('input', function (ev) {
      var t = ev.target;
      if (!t.classList.contains('cert-name') && !t.classList.contains('cert-expiry')) return;
      var row = t.closest('.cert-row');
      var id = +row.getAttribute('data-id');
      var cert = certState.certs.filter(function (c) { return c.id === id; })[0];
      if (!cert) return;
      if (t.classList.contains('cert-name')) cert.name = t.value;
      else cert.expiry = t.value;
      saveCert(); updateCert();
    });
    $('certRows').addEventListener('click', function (ev) {
      var btn = ev.target.closest('.row-remove');
      if (!btn) return;
      var id = +btn.closest('.cert-row').getAttribute('data-id');
      certState.certs = certState.certs.filter(function (c) { return c.id !== id; });
      if (certState.certs.length === 0) certState.certs.push({ id: certState.seq++, name: '', expiry: '' });
      saveCert(); renderCertRows(); updateCert();
    });
    $('certAdd').addEventListener('click', function () {
      certState.certs.push({ id: certState.seq++, name: '', expiry: '' });
      saveCert(); renderCertRows(); updateCert();
      var names = $('certRows').querySelectorAll('.cert-name');
      if (names.length) names[names.length - 1].focus();
    });
    $('certExample').addEventListener('click', function () {
      certState = certExample();
      $('certEmbark').value = certState.embark;
      $('certReturn').value = certState.returnDate;
      saveCert(); renderCertRows(); updateCert();
    });
    $('certClear').addEventListener('click', function () {
      certState = certBlank();
      $('certEmbark').value = '';
      $('certReturn').value = '';
      storeDel(STORE_CERT);
      renderCertRows(); updateCert();
    });
  }

  // ------------------------------------------------------------------ AWAY-DAYS app
  function awayExample() {
    var y = new Date().getFullYear();
    return {
      year: y,
      periods: [
        { id: 1, start: y + '-01-12', end: y + '-05-05' },
        { id: 2, start: y + '-07-20', end: y + '-11-15' }
      ],
      seq: 3
    };
  }
  function awayBlank() {
    return { year: new Date().getFullYear(), periods: [{ id: 1, start: '', end: '' }], seq: 2 };
  }
  function awayNormalize(s) {
    if (!s || typeof s !== 'object' || !Array.isArray(s.periods)) return null;
    var seq = isFinite(s.seq) ? s.seq : 1;
    var periods = s.periods.map(function (p) {
      var id = p && isFinite(p.id) ? p.id : seq++;
      if (id >= seq) seq = id + 1;
      return { id: id, start: p && typeof p.start === 'string' ? p.start : '', end: p && typeof p.end === 'string' ? p.end : '' };
    });
    if (periods.length === 0) periods.push({ id: seq++, start: '', end: '' });
    return {
      year: (s.year === 0 || s.year) ? String(s.year) : String(new Date().getFullYear()),
      periods: periods,
      seq: seq
    };
  }

  var awayState = null;

  function initAway() {
    if (!$('awayForm')) return;
    awayState = awayNormalize(storeGet(STORE_AWAY)) || awayExample();
    $('awayYear').value = awayState.year;
    renderAwayRows();
    updateAway();
  }
  function saveAway() { storeSet(STORE_AWAY, awayState); }

  function renderAwayRows() {
    var wrap = $('awayRows');
    wrap.innerHTML = '';
    awayState.periods.forEach(function (p) {
      var row = document.createElement('div');
      row.className = 'away-row';
      row.setAttribute('data-id', p.id);
      row.innerHTML =
        '<input type="date" class="away-start" aria-label="Leave home date" value="' + esc(p.start) + '">' +
        '<input type="date" class="away-end" aria-label="Return home date" value="' + esc(p.end) + '">' +
        '<button type="button" class="row-remove" aria-label="Remove this away period" title="Remove">×</button>';
      wrap.appendChild(row);
    });
  }

  function updateAway() {
    var res = awayDays({ year: $('awayYear').value, periods: awayState.periods, threshold: DEFAULT_THRESHOLD });
    var summary = $('awaySummary');
    var icon = res.level === 'danger' ? '!' : res.level === 'warn' ? '!' : res.level === 'ok' ? '✓' : 'i';
    summary.className = 'summary summary-' + res.level;
    summary.innerHTML =
      '<span class="summary-icon" aria-hidden="true">' + icon + '</span>' +
      '<div class="summary-text"><strong>' + esc(res.headline) + '</strong>' +
      (res.ok && res.level !== 'empty' ? '<span>' + res.periodsUsed + ' period' + (res.periodsUsed === 1 ? '' : 's') + ' counted · ' + res.daysInYear + ' days in ' + res.year + '</span>' : '') +
      '</div>';

    var diy = res.daysInYear || 365;
    $('awayTotal').textContent = res.awayDays;
    $('awayHome').textContent = res.homeDays;
    $('awayPct').textContent = (res.pct * 100).toFixed(1) + '%';
    $('awayGaugeMax').textContent = diy + ' days';
    var fill = $('awayGaugeFill');
    fill.style.width = Math.max(0, Math.min(100, res.pct * 100)) + '%';
    fill.className = 'gauge-fill gauge-' + res.level;
    var marker = $('awayGaugeMarker');
    marker.style.left = Math.min(100, (res.threshold / diy) * 100) + '%';
    marker.setAttribute('title', res.threshold + ' days = ' + ((res.threshold / diy) * 100).toFixed(1) + '% of ' + diy);
    $('awayStatus').textContent = res.status;
    $('awayStatus').className = 'away-status status-' + res.level;

    var months = $('awayMonths');
    var mh = '';
    if (res.ok && res.level !== 'empty') {
      res.byMonth.forEach(function (m) {
        var w = m.days ? Math.round(m.pct * 100) : 0;
        mh +=
          '<div class="month-cell' + (m.away > 0 ? ' has-away' : '') + '" title="' + esc(m.longLabel + ': ' + m.away + ' of ' + m.days + ' days away') + '">' +
          '<span>' + esc(m.label) + '</span><b>' + m.away + '</b><i><em style="width:' + w + '%"></em></i>' +
          '</div>';
      });
    }
    months.innerHTML = mh;
    months.style.display = mh ? '' : 'none';

    var warn = $('awayWarnings');
    warn.innerHTML = (res.warnings || []).map(function (w) { return '<p>⚠ ' + esc(w) + '</p>'; }).join('');
    warn.style.display = (res.warnings && res.warnings.length) ? '' : 'none';
    $('awayResult').setAttribute('data-level', res.level);
  }

  function bindAway() {
    if (!$('awayForm')) return;
    $('awayYear').addEventListener('input', function () {
      awayState.year = this.value; saveAway(); updateAway();
    });
    $('awayRows').addEventListener('input', function (ev) {
      var t = ev.target;
      if (!t.classList.contains('away-start') && !t.classList.contains('away-end')) return;
      var row = t.closest('.away-row');
      var id = +row.getAttribute('data-id');
      var p = awayState.periods.filter(function (x) { return x.id === id; })[0];
      if (!p) return;
      if (t.classList.contains('away-start')) p.start = t.value;
      else p.end = t.value;
      saveAway(); updateAway();
    });
    $('awayRows').addEventListener('click', function (ev) {
      var btn = ev.target.closest('.row-remove');
      if (!btn) return;
      var id = +btn.closest('.away-row').getAttribute('data-id');
      awayState.periods = awayState.periods.filter(function (p) { return p.id !== id; });
      if (awayState.periods.length === 0) awayState.periods.push({ id: awayState.seq++, start: '', end: '' });
      saveAway(); renderAwayRows(); updateAway();
    });
    $('awayAdd').addEventListener('click', function () {
      awayState.periods.push({ id: awayState.seq++, start: '', end: '' });
      saveAway(); renderAwayRows(); updateAway();
      var inputs = $('awayRows').querySelectorAll('.away-start');
      if (inputs.length) inputs[inputs.length - 1].focus();
    });
    $('awayExample').addEventListener('click', function () {
      awayState = awayExample();
      $('awayYear').value = awayState.year;
      saveAway(); renderAwayRows(); updateAway();
    });
    $('awayClear').addEventListener('click', function () {
      awayState = awayBlank();
      $('awayYear').value = awayState.year;
      storeDel(STORE_AWAY);
      renderAwayRows(); updateAway();
    });
  }

  // ------------------------------------------------------------------ boot
  function boot() {
    initCert();
    bindCert();
    initAway();
    bindAway();
    var y = $('yearCopyright');
    if (y) y.textContent = String(new Date().getFullYear());
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

})(typeof window !== 'undefined' ? window : globalThis);
