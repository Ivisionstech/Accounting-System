// PartyPicker.create({
//     groups: function () { return [{ label: 'Customers', items: [{ key, name, note, icon }] }]; },
//     placeholder: 'Search by name...', allLabel: 'All accounts' (optional), onChange: function (key, item) {}
// })
// returns { el, get(), set(key), clear(), invalid(true/false) }
// Look aur chalne ka tareeqa project ke CustomerPicker jaisa hai (pp, pp-panel, pp-search), bas groups ke saath.
(function () {
    var panel = null, search = null, listEl = null, emptyEl = null;
    var active = null, hi = -1, shown = [];

    function esc(t) {
        return String(t == null ? '' : t)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function avatar(item) {
        return '<span class="pp-av"><i class="' + esc(item && item.icon ? item.icon : 'fa-solid fa-layer-group') + '"></i></span>';
    }

    function allItems(api) {
        var out = [];
        (api.opts.groups() || []).forEach(function (g) {
            g.items.forEach(function (it) { out.push(it); });
        });
        return out;
    }

    function findItem(api, key) {
        return allItems(api).filter(function (it) { return it.key === key; })[0] || null;
    }

    function ensurePanel() {
        if (panel) { return; }

        panel = document.createElement('div');
        panel.className = 'pp-panel';
        panel.innerHTML =
            '<div class="pp-search"><i class="fa-solid fa-magnifying-glass"></i>' +
            '<input type="text" autocomplete="off"></div>' +
            '<div class="pp-list"></div>' +
            '<div class="pp-empty">Nothing found</div>';
        document.body.appendChild(panel);

        search = panel.querySelector('input');
        listEl = panel.querySelector('.pp-list');
        emptyEl = panel.querySelector('.pp-empty');

        search.addEventListener('input', function () { hi = -1; render(); });
        search.addEventListener('keydown', onKey);

        listEl.addEventListener('mousedown', function (e) { e.preventDefault(); });
        listEl.addEventListener('click', function (e) {
            var row = e.target.closest('.pp-item');
            if (row) { choose(Number(row.getAttribute('data-i'))); }
        });
        listEl.addEventListener('mousemove', function (e) {
            var row = e.target.closest('.pp-item');
            if (!row) { return; }
            var idx = Number(row.getAttribute('data-i'));
            if (idx !== hi) { hi = idx; markHi(false); }
        });

        document.addEventListener('mousedown', function (e) {
            if (!active) { return; }
            if (panel.contains(e.target) || active.el.contains(e.target)) { return; }
            close();
        });
        window.addEventListener('resize', close);
        window.addEventListener('scroll', function (e) {
            if (active && !panel.contains(e.target)) { close(); }
        }, true);
    }

    function render() {
        var q = search.value.trim().toLowerCase();
        var html = '';
        shown = [];

        if (active.opts.allLabel && !q) {
            shown.push({ key: '', name: active.opts.allLabel, note: '', icon: 'fa-solid fa-layer-group' });
            html += row(shown[0], 0);
        }

        (active.opts.groups() || []).forEach(function (g) {
            var matches = g.items.filter(function (it) {
                return !q || (it.name + ' ' + (it.note || '')).toLowerCase().indexOf(q) !== -1;
            });
            if (!matches.length) { return; }

            html += '<div class="pp-group">' + esc(g.label) + '</div>';
            matches.forEach(function (it) {
                shown.push(it);
                html += row(it, shown.length - 1);
            });
        });

        if (hi < 0 || hi >= shown.length) { hi = shown.length ? 0 : -1; }

        listEl.innerHTML = html;
        listEl.style.display = shown.length ? '' : 'none';
        emptyEl.style.display = shown.length ? 'none' : 'block';
        markHi(false);
    }

    function row(it, i) {
        return '<div class="pp-item' + (it.key === active.value ? ' sel' : '') + '" data-i="' + i + '">' + avatar(it) +
            '<span class="pp-info"><b>' + esc(it.name) + '</b>' + (it.note ? '<small>' + esc(it.note) + '</small>' : '') + '</span></div>';
    }

    function markHi(scroll) {
        listEl.querySelectorAll('.pp-item').forEach(function (r) {
            var on = Number(r.getAttribute('data-i')) === hi;
            r.classList.toggle('hi', on);
            if (on && scroll) { r.scrollIntoView({ block: 'nearest' }); }
        });
    }

    function move(step) {
        if (!shown.length) { return; }
        hi = (hi + step + shown.length) % shown.length;
        markHi(true);
    }

    function onKey(e) {
        if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
        else if (e.key === 'Enter') { e.preventDefault(); if (hi >= 0) { choose(hi); } }
        else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            var el = active && active.el;
            close();
            if (el) { el.focus(); }
        }
    }

    function position(el) {
        var r = el.getBoundingClientRect();
        var w = Math.max(r.width, 300);
        var left = Math.min(Math.max(10, r.left), window.innerWidth - w - 10);
        var below = window.innerHeight - r.bottom;

        panel.style.width = w + 'px';
        panel.style.left = left + 'px';

        if (below < 330 && r.top > below) {
            panel.style.top = 'auto';
            panel.style.bottom = (window.innerHeight - r.top + 6) + 'px';
            panel.classList.add('up');
        } else {
            panel.style.bottom = 'auto';
            panel.style.top = (r.bottom + 6) + 'px';
            panel.classList.remove('up');
        }
    }

    function open(api) {
        ensurePanel();
        if (active === api) { close(); return; }
        if (active) { active.el.classList.remove('open'); }

        active = api;
        search.placeholder = api.opts.placeholder || 'Search by name...';
        emptyEl.textContent = 'Nothing found';
        search.value = '';
        hi = -1;
        render();
        position(api.el);

        panel.classList.add('open');
        api.el.classList.add('open');
        setTimeout(function () { search.focus(); }, 30);
    }

    function close() {
        if (!panel) { return; }
        panel.classList.remove('open');
        if (active) { active.el.classList.remove('open'); }
        active = null;
    }

    function choose(i) {
        if (!active || !shown[i]) { return; }
        var api = active;
        var it = shown[i];

        close();
        api.setItem(it);
        api.el.focus();
        if (api.opts.onChange) { api.opts.onChange(api.value, it.key === '' ? null : it); }
    }

    window.PartyPicker = {
        create: function (opts) {
            var el = document.createElement('div');
            el.className = 'pp';
            el.tabIndex = 0;

            var api = { el: el, opts: opts, value: '' };

            function paint(it) {
                if (!it || it.key === '') {
                    el.innerHTML = '<span class="pp-av pp-av-empty"><i class="fa-solid ' + (opts.allLabel ? 'fa-layer-group' : 'fa-magnifying-glass') + '"></i></span>' +
                        '<span class="pp-text pp-placeholder">' + esc(opts.allLabel || opts.placeholder || 'Search by name...') + '</span>' +
                        '<i class="fa-solid fa-chevron-down pp-chev"></i>';
                    return;
                }
                el.innerHTML = avatar(it) + '<span class="pp-text"><b>' + esc(it.name) + '</b></span>' +
                    '<i class="fa-solid fa-chevron-down pp-chev"></i>';
            }

            api.setItem = function (it) {
                api.value = it ? it.key : '';
                paint(it);
                el.classList.remove('is-invalid');
            };

            api.get = function () { return api.value; };
            api.set = function (key) { api.setItem(key ? findItem(api, key) : null); };
            api.clear = function () { api.setItem(null); };
            api.invalid = function (on) { el.classList.toggle('is-invalid', !!on); };

            el.addEventListener('click', function () { open(api); });
            el.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
                    e.preventDefault();
                    open(api);
                }
            });

            paint(null);
            return api;
        }
    };
})();