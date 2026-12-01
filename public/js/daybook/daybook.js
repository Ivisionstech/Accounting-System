/* Day Book */
(function () {
    'use strict';

    function $(id) { return document.getElementById(id); }
    function esc(t) {
        return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function round2(n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; }
    function money(n) { return formatMoney(Number(n) || 0); }
    function pad(n) { return n < 10 ? '0' + n : String(n); }
    function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
    function today() { return ymd(new Date()); }
    function parse(s) { var p = s.split('-'); return new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10)); }
    function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return ymd(d); }
    function fmt(s) { return typeof formatDate === 'function' ? formatDate(s) : s; }

    // Har type ka naam, icon aur rang
    var TYPES = {
        sale: { label: 'Sale', icon: 'fa-file-invoice', tone: 'blue' },
        pos: { label: 'POS Sale', icon: 'fa-cash-register', tone: 'teal' },
        receipt: { label: 'Receipt', icon: 'fa-hand-holding-dollar', tone: 'green' },
        purchase: { label: 'Purchase', icon: 'fa-cart-shopping', tone: 'amber' },
        payment: { label: 'Payment', icon: 'fa-money-check-dollar', tone: 'red' },
        expense: { label: 'Expense', icon: 'fa-wallet', tone: 'red' },
        general: { label: 'General Entry', icon: 'fa-pen-to-square', tone: 'purple' },
        deposit: { label: 'Money Added', icon: 'fa-circle-plus', tone: 'green' },
        withdraw: { label: 'Money Taken', icon: 'fa-circle-minus', tone: 'red' },
        transfer: { label: 'Transfer', icon: 'fa-right-left', tone: 'purple' },
        adjustment: { label: 'Cash Count', icon: 'fa-scale-balanced', tone: 'gray' },
        stock: { label: 'Stock', icon: 'fa-boxes-stacked', tone: 'gray' },
        other: { label: 'Other', icon: 'fa-circle', tone: 'gray' }
    };

    // Filter ke group
    var GROUPS = [
        { value: '', label: 'All types', icon: 'fa-solid fa-layer-group', types: null },
        { value: 'sales', label: 'Sales (incl. POS)', icon: 'fa-solid fa-file-invoice', types: ['sale', 'pos'] },
        { value: 'receipts', label: 'Receipts (money from customers)', icon: 'fa-solid fa-hand-holding-dollar', types: ['receipt'] },
        { value: 'purchases', label: 'Purchases', icon: 'fa-solid fa-cart-shopping', types: ['purchase'] },
        { value: 'payments', label: 'Payments to vendors', icon: 'fa-solid fa-money-check-dollar', types: ['payment'] },
        { value: 'expenses', label: 'Expenses', icon: 'fa-solid fa-wallet', types: ['expense'] },
        { value: 'general', label: 'General entries', icon: 'fa-solid fa-pen-to-square', types: ['general'] },
        { value: 'cashbank', label: 'Cash & Bank moves', icon: 'fa-solid fa-right-left', types: ['deposit', 'withdraw', 'transfer', 'adjustment', 'other'] },
        { value: 'stock', label: 'Stock changes', icon: 'fa-solid fa-boxes-stacked', types: ['stock'] }
    ];

    var PER_PAGE = 50;

    var range = { from: today(), to: today() };
    var data = null;
    var preset = 'today';
    var f = { group: '', account: '', q: '', posOnly: false, newest: false };
    var page = 1;
    var runId = 0;
    var company = {};

    // ---------- API ----------
    function api(method, url, body) {
        return fetch(url, {
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]').content
            },
            body: body ? JSON.stringify(body) : undefined
        }).then(function (res) {
            return res.json().catch(function () { return {}; }).then(function (d) {
                if (!res.ok) {
                    var err = new Error(d.message || 'Request failed');
                    err.errors = d.errors || {};
                    throw err;
                }
                return d;
            });
        });
    }

    var toastTimer = null;
    function toast(msg, type) {
        var t = $('dbToast');
        t.textContent = msg;
        t.className = 'vd-toast show' + (type === 'err' ? ' error' : '');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { t.className = 'vd-toast'; }, 2800);
    }

    // ---------- Pickers (project ke SelectPicker) ----------
    var typePicker = SelectPicker.create({
        options: GROUPS.map(function (g) { return { value: g.value, label: g.label, icon: g.icon }; }),
        value: '',
        onChange: function (v) { f.group = v; page = 1; renderTable(); }
    });
    $('dbTypeHost').appendChild(typePicker.el);

    var accPicker = SelectPicker.create({
        options: [{ value: '', label: 'All accounts', icon: 'fa-solid fa-vault' }],
        value: '',
        onChange: function (v) { f.account = v; page = 1; renderTable(); }
    });
    $('dbAccHost').appendChild(accPicker.el);

    var sortPicker = SelectPicker.create({
        options: [{ value: 'old', label: 'Oldest first', icon: 'fa-solid fa-arrow-down-short-wide' }, { value: 'new', label: 'Newest first', icon: 'fa-solid fa-arrow-up-wide-short' }],
        value: 'old',
        onChange: function (v) { f.newest = v === 'new'; page = 1; renderTable(); }
    });
    $('dbSortHost').appendChild(sortPicker.el);

    // ---------- Muddat ----------
    function rangeText() {
        if (range.from === range.to) {
            var d = parse(range.from);
            return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        }
        return fmt(range.from) + '  to  ' + fmt(range.to);
    }

    function setPreset(p) {
        var t = today();
        var d = new Date();
        preset = p;

        if (p === 'today') { range = { from: t, to: t }; }
        else if (p === 'yesterday') { var y = addDays(t, -1); range = { from: y, to: y }; }
        else if (p === 'week') { var back = (d.getDay() + 6) % 7; range = { from: addDays(t, -back), to: t }; }
        else if (p === 'month') { range = { from: ymd(new Date(d.getFullYear(), d.getMonth(), 1)), to: t }; }
        else if (p === 'lastmonth') { range = { from: ymd(new Date(d.getFullYear(), d.getMonth() - 1, 1)), to: ymd(new Date(d.getFullYear(), d.getMonth(), 0)) }; }

        load();
    }

    function paintRangeControls() {
        $('dbFrom').value = range.from;
        $('dbTo').value = range.to;
        $('dbFrom').max = today();
        $('dbTo').max = today();
        $('dbRange').textContent = rangeText();
        document.querySelectorAll('#dbPresets button').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-p') === preset); });
        $('dbNext').disabled = range.to >= today();
    }

    // ---------- Cards ----------
    function delta(now, before) {
        if (!before) { return now > 0 ? '<em class="db-d up">new</em>' : ''; }
        var pct = Math.round(((now - before) / before) * 100);
        if (pct === 0) { return '<em class="db-d">same as before</em>'; }
        return '<em class="db-d ' + (pct > 0 ? 'up' : 'down') + '"><i class="fa-solid fa-arrow-' + (pct > 0 ? 'up' : 'down') + '"></i> ' + Math.abs(pct) + '% vs ' + (data.days === 1 ? 'previous day' : 'previous ' + data.days + ' days') + '</em>';
    }

    function renderCards() {
        var m = data.money;
        $('dbOpen').textContent = money(m.opening);
        $('dbIn').textContent = money(m.in);
        $('dbOut').textContent = money(m.out);
        $('dbClose').textContent = money(m.closing);

        // Har account
        $('dbAcc').innerHTML = data.accounts.length ? '<table class="db-acc-table"><thead><tr><th>Account</th><th class="db-n">Opening</th><th class="db-n">In</th><th class="db-n">Out</th><th class="db-n">Closing</th></tr></thead><tbody>' +
            data.accounts.map(function (a) {
                return '<tr><td><i class="fa-solid ' + (a.type === 'cash' ? 'fa-money-bill-wave' : 'fa-building-columns') + '"></i> ' + esc(a.name) + '</td>' +
                    '<td class="db-n">' + money(a.opening) + '</td><td class="db-n db-gr">' + (a.in ? money(a.in) : '-') + '</td>' +
                    '<td class="db-n db-rd">' + (a.out ? money(a.out) : '-') + '</td><td class="db-n"><b>' + money(a.closing) + '</b></td></tr>';
            }).join('') + '</tbody></table>' : '<div class="db-none">No Cash or Bank accounts yet.</div>';

        var b = data.business;
        var items = [
            ['Sales', money(b.sales_total), 'from ' + b.sales_count + (b.sales_count === 1 ? ' bill' : ' bills'), 'fa-file-invoice', 'blue', delta(b.sales_total, data.previous.sales_total)],
            ['POS sales', money(b.pos_total), b.pos_count + (b.pos_count === 1 ? ' sale' : ' sales'), 'fa-cash-register', 'teal', ''],
            ['Collected', money(b.collected), 'money from customers', 'fa-hand-holding-dollar', 'green', ''],
            ['Purchases', money(b.purchase_total), b.purchase_count + (b.purchase_count === 1 ? ' bill' : ' bills'), 'fa-cart-shopping', 'amber', ''],
            ['Paid to vendors', money(b.paid_out), 'vendor payments', 'fa-money-check-dollar', 'red', ''],
            ['Expenses', money(b.expenses), 'what you spent', 'fa-wallet', 'red', ''],
            ['Gross profit', money(b.gross_profit), 'sales minus cost, before expenses', 'fa-chart-line', 'purple', '']
        ];

        $('dbBiz').innerHTML = items.map(function (c) {
            return '<div class="db-biz-card"><span class="db-ic ' + c[4] + '"><i class="fa-solid ' + c[3] + '"></i></span><div><small>' + c[0] + '</small><b>' + c[1] + '</b><span>' + esc(c[2]) + '</span>' + c[5] + '</div></div>';
        }).join('');

        renderTypes();
    }

    // ---------- Type ke hisab se (click par filter) ----------
    function renderTypes() {
        var list = data.by_type.slice().sort(function (a, b) { return b.count - a.count; });
        var total = list.reduce(function (n, t) { return n + t.count; }, 0);

        if (!total) { $('dbTypes').innerHTML = '<div class="db-none">Nothing recorded in this period.</div>'; return; }

        $('dbTypes').innerHTML = '<div class="db-bar">' + list.map(function (t) {
            var meta = TYPES[t.type] || TYPES.other;
            return '<span class="db-seg ' + meta.tone + '" style="flex:' + t.count + '" title="' + esc(meta.label) + ': ' + t.count + '"></span>';
        }).join('') + '</div><div class="db-legend">' + list.map(function (t) {
            var meta = TYPES[t.type] || TYPES.other;
            return '<button type="button" class="db-leg" data-t="' + esc(t.type) + '"><i class="db-dot ' + meta.tone + '"></i>' + esc(meta.label) + ' <b>' + t.count + '</b></button>';
        }).join('') + '</div>';
    }

    // ---------- Filter ----------
    function groupOf(value) { return GROUPS.filter(function (g) { return g.value === value; })[0]; }

    function filtered() {
        var types = groupOf(f.group) ? groupOf(f.group).types : null;
        var q = f.q.trim().toLowerCase();

        var rows = data.rows.filter(function (r) {
            if (types && types.indexOf(r.type) === -1) { return false; }
            if (f.posOnly && !r.pos) { return false; }
            if (f.account) {
                if (String(r.account_id) !== f.account) { return false; }
            }
            if (q && (r.title + ' ' + r.ref + ' ' + r.detail + ' ' + r.account + ' ' + (TYPES[r.type] || TYPES.other).label).toLowerCase().indexOf(q) === -1) { return false; }
            return true;
        });

        if (f.newest) { rows = rows.slice().reverse(); }
        return rows;
    }

    function renderTable() {
        var rows = filtered();
        var pages = Math.max(Math.ceil(rows.length / PER_PAGE), 1);
        if (page > pages) { page = pages; }

        var slice = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE);
        var multiDay = data.from !== data.to;
        var lastDate = '';

        $('dbRows').innerHTML = slice.length ? slice.map(function (r) {
            var meta = TYPES[r.type] || TYPES.other;
            var head = '';
            if (multiDay && r.date !== lastDate) {
                lastDate = r.date;
                head = '<tr class="db-day"><td colspan="8"><i class="fa-regular fa-calendar"></i> ' + esc(fmt(r.date)) + '</td></tr>';
            }
            return head + '<tr>' +
                '<td class="db-time">' + esc(r.time) + '</td>' +
                '<td><span class="db-chip ' + meta.tone + '"><i class="fa-solid ' + meta.icon + '"></i> ' + esc(meta.label) + (r.pos && r.type === 'receipt' ? ' &middot; POS' : '') + '</span></td>' +
                '<td><div class="db-title">' + (r.ref ? '<b>' + esc(r.ref) + '</b> ' : '') + esc(r.title) + '</div>' + (r.detail ? '<div class="db-sub">' + esc(r.detail) + '</div>' : '') + '</td>' +
                '<td>' + esc(r.account) + '</td>' +
                '<td class="db-n">' + (r.bill != null ? money(r.bill) : '') + '</td>' +
                '<td class="db-n db-gr">' + (r.in != null ? '+ ' + money(r.in) : '') + '</td>' +
                '<td class="db-n db-rd">' + (r.out != null ? '&minus; ' + money(r.out) : '') + '</td>' +
                '<td class="db-by">' + esc(r.by) + '</td></tr>';
        }).join('') : '<tr class="vd-empty"><td colspan="8"><i class="fa-regular fa-folder-open"></i>' + (data.rows.length ? 'Nothing matches these filters' : 'Nothing recorded in this period. Try another date.') + '</td></tr>';

        var bill = 0, inn = 0, out = 0;
        rows.forEach(function (r) { bill += r.bill || 0; inn += r.in || 0; out += r.out || 0; });
        $('dbFoot').innerHTML = rows.length ? '<tr><td colspan="4"><b>Total of ' + rows.length + ' ' + (rows.length === 1 ? 'row' : 'rows') + '</b></td>' +
            '<td class="db-n"><b>' + money(round2(bill)) + '</b></td><td class="db-n db-gr"><b>' + money(round2(inn)) + '</b></td><td class="db-n db-rd"><b>' + money(round2(out)) + '</b></td><td></td></tr>' : '';

        var from = rows.length ? (page - 1) * PER_PAGE + 1 : 0;
        $('dbPageInfo').textContent = rows.length ? 'Showing ' + from + '-' + Math.min(page * PER_PAGE, rows.length) + ' of ' + rows.length : '';
        $('dbPgPrev').disabled = page <= 1;
        $('dbPgNext').disabled = page >= pages;
    }

    // ---------- Load ----------
    function fillAccountFilter() {
        var opts = [{ value: '', label: 'All accounts', icon: 'fa-solid fa-vault' }].concat(data.accounts.map(function (a) {
            return { value: String(a.id), label: a.name, icon: a.type === 'cash' ? 'fa-solid fa-money-bill-wave' : 'fa-solid fa-building-columns' };
        }));
        if (!opts.some(function (o) { return o.value === f.account; })) { f.account = ''; }
        accPicker.setOptions(opts, f.account);
    }

    function load() {
        var my = ++runId;
        paintRangeControls();
        $('dbRows').innerHTML = '<tr class="vd-empty"><td colspan="8">Loading...</td></tr>';

        api('GET', '/day-book/data?from=' + range.from + '&to=' + range.to)
            .then(function (d) {
                if (my !== runId) { return; }
                data = d;
                range = { from: d.from, to: d.to };
                page = 1;
                paintRangeControls();
                $('dbCount').hidden = !(d.can_count_cash && d.includes_today);
                fillAccountFilter();
                renderCards();
                renderTable();
            })
            .catch(function (e) { if (my === runId) { toast(e.message, 'err'); $('dbRows').innerHTML = '<tr class="vd-empty"><td colspan="8">' + esc(e.message) + '</td></tr>'; } });
    }

    // ---------- CSV ----------
    function csvCell(v) {
        var s = String(v == null ? '' : v);
        if (s !== '' && '=+-@\t\r'.indexOf(s.charAt(0)) !== -1) { s = "'" + s; }
        return '"' + s.replace(/"/g, '""') + '"';
    }

    function exportCsv() {
        if (!data) { return; }
        var head = ['Date', 'Time', 'Type', 'Reference', 'Details', 'Account', 'Bill', 'Money in', 'Money out', 'By'];
        var lines = [head.map(csvCell).join(',')];

        filtered().forEach(function (r) {
            lines.push([r.date, r.time, (TYPES[r.type] || TYPES.other).label + (r.pos ? ' (POS)' : ''), r.ref, r.title + (r.detail ? ' - ' + r.detail : ''), r.account,
                r.bill != null ? r.bill : '', r.in != null ? r.in : '', r.out != null ? r.out : '', r.by].map(csvCell).join(','));
        });

        var blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'day-book-' + data.from + (data.to !== data.from ? '-to-' + data.to : '') + '.csv';
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    }

    // ---------- Print ----------
    function printBook() {
        if (!data) { return; }
        var w = window.open('', '_blank');
        if (!w) { toast('Allow pop-ups to print', 'err'); return; }

        var name = company.name || (window.APP_BRAND && window.APP_BRAND.title) || 'Day Book';
        var m = data.money, b = data.business;

        var accRows = data.accounts.map(function (a) {
            return '<tr><td>' + esc(a.name) + '</td><td class="n">' + esc(money(a.opening)) + '</td><td class="n">' + esc(money(a.in)) + '</td><td class="n">' + esc(money(a.out)) + '</td><td class="n"><b>' + esc(money(a.closing)) + '</b></td></tr>';
        }).join('');

        var rows = filtered().map(function (r) {
            return '<tr><td>' + (data.from !== data.to ? esc(fmt(r.date)) + ' ' : '') + esc(r.time) + '</td><td>' + esc((TYPES[r.type] || TYPES.other).label) + '</td><td>' +
                (r.ref ? '<b>' + esc(r.ref) + '</b> ' : '') + esc(r.title) + (r.detail ? '<div class="s">' + esc(r.detail) + '</div>' : '') + '</td><td>' + esc(r.account) + '</td>' +
                '<td class="n">' + (r.bill != null ? esc(money(r.bill)) : '') + '</td><td class="n">' + (r.in != null ? esc(money(r.in)) : '') + '</td><td class="n">' + (r.out != null ? esc(money(r.out)) : '') + '</td></tr>';
        }).join('');

        var css = 'body{font-family:Segoe UI,Arial,sans-serif;color:#1e293b;padding:24px}h1{margin:0;font-size:22px}.sub{color:#64748b;margin:2px 0 16px;font-size:13px}' +
            'h3{margin:18px 0 6px;font-size:14px}table{width:100%;border-collapse:collapse;font-size:12px}th{background:#f1f5f9;text-align:left;padding:6px 8px;font-size:11px;text-transform:uppercase}' +
            'td{padding:6px 8px;border-bottom:1px solid #e5e7eb;vertical-align:top}.n{text-align:right;white-space:nowrap}th.n{text-align:right}.s{color:#64748b;font-size:11px}' +
            '.kv{display:flex;gap:24px;flex-wrap:wrap;font-size:13px}.kv div span{color:#64748b;display:block;font-size:11px}';

        w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>Day Book</title><style>' + css + '</style></head><body>' +
            '<h1>' + esc(name) + ' - Day Book</h1><div class="sub">' + esc(rangeText()) + '</div>' +
            '<h3>Cash &amp; Bank</h3><table><thead><tr><th>Account</th><th class="n">Opening</th><th class="n">In</th><th class="n">Out</th><th class="n">Closing</th></tr></thead><tbody>' + accRows +
            '<tr><td><b>Total</b></td><td class="n"><b>' + esc(money(m.opening)) + '</b></td><td class="n"><b>' + esc(money(m.in)) + '</b></td><td class="n"><b>' + esc(money(m.out)) + '</b></td><td class="n"><b>' + esc(money(m.closing)) + '</b></td></tr></tbody></table>' +
            '<h3>Business</h3><div class="kv"><div><span>Sales</span>' + esc(money(b.sales_total)) + '</div><div><span>POS sales</span>' + esc(money(b.pos_total)) + '</div><div><span>Collected</span>' + esc(money(b.collected)) + '</div>' +
            '<div><span>Purchases</span>' + esc(money(b.purchase_total)) + '</div><div><span>Paid to vendors</span>' + esc(money(b.paid_out)) + '</div><div><span>Expenses</span>' + esc(money(b.expenses)) + '</div><div><span>Gross profit</span>' + esc(money(b.gross_profit)) + '</div></div>' +
            '<h3>Entries</h3><table><thead><tr><th>Time</th><th>Type</th><th>Details</th><th>Account</th><th class="n">Bill</th><th class="n">In</th><th class="n">Out</th></tr></thead><tbody>' + rows + '</tbody></table></body></html>');
        w.document.close();
        w.focus();
        setTimeout(function () { w.print(); }, 300);
    }

    // ---------- Cash count ----------
    function cashClosing() {
        var a = data.accounts.filter(function (x) { return x.type === 'cash'; })[0];
        return a ? a.closing : 0;
    }

    function updateCountDiff() {
        var v = parseFloat($('countActual').value);
        var box = $('countDiff');
        if (isNaN(v)) { box.textContent = ''; box.className = 'db-count-diff'; return; }
        var diff = round2(v - cashClosing());
        if (diff === 0) { box.textContent = 'Matches the books.'; box.className = 'db-count-diff ok'; }
        else if (diff > 0) { box.textContent = 'You have ' + money(diff) + ' MORE than the books.'; box.className = 'db-count-diff up'; }
        else { box.textContent = 'You have ' + money(Math.abs(diff)) + ' LESS than the books.'; box.className = 'db-count-diff down'; }
    }

    function openCount() {
        $('countExpected').textContent = money(cashClosing());
        $('countActual').value = '';
        $('countErr').textContent = '';
        updateCountDiff();
        $('countModal').classList.add('open');
        setTimeout(function () { $('countActual').focus(); }, 60);
    }

    function saveCount() {
        var v = parseFloat($('countActual').value);
        if (isNaN(v) || v < 0) { $('countErr').textContent = 'Enter the cash you counted.'; return; }

        $('countSave').disabled = true;
        api('POST', '/cash/adjust', { actual: v })
            .then(function (res) {
                $('countModal').classList.remove('open');
                toast(res.diff === 0 ? 'Cash matches the books' : 'Adjustment of ' + money(Math.abs(res.diff)) + ' saved');
                load();
            })
            .catch(function (e) { $('countErr').textContent = e.message; })
            .then(function () { $('countSave').disabled = false; });
    }

    // ---------- Events ----------
    $('dbPresets').addEventListener('click', function (e) {
        var b = e.target.closest('button[data-p]');
        if (b) { setPreset(b.getAttribute('data-p')); }
    });

    function dateChanged(which) {
        var from = $('dbFrom').value, to = $('dbTo').value;
        if (!from && !to) { return; }
        if (!from) { from = to; }
        if (!to) { to = from; }
        if (from > to) { if (which === 'from') { to = from; } else { from = to; } }
        range = { from: from, to: to };
        preset = 'custom';
        load();
    }
    $('dbFrom').addEventListener('change', function () { dateChanged('from'); });
    $('dbTo').addEventListener('change', function () { dateChanged('to'); });

    // Pichla / agla din (ya utne hi din ki muddat)
    function shift(dir) {
        var days = Math.round((parse(range.to) - parse(range.from)) / 86400000) + 1;
        var from = addDays(range.from, dir * days), to = addDays(range.to, dir * days);
        if (to > today()) { return; }
        range = { from: from, to: to };
        preset = 'custom';
        load();
    }
    $('dbPrev').addEventListener('click', function () { shift(-1); });
    $('dbNext').addEventListener('click', function () { shift(1); });

    var timer = null;
    $('dbSearch').addEventListener('input', function () {
        var v = this.value;
        clearTimeout(timer);
        timer = setTimeout(function () { f.q = v; page = 1; if (data) { renderTable(); } }, 200);
    });
    $('dbPosOnly').addEventListener('change', function () { f.posOnly = this.checked; page = 1; if (data) { renderTable(); } });

    $('dbTypes').addEventListener('click', function (e) {
        var b = e.target.closest('.db-leg');
        if (!b) { return; }
        var t = b.getAttribute('data-t');
        var g = GROUPS.filter(function (x) { return x.types && x.types.indexOf(t) !== -1; })[0];
        f.group = g && f.group !== g.value ? g.value : '';
        typePicker.set(f.group);
        page = 1;
        renderTable();
    });

    $('dbPgPrev').addEventListener('click', function () { if (page > 1) { page--; renderTable(); } });
    $('dbPgNext').addEventListener('click', function () { page++; renderTable(); });
    $('dbCsv').addEventListener('click', exportCsv);
    $('dbPrint').addEventListener('click', printBook);
    $('dbCount').addEventListener('click', openCount);
    $('countActual').addEventListener('input', updateCountDiff);
    $('countSave').addEventListener('click', saveCount);

    document.addEventListener('click', function (e) {
        var closer = e.target.closest('[data-close]');
        if (closer) { $(closer.getAttribute('data-close')).classList.remove('open'); return; }
        if (e.target.classList && e.target.classList.contains('vd-modal-overlay')) { e.target.classList.remove('open'); }
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { document.querySelectorAll('.vd-modal-overlay.open').forEach(function (m) { m.classList.remove('open'); }); }
        if (e.key === 'Enter' && $('countModal').classList.contains('open') && e.target === $('countActual')) { e.preventDefault(); saveCount(); }
    });

    // ---------- Start ----------
    if (typeof applyCurrency === 'function') { applyCurrency(); }
    fetch('/company/info', { headers: { 'Accept': 'application/json' } })
        .then(function (r) { return r.ok ? r.json() : {}; }).then(function (c) { company = c || {}; }).catch(function () {});
    load();
})();