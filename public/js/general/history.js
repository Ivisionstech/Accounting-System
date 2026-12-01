/* Entries History page */
(function () {
    'use strict';

    var G = window.GE;
    var $ = G.$;

    var ui = { preset: 'all', from: '', to: '', party: '', q: '', page: 1, per: 10 };
    var data = null;
    var current = null;
    var run = 0;
    var meta = { accounts: [], customers: [], vendors: [], others: [] };

    function params(withPaging) {
        var p = [];
        function add(k, v) { if (v !== '' && v != null) { p.push(k + '=' + encodeURIComponent(v)); } }
        add('from', ui.from); add('to', ui.to); add('party', ui.party); add('q', ui.q);
        if (withPaging) { add('page', ui.page); add('per_page', ui.per); }
        return p.join('&');
    }

    // ---------- Account filter (project ka searchable picker) ----------
    var partyPicker = PartyPicker.create({
        allLabel: 'All accounts',
        placeholder: 'Search by name...',
        groups: function () {
            function mk(list, icon) {
                return list.map(function (x) { return { key: x.key, name: x.name, note: x.note, icon: icon || G.iconOf(x.type) }; });
            }
            return [
                { label: 'Cash & Bank', items: mk(meta.accounts) },
                { label: 'Customers', items: mk(meta.customers, G.iconOf('customer')) },
                { label: 'Vendors', items: mk(meta.vendors, G.iconOf('vendor')) },
                { label: 'Other', items: mk(meta.others, G.iconOf('other')) }
            ].filter(function (g) { return g.items.length; });
        },
        onChange: function (key) { ui.party = key || ''; reload(); }
    });
    $('ghPartyHost').appendChild(partyPicker.el);

    var sizePicker = SelectPicker.create({
        options: [{ value: 10, label: '10 rows', icon: 'fa-solid fa-list' }, { value: 25, label: '25 rows', icon: 'fa-solid fa-list' }, { value: 50, label: '50 rows', icon: 'fa-solid fa-list' }],
        value: 10,
        onChange: function (v) { ui.per = v; reload(); }
    });
    $('ghSizeHost').appendChild(sizePicker.el);

    // ---------- Summary ----------
    function renderSummary() {
        var s = data.summary;
        $('ghCount').textContent = s.count;
        $('ghMoved').textContent = G.money(s.moved);
        $('ghIn').textContent = G.money(s.cash_in);
        $('ghOut').textContent = G.money(s.cash_out);
    }

    // ---------- Sab se zyada istemal hone wale accounts (click karne par filter) ----------
    function renderTop() {
        var box = $('ghTop');
        if (!data.top.length) { box.innerHTML = '<h3><i class="fa-solid fa-ranking-star"></i> Most used accounts</h3><div class="ge-none">Nothing here for this filter.</div>'; return; }

        var max = data.top[0].total || 1;
        box.innerHTML = '<h3><i class="fa-solid fa-ranking-star"></i> Most used accounts</h3><div class="gh-bars">' + data.top.map(function (t) {
            var pct = Math.max(Math.round((t.total / max) * 100), 3);
            return '<button type="button" class="gh-bar' + (ui.party === t.key ? ' active' : '') + '" data-key="' + G.esc(t.key) + '">' +
                '<span class="gh-bar-top"><span><i class="' + G.iconOf(t.type) + '"></i> ' + G.esc(t.name) + ' <em>' + t.count + '</em></span><b>' + G.money(t.total) + '</b></span>' +
                '<span class="gh-track"><span class="gh-fill" style="width:' + pct + '%"></span></span></button>';
        }).join('') + '</div>';
    }

    // ---------- Table ----------
    function chips(v) {
        var shown = v.lines.slice(0, 3).map(function (l) {
            var cr = l.credit > 0;
            return '<span class="gh-chip ' + (cr ? 'in' : 'out') + '"><i class="fa-solid ' + (cr ? 'fa-arrow-up' : 'fa-arrow-down') + '"></i> ' +
                G.esc(l.name) + ' <b>' + G.money(cr ? l.credit : l.debit) + '</b></span>';
        }).join('');
        var more = v.lines.length > 3 ? '<span class="gh-more">+' + (v.lines.length - 3) + ' more</span>' : '';
        return shown + more;
    }

    function renderRows() {
        var body = $('ghRows');

        if (!data.rows.length) {
            var filtered = ui.from || ui.to || ui.party || ui.q;
            body.innerHTML = '<tr class="vd-empty"><td colspan="4"><i class="fa-regular fa-folder-open"></i>' +
                (filtered ? 'No entries match these filters' : 'No general entries yet. Add your first one.') + '</td></tr>';
            return;
        }

        body.innerHTML = data.rows.map(function (v, i) {
            var desc = (v.lines.filter(function (l) { return l.description; })[0] || {}).description || '';
            return '<tr class="gh-row" data-i="' + i + '">' +
                '<td><div class="vd-name">' + G.esc(v.voucher) + '</div><div class="vd-company">' + G.fmt(v.date) + (v.reference ? ' &middot; Ref ' + G.esc(v.reference) : '') + '</div></td>' +
                '<td><div class="gh-chips">' + chips(v) + '</div>' + (desc ? '<div class="vd-company">' + G.esc(desc) + '</div>' : '') + '</td>' +
                '<td class="ac-num"><b>' + G.money(v.total) + '</b></td>' +
                '<td class="ac-by">' + G.esc(v.by) + '</td></tr>';
        }).join('');
    }

    function renderPager() {
        var from = data.total ? (data.page - 1) * data.per_page + 1 : 0;
        var to = Math.min(data.page * data.per_page, data.total);
        $('ghPageInfo').textContent = data.total ? 'Showing ' + from + '-' + to + ' of ' + data.total : 'No entries';
        $('ghPrev').disabled = data.page <= 1;
        $('ghNext').disabled = data.page >= data.last_page;
    }

    function load() {
        var my = ++run;

        G.api('GET', '/general/history?' + params(true))
            .then(function (d) {
                if (my !== run) { return; }
                data = d;
                renderSummary(); renderTop(); renderRows(); renderPager();
            })
            .catch(function (e) { if (my === run) { G.toast(e.message, 'err'); } });
    }

    function reload() { ui.page = 1; load(); }

    // ---------- Presets ----------
    function setPreset(p) {
        var now = new Date();
        ui.preset = p;

        if (p === 'all') { ui.from = ''; ui.to = ''; }
        else if (p === 'today') { ui.from = G.today(); ui.to = G.today(); }
        else if (p === '7') { ui.from = G.daysAgo(6); ui.to = G.today(); }
        else if (p === 'month') { ui.from = G.ymd(new Date(now.getFullYear(), now.getMonth(), 1)); ui.to = G.today(); }

        $('ghFrom').value = ui.from;
        $('ghTo').value = ui.to;
        document.querySelectorAll('#ghPresets button').forEach(function (b) {
            b.classList.toggle('active', b.getAttribute('data-p') === p);
        });
        reload();
    }

    $('ghPresets').addEventListener('click', function (e) {
        var b = e.target.closest('button[data-p]');
        if (b) { setPreset(b.getAttribute('data-p')); }
    });

    function dateChanged(which) {
        var f = $('ghFrom').value, t = $('ghTo').value;
        if (f && t && f > t) {
            if (which === 'from') { t = f; $('ghTo').value = t; } else { f = t; $('ghFrom').value = f; }
        }
        ui.from = f; ui.to = t; ui.preset = 'custom';
        document.querySelectorAll('#ghPresets button').forEach(function (b) { b.classList.remove('active'); });
        reload();
    }

    $('ghFrom').addEventListener('change', function () { dateChanged('from'); });
    $('ghTo').addEventListener('change', function () { dateChanged('to'); });

    var timer = null;
    $('ghSearch').addEventListener('input', function () {
        var v = this.value.trim();
        clearTimeout(timer);
        timer = setTimeout(function () { ui.q = v; reload(); }, 300);
    });

    $('ghTop').addEventListener('click', function (e) {
        var b = e.target.closest('.gh-bar');
        if (!b) { return; }
        var k = b.getAttribute('data-key');
        ui.party = ui.party === k ? '' : k;
        partyPicker.set(ui.party);
        reload();
    });

    $('ghPrev').addEventListener('click', function () { if (ui.page > 1) { ui.page--; load(); } });
    $('ghNext').addEventListener('click', function () { if (data && ui.page < data.last_page) { ui.page++; load(); } });

    $('ghExport').addEventListener('click', function () {
        var q = params(false);
        window.location.href = '/general/history/export' + (q ? '?' + q : '');
    });

    // ---------- Entry detail ----------
    $('ghRows').addEventListener('click', function (e) {
        var tr = e.target.closest('.gh-row');
        if (!tr) { return; }
        current = data.rows[parseInt(tr.getAttribute('data-i'), 10)];
        if (!current) { return; }

        var cr = 0, dr = 0;
        var rows = current.lines.map(function (l, i) {
            cr += l.credit; dr += l.debit;
            return '<tr><td>' + (i + 1) + '</td><td><div class="vd-name"><i class="' + G.iconOf(l.type) + ' gh-ti"></i> ' + G.esc(l.name) + '</div>' +
                '<div class="vd-company">' + G.esc(G.TYPE_LABEL[l.type] || '') + (l.description ? ' &middot; ' + G.esc(l.description) : '') + '</div></td>' +
                '<td class="ac-num ac-in">' + (l.credit > 0 ? G.money(l.credit) : '') + '</td>' +
                '<td class="ac-num ac-out">' + (l.debit > 0 ? G.money(l.debit) : '') + '</td></tr>';
        }).join('');

        $('ghdTitle').textContent = current.voucher;
        $('ghdBody').innerHTML =
            '<div class="gh-d-meta"><span><i class="fa-regular fa-calendar"></i> ' + G.fmt(current.date) + '</span>' +
            (current.reference ? '<span><i class="fa-solid fa-hashtag"></i> ' + G.esc(current.reference) + '</span>' : '') +
            (current.by ? '<span><i class="fa-regular fa-user"></i> ' + G.esc(current.by) + '</span>' : '') + '</div>' +
            '<table class="vd-table gh-d-table"><thead><tr><th>#</th><th>Account</th><th class="ac-num">Credit (in)</th><th class="ac-num">Debit (out)</th></tr></thead><tbody>' + rows + '</tbody>' +
            '<tfoot><tr><td></td><td><b>Total</b></td><td class="ac-num"><b>' + G.money(cr) + '</b></td><td class="ac-num"><b>' + G.money(dr) + '</b></td></tr></tfoot></table>' +
            '<div class="gh-d-words">' + G.esc(G.words(dr)) + '</div>';
        G.openModal('ghDetail');
    });

    $('ghdPrint').addEventListener('click', function () { if (current) { G.printVoucher(current); } });

    $('ghdDelete').addEventListener('click', function () {
        if (!current) { return; }
        $('ghConfirmText').textContent = current.voucher + ' (' + G.money(current.total) + ') will be removed. Cash/Bank balances and customer/vendor balances will change back. This cannot be undone.';
        G.closeModal('ghDetail');
        G.openModal('ghConfirm');
    });

    $('ghConfirmOk').addEventListener('click', function () {
        if (!current) { return; }
        var btn = this;
        btn.disabled = true;

        G.api('DELETE', '/general/vouchers/' + current.id)
            .then(function () {
                G.closeModal('ghConfirm');
                G.toast('Entry deleted');
                load();
            })
            .catch(function (e) { G.closeModal('ghConfirm'); G.toast(e.message, 'err'); })
            .then(function () { btn.disabled = false; });
    });

    G.api('GET', '/general/meta?all=1').then(function (d) { meta = d; }).catch(function () {});

    if (typeof applyCurrency === 'function') { applyCurrency(); }
    load();
})();