/*
 * Bell (upar ki ghanti): overdue invoices / purchases, stock aur cash ki khabar.
 * Laal nishan tab aata hai jab list pichli dekhi hui list se badal jaye.
 */
(function () {
    var btn = document.getElementById('bellBtn');
    var panel = document.getElementById('bellPanel');
    var dot = document.getElementById('bellDot');
    var wrap = document.getElementById('bellWrap');
    if (!btn || !panel || !dot || !wrap) { return; }

    var items = [];
    var lastLoad = 0;

    function esc(t) {
        return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    // Dekhi hui list yaad rakhne ke liye (browser band ho to bhi theek chalta hai)
    function signature() { return items.map(function (i) { return i.id + ':' + i.title; }).join('|'); }
    function seen() { try { return localStorage.getItem('bellSeen') || ''; } catch (e) { return ''; } }
    function markSeen() { try { localStorage.setItem('bellSeen', signature()); } catch (e) { /* koi baat nahi */ } dot.style.display = 'none'; }
    function updateDot() { dot.style.display = (items.length && signature() !== seen()) ? '' : 'none'; }

    function render() {
        var head = '<div class="bell-head">Notifications<small>' + (items.length ? items.length + ' to look at' : '') + '</small></div>';

        if (!items.length) {
            panel.innerHTML = head + '<div class="bell-empty"><i class="fa-regular fa-circle-check"></i>You are all caught up</div>';
            return;
        }

        panel.innerHTML = head + items.map(function (i) {
            var amount = (i.amount !== null && i.amount !== undefined && typeof formatMoney === 'function') ? formatMoney(i.amount) : '';

            return '<a class="bell-item bell-' + esc(i.tone) + '" href="' + esc(i.href) + '">' +
                '<span class="bell-ic"><i class="fa-solid ' + esc(i.icon) + '"></i></span>' +
                '<div class="bell-body"><b>' + esc(i.title) + '</b><span>' + esc(i.sub) + '</span></div>' +
                (amount ? '<em class="bell-amt">' + esc(amount) + '</em>' : '') +
            '</a>';
        }).join('');
    }

    function load() {
        lastLoad = Date.now();

        return fetch('/notifications', { headers: { 'Accept': 'application/json' }, credentials: 'same-origin' })
            .then(function (res) { return res.ok ? res.json() : Promise.reject(); })
            .then(function (data) {
                items = data.items || [];
                updateDot();
                if (panel.classList.contains('open')) { render(); markSeen(); }
            })
            .catch(function () { /* bell chup rehti hai, page par koi error nahi */ });
    }

    btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var willOpen = !panel.classList.contains('open');
        panel.classList.toggle('open', willOpen);

        if (willOpen) { render(); markSeen(); }
    });

    document.addEventListener('click', function (e) {
        if (!wrap.contains(e.target)) { panel.classList.remove('open'); }
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { panel.classList.remove('open'); }
    });

    // Har 5 minute mein aur tab dobara khulne par (agar 1 minute guzar chuka ho)
    setInterval(load, 300000);
    window.addEventListener('focus', function () { if (Date.now() - lastLoad > 60000) { load(); } });

    load();
})();