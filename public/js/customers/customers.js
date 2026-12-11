var customers = [];

var currentFilter = 'all';
var editingId = null;
var openId = null;
var menuId = null;
var receiveId = null;
var avatarColors = ['#0f766e', '#6d28d9', '#c2410c', '#be123c', '#1d4ed8', '#0e7490'];
var statusBox = null;   // All / Receivable / Payable / Inactive wala box
var stFilter = null;    // Statement ki From - To date range
var stCustomer = null;  // jis customer ka statement khula hai
var stCompany = {};     // company ki maloomat (statement ke upar)

// ---------- Small helper functions ----------
function $(id) { return document.getElementById(id); }

function esc(text) {
    return String(text == null ? '' : text).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
}

function money(n) { return formatMoney(Math.abs(n)); }

function round2(n) { return Math.round(n * 100) / 100; }

function localToday() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

// Send JSON to Laravel. If the server says no, the error message is thrown
function sendJson(method, url, body) {
    return fetch(url, {
        method: method,
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]').content
        },
        body: JSON.stringify(body)
    }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
            if (!res.ok) {
                var keys = Object.keys(data.errors || {});
                throw new Error(keys.length ? data.errors[keys[0]][0] : (data.message || 'Request failed'));
            }
            return data;
        });
    });
}

// Balance = opening + debit - credit. Plus = receivable, minus = payable
function balanceOf(c) {
    var b = c.opening;
    c.ledger.forEach(function (e) { b += e.debit - e.credit; });
    return b;
}

// Total still to receive: unpaid invoices, but never more than the customer's balance
// (an advance received through General Entry already covers part of it)
function unpaidTotal(c) {
    var invoices = round2(c.invoices.reduce(function (s, i) { return s + (i.balance || 0); }, 0));
    return round2(Math.min(invoices, Math.max(balanceOf(c), 0)));
}

function usedPercent(c) {
    var b = balanceOf(c);
    if (b <= 0 || !c.limit) return 0;
    return Math.round((b / c.limit) * 100);
}

function isOverLimit(c) { return c.limit > 0 && balanceOf(c) > c.limit; }

function findCustomer(id) {
    return customers.find(function (x) { return x.id === id; });
}

function avatarOf(c, big) {
    var color = avatarColors[c.id % avatarColors.length];
    return '<div class="avatar' + (big ? ' big' : '') + '" style="background:' + color + '">' + esc(c.name.charAt(0).toUpperCase()) + '</div>';
}

function statusBadge(c) {
    if (!c.active) return '<span class="badge b-grey">Inactive</span>';
    if (isOverLimit(c)) return '<span class="badge b-amber">Over limit</span>';
    var b = balanceOf(c);
    if (b > 0) return '<span class="badge b-red">Receivable</span>';
    if (b < 0) return '<span class="badge b-green">Payable</span>';
    return '<span class="badge b-green">Clear</span>';
}

function balanceHtml(c) {
    var b = balanceOf(c);
    if (b > 0) return '<span class="bal t-red">' + money(b) + '<small>they owe us</small></span>';
    if (b < 0) return '<span class="bal t-green">' + money(b) + '<small>we owe them</small></span>';
    return '<span class="bal">' + money(0) + '<small>all clear</small></span>';
}

function waLink(c) {
    var num = (c.whatsapp || c.phone).replace(/\D/g, '');
    if (num.charAt(0) === '0') num = '92' + num.slice(1);
    return 'https://wa.me/' + num;
}

function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    setTimeout(function () { t.classList.remove('show'); }, 2200);
}

// ---------- Summary cards ----------
function renderCards() {
    var active = customers.filter(function (c) { return c.active; });
    var recv = 0, pay = 0, over = 0;
    active.forEach(function (c) {
        var b = balanceOf(c);
        if (b > 0) recv += b;
        if (b < 0) pay += Math.abs(b);
        if (isOverLimit(c)) over++;
    });
    $('sum-total').textContent = active.length;
    $('sum-recv').textContent = money(recv);
    $('sum-pay').textContent = money(pay);
    $('sum-over').textContent = over;
}

// Status box mein har option ke saath uski ginti
function renderStatusCounts() {
    if (!statusBox) return;

    var active = customers.filter(function (c) { return c.active; });

    statusBox.setCounts({
        all: active.length,
        receivable: active.filter(function (c) { return balanceOf(c) > 0; }).length,
        payable: active.filter(function (c) { return balanceOf(c) < 0; }).length,
        inactive: customers.length - active.length
    });
}

// ---------- Table ----------
function visibleCustomers() {
    var q = $('search-box').value.trim().toLowerCase();
    return customers.filter(function (c) {
        var b = balanceOf(c);
        if (currentFilter === 'inactive' && c.active) return false;
        if (currentFilter !== 'inactive' && !c.active) return false;
        if (currentFilter === 'receivable' && b <= 0) return false;
        if (currentFilter === 'payable' && b >= 0) return false;
        if (q) {
            var hay = (c.name + ' ' + c.phone + ' ' + c.city).toLowerCase();
            if (hay.indexOf(q) === -1) return false;
        }
        return true;
    });
}

function renderTable() {
    var list = visibleCustomers();
    var html = '';

    list.forEach(function (c) {
        var pct = usedPercent(c);
        var fill = pct >= 90 ? 'f-bad' : (pct >= 60 ? 'f-warn' : 'f-ok');
        html += '<tr data-id="' + c.id + '" class="' + (c.active ? '' : 'is-inactive') + '">' +
            '<td><div class="who">' + avatarOf(c) + '<div><div class="who-name">' + esc(c.name) + '</div><div class="who-city">' + esc(c.city) + '</div></div></div></td>' +
            '<td>' + esc(c.phone) + '</td>' +
            '<td>' + balanceHtml(c) + '</td>' +
            '<td><div class="limit-bar"><div class="limit-fill ' + fill + '" style="width:' + Math.min(pct, 100) + '%"></div></div>' +
                '<div class="limit-text">' + (c.limit ? pct + '% of ' + money(c.limit) : 'No limit set') + '</div></td>' +
            '<td>' + statusBadge(c) + '</td>' +
            '<td><div class="acts">' +
                '<button class="act" data-act="menu" title="More actions"><i class="fa-solid fa-ellipsis-vertical"></i></button>' +
            '</div></td></tr>';
    });

    $('cust-body').innerHTML = html;
    $('cust-empty').style.display = list.length ? 'none' : 'block';
    document.querySelector('.table-wrap').style.display = list.length ? '' : 'none';
}

function renderAll() {
    renderCards();
    renderStatusCounts();
    renderTable();
    if (openId) openPanel(openId, true);
}

// ---------- 3 dots menu ----------
var menu = document.createElement('div');
menu.className = 'cust-menu';
menu.style.display = 'none';
document.body.appendChild(menu);

function menuButton(action, icon, label) {
    return '<button type="button" class="cust-menu-item" data-action="' + action + '"><i class="' + icon + '"></i>' + label + '</button>';
}

function menuLink(href, icon, label, newTab) {
    return '<a class="cust-menu-item" href="' + href + '"' + (newTab ? ' target="_blank" rel="noopener"' : '') + '><i class="' + icon + '"></i>' + label + '</a>';
}

function closeMenu() {
    menu.style.display = 'none';
    menuId = null;
}

function openMenu(btn, c) {
    var html = '';
    html += menuButton('invoice', 'fa-solid fa-file-invoice', 'Create Invoice');
    html += menuButton('payment', 'fa-solid fa-money-bill-wave', 'Receive Payment');
    html += menuButton('statement', 'fa-solid fa-print', 'Statement');
    html += '<div class="cust-menu-sep"></div>';
    html += menuLink(waLink(c), 'fa-brands fa-whatsapp', 'WhatsApp', true);
    html += menuLink('tel:' + c.phone.replace(/\s/g, ''), 'fa-solid fa-phone', 'Call');
    html += '<div class="cust-menu-sep"></div>';
    html += menuButton('edit', 'fa-solid fa-pen', 'Edit');
    html += menuButton('toggle', c.active ? 'fa-solid fa-user-slash' : 'fa-solid fa-user-check', c.active ? 'Make inactive' : 'Make active');

    menu.innerHTML = html;
    menu.style.display = 'block';
    menuId = c.id;

    var r = btn.getBoundingClientRect();
    var mh = menu.offsetHeight;
    var mw = menu.offsetWidth;
    var top = r.bottom + 6;
    if (top + mh > window.innerHeight - 10) top = r.top - mh - 6;
    var left = r.right - mw;
    if (left < 10) left = 10;

    menu.style.top = Math.max(10, top) + 'px';
    menu.style.left = left + 'px';
}

menu.addEventListener('click', function (e) {
    var item = e.target.closest('.cust-menu-item');
    if (!item) return;

    var action = item.getAttribute('data-action');
    var c = findCustomer(menuId);
    closeMenu();

    if (!action || !c) return; // WhatsApp / Call links open by themselves

    if (action === 'edit') {
        openModal(c.id);
    } else if (action === 'toggle') {
        var newState = !c.active;
        sendJson('PUT', '/customers/' + c.id, { active: newState })
            .then(function () {
                toast(newState ? 'Customer is activated' : 'Customer is inactivated');
                loadCustomers();
            })
            .catch(function () {
                toast('Could not change status');
            });
    } else {
        runAction(action, c);
    }
});

document.addEventListener('click', function (e) {
    if (!menu.contains(e.target) && !e.target.closest('[data-act="menu"]')) closeMenu();
});
window.addEventListener('scroll', closeMenu, true);
window.addEventListener('resize', closeMenu);

// ---------- Detail panel ----------
function openPanel(id, keepTab) {
    var c = findCustomer(id);
    if (!c) return;
    openId = id;

    var activeTab = 'profile';
    if (keepTab) {
        var cur = document.querySelector('.p-tab.active');
        if (cur) activeTab = cur.dataset.pane;
    }

    var b = balanceOf(c);
    var pct = usedPercent(c);

    // Ledger rows
    var running = c.opening;
    var ledgerRows = '';
    if (c.opening !== 0) {
        ledgerRows += '<tr><td>-</td><td>Opening balance</td><td class="r">-</td><td class="r">-</td><td class="r">' + money(running) + (running < 0 ? ' Cr' : '') + '</td></tr>';
    }
    c.ledger.forEach(function (e) {
        running += e.debit - e.credit;
        ledgerRows += '<tr><td>' + esc(fd(e.date)) + '</td><td><div style="font-weight:600;">' + esc(e.title || e.desc) + '</div>' +
            (e.detail ? '<div style="color:var(--muted);font-size:12px;margin-top:2px;">' + esc(e.detail) + '</div>' : '') + '</td>' +
            '<td class="r">' + (e.debit ? money(e.debit) : '-') + '</td>' +
            '<td class="r">' + (e.credit ? money(e.credit) : '-') + '</td>' +
            '<td class="r">' + money(running) + (running < 0 ? ' Cr' : '') + '</td></tr>';
    });
    if (!ledgerRows) ledgerRows = '<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:20px;">No entries yet.</td></tr>';

    // Invoice rows
    var invRows = '';
    c.invoices.forEach(function (i) {
        var cls = i.status === 'Paid' ? 'b-green' : (i.status === 'Partial' ? 'b-amber' : 'b-red');
        invRows += '<tr><td>' + esc(i.no) + '</td><td>' + esc(fd(i.date)) + '</td><td class="r">' + money(i.amount) + '</td><td class="r"><span class="badge ' + cls + '">' + i.status + '</span></td></tr>';
    });
    if (!invRows) invRows = '<tr><td colspan="4" style="text-align:center;color:var(--muted);padding:20px;">No invoices yet.</td></tr>';

    $('panel-body').innerHTML =
        '<div class="p-head">' + avatarOf(c, true) +
            '<div><div class="p-name">' + esc(c.name) + '</div>' + statusBadge(c) + '</div>' +
            '<button class="icon-x p-close" id="panel-close"><i class="fa-solid fa-xmark"></i></button>' +
        '</div>' +
        '<div class="p-cards">' +
            '<div class="p-card"><span>Receivable</span><b class="t-red" id="card-recv">' + (b > 0 ? money(b) : money(0)) + '</b></div>' +
            '<div class="p-card"><span>Payable</span><b class="t-green" id="card-pay">' + (b < 0 ? money(b) : money(0)) + '</b></div>' +
            '<div class="p-card"><span>Limit used</span><b>' + (c.limit ? pct + '%' : '-') + '</b></div>' +
        '</div>' +
        '<div class="p-tabs">' +
            '<button class="p-tab" data-pane="profile">Profile</button>' +
            '<button class="p-tab" data-pane="ledger">Ledger</button>' +
            '<button class="p-tab" data-pane="invoices">Invoices</button>' +
        '</div>' +
        '<div class="p-body">' +
            '<div class="p-pane" id="pane-profile">' +
                '<div class="info-row"><span>Phone</span><b>' + esc(c.phone) + '</b></div>' +
                '<div class="info-row"><span>WhatsApp</span><b>' + esc(c.whatsapp || c.phone) + '</b></div>' +
                '<div class="info-row"><span>Email</span><b>' + esc(c.email || '-') + '</b></div>' +
                '<div class="info-row"><span>City</span><b>' + esc(c.city || '-') + '</b></div>' +
                '<div class="info-row"><span>Address</span><b>' + esc(c.address || '-') + '</b></div>' +
                '<div class="info-row"><span>Credit limit</span><b>' + (c.limit ? money(c.limit) : 'Not set') + '</b></div>' +
                '<div class="info-row"><span>Notes</span><b>' + esc(c.notes || '-') + '</b></div>' +
                '<div id="linked-box"></div>' +
            '</div>' +
            '<div class="p-pane" id="pane-ledger">' +
                '<table class="mini-table"><thead><tr><th>Date</th><th>Details</th><th class="r">Debit</th><th class="r">Credit</th><th class="r">Balance</th></tr></thead><tbody>' + ledgerRows + '</tbody></table>' +
                '<p style="font-size:11px;color:var(--muted);margin-top:10px;">Debit = invoice created or money paid to them. Credit = payment or advance received. Cr = we owe them.</p>' +
            '</div>' +
            '<div class="p-pane" id="pane-invoices">' +
                '<table class="mini-table"><thead><tr><th>No</th><th>Date</th><th class="r">Amount</th><th class="r">Status</th></tr></thead><tbody>' + invRows + '</tbody></table>' +
            '</div>' +
        '</div>' +
        '<div class="p-foot">' +
            '<button class="btn-main" data-pact="invoice"><i class="fa-solid fa-file-invoice"></i> Create Invoice</button>' +
            '<button class="btn-ghost" data-pact="payment"><i class="fa-solid fa-money-bill-wave"></i> Receive Payment</button>' +
            '<a class="btn-ghost" href="' + waLink(c) + '" target="_blank"><i class="fa-brands fa-whatsapp"></i> WhatsApp</a>' +
            '<button class="btn-ghost" data-pact="statement"><i class="fa-solid fa-print"></i> Statement</button>' +
        '</div>';

    showTab(activeTab);
    loadLinkedVendor(c);
    $('panel').classList.add('show');
    $('overlay').classList.add('show');
}

// ---------- Vendor bhi ho to uska hisaab isi panel mein (sales + purchase ek jagah) ----------
function fetchVendors() {
    return fetch('/vendors/list', { headers: { 'Accept': 'application/json' } })
        .then(function (res) { if (!res.ok) { throw new Error('no access'); } return res.json(); });
}

function vendorOf(c, list) {
    return list.filter(function (v) { return v.id === c.vendor_id; })[0];
}

// Linked party: ledger tab mein sales + purchases dono ek saath, cards mein net
function linkedLedgerHtml(c, v) {
    var entries = PartyStatement.merge(c.ledger, v.ledger);
    var running = (Number(c.opening) || 0) - (Number(v.opening) || 0);
    var rows = '';

    if (running !== 0) {
        rows += '<tr><td>-</td><td>Opening balance</td><td class="r">-</td><td class="r">-</td><td class="r">' + money(running) + (running < 0 ? ' Cr' : '') + '</td></tr>';
    }

    entries.forEach(function (e) {
        running += e.debit - e.credit;
        var tag = e.tag === 'purchase' ? ' <span class="badge b-amber">Purchase</span>' : ' <span class="badge b-green">Sale</span>';
        rows += '<tr><td>' + esc(fd(e.date)) + '</td>' +
            '<td>' + esc(e.title || e.desc) + tag + (e.detail ? '<br><small style="color:var(--muted)">' + esc(e.detail) + '</small>' : '') + '</td>' +
            '<td class="r">' + (e.debit ? money(e.debit) : '-') + '</td>' +
            '<td class="r">' + (e.credit ? money(e.credit) : '-') + '</td>' +
            '<td class="r">' + money(running) + (running < 0 ? ' Cr' : '') + '</td></tr>';
    });

    if (!entries.length) {
        rows += '<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:20px;">No entries yet.</td></tr>';
    }

    return '<table class="mini-table"><thead><tr><th>Date</th><th>Details</th><th class="r">Debit</th><th class="r">Credit</th><th class="r">Balance</th></tr></thead><tbody>' + rows + '</tbody></table>';
}

function loadLinkedVendor(c) {
    if (!c.vendor_id) { return; }

    fetchVendors().then(function (list) {
        var v = vendorOf(c, list);
        if (!v || openId !== c.id || !$('pane-ledger')) { return; }

        var cb = balanceOf(c);
        var vb = v.balance - v.advance;
        var net = round2(cb - vb);
        var netText = net > 0 ? 'They owe us ' + money(net) : (net < 0 ? 'We owe them ' + money(net) : 'Settled');

        // Ledger tab: sales + purchases ek saath
        $('pane-ledger').innerHTML = linkedLedgerHtml(c, v);

        // Upar ke cards: net
        $('card-recv').textContent = money(net > 0 ? net : 0);
        $('card-pay').textContent = money(net < 0 ? net : 0);

        // Profile tab: chhota sa hisaab
        var box = $('linked-box');
        if (box) {
            box.innerHTML =
                '<h4 style="margin:18px 0 8px;font-size:13px;">Also a Vendor</h4>' +
                '<div class="info-row"><span>As customer (we receive)</span><b>' + money(cb) + (cb < 0 ? ' Cr' : '') + '</b></div>' +
                '<div class="info-row"><span>As vendor (we pay)</span><b>' + money(vb) + (vb < 0 ? ' Adv' : '') + '</b></div>' +
                '<div class="info-row"><span>Net</span><b>' + netText + '</b></div>';
        }
    }).catch(function () { /* Purchases ki ijazat na ho to customer ka apna ledger hi dikhta hai */ });
}

// Linked party ka Statement: sales + purchases ek hi statement mein (vendor page par bhi bilkul yehi)
function openLinkedStatement(c) {
    fetchVendors().then(function (list) {
        var v = vendorOf(c, list);
        if (!v) { showStatement(c); return; }

        PartyStatement.open({
            mode: 'combined',
            party: { name: c.name, phone: c.phone, city: c.city, address: c.address },
            subtitle: 'Sales and purchases of this party in one account',
            opening: (Number(c.opening) || 0) - (Number(v.opening) || 0),
            ledger: PartyStatement.merge(c.ledger, v.ledger)
        });
    }).catch(function () { showStatement(c); });
}

function showTab(name) {
    document.querySelectorAll('.p-tab').forEach(function (t) { t.classList.toggle('active', t.dataset.pane === name); });
    document.querySelectorAll('.p-pane').forEach(function (p) { p.classList.toggle('active', p.id === 'pane-' + name); });
}

function closePanel() {
    openId = null;
    $('panel').classList.remove('show');
    $('overlay').classList.remove('show');
}

// ---------- Add / Edit popup ----------
function openModal(id) {
    editingId = id || null;
    $('form-error').textContent = '';
    var c = id ? findCustomer(id) : null;

    $('modal-title').textContent = c ? 'Edit Customer' : 'Add Customer';
    $('f-name').value = c ? c.name : '';
    $('f-phone').value = c ? c.phone : '';
    $('f-whatsapp').value = c ? c.whatsapp : '';
    $('f-email').value = c ? c.email : '';
    $('f-city').value = c ? c.city : '';
    $('f-address').value = c ? c.address : '';
    $('f-limit').value = c ? c.limit : '';
    $('f-opening').value = c ? Math.abs(c.opening) : '';
    typePicker.set(c && c.opening < 0 ? 'payable' : 'receivable');
    partyPicker.set('customer');
    $('f-party-wrap').style.display = c ? 'none' : '';
    $('f-notes').value = c ? c.notes : '';

    $('modal').classList.add('show');
    $('f-name').focus();
}
function closeModal() { $('modal').classList.remove('show'); }

function saveCustomer() {
    var name = $('f-name').value.trim();
    var phone = $('f-phone').value.trim();
    if (!name || !phone) {
        $('form-error').textContent = 'Name and phone number is compulsory.';
        return;
    }

    var amount = Math.abs(parseFloat($('f-opening').value) || 0);
    var opening = typePicker.get() === 'payable' ? -amount : amount;

    var data = {
        name: name, phone: phone,
        whatsapp: $('f-whatsapp').value.trim(),
        email: $('f-email').value.trim(),
        city: $('f-city').value.trim(),
        address: $('f-address').value.trim(),
        limit: parseFloat($('f-limit').value) || 0,
        opening: opening,
        notes: $('f-notes').value.trim()
    };

    if (editingId) {
        sendJson('PUT', '/customers/' + editingId, data)
            .then(function () {
                toast('Customer is updated');
                closeModal();
                loadCustomers();
            })
            .catch(function () {
                $('form-error').textContent = 'Could not update. Please check the details.';
            });
    } else {
        data.also_vendor = partyPicker.get() === 'both';
        sendJson('POST', '/customers', data)
            .then(function (res) {
                if (!data.also_vendor) { toast('New customer added'); }
                else if (res.vendor_id) { toast('Customer and vendor added'); }
                else { toast('Customer added, but vendor could not be created (no Purchases access)'); }
                closeModal();
                loadCustomers();
            })
            .catch(function () {
                $('form-error').textContent = 'Could not save. Please check the details.';
            });
    }
}

// =====================================================
//  The 3 buttons: Create Invoice, Receive Payment, Statement
// =====================================================
function runAction(kind, c) {
    if (!c) return;

    if (kind === 'invoice') { window.location.href = '/invoices?customer=' + c.id; }
    else if (kind === 'payment') { openReceive(c); }
    else if (kind === 'statement') { if (c.vendor_id) { openLinkedStatement(c); } else { showStatement(c); } }
}

// ---------- Receive Payment popup (built here, no blade change needed) ----------
// ---------- Receive Payment popup (built here, no blade change needed) ----------
var recvModal = document.createElement('div');
recvModal.className = 'modal-back';
recvModal.innerHTML =
    '<div class="modal-box" style="max-width:420px;">' +
        '<div class="modal-top"><h3>Receive Payment</h3>' +
            '<button class="icon-x" id="recv-close"><i class="fa-solid fa-xmark"></i></button></div>' +
        '<p class="cust-sub" id="recv-info" style="margin-bottom:12px;"></p>' +
        '<div class="form-grid" style="grid-template-columns:1fr;">' +
            '<div><label>Amount received</label><input type="number" id="recv-amount" min="0" step="any"></div>' +
            '<div><label>Date</label><input type="date" id="recv-date"></div>' +
            '<div><label>Received in</label><select id="recv-account"></select></div>' +
            '<div id="recv-ref-box"><label>Reference no. (optional)</label><input type="text" id="recv-ref" maxlength="60"></div>' +
        '</div>' +
        '<p class="form-error" id="recv-error"></p>' +
        '<div class="modal-foot">' +
            '<button class="btn-ghost" id="recv-cancel">Cancel</button>' +
            '<button class="btn-main" id="recv-save">Save Payment</button>' +
        '</div>' +
    '</div>';
document.body.appendChild(recvModal);

function closeReceive() { recvModal.classList.remove('show'); }

function toggleRecvMethod() {
    $('recv-ref-box').style.display = AccountPicker.isCash($('recv-account')) ? 'none' : '';
}
function openReceive(c) {
    var due = unpaidTotal(c);

    if (due <= 0) {
        toast('This customer has no unpaid invoices');
        return;
    }

    receiveId = c.id;
    $('recv-info').innerHTML = esc(c.name) + '<br>Unpaid invoices total: <b>' + money(due) + '</b>. The oldest invoice is paid first.';
    $('recv-amount').value = due;
    $('recv-date').value = localToday();
    $('recv-ref').value = '';
    $('recv-error').textContent = '';

    recvModal.classList.add('show');
    $('recv-amount').focus();

    AccountPicker.load().then(function (list) {
        AccountPicker.fill($('recv-account'), list);
        toggleRecvMethod();
    });
}

function saveReceive() {
    var c = findCustomer(receiveId);
    if (!c) return;

    var due = unpaidTotal(c);
    var amount = parseFloat($('recv-amount').value);
    var date = $('recv-date').value;
    var accountId = $('recv-account').value;

    if (isNaN(amount) || amount <= 0) { $('recv-error').textContent = 'Enter an amount more than 0.'; return; }
    if (amount > due + 0.005) { $('recv-error').textContent = 'Amount cannot be more than the unpaid total (' + money(due) + ').'; return; }
    if (!date) { $('recv-error').textContent = 'Choose the date.'; return; }
    if (date > localToday()) { $('recv-error').textContent = 'Date cannot be in the future.'; return; }
    if (!accountId) { $('recv-error').textContent = 'Choose where the money was received.'; return; }


    $('recv-save').disabled = true;

    sendJson('POST', '/customers/' + c.id + '/receive', {
        amount: round2(amount),
        date: date,
        account_id: Number(accountId),
        reference: $('recv-ref').value.trim()
    })
        .then(function () {
            closeReceive();
            toast('Payment of ' + money(amount) + ' received');
            loadCustomers();
        })
        .catch(function (err) {
            $('recv-error').textContent = err.message || 'Could not save the payment.';
        })
        .then(function () { $('recv-save').disabled = false; });
}

$('recv-save').addEventListener('click', saveReceive);
$('recv-close').addEventListener('click', closeReceive);
$('recv-cancel').addEventListener('click', closeReceive);
$('recv-account').addEventListener('change', toggleRecvMethod);
recvModal.addEventListener('click', function (e) { if (e.target === recvModal) closeReceive(); });
        

// ---------- Statement: first it is shown like an invoice, printing is a separate button ----------
var STATEMENT_CSS =
    '.st-doc{background:#fff;color:#0f172a;padding:28px;font-family:"Segoe UI",Arial,sans-serif;font-size:13px;line-height:1.5;border-radius:8px;}' +
    '.st-doc .st-top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:2px solid #0f766e;padding-bottom:14px;margin-bottom:18px;}' +
    '.st-doc .st-co{font-size:20px;font-weight:700;color:#0f766e;}' +
    '.st-doc .st-main{font-weight:600;color:#0f172a;}' +
    '.st-doc .st-sub{color:#64748b;font-size:11.5px;margin-top:2px;line-height:1.4;}' +
    '.st-doc .st-dc{font-size:10px;font-weight:600;color:#64748b;margin-left:4px;letter-spacing:.3px;}' +
    '.st-doc .st-small{color:#64748b;font-size:12px;line-height:1.6;}' +
    '.st-doc .st-title{font-size:22px;font-weight:700;letter-spacing:2px;text-align:right;}' +
    '.st-doc .st-cust{background:#f1f5f9;border-radius:8px;padding:12px 14px;margin-bottom:16px;line-height:1.6;}' +
    '.st-doc table{width:100%;border-collapse:collapse;}' +
    '.st-doc th{background:#0f766e;color:#fff;text-align:left;padding:8px;font-size:12px;}' +
    '.st-doc td{padding:8px;border-bottom:1px solid #e2e8f0;}' +
    '.st-doc .r{text-align:right;}' +
    '.st-doc .st-close{margin-top:16px;text-align:right;font-size:15px;}' +
    '.st-doc .st-note{margin-top:22px;color:#94a3b8;font-size:11px;text-align:center;}' +
    '.st-scroll{max-height:62vh;overflow:auto;border:1px solid var(--border,#e2e8f0);border-radius:10px;margin-bottom:6px;}';

var stStyle = document.createElement('style');
stStyle.textContent = STATEMENT_CSS;
document.head.appendChild(stStyle);

var stModal = document.createElement('div');
stModal.className = 'modal-back';
stModal.innerHTML =
    '<div class="modal-box" style="max-width:800px;width:94%;">' +
        '<div class="modal-top"><h3>Statement</h3>' +
            '<button class="icon-x" id="st-close"><i class="fa-solid fa-xmark"></i></button></div>' +
        '<div id="st-filter" style="margin-bottom:12px;"></div>' +
        '<div class="st-scroll" id="st-body"></div>' +
        '<div class="modal-foot">' +
            '<button class="btn-ghost" id="st-cancel">Close</button>' +
            '<button class="btn-main" id="st-print"><i class="fa-solid fa-print"></i> Print</button>' +
        '</div>' +
    '</div>';
document.body.appendChild(stModal);

var stCurrent = null; // the statement that is open: { html, title }

function closeStatement() { stModal.classList.remove('show'); }

// Statement ke upar sirf From - To (alag popup nahi). Date badalte hi statement dobara banta hai.
stFilter = DateFilter.create({
    mount: $('st-filter'),
    noun: 'entries',
    onChange: function () {
        renderStatement();
        DateFilter.animateRows($('st-body').querySelector('tbody'));
    }
});

function inStatementRange(e, range) {
    if (range.from && e.date < range.from) { return false; }
    if (range.to && e.date > range.to) { return false; }
    return true;
}

function statementRow(date, desc, debit, credit, running, sub) {
    // Amount ke sath chhota Dr / Cr: Dr = customer ne dena hai, Cr = customer ko wapas dena hai
    var dc = function (label) { return '<span class="st-dc">' + label + '</span>'; };
    var bal = money(Math.abs(running)) + (running > 0 ? dc('Dr') : (running < 0 ? dc('Cr') : ''));

    return '<tr><td>' + esc(fd(date)) + '</td><td><div class="st-main">' + esc(desc) + '</div>' +
        (sub ? '<div class="st-sub">' + esc(sub) + '</div>' : '') + '</td>' +
        '<td class="r">' + (debit ? money(debit) + dc('Dr') : '-') + '</td>' +
        '<td class="r">' + (credit ? money(credit) + dc('Cr') : '-') + '</td>' +
        '<td class="r">' + bal + '</td></tr>';
}

// range khali ho to poora statement, warna sirf chuni hui From - To ki entries
// Tareekh Settings ke date format mein
function fd(s) { return typeof formatDate === 'function' ? formatDate(s) : s; }

// Company ki chhoti lines: address, phone / WhatsApp, email / website, registration number
function contactLines(co) {
    var lines = [];
    if (co.address) { lines.push(esc(co.address)); }

    var l2 = [];
    var phone = co.contact_phone || co.phone;
    if (phone) { l2.push(esc(phone)); }
    if (co.whatsapp) { l2.push('WhatsApp ' + esc(co.whatsapp)); }
    if (l2.length) { lines.push(l2.join(' &middot; ')); }

    var l3 = [];
    var mail = co.contact_email || co.email;
    if (mail) { l3.push(esc(mail)); }
    if (co.website) { l3.push(esc(co.website)); }
    if (l3.length) { lines.push(l3.join(' &middot; ')); }

    if (co.registration_number) { lines.push('Reg # ' + esc(co.registration_number)); }

    return lines.join('<br>');
}

function statementHtml(c, co, range) {
    range = range || {};
    var running = c.opening;
    var rows = '';
    var shown = 0, totalDebit = 0, totalCredit = 0;

    if (range.from) {
        // Range se pehle ka hisaab "Balance brought forward" ban jata hai
        c.ledger.forEach(function (e) { if (e.date < range.from) { running += e.debit - e.credit; } });
        rows += statementRow(range.from, 'Balance brought forward', 0, 0, running);
    } else if (c.opening !== 0) {
        rows += statementRow('-', 'Opening balance', 0, 0, running);
    }

    c.ledger.forEach(function (e) {
        if (!inStatementRange(e, range)) { return; }
        running += e.debit - e.credit;
        totalDebit += e.debit;
        totalCredit += e.credit;
        shown++;
        rows += statementRow(e.date, e.title || e.desc, e.debit, e.credit, running, e.detail);
    });

    if (!shown) {
        rows += '<tr><td colspan="5" style="text-align:center;color:#94a3b8;padding:18px;">' +
            (range.from || range.to ? 'No entries in this period.' : 'No entries yet.') + '</td></tr>';
    }

    var closing = running > 0 ? 'Balance due from customer: <b>' + money(running) + '</b>'
        : (running < 0 ? 'We owe the customer: <b>' + money(running) + '</b>' : 'Account is clear: <b>' + money(0) + '</b>');

    var hasRange = range.mode && range.mode !== 'all';

    return '<div class="st-doc">' +
        '<div class="st-top">' +
            '<div><div class="st-co">' + esc(co.name || 'Your Company') + '</div>' +
                '<div class="st-small">' + contactLines(co) + '</div></div>' +
            '<div><div class="st-title">STATEMENT</div>' +
                '<div class="st-small" style="text-align:right;">Date: ' + fd(localToday()) + '</div>' +
                (hasRange ? '<div class="st-small" style="text-align:right;"><b>Period: ' + esc(range.label) + '</b></div>' : '') +
            '</div>' +
        '</div>' +
        '<div class="st-cust"><b>' + esc(c.name) + '</b><br>' +
            esc(c.phone) + (c.city ? ' - ' + esc(c.city) : '') +
            (c.address ? '<br>' + esc(c.address) : '') + '</div>' +
        '<table><thead><tr><th>Date</th><th>Details</th><th class="r">Debit</th><th class="r">Credit</th><th class="r">Balance</th></tr></thead>' +
            '<tbody>' + rows + '</tbody></table>' +
        '<div style="margin-top:12px;text-align:right;color:#64748b;font-size:12px;">Total debit: <b>' + money(totalDebit) + '</b> &nbsp;|&nbsp; Total credit: <b>' + money(totalCredit) + '</b></div>' +
        '<div class="st-close">' + closing + '</div>' +
    '</div>';
}

// Statement ko chuni hui date range ke hisaab se screen par dikhata hai
function renderStatement() {
    if (!stCustomer) { return; }

    var r = stFilter.getRange();

    stCurrent = {
        html: statementHtml(stCustomer, stCompany, r),
        title: 'Statement - ' + stCustomer.name + (r.mode !== 'all' ? ' (' + r.label + ')' : '')
    };
    $('st-body').innerHTML = stCurrent.html;
}

// Step 1: only show the statement on the screen
function showStatement(c) {
    fetch('/company/info', { headers: { 'Accept': 'application/json' } })
        .then(function (res) { return res.json(); })
        .catch(function () { return {}; })
        .then(function (co) {
            stCustomer = c;
            stCompany = co || {};
            stFilter.clear(true); // har baar naya statement poori date range se shuru hota hai
            renderStatement();
            stModal.classList.add('show');
        });
}

// Step 2: print only when the Print button is clicked
function printStatementNow() {
    if (!stCurrent) { return; }

    var frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
    document.body.appendChild(frame);

    var doc = frame.contentWindow.document;
    doc.open();
    doc.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(stCurrent.title) + '</title>' +
        '<style>body{margin:0;}' + STATEMENT_CSS + '@media print{.st-doc{padding:10px;}}</style></head><body>' +
        stCurrent.html + '</body></html>');
    doc.close();

    setTimeout(function () {
        frame.contentWindow.focus();
        frame.contentWindow.print();
        setTimeout(function () { document.body.removeChild(frame); }, 1500);
    }, 300);
}

$('st-print').addEventListener('click', printStatementNow);
$('st-close').addEventListener('click', closeStatement);
$('st-cancel').addEventListener('click', closeStatement);
stModal.addEventListener('click', function (e) { if (e.target === stModal) closeStatement(); });

// ---------- Buttons and clicks ----------
// ---------- Opening Balance Type ka dropdown ----------
var typePicker = SelectPicker.create({
    options: [
        { value: 'receivable', label: 'Receivable', note: 'Customer owes us', icon: 'fa-solid fa-hand-holding-dollar' },
        { value: 'payable', label: 'Payable', note: 'We owe customer', icon: 'fa-solid fa-wallet' }
    ],
    value: 'receivable'
});
$('f-type-box').appendChild(typePicker.el);

// ---------- Party Type: Customer ya Customer + Vendor ----------
var partyPicker = SelectPicker.create({
    options: [
        { value: 'customer', label: 'Customer', note: 'We sell to them', icon: 'fa-solid fa-user' },
        { value: 'both', label: 'Customer & Vendor', note: 'We sell and buy', icon: 'fa-solid fa-right-left' }
    ],
    value: 'customer'
});
$('f-party-box').appendChild(partyPicker.el);
$('cust-body').addEventListener('click', function (e) {
    var row = e.target.closest('tr');
    if (!row) return;
    var id = parseInt(row.dataset.id, 10);

    var btn = e.target.closest('button.act');
    if (btn) {
        if (menuId === id && menu.style.display === 'block') closeMenu();
        else openMenu(btn, findCustomer(id));
        return;
    }
    openPanel(id);
});

$('panel').addEventListener('click', function (e) {
    if (e.target.closest('#panel-close')) closePanel();
    var tab = e.target.closest('.p-tab');
    if (tab) showTab(tab.dataset.pane);
    var pa = e.target.closest('[data-pact]');
    if (pa) runAction(pa.dataset.pact, findCustomer(openId));
});

$('overlay').addEventListener('click', closePanel);
$('open-add').addEventListener('click', function () { openModal(); });
$('empty-add').addEventListener('click', function () { openModal(); });
$('modal-close').addEventListener('click', closeModal);
$('modal-cancel').addEventListener('click', closeModal);
$('modal-save').addEventListener('click', saveCustomer);
$('modal').addEventListener('click', function (e) { if (e.target === $('modal')) closeModal(); });
$('search-box').addEventListener('input', renderTable);

// Status box: All / Receivable / Payable / Inactive
statusBox = FilterSelect.create({
    mount: $('cust-status'),
    allLabel: 'All status',
    options: [
        { value: 'all', label: 'All' },
        { value: 'receivable', label: 'Receivable' },
        { value: 'payable', label: 'Payable' },
        { value: 'inactive', label: 'Inactive' }
    ],
    onChange: function (v) {
        currentFilter = v;
        renderTable();
        DateFilter.animateRows($('cust-body'));
    }
});

document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeMenu(); closeModal(); closeReceive(); closeStatement(); closePanel(); }
});

function loadCustomers() {
    fetch('/customers/list')
        .then(function (res) { return res.json(); })
        .then(function (data) {
            customers = data;
            renderAll();
        });
}

loadCustomers();