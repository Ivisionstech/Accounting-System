/* General Entry page: kai lines wali voucher + quick entry + live preview */
(function () {
    'use strict';

    var G = window.GE;
    var $ = G.$;

    var meta = { accounts: [], customers: [], vendors: [], others: [], recent: [] };
    var lines = [];            // [{ picker, el, key, credit, debit, description, only, side, auto }]
    var balances = {};         // "customer:5" => balance (pehle se)
    var tplId = '';            // abhi kaun sa quick entry chuna hai
    var saving = false;
    var lastSaved = null;

    // ---------- Quick entry (income / expense / customer / vendor) ----------
    // side: us line mein paisa AAYA (credit) ya GAYA (debit). auto: baraabar karne wali line apne aap bharti hai.
    var TEMPLATES = [
        { id: 'owner_in', group: 'Money In', kind: 'in', label: 'Owner Investment', icon: 'fa-hand-holding-dollar', lines: [{ role: 'cash', side: 'credit' }, { role: 'other', key: 'other:1', side: 'debit', auto: true }] },
        { id: 'loan_in', group: 'Money In', kind: 'in', label: 'Loan Received', icon: 'fa-landmark', lines: [{ role: 'cash', side: 'credit' }, { role: 'other', key: 'other:2', side: 'debit', auto: true }] },
        { id: 'adv_in', group: 'Money In', kind: 'in', label: 'Advance Received', icon: 'fa-forward', lines: [{ role: 'cash', side: 'credit' }, { role: 'other', key: 'other:6', side: 'debit', auto: true }] },
        { id: 'refund_in', group: 'Money In', kind: 'in', label: 'Refund Received', icon: 'fa-rotate-left', lines: [{ role: 'cash', side: 'credit' }, { role: 'other', key: 'other:7', side: 'debit', auto: true }] },
        { id: 'income', group: 'Money In', kind: 'in', label: 'Other Income', icon: 'fa-circle-plus', lines: [{ role: 'cash', side: 'credit' }, { role: 'other', key: 'other:3', side: 'debit', auto: true }] },

        { id: 'owner_out', group: 'Money Out', kind: 'out', label: 'Owner Withdrawal', icon: 'fa-user-tie', lines: [{ role: 'cash', side: 'debit' }, { role: 'other', key: 'other:1', side: 'credit', auto: true }] },
        { id: 'loan_out', group: 'Money Out', kind: 'out', label: 'Loan Repaid', icon: 'fa-money-check-dollar', lines: [{ role: 'cash', side: 'debit' }, { role: 'other', key: 'other:2', side: 'credit', auto: true }] },
        { id: 'salary', group: 'Money Out', kind: 'out', label: 'Salary', icon: 'fa-users', lines: [{ role: 'cash', side: 'debit' }, { role: 'other', key: 'other:4', side: 'credit', auto: true }] },
        { id: 'rent', group: 'Money Out', kind: 'out', label: 'Rent & Utilities', icon: 'fa-house-chimney', lines: [{ role: 'cash', side: 'debit' }, { role: 'other', key: 'other:5', side: 'credit', auto: true }] },
        { id: 'adv_out', group: 'Money Out', kind: 'out', label: 'Advance Paid', icon: 'fa-backward', lines: [{ role: 'cash', side: 'debit' }, { role: 'other', key: 'other:6', side: 'credit', auto: true }] },
        { id: 'pay_out', group: 'Money Out', kind: 'out', label: 'Other Payment', icon: 'fa-circle-minus', lines: [{ role: 'cash', side: 'debit' }, { role: 'other', key: 'other:3', side: 'credit', auto: true }] },

        { id: 'cust_in', group: 'Customer & Vendor', kind: 'party', label: 'Customer Payment', icon: 'fa-user-check', lines: [{ role: 'cash', side: 'credit' }, { role: 'customer', side: 'debit', auto: true }] },
        { id: 'cust_refund', group: 'Customer & Vendor', kind: 'party', label: 'Customer Refund', icon: 'fa-user-minus', lines: [{ role: 'cash', side: 'debit' }, { role: 'customer', side: 'credit', auto: true }] },
        { id: 'vend_pay', group: 'Customer & Vendor', kind: 'party', label: 'Pay Vendor', icon: 'fa-truck-fast', lines: [{ role: 'cash', side: 'debit' }, { role: 'vendor', side: 'credit', auto: true }] },
        { id: 'vend_refund', group: 'Customer & Vendor', kind: 'party', label: 'Vendor Refund', icon: 'fa-truck-ramp-box', lines: [{ role: 'cash', side: 'credit' }, { role: 'vendor', side: 'debit', auto: true }] },

        { id: 'transfer', group: 'Move money', kind: 'move', label: 'Cash / Bank Transfer', icon: 'fa-right-left', lines: [{ role: 'cash', side: 'debit', pick: 0 }, { role: 'cash', side: 'credit', auto: true, pick: 1 }] }
    ];

    function tplById(id) { return TEMPLATES.filter(function (t) { return t.id === id; })[0] || null; }

    // ---------- Picker ke liye groups ----------
    var GROUP_LABEL = { account: 'Cash & Bank', customer: 'Customers', vendor: 'Vendors', other: 'Other' };

    function groups(only) {
        function mk(list, icon) {
            return list.map(function (x) {
                return { key: x.key, name: x.name, note: x.note, icon: icon || G.iconOf(x.type) };
            });
        }
        var all = [
            { type: 'account', label: GROUP_LABEL.account, items: mk(meta.accounts) },
            { type: 'customer', label: GROUP_LABEL.customer, items: mk(meta.customers, G.iconOf('customer')) },
            { type: 'vendor', label: GROUP_LABEL.vendor, items: mk(meta.vendors, G.iconOf('vendor')) },
            { type: 'other', label: GROUP_LABEL.other, items: mk(meta.others, G.iconOf('other')) }
        ].filter(function (g) { return g.items.length && (!only || g.type === only); });
        return all;
    }

    function itemOf(key) {
        var found = null;
        groups().forEach(function (g) { g.items.forEach(function (it) { if (it.key === key) { found = it; } }); });
        return found;
    }

    function typeOf(key) { return key ? key.split(':')[0] : ''; }
    function idOf(key) { return key ? parseInt(key.split(':')[1], 10) : 0; }

    function num(v) {
        var n = parseFloat(v);
        return isNaN(n) || n < 0 ? 0 : Math.round(n * 100) / 100;
    }

    // ---------- Balance samjhane wali line ----------
    function describe(type, value) {
        var v = Math.round(value * 100) / 100;
        if (type === 'customer') {
            if (v > 0) { return G.money(v) + ' to receive'; }
            if (v < 0) { return G.money(Math.abs(v)) + ' advance (we owe)'; }
            return 'Settled';
        }
        if (v > 0) { return G.money(v) + ' to pay'; }
        if (v < 0) { return G.money(Math.abs(v)) + ' advance with vendor'; }
        return 'Settled';
    }

    // Is voucher ki saari lines mila kar kisi account ka balance kitna badlega
    function changeFor(key) {
        var type = typeOf(key), sum = 0;
        lines.forEach(function (l) {
            if (l.key !== key) { return; }
            var c = num(l.credit), d = num(l.debit);
            // Cash/Bank aur Customer: credit se barhta hai. Vendor: credit se hamara dena kam hota hai
            sum += type === 'vendor' ? d - c : c - d;
        });
        return Math.round(sum * 100) / 100;
    }

    // Aik line ka asar: { html, bad } (neeche wali hint aur live preview dono yahi use karte hain)
    function effectOf(l) {
        if (!l.key) { return { html: '', bad: false }; }

        var type = typeOf(l.key);
        if (type === 'other') { return { html: '', bad: false }; }
        if (balances[l.key] === undefined) { return { html: 'Loading balance...', bad: false }; }

        var before = balances[l.key];
        var after = Math.round((before + changeFor(l.key)) * 100) / 100;
        var touched = num(l.credit) > 0 || num(l.debit) > 0;

        if (type === 'account') {
            if (after < 0) {
                return { bad: true, html: '<i class="fa-solid fa-triangle-exclamation"></i> Not enough money. Available ' + G.esc(G.money(before)) };
            }
            return { bad: false, html: 'Balance <span>' + G.esc(G.money(before)) + '</span>' + (touched ? ' <i class="fa-solid fa-arrow-right"></i> <b>' + G.esc(G.money(after)) + '</b>' : '') };
        }

        return { bad: false, html: '<span>' + G.esc(describe(type, before)) + '</span>' + (touched ? ' <i class="fa-solid fa-arrow-right"></i> <b>' + G.esc(describe(type, after)) + '</b>' : '') };
    }

    function updateHint(l) {
        var box = l.el.querySelector('.ge-hint');
        var e = effectOf(l);
        box.className = 'ge-hint' + (e.bad ? ' bad' : '');
        box.innerHTML = e.html;
    }

    function loadBalance(key) {
        var type = typeOf(key);
        if (!key || type === 'other' || balances[key] !== undefined) { updateAll(); return; }

        if (type === 'account') {
            var a = meta.accounts.filter(function (x) { return x.key === key; })[0];
            if (a) { balances[key] = a.balance; }
            updateAll();
            return;
        }

        G.api('GET', '/general/party?type=' + type + '&id=' + idOf(key))
            .then(function (d) { balances[key] = d.balance; })
            .catch(function (e) { G.toast(e.message, 'err'); })
            .then(updateAll);
    }

    // ---------- Upar ke 4 cards: Bank, Cash, Total, Expense ----------
    function renderSummary() {
        var bank = 0, cash = 0;
        meta.accounts.forEach(function (a) {
            if (a.type === 'cash') { cash += a.balance; } else { bank += a.balance; }
        });
        countTo($('gxBank'), bank);
        countTo($('gxCash'), cash);
        countTo($('gxTotal'), bank + cash);
        countTo($('gxExpense'), meta.expense || 0);
    }

    // Amount 0 se (ya pichli value se) nayi value tak ginti ki tarah chalta hai
    function countTo(el, to) {
        var from = el._v || 0;
        el._v = to;
        if (el._t) { cancelAnimationFrame(el._t); }
        if (from === to || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = G.money(to); return; }

        var start = null, dur = 900;
        function step(ts) {
            if (start === null) { start = ts; }
            var p = Math.min((ts - start) / dur, 1);
            var eased = 1 - Math.pow(1 - p, 3);
            el.textContent = G.money(from + (to - from) * eased);
            if (p < 1) { el._t = requestAnimationFrame(step); } else { el.textContent = G.money(to); }
        }
        el._t = requestAnimationFrame(step);
    }

    // ---------- Totals ----------
    function totals() {
        var cr = 0, dr = 0;
        lines.forEach(function (l) { cr += num(l.credit); dr += num(l.debit); });
        return { credit: Math.round(cr * 100) / 100, debit: Math.round(dr * 100) / 100 };
    }

    // Quick entry mein baraabar karne wali line apne aap bhar jati hai
    function autoBalance() {
        lines.forEach(function (auto) {
            if (!auto.auto) { return; }

            var cr = 0, dr = 0;
            lines.forEach(function (l) {
                if (l === auto) { return; }
                cr += num(l.credit); dr += num(l.debit);
            });

            var amount = auto.side === 'debit' ? cr - dr : dr - cr;
            amount = amount > 0 ? Math.round(amount * 100) / 100 : 0;

            var other = auto.side === 'debit' ? 'credit' : 'debit';
            auto[auto.side] = amount ? String(amount) : '';
            auto[other] = '';
            auto.el.querySelector('[data-f="' + auto.side + '"]').value = auto[auto.side];
            auto.el.querySelector('[data-f="' + other + '"]').value = '';
        });
    }

    function updateTotals() {
        var t = totals();
        var diff = Math.round((t.credit - t.debit) * 100) / 100;

        $('geDebit').textContent = G.money(t.debit);
        $('geCredit').textContent = G.money(t.credit);
        $('geDiff').textContent = G.money(Math.abs(diff));

        var state = $('geState');
        var balanced = diff === 0 && t.credit > 0;
        $('geDiff').className = diff === 0 ? (t.credit > 0 ? 'ok' : '') : 'bad';

        if (t.credit === 0 && t.debit === 0) { state.textContent = ''; state.className = 'ge-tot-state'; }
        else if (balanced) { state.innerHTML = '<i class="fa-solid fa-circle-check"></i> Balanced'; state.className = 'ge-tot-state ok'; }
        else { state.innerHTML = '<i class="fa-solid fa-circle-exclamation"></i> ' + (diff > 0 ? 'Credit is higher by ' : 'Debit is higher by ') + G.esc(G.money(Math.abs(diff))); state.className = 'ge-tot-state bad'; }

        $('geFill').hidden = diff === 0;
        $('geWords').textContent = balanced ? G.words(t.debit) : '';
    }

    // ---------- Live preview ----------
    function renderPreview() {
        var t = totals();
        var tpl = tplById(tplId);
        var diff = Math.round((t.credit - t.debit) * 100) / 100;
        var kind = tpl ? tpl.kind : 'custom';
        var tag = { in: 'MONEY IN', out: 'MONEY OUT', party: 'CUSTOMER / VENDOR', move: 'TRANSFER', custom: 'CUSTOM ENTRY' }[kind];

        var rows = lines.filter(function (l) { return l.key || num(l.credit) > 0 || num(l.debit) > 0; }).map(function (l) {
            var it = itemOf(l.key);
            var c = num(l.credit), d = num(l.debit);

            return '<div class="ge-pv-row"><span class="ge-pv-ic"><i class="' + (it ? it.icon : 'fa-solid fa-layer-group') + '"></i></span>' +
                '<div class="ge-pv-tx"><b>' + (it ? G.esc(it.name) : '<span class="ge-dash">Choose account</span>') + '</b></div>' +
                '<span class="ge-pv-amt ' + (c > 0 ? 'in' : (d > 0 ? 'out' : '')) + '">' + (c > 0 ? '+' + G.money(c) : (d > 0 ? '-' + G.money(d) : '')) + '</span></div>';
        }).join('');

        // Har account ka balance is entry ke baad (aik account aik hi baar)
        var seen = {};
        var after = lines.filter(function (l) {
            if (!l.key || typeOf(l.key) === 'other' || seen[l.key]) { return false; }
            seen[l.key] = true;
            return num(l.credit) > 0 || num(l.debit) > 0 || changeFor(l.key) !== 0;
        }).map(function (l) {
            var it = itemOf(l.key), e = effectOf(l);
            return '<div class="ge-pv-after' + (e.bad ? ' bad' : '') + '"><span>' + (it ? G.esc(it.name) : '') + '</span><div>' + e.html + '</div></div>';
        }).join('');

        var status;
        if (t.credit === 0 && t.debit === 0) { status = '<div class="ge-pv-state">Fill in the entries to see the result here.</div>'; }
        else if (diff === 0) { status = '<div class="ge-pv-state ok"><i class="fa-solid fa-circle-check"></i> Balanced, ready to save</div>'; }
        else { status = '<div class="ge-pv-state bad"><i class="fa-solid fa-circle-exclamation"></i> ' + (diff > 0 ? 'Credit' : 'Debit') + ' is higher by ' + G.esc(G.money(Math.abs(diff))) + '</div>'; }

        $('gePrev').className = 'ge-prev ge-prev-' + kind;
        $('gePrev').innerHTML =
            '<div class="ge-pv-top"><span class="ge-pv-tag">' + tag + '</span><small>Live preview</small></div>' +
            (tpl ? '<div class="ge-pv-name"><i class="fa-solid ' + tpl.icon + '"></i> ' + G.esc(tpl.label) + '</div>' : '') +
            '<div class="ge-pv-amount">' + G.money(Math.max(t.debit, t.credit)) + '</div>' +
            '<div class="ge-pv-words">' + (t.debit === t.credit && t.debit > 0 ? G.esc(G.words(t.debit)) : '&nbsp;') + '</div>' +
            '<div class="ge-pv-meta"><span><i class="fa-regular fa-calendar"></i> ' + ($('date').value ? G.esc(G.fmt($('date').value)) : '') + '</span>' +
            ($('reference').value.trim() ? '<span><i class="fa-solid fa-hashtag"></i> ' + G.esc($('reference').value.trim()) + '</span>' : '') + '</div>' +
            '<div class="ge-pv-list">' + (rows || '<div class="ge-none">No entries yet</div>') + '</div>' +
            (after ? '<div class="ge-pv-afterbox"><h4>After this entry</h4>' + after + '</div>' : '') + status;
    }

    function updateAll() {
        autoBalance();
        lines.forEach(updateHint);
        updateTotals();
        renderPreview();
    }

    // ---------- Entry type: dropdown (searchable) ----------
    var NOTES = {
        in: 'Money comes in', out: 'Money goes out', party: 'Customer or vendor', move: 'Between your accounts'
    };

    function tplGroups() {
        var order = ['Money In', 'Money Out', 'Customer & Vendor', 'Move money'];
        return order.map(function (g) {
            return {
                label: g,
                items: TEMPLATES.filter(function (t) { return t.group === g; }).map(function (t) {
                    return { key: t.id, name: t.label, note: NOTES[t.kind], icon: 'fa-solid ' + t.icon };
                })
            };
        });
    }

    var tplPicker = PartyPicker.create({
        groups: tplGroups,
        allLabel: 'Custom entry (choose accounts yourself)',
        placeholder: 'Search entry type...',
        onChange: function (key) { applyTemplate(key || ''); }
    });
    $('geTplHost').appendChild(tplPicker.el);

    function clearLines() {
        lines.forEach(function (l) { l.el.remove(); });
        lines = [];
    }

    function applyTemplate(id) {
        tplId = id;
        clearLines();
        lastSaved = null; renderSaved();

        var tpl = tplById(id);
        if (!tpl) { addLine(); addLine(); }
        else {
            tpl.lines.forEach(function (spec) {
                var key = spec.key || '';
                if (spec.role === 'cash') {
                    var a = meta.accounts[spec.pick || 0] || meta.accounts[0];
                    key = a ? a.key : '';
                }
                addLine({ key: key, only: spec.role === 'cash' ? 'account' : spec.role, side: spec.side, auto: !!spec.auto });
            });
        }

        G.setErr('lines', '');
        updateAll();

        var firstOpen = lines.filter(function (l) { return !l.key; })[0];
        if (firstOpen) { firstOpen.picker.el.focus(); }
        else if (lines[0]) { lines[0].el.querySelector('[data-f="' + (lines[0].side || 'credit') + '"]').focus(); }
    }

    // ---------- Aik line banana ----------
    function numberLabel() {
        lines.forEach(function (l, i) {
            l.el.querySelector('.ge-badge').textContent = 'Entry ' + (i + 1);
            l.el.querySelector('.ge-remove').style.visibility = lines.length > 2 ? 'visible' : 'hidden';
        });
    }

    function addLine(data) {
        data = data || {};

        var el = document.createElement('div');
        el.className = 'ge-line';
        el.innerHTML =
            '<span class="ge-badge"></span>' +
            '<div class="ge-col ge-col-acc"><label>Account</label><div class="ge-host"></div><div class="ge-hint"></div></div>' +
            '<div class="ge-col"><label class="cr"><i class="fa-solid fa-arrow-up"></i> Credit (Money in)</label>' +
                '<div class="ge-money"><span class="cur-sym">Rs</span><input type="number" min="0" step="any" class="ge-num" data-f="credit" placeholder="0"></div></div>' +
            '<div class="ge-col"><label class="db"><i class="fa-solid fa-arrow-down"></i> Debit (Money out)</label>' +
                '<div class="ge-money"><span class="cur-sym">Rs</span><input type="number" min="0" step="any" class="ge-num" data-f="debit" placeholder="0"></div></div>' +
            '<div class="ge-col ge-col-desc"><label><i class="fa-solid fa-align-left"></i> Description</label>' +
                '<input type="text" class="vd-input" data-f="description" maxlength="150" placeholder="Optional description..."></div>' +
            '<button type="button" class="ge-remove" title="Remove this entry"><i class="fa-solid fa-xmark"></i></button>';

        var l = {
            el: el, key: data.key || '', credit: data.credit || '', debit: data.debit || '', description: data.description || '',
            only: data.only || '', side: data.side || '', auto: !!data.auto
        };

        l.picker = PartyPicker.create({
            groups: function () { return groups(l.only); },
            placeholder: 'Search by name...',
            onChange: function (key) {
                l.key = key;
                G.setErr('lines', '');
                loadBalance(key);
            }
        });
        el.querySelector('.ge-host').appendChild(l.picker.el);

        el.querySelector('[data-f="credit"]').value = l.credit;
        el.querySelector('[data-f="debit"]').value = l.debit;
        el.querySelector('[data-f="description"]').value = l.description;
        if (l.key) { l.picker.set(l.key); }

        // Quick entry mein is line ka sirf aik taraf (credit ya debit) chalta hai
        if (l.side) {
            var off = l.side === 'credit' ? 'debit' : 'credit';
            var offInput = el.querySelector('[data-f="' + off + '"]');
            offInput.disabled = true;
            offInput.closest('.ge-money').classList.add('locked');
            offInput.placeholder = '-';
        }

        // Credit likhne par Debit khali ho jaye aur ulta
        el.addEventListener('input', function (e) {
            var f = e.target.getAttribute('data-f');
            if (!f) { return; }
            l[f] = e.target.value;
            if (f === 'credit' && num(l.credit) > 0) { l.debit = ''; el.querySelector('[data-f="debit"]').value = ''; }
            if (f === 'debit' && num(l.debit) > 0) { l.credit = ''; el.querySelector('[data-f="credit"]').value = ''; }
            if (l.auto && (f === 'credit' || f === 'debit')) { l.auto = false; }   // khud likha to apne aap nahi badlega
            G.setErr('lines', '');
            lastSaved = null;
            updateAll();
        });

        el.querySelector('.ge-remove').addEventListener('click', function () {
            if (lines.length <= 2) { return; }
            lines.splice(lines.indexOf(l), 1);
            el.remove();
            numberLabel();
            updateAll();
        });

        lines.push(l);
        $('geLines').appendChild(el);
        if (typeof applyCurrency === 'function') { applyCurrency(); }
        numberLabel();
        if (l.key) { loadBalance(l.key); }
        return l;
    }

    // ---------- Recent entries ----------
    function renderRecent() {
        var box = $('geRecent');
        if (!meta.recent.length) {
            box.innerHTML = '<div class="ge-none">No entries yet. Your last few entries show here so you can repeat them in one click.</div>';
            return;
        }

        box.innerHTML = meta.recent.map(function (v, i) {
            var names = v.lines.map(function (l) { return l.name; });
            var shown = names.slice(0, 3).join(', ') + (names.length > 3 ? ' +' + (names.length - 3) : '');
            return '<div class="ge-rec"><span class="ge-rec-ic"><i class="fa-solid fa-receipt"></i></span>' +
                '<div class="ge-rec-tx"><b>' + G.esc(v.voucher) + ' &middot; ' + G.esc(G.money(v.total)) + '</b><small>' + G.esc(shown) + ' &middot; ' + G.esc(G.fmt(v.date)) + '</small></div>' +
                '<button type="button" class="ge-rec-use" data-i="' + i + '">Use</button></div>';
        }).join('');
    }

    function renderSaved() {
        var box = $('geSaved');
        if (!lastSaved) { box.hidden = true; box.innerHTML = ''; return; }

        box.hidden = false;
        box.innerHTML = '<i class="fa-solid fa-circle-check"></i><span><b>' + G.esc(lastSaved.voucher) + '</b> saved. ' +
            G.esc(G.money(lastSaved.total)) + ' moved.</span>' +
            '<button type="button" class="vd-btn-ghost" id="geSavedPrint"><i class="fa-solid fa-print"></i> Print voucher</button>';
    }

    // ---------- Form saaf karna ----------
    function resetForm() {
        tplId = '';
        clearLines();
        addLine(); addLine();
        $('date').value = G.today();
        $('reference').value = '';
        G.setErr('lines', '');
        G.setErr('date', '');
        tplPicker.clear();
        updateAll();
    }

    function load(done) {
        G.api('GET', '/general/meta')
            .then(function (d) {
                meta = d;
                $('geNotice').hidden = d.ready !== false;
                if (d.ready === false) {
                    $('geNotice').innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> One-time setup needed: run <b>php artisan migrate</b>, then refresh. You can look around, but saving will not work until then.';
                }
                balances = {};
                meta.accounts.forEach(function (a) { balances[a.key] = a.balance; });
                renderRecent();
                renderSummary();
                updateAll();
                if (done) { done(); }
            })
            .catch(function (e) {
                // Jaise migrate na chala ho: saaf message dikhao
                G.setErr('lines', e.message);
                G.toast(e.message, 'err');
            });
    }

    // ---------- Save ----------
    function save() {
        if (saving) { return; }
        G.setErr('lines', ''); G.setErr('date', '');

        var date = $('date').value;
        var t = totals();
        var msg = '';

        if (!date) { G.setErr('date', 'Choose the date'); return; }
        if (date > G.today()) { G.setErr('date', 'Date cannot be in the future'); return; }

        lines.forEach(function (l, i) {
            l.picker.invalid(false);
            var c = num(l.credit), d = num(l.debit);
            if (!msg && !l.key) { msg = 'Entry ' + (i + 1) + ': choose an account.'; l.picker.invalid(true); }
            else if (!msg && c === 0 && d === 0) { msg = 'Entry ' + (i + 1) + ': enter a Credit or a Debit amount.'; }
        });

        if (!msg && t.credit !== t.debit) { msg = 'Total Debit and Total Credit must be equal.'; }
        if (!msg) {
            lines.forEach(function (l) {
                if (!msg && typeOf(l.key) === 'account' && balances[l.key] !== undefined && balances[l.key] + changeFor(l.key) < 0) {
                    var it = itemOf(l.key);
                    msg = 'Not enough money in ' + (it ? it.name : 'this account') + '.';
                }
            });
        }

        if (msg) { G.setErr('lines', msg); G.toast(msg, 'err'); return; }

        var payload = {
            date: date,
            reference: $('reference').value.trim(),
            lines: lines.map(function (l) {
                return { type: typeOf(l.key), id: idOf(l.key), credit: num(l.credit), debit: num(l.debit), description: l.description.trim() };
            })
        };

        var snapshot = {
            date: date, reference: payload.reference, total: t.debit, by: '',
            lines: lines.map(function (l) {
                var it = itemOf(l.key);
                return { type: typeOf(l.key), name: it ? it.name : '', credit: num(l.credit), debit: num(l.debit), description: l.description.trim() };
            })
        };

        saving = true;
        $('geSave').disabled = true;

        G.api('POST', '/general/vouchers', payload)
            .then(function (res) {
                snapshot.voucher = res.voucher;
                G.toast(res.voucher + ' saved');
                resetForm();
                load(function () { lastSaved = snapshot; renderSaved(); });
            })
            .catch(function (e) {
                var er = e.errors || {};
                if (er.date) { G.setErr('date', er.date[0]); }
                else { var m = (er.lines && er.lines[0]) || e.message; G.setErr('lines', m); G.toast(m, 'err'); }
            })
            .then(function () { saving = false; $('geSave').disabled = false; });
    }

    // ---------- Difference bhar dena ----------
    function fillDifference() {
        var t = totals();
        var diff = Math.round((t.credit - t.debit) * 100) / 100;
        if (diff === 0) { return; }

        var target = null;
        lines.forEach(function (l) { if (num(l.credit) === 0 && num(l.debit) === 0) { target = l; } });
        if (!target) { target = addLine(); }

        var side = diff > 0 ? 'debit' : 'credit';
        var other = diff > 0 ? 'credit' : 'debit';
        target.auto = false;
        target[side] = String(Math.abs(diff));
        target[other] = '';
        target.el.querySelector('[data-f="' + side + '"]').value = target[side];
        target.el.querySelector('[data-f="' + other + '"]').value = '';
        updateAll();
    }

    // ---------- Events ----------
    $('geAdd').addEventListener('click', function () {
        var l = addLine();
        updateAll();
        l.picker.el.focus();
    });

    $('gxInfoX').addEventListener('click', function () { $('gxInfo').hidden = true; });

    $('geFill').addEventListener('click', fillDifference);
    $('geSave').addEventListener('click', save);
    $('geCancel').addEventListener('click', function () { lastSaved = null; renderSaved(); resetForm(); });

    document.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); save(); }
    });

    $('date').addEventListener('input', function () { G.setErr('date', ''); renderPreview(); });
    $('reference').addEventListener('input', renderPreview);

    $('geSaved').addEventListener('click', function (e) {
        if (e.target.closest('#geSavedPrint') && lastSaved) { G.printVoucher(lastSaved); }
    });

    // Pichli entry dobara istemal karo (tareekh aaj ki rehti hai)
    $('geRecent').addEventListener('click', function (e) {
        var b = e.target.closest('.ge-rec-use');
        if (!b) { return; }
        var v = meta.recent[parseInt(b.getAttribute('data-i'), 10)];
        if (!v) { return; }

        lastSaved = null; renderSaved();
        tplId = '';
        clearLines();

        var skipped = 0;
        v.lines.forEach(function (l) {
            if (!itemOf(l.key)) { skipped++; return; }
            addLine({ key: l.key, credit: l.credit > 0 ? String(l.credit) : '', debit: l.debit > 0 ? String(l.debit) : '', description: l.description });
        });
        while (lines.length < 2) { addLine(); }

        $('date').value = G.today();
        $('reference').value = '';
        tplPicker.clear();
        updateAll();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        G.toast(skipped ? 'Filled from ' + v.voucher + '. ' + skipped + ' account(s) are no longer available.' : 'Filled from ' + v.voucher + '. Check and save.');
    });

    $('date').value = G.today();
    $('date').max = G.today();
    if (typeof applyCurrency === 'function') { applyCurrency(); }
    addLine(); addLine();
    updateAll();
    load();
})();