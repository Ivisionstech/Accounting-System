/*
 * Upar ka search box (navbar) + "?search=..." ko page ke apne search box mein bharna.
 * Ye file har page par sab se aakhir mein load hoti hai, jab page ki apni JavaScript chal chuki hoti hai.
 */
(function () {
    var input = document.getElementById('gsInput');
    var panel = document.getElementById('gsPanel');

    function esc(t) {
        return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    // ---------- Natije ke link se aaye hon to page ke search box mein wahi lafz ----------
    var PAGE_SEARCH_IDS = ['search-box', 'exSearch', 'ivSearch', 'puSearch', 'vendorSearch'];
    var term = new URLSearchParams(window.location.search).get('search');

    if (term) {
        PAGE_SEARCH_IDS.some(function (id) {
            var el = document.getElementById(id);
            if (!el) { return false; }
            el.value = term;
            el.dispatchEvent(new Event('input', { bubbles: true }));
            return true;
        });
    }

    if (!input || !panel) { return; }

    var timer = null;
    var seq = 0;           // purana jawab naye jawab ko na bigare
    var active = -1;

    function items() { return panel.querySelectorAll('.gs-item'); }

    function open() { panel.classList.add('open'); }
    function close() { panel.classList.remove('open'); active = -1; }

    function setActive(i) {
        var list = items();
        if (!list.length) { return; }
        active = (i + list.length) % list.length;
        list.forEach(function (el, n) { el.classList.toggle('on', n === active); });
        if (list[active].scrollIntoView) { list[active].scrollIntoView({ block: 'nearest' }); }
    }

    function render(groups, q) {
        if (!groups.length) {
            panel.innerHTML = '<div class="gs-msg">No results for "' + esc(q) + '"</div>';
            return;
        }

        panel.innerHTML = groups.map(function (g) {
            return '<div class="gs-head"><i class="' + esc(g.icon) + '"></i>' + esc(g.label) + '</div>' +
                g.items.map(function (i) {
                    return '<a class="gs-item" href="' + esc(i.url) + '"><b>' + esc(i.title) + '</b>' +
                        (i.sub ? '<span>' + esc(i.sub) + '</span>' : '') + '</a>';
                }).join('');
        }).join('') + '<div class="gs-foot">Up / Down to move, Enter to open, Esc to close</div>';

        setActive(0);
    }

    function run(q) {
        var mine = ++seq;
        panel.innerHTML = '<div class="gs-msg">Searching...</div>';
        open();

        fetch('/search?q=' + encodeURIComponent(q), { headers: { 'Accept': 'application/json' }, credentials: 'same-origin' })
            .then(function (res) { return res.ok ? res.json() : Promise.reject(); })
            .then(function (data) { if (mine === seq) { render(data.groups || [], q); } })
            .catch(function () {
                if (mine === seq) { panel.innerHTML = '<div class="gs-msg">Search is not available right now.</div>'; }
            });
    }

    input.addEventListener('input', function () {
        var q = input.value.trim();
        clearTimeout(timer);

        if (q.length < 2) { seq++; close(); return; }

        timer = setTimeout(function () { run(q); }, 250);
    });

    input.addEventListener('focus', function () {
        if (input.value.trim().length >= 2 && panel.innerHTML) { open(); }
    });

    input.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { close(); input.blur(); return; }
        if (!panel.classList.contains('open')) { return; }

        if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
        else if (e.key === 'Enter') {
            var list = items();
            if (list.length) { e.preventDefault(); window.location.href = list[active >= 0 ? active : 0].getAttribute('href'); }
        }
    });

    // Bahar click karne par band
    document.addEventListener('click', function (e) {
        if (!document.getElementById('gsBox').contains(e.target)) { close(); }
    });

    // "/" ya Ctrl+K dabane se search box khul jaye
    document.addEventListener('keydown', function (e) {
        var tag = (e.target && e.target.tagName) || '';
        var typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable);

        if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
            e.preventDefault();
            input.focus();
            input.select();
        }
    });
})();