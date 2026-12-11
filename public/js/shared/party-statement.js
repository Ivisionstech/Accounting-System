/*
 * Shared Statement: Vendor, Customer aur Combined (ek hi party jo customer bhi hai aur vendor bhi) ke liye.
 *
 *   PartyStatement.open({ mode: 'vendor' | 'customer' | 'combined', party: { name, phone, city, address },
 *                         opening: 0, ledger: [ { date, desc, title, detail, debit, credit, order, tag } ] })
 *   PartyStatement.merge(customerLedger, vendorLedger)   -> dono ki entries date ke hisaab se ek list
 *
 * Ye file apna CSS aur popup khud banati hai, kisi page ki CSS par depend nahi karti.
 * DateFilter (js/shared/date-filter.js) pehle load hona chahiye.
 */
(function (global) {
    'use strict';

    var CSS = [
        '.ps-back{position:fixed;inset:0;background:rgba(15,23,42,.55);display:none;align-items:center;justify-content:center;z-index:4000;padding:16px;}',
        '.ps-back.show{display:flex;}',
        '.ps-box{background:#fff;color:#0f172a;border-radius:14px;width:100%;max-width:860px;max-height:92vh;display:flex;flex-direction:column;padding:18px 20px;box-shadow:0 24px 60px rgba(0,0,0,.35);}',
        '.ps-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;}',
        '.ps-head h3{margin:0;font-size:18px;}',
        '.ps-x{border:0;background:#f1f5f9;border-radius:8px;width:32px;height:32px;font-size:20px;cursor:pointer;line-height:1;}',
        '#ps-filter{margin-bottom:12px;}',
        '.ps-scroll{overflow:auto;border:1px solid #e2e8f0;border-radius:10px;}',
        '.ps-foot{display:flex;justify-content:flex-end;gap:10px;margin-top:14px;}',
        '.ps-btn{border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:10px;padding:9px 16px;font-size:14px;cursor:pointer;}',
        '.ps-btn-main{background:#0f766e;border-color:#0f766e;color:#fff;}',
        '.ps-doc{background:#fff;color:#0f172a;padding:26px;font-family:Segoe UI,Arial,sans-serif;font-size:13px;line-height:1.5;}',
        '.ps-doc .ps-top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:2px solid #0f766e;padding-bottom:14px;margin-bottom:18px;}',
        '.ps-doc .ps-co{font-size:20px;font-weight:700;color:#0f766e;}',
        '.ps-doc .ps-small{color:#64748b;font-size:12px;line-height:1.6;}',
        '.ps-doc .ps-title{font-size:20px;font-weight:700;letter-spacing:2px;text-align:right;}',
        '.ps-doc .ps-party{background:#f1f5f9;border-radius:8px;padding:12px 14px;margin-bottom:16px;line-height:1.6;}',
        '.ps-doc table{width:100%;border-collapse:collapse;}',
        '.ps-doc th{background:#0f766e;color:#fff;text-align:left;padding:8px;font-size:12px;}',
        '.ps-doc td{padding:8px;border-bottom:1px solid #e2e8f0;vertical-align:top;}',
        '.ps-doc .r{text-align:right;}',
        '.ps-doc .ps-main{font-weight:600;}',
        '.ps-doc .ps-sub{color:#64748b;font-size:11.5px;margin-top:2px;}',
        '.ps-doc .ps-empty{text-align:center;color:#94a3b8;padding:18px;}',
        '.ps-doc .ps-close{margin-top:16px;text-align:right;font-size:15px;}',
        '.ps-doc .ps-tot{margin-top:12px;text-align:right;color:#64748b;font-size:12px;}',
        '.ps-tag{display:inline-block;font-size:10px;font-weight:700;padding:1px 7px;border-radius:999px;margin-left:6px;vertical-align:middle;}',
        '.ps-tag-sale{background:#dcfce7;color:#166534;}',
        '.ps-tag-purchase{background:#ede9fe;color:#5b21b6;}'
    ].join('\n');

    var modal = null, bodyEl = null, titleEl = null, filter = null;
    var current = null, company = {}, shown = null;

    function esc(t) {
        return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function money(n) {
        n = Math.abs(Number(n) || 0);
        return typeof formatMoney === 'function' ? formatMoney(n) : 'Rs ' + n.toLocaleString('en-US', { maximumFractionDigits: 2 });
    }
    function fd(s) {
        if (!s || s === '-') { return '-'; }
        return typeof formatDate === 'function' ? formatDate(s) : s;
    }
    function today() {
        var d = new Date();
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }

    // Customer / Combined: Debit barhta hai to party ka dena barhta hai. Vendor: Credit (purchase) barhta hai to hamara dena barhta hai.
    function step(mode, e) { return mode === 'vendor' ? e.credit - e.debit : e.debit - e.credit; }

    function inRange(e, r) {
        var d = e.date || '';
        if (r.from && d < r.from) { return false; }
        if (r.to && d > r.to) { return false; }
        return true;
    }

    function balText(mode, v) {
        return money(v) + (v < 0 ? (mode === 'vendor' ? ' Adv' : ' Cr') : '');
    }

    function row(mode, date, title, detail, tag, debit, credit, running) {
        var tagHtml = tag ? ' <span class="ps-tag ps-tag-' + tag + '">' + (tag === 'sale' ? 'Sale' : 'Purchase') + '</span>' : '';
        return '<tr><td>' + esc(fd(date)) + '</td>' +
            '<td><div class="ps-main">' + esc(title) + tagHtml + '</div>' + (detail ? '<div class="ps-sub">' + esc(detail) + '</div>' : '') + '</td>' +
            '<td class="r">' + (debit ? money(debit) : '-') + '</td>' +
            '<td class="r">' + (credit ? money(credit) : '-') + '</td>' +
            '<td class="r">' + balText(mode, running) + '</td></tr>';
    }

    function closingText(mode, running) {
        if (Math.abs(running) < 0.005) { return 'Account is clear: <b>' + money(0) + '</b>'; }
        if (mode === 'vendor') {
            return running > 0 ? 'We owe the vendor: <b>' + money(running) + '</b>' : 'Advance with vendor (vendor owes us): <b>' + money(running) + '</b>';
        }
        if (mode === 'combined') {
            return running > 0 ? 'Net due from this party: <b>' + money(running) + '</b>' : 'Net payable to this party: <b>' + money(running) + '</b>';
        }
        return running > 0 ? 'Balance due from customer: <b>' + money(running) + '</b>' : 'We owe the customer: <b>' + money(running) + '</b>';
    }

    function build(d, range) {
        var mode = d.mode;
        var running = Number(d.opening) || 0;
        var rows = '', count = 0, totalDebit = 0, totalCredit = 0;

        if (range.from) {
            d.ledger.forEach(function (e) { if ((e.date || '') < range.from) { running += step(mode, e); } });
            rows += row(mode, range.from, 'Balance brought forward', '', '', 0, 0, running);
        } else if (running !== 0) {
            rows += row(mode, '-', 'Opening balance', '', '', 0, 0, running);
        }

        d.ledger.forEach(function (e) {
            if (!inRange(e, range)) { return; }
            running += step(mode, e);
            totalDebit += e.debit;
            totalCredit += e.credit;
            count++;
            rows += row(mode, e.date, e.title || e.desc, e.detail, e.tag, e.debit, e.credit, running);
        });

        if (!count) {
            rows += '<tr><td colspan="5" class="ps-empty">' + (range.from || range.to ? 'No entries in this period.' : 'No entries yet.') + '</td></tr>';
        }

        var p = d.party || {};
        var hasRange = range.mode && range.mode !== 'all';

        return '<div class="ps-doc">' +
            '<div class="ps-top">' +
                '<div><div class="ps-co">' + esc(company.name || 'Your Company') + '</div>' +
                    '<div class="ps-small">' + esc(company.address || '') + '<br>' + esc(company.phone || '') + '</div></div>' +
                '<div><div class="ps-title">' + (mode === 'combined' ? 'COMBINED STATEMENT' : 'STATEMENT') + '</div>' +
                    '<div class="ps-small" style="text-align:right;">Date: ' + esc(fd(today())) + '</div>' +
                    (hasRange ? '<div class="ps-small" style="text-align:right;"><b>Period: ' + esc(range.label) + '</b></div>' : '') +
                '</div>' +
            '</div>' +
            '<div class="ps-party"><b>' + esc(p.name) + '</b><br>' + esc(p.phone || '') + (p.city ? ' - ' + esc(p.city) : '') +
                (p.address ? '<br>' + esc(p.address) : '') +
                (d.subtitle ? '<br><span class="ps-small">' + esc(d.subtitle) + '</span>' : '') + '</div>' +
            '<table><thead><tr><th>Date</th><th>Details</th><th class="r">Debit</th><th class="r">Credit</th><th class="r">Balance</th></tr></thead>' +
                '<tbody>' + rows + '</tbody></table>' +
            '<div class="ps-tot">Total debit: <b>' + money(totalDebit) + '</b> &nbsp;|&nbsp; Total credit: <b>' + money(totalCredit) + '</b></div>' +
            '<div class="ps-close">' + closingText(mode, running) + '</div>' +
        '</div>';
    }

    function render() {
        if (!current) { return; }
        var r = filter.getRange();
        var inside = current.ledger.filter(function (e) { return inRange(e, r); }).length;

        shown = {
            html: build(current, r),
            title: 'Statement - ' + ((current.party || {}).name || '') + (r.mode && r.mode !== 'all' ? ' (' + r.label + ')' : '')
        };
        bodyEl.innerHTML = shown.html;
        titleEl.textContent = current.mode === 'combined' ? 'Combined Statement' : 'Statement';
        filter.setCount(inside, current.ledger.length);
    }

    function close() { if (modal) { modal.classList.remove('show'); } }

    function printIt() {
        if (!shown) { return; }
        var w = window.open('', '_blank');
        if (!w) { return; }
        w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>' + esc(shown.title) + '</title><style>' +
            'body{margin:0;}' + CSS.replace(/\.ps-back[^}]*}/g, '') + '</style></head><body>' + shown.html + '</body></html>');
        w.document.close();
        w.focus();
        setTimeout(function () { w.print(); }, 300);
    }

    function ensure() {
        if (modal) { return; }

        var st = document.createElement('style');
        st.textContent = CSS;
        document.head.appendChild(st);

        modal = document.createElement('div');
        modal.className = 'ps-back';
        modal.innerHTML =
            '<div class="ps-box">' +
                '<div class="ps-head"><h3 id="ps-title">Statement</h3><button type="button" class="ps-x" id="ps-x">&times;</button></div>' +
                '<div id="ps-filter"></div>' +
                '<div class="ps-scroll" id="ps-body"></div>' +
                '<div class="ps-foot">' +
                    '<button type="button" class="ps-btn" id="ps-close">Close</button>' +
                    '<button type="button" class="ps-btn ps-btn-main" id="ps-print">Print</button>' +
                '</div>' +
            '</div>';
        document.body.appendChild(modal);

        bodyEl = document.getElementById('ps-body');
        titleEl = document.getElementById('ps-title');

        document.getElementById('ps-x').addEventListener('click', close);
        document.getElementById('ps-close').addEventListener('click', close);
        document.getElementById('ps-print').addEventListener('click', printIt);
        modal.addEventListener('click', function (e) { if (e.target === modal) { close(); } });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { close(); } });

        filter = DateFilter.create({
            mount: document.getElementById('ps-filter'),
            noun: 'entries',
            onChange: function () {
                render();
                if (DateFilter.animateRows) { DateFilter.animateRows(bodyEl.querySelector('tbody')); }
            }
        });
    }

    function open(d) {
        ensure();

        fetch('/company/info', { headers: { 'Accept': 'application/json' } })
            .then(function (res) { return res.json(); })
            .catch(function () { return {}; })
            .then(function (co) {
                company = co || {};
                current = {
                    mode: d.mode || 'customer',
                    party: d.party || {},
                    subtitle: d.subtitle || '',
                    opening: Number(d.opening) || 0,
                    ledger: d.ledger || []
                };
                filter.clear(true);
                render();
                modal.classList.add('show');
            });
    }

    // Customer aur Vendor ki entries ko date ke hisaab se ek list mein jodna
    function merge(customerLedger, vendorLedger) {
        var out = [];

        function copy(e, tag) {
            var x = {};
            Object.keys(e).forEach(function (k) { x[k] = e[k]; });
            x.tag = tag;
            out.push(x);
        }

        (customerLedger || []).forEach(function (e) { copy(e, 'sale'); });
        (vendorLedger || []).forEach(function (e) { copy(e, 'purchase'); });

        out.sort(function (a, b) {
            var da = a.date || '', db = b.date || '';
            if (da !== db) { return da < db ? -1 : 1; }
            return (a.order || 0) - (b.order || 0);
        });

        return out;
    }

    global.PartyStatement = { open: open, merge: merge };
})(window);