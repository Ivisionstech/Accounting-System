/*
 * General Entry aur Entries History ka shared code: Laravel se baat, toast, popups,
 * "amount in words" aur voucher print. Dono pages isi ko use karte hain.
 */
(function (global) {
    'use strict';

    function $(id) { return document.getElementById(id); }
    function pad(n) { return n < 10 ? '0' + n : String(n); }
    function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
    function today() { return ymd(new Date()); }
    function daysAgo(n) { var d = new Date(); d.setDate(d.getDate() - n); return ymd(d); }
    function money(n) { return formatMoney(n); }
    function fmt(s) { return typeof formatDate === 'function' ? formatDate(s) : s; }

    function esc(t) {
        return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    // Account ki qism ke hisab se icon (Font Awesome)
    function iconOf(type) {
        return {
            cash: 'fa-solid fa-money-bill-wave',
            bank: 'fa-solid fa-building-columns',
            account: 'fa-solid fa-building-columns',
            customer: 'fa-solid fa-user',
            vendor: 'fa-solid fa-truck',
            other: 'fa-solid fa-layer-group'
        }[type] || 'fa-solid fa-layer-group';
    }

    var TYPE_LABEL = { account: 'Cash/Bank', cash: 'Cash', bank: 'Bank', customer: 'Customer', vendor: 'Vendor', other: 'Other' };

    // ---------- Laravel se baat karne wala helper ----------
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
            return res.json().catch(function () { return {}; }).then(function (data) {
                if (!res.ok) {
                    var err = new Error(data.message || 'Request failed');
                    err.errors = data.errors || {};
                    throw err;
                }
                return data;
            });
        });
    }

    function toast(msg, type) {
        var t = $('geToast');
        if (!t) { return; }
        t.textContent = msg;
        t.className = 'vd-toast show' + (type === 'err' ? ' error' : '');
        clearTimeout(toast.timer);
        toast.timer = setTimeout(function () { t.className = 'vd-toast'; }, 2800);
    }

    function setErr(name, msg) {
        var el = document.querySelector('[data-err="' + name + '"]');
        if (el) { el.textContent = msg || ''; }
        var input = $(name);
        if (input) { input.classList.toggle('vd-invalid', !!msg); }
    }

    function openModal(id) { $(id).classList.add('open'); }
    function closeModal(id) { $(id).classList.remove('open'); }

    document.addEventListener('click', function (e) {
        var closer = e.target.closest('[data-close]');
        if (closer) { closeModal(closer.getAttribute('data-close')); return; }
        if (e.target.classList && e.target.classList.contains('vd-modal-overlay')) { e.target.classList.remove('open'); }
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
            document.querySelectorAll('.vd-modal-overlay.open').forEach(function (m) { m.classList.remove('open'); });
        }
    });

    // ---------- Amount in words (PKR / INR mein lakh, crore; baqi mein million) ----------
    var ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
        'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    var TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

    function below1000(n) {
        var out = [];
        if (n >= 100) { out.push(ONES[Math.floor(n / 100)] + ' Hundred'); n = n % 100; }
        if (n >= 20) { out.push(TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '')); }
        else if (n > 0) { out.push(ONES[n]); }
        return out.join(' ');
    }

    function words(amount) {
        amount = Math.round(Number(amount) * 100) / 100;
        if (!isFinite(amount) || amount <= 0 || amount >= 1e12) { return ''; }

        var whole = Math.floor(amount);
        var paisa = Math.round((amount - whole) * 100);
        var south = typeof appCurrency === 'function' && ['PKR', 'INR'].indexOf(appCurrency().code) !== -1;
        var parts = [];
        var rest = whole;

        function take(div, name) {
            var q = Math.floor(rest / div);
            if (q > 0) { parts.push((q >= 1000 ? words(q).replace(/ Only$/, '') : below1000(q)) + ' ' + name); rest = rest % div; }
        }

        if (south) { take(1e7, 'Crore'); take(1e5, 'Lakh'); take(1e3, 'Thousand'); }
        else { take(1e9, 'Billion'); take(1e6, 'Million'); take(1e3, 'Thousand'); }

        if (rest > 0) { parts.push(below1000(rest)); }
        if (!parts.length) { parts.push('Zero'); }

        return parts.join(' ') + (paisa ? ' and ' + pad(paisa) + '/100' : '') + ' Only';
    }

    // ---------- Voucher print ----------
    function printVoucher(v) {
        var w = window.open('', '_blank');
        if (!w) { toast('Allow pop-ups to print the voucher', 'err'); return; }

        var brand = (global.APP_BRAND && global.APP_BRAND.title) || 'AccountPro';
        var totalCr = 0, totalDr = 0;

        var rows = v.lines.map(function (l, i) {
            totalCr += l.credit || 0;
            totalDr += l.debit || 0;
            return '<tr><td>' + (i + 1) + '</td><td><b>' + esc(l.name) + '</b><div class="s">' + esc(TYPE_LABEL[l.type] || '') +
                (l.description ? ' &middot; ' + esc(l.description) : '') + '</div></td>' +
                '<td class="n">' + (l.credit > 0 ? esc(money(l.credit)) : '') + '</td>' +
                '<td class="n">' + (l.debit > 0 ? esc(money(l.debit)) : '') + '</td></tr>';
        }).join('');

        var css = 'body{font-family:Segoe UI,Arial,sans-serif;color:#1e293b;padding:32px;max-width:720px;margin:auto}' +
            '.top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f766e;padding-bottom:12px}' +
            'h1{margin:0;font-size:22px}.no{color:#64748b;font-size:13px;margin-top:4px}.meta{text-align:right;font-size:13px;color:#475569;line-height:1.6}' +
            'table{width:100%;border-collapse:collapse;font-size:14px;margin-top:22px}th{background:#f1f5f9;text-align:left;padding:9px 8px;font-size:12px;text-transform:uppercase;letter-spacing:.4px}' +
            'td{padding:10px 8px;border-bottom:1px solid #e5e7eb;vertical-align:top}.n{text-align:right;white-space:nowrap}th.n{text-align:right}.s{color:#64748b;font-size:12px;margin-top:2px}' +
            'tfoot td{font-weight:700;border-top:2px solid #0f766e;border-bottom:0}.words{margin-top:14px;color:#475569;font-size:13px}' +
            '.sign{display:flex;justify-content:space-between;margin-top:70px;font-size:13px;color:#64748b}.sign div{border-top:1px solid #94a3b8;padding-top:6px;width:42%;text-align:center}';

        w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(v.voucher) + '</title><style>' + css + '</style></head><body>' +
            '<div class="top"><div><h1>' + esc(brand) + '</h1><div class="no">General Entry Voucher &middot; ' + esc(v.voucher) + '</div></div>' +
            '<div class="meta">Date: ' + esc(fmt(v.date)) + (v.reference ? '<br>Ref: ' + esc(v.reference) : '') + (v.by ? '<br>Entered by: ' + esc(v.by) : '') + '</div></div>' +
            '<table><thead><tr><th>#</th><th>Account</th><th class="n">Credit (in)</th><th class="n">Debit (out)</th></tr></thead><tbody>' + rows + '</tbody>' +
            '<tfoot><tr><td></td><td>Total</td><td class="n">' + esc(money(totalCr)) + '</td><td class="n">' + esc(money(totalDr)) + '</td></tr></tfoot></table>' +
            '<div class="words">' + esc(words(totalDr)) + '</div>' +
            '<div class="sign"><div>Prepared by</div><div>Approved by</div></div></body></html>');
        w.document.close();
        w.focus();
        setTimeout(function () { w.print(); }, 300);
    }

    global.GE = {
        $: $, esc: esc, money: money, fmt: fmt, today: today, daysAgo: daysAgo, ymd: ymd, api: api, toast: toast,
        setErr: setErr, openModal: openModal, closeModal: closeModal, words: words, printVoucher: printVoucher,
        iconOf: iconOf, TYPE_LABEL: TYPE_LABEL
    };
})(window);