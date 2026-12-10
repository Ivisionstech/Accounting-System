/* Point of Sale */
(function () {
    'use strict';

    function $(id) { return document.getElementById(id); }
    function esc(t) {
        return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function round2(n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; }
    function money(n) { return formatMoney(Number(n) || 0); }
    function num(v) { var n = parseFloat(v); return isNaN(n) || n < 0 ? 0 : n; }
    function qtyText(n) { return String(Math.round(n * 1000) / 1000); }
    function pad(n) { return n < 10 ? '0' + n : String(n); }
    function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
    function today() { return ymd(new Date()); }
    function inDays(n) { var d = new Date(); d.setDate(d.getDate() + n); return ymd(d); }

    var HELD_KEY = 'pos_held_sales';

    var products = [];
    var customers = [];
    var accounts = [];
    var canVoid = false;
    var company = {};

    var cart = [];                 // [{ id, qty }]
    var customerId = null;         // null = Walk-in
    var customerInfo = null;       // { balance, limit } (server se)
    var category = 'All';
    var query = '';
    var discType = 'amount';
    var payLines = [];             // [{ select, input }]
    var lastReceipt = null;
    var lastChange = 0;
    var saving = false;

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

    var toastTimer = null;
    function toast(msg, type) {
        var t = $('posToast');
        t.textContent = msg;
        t.className = 'vd-toast show' + (type === 'err' ? ' error' : '');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { t.className = 'vd-toast'; }, 2800);
    }

    function openModal(id) { $(id).classList.add('open'); }
    function closeModal(id) { $(id).classList.remove('open'); }

    function product(id) {
        return products.filter(function (p) { return p.id === id; })[0] || null;
    }

    // ---------- Hisab (server ke formula ke mutabiq) ----------
    function calc() {
        var sub = 0;
        cart.forEach(function (l) { var p = product(l.id); if (p) { sub += l.qty * p.price; } });
        sub = round2(sub);

        var v = num($('posDisc').value);
        var disc = discType === 'percent' ? sub * Math.min(v, 100) / 100 : v;
        disc = round2(Math.min(disc, sub));

        var tax = Math.min(num($('posTax').value), 100);
        var total = round2((sub - disc) * (1 + tax / 100));

        return { sub: sub, disc: disc, tax: tax, total: total };
    }

    // ---------- Products ki grid ----------
    function renderCats() {
        var names = ['All'];
        products.forEach(function (p) { if (names.indexOf(p.category) === -1) { names.push(p.category); } });
        $('posCats').innerHTML = names.map(function (c) {
            return '<button type="button" class="pos-cat' + (c === category ? ' active' : '') + '" data-c="' + esc(c) + '">' + esc(c) + '</button>';
        }).join('');
    }

    function visibleProducts() {
        var q = query.trim().toLowerCase();
        return products.filter(function (p) {
            if (category !== 'All' && p.category !== category) { return false; }
            if (!q) { return true; }
            return (p.name + ' ' + p.sku).toLowerCase().indexOf(q) !== -1;
        });
    }

    function inCart(id) {
        var l = cart.filter(function (x) { return x.id === id; })[0];
        return l ? l.qty : 0;
    }

    function renderGrid() {
        var list = visibleProducts();

        if (!products.length) {
            $('posGrid').innerHTML = '<div class="pos-empty"><i class="fa-solid fa-box-open"></i>No active products. Add products in Inventory first.</div>';
            return;
        }
        if (!list.length) {
            $('posGrid').innerHTML = '<div class="pos-empty"><i class="fa-solid fa-magnifying-glass"></i>No product found</div>';
            return;
        }

        $('posGrid').innerHTML = list.map(function (p) {
            var left = p.stock - inCart(p.id);
            var out = p.stock <= 0;
            var low = !out && p.reorder > 0 && p.stock <= p.reorder;
            var inC = inCart(p.id);

            return '<button type="button" class="pos-card' + (out ? ' out' : '') + '" data-id="' + p.id + '"' + (out ? ' disabled' : '') + '>' +
                '<span class="pos-img">' + (p.image ? '<img src="' + esc(p.image) + '" alt="">' : esc(String(p.name).charAt(0).toUpperCase())) +
                (inC ? '<em class="pos-inc">' + qtyText(inC) + '</em>' : '') + '</span>' +
                '<span class="pos-name">' + esc(p.name) + '</span>' +
                '<span class="pos-price">' + money(p.price) + '</span>' +
                '<span class="pos-stock' + (out ? ' out' : (low ? ' low' : '')) + '">' + (out ? 'Out of stock' : qtyText(Math.max(left, 0)) + ' ' + esc(p.unit) + ' left') + '</span>' +
                '</button>';
        }).join('');
    }

    // ---------- Cart ----------
    function addToCart(id, qty) {
        var p = product(id);
        if (!p) { return; }
        qty = qty || 1;

        if (p.stock <= 0) { toast(p.name + ' is out of stock', 'err'); return; }

        var line = cart.filter(function (l) { return l.id === id; })[0];
        var next = (line ? line.qty : 0) + qty;

        if (next > p.stock) {
            next = p.stock;
            toast('Only ' + qtyText(p.stock) + ' ' + p.unit + ' of ' + p.name + ' in stock', 'err');
        }

        if (line) { line.qty = next; } else { cart.push({ id: id, qty: next }); }
        renderAll();
    }

    function setQty(id, qty) {
        var p = product(id);
        var line = cart.filter(function (l) { return l.id === id; })[0];
        if (!p || !line) { return; }

        if (!(qty > 0)) { cart = cart.filter(function (l) { return l.id !== id; }); renderAll(); return; }

        if (qty > p.stock) {
            qty = p.stock;
            toast('Only ' + qtyText(p.stock) + ' ' + p.unit + ' of ' + p.name + ' in stock', 'err');
        }

        line.qty = Math.round(qty * 1000) / 1000;
        renderAll();
    }

    function renderCart() {
        var box = $('posCart');

        if (!cart.length) {
            box.innerHTML = '<div class="pos-cart-empty"><i class="fa-solid fa-basket-shopping"></i><b>Cart is empty</b><small>Tap a product or scan its barcode</small></div>';
            return;
        }

        box.innerHTML = cart.map(function (l) {
            var p = product(l.id);
            if (!p) { return ''; }
            return '<div class="pos-line" data-id="' + l.id + '">' +
                '<div class="pos-line-main"><b>' + esc(p.name) + '</b><small>' + money(p.price) + ' / ' + esc(p.unit) + '</small></div>' +
                '<div class="pos-qty">' +
                    '<button type="button" data-a="dec" aria-label="Less"><i class="fa-solid fa-minus"></i></button>' +
                    '<input type="number" min="0" step="any" value="' + qtyText(l.qty) + '" data-a="qty">' +
                    '<button type="button" data-a="inc" aria-label="More"><i class="fa-solid fa-plus"></i></button>' +
                '</div>' +
                '<div class="pos-line-total">' + money(round2(l.qty * p.price)) + '</div>' +
                '<button type="button" class="pos-line-x" data-a="del" aria-label="Remove"><i class="fa-solid fa-xmark"></i></button>' +
                '</div>';
        }).join('');
    }

    function renderTotals() {
        var c = calc();
        $('posSub').textContent = money(c.sub);
        $('posTotal').textContent = money(c.total);
        $('posPayText').textContent = 'Pay ' + money(c.total);
        $('posPay').disabled = !cart.length || c.total <= 0;
        $('posHold').disabled = !cart.length;
        $('posClear').disabled = !cart.length;
    }

    function renderAll() {
        renderGrid();
        renderCart();
        renderTotals();
    }

    // ---------- Customer ----------
    var customerPicker = CustomerPicker.create({
        noun: 'customer',
        customers: function () { return customers; },
        onSelect: function (c) { setCustomer(c.id); }
    });
    $('posCustHost').appendChild(customerPicker.el);

    function relabelWalkin() {
        var ph = customerPicker.el.querySelector('.pp-placeholder');
        if (ph) { ph.textContent = 'Walk-in Customer'; }
    }

    function setCustomer(id) {
        customerId = id;
        customerInfo = null;
        $('posCustX').hidden = !id;

        if (!id) {
            customerPicker.clear();
            relabelWalkin();
            $('posCustInfo').innerHTML = '<span class="pos-hint"><i class="fa-solid fa-circle-info"></i> Walk-in customers pay in full. Choose a customer to sell on credit.</span>';
            return;
        }

        customerPicker.set(id);
        $('posCustInfo').innerHTML = '<span class="pos-hint">Loading...</span>';

        api('GET', '/pos/customer/' + id).then(function (d) {
            if (customerId !== id) { return; }
            customerInfo = d;
            var owes = d.balance > 0 ? money(d.balance) + ' to receive' : (d.balance < 0 ? money(Math.abs(d.balance)) + ' advance' : 'Settled');
            $('posCustInfo').innerHTML = '<span class="pos-hint"><i class="fa-solid fa-wallet"></i> Balance: <b>' + esc(owes) + '</b>' +
                (d.limit > 0 ? ' &middot; Limit ' + esc(money(d.limit)) : ' &middot; No limit') + '</span>';
        }).catch(function () { $('posCustInfo').innerHTML = ''; });
    }

    // ---------- Search / Scan ----------
    function onSearchEnter() {
        var q = query.trim().toLowerCase();
        if (!q) { return; }

        var exact = products.filter(function (p) { return p.sku && p.sku.toLowerCase() === q; })[0];
        var list = visibleProducts();
        var pick = exact || (list.length === 1 ? list[0] : null);

        if (!pick) { toast(list.length ? 'Tap the product you want' : 'No product found', 'err'); return; }

        addToCart(pick.id, 1);
        query = '';
        $('posSearch').value = '';
        renderGrid();
    }

    // ---------- Payment ----------
    function cashAccount() {
        return accounts.filter(function (a) { return a.type === 'cash'; })[0] || accounts[0] || null;
    }

    function accountsOf(type) {
        return accounts.filter(function (a) { return type === 'cash' ? a.type === 'cash' : a.type !== 'cash'; });
    }

    // Cash ya Bank chunne par neeche ka account list usi qism ka ho jata hai
    function setHow(line, type, accountId) {
        var list = accountsOf(type);
        if (!list.length) { toast('No active ' + (type === 'cash' ? 'Cash' : 'Bank') + ' account found', 'err'); return; }

        var pick = list.filter(function (a) { return String(a.id) === String(accountId); })[0] || list[0];
        AccountPicker.fill(line.select, list);
        line.select.value = String(pick.id);
        if (line.select._sp) { line.select._sp.set(String(pick.id)); }
        line.type = type;

        Array.prototype.forEach.call(line.row.querySelectorAll('.pay-how button'), function (b) {
            b.classList.toggle('on', b.getAttribute('data-t') === type);
        });
        updatePay();
    }

    function addPayLine(accountId, amount) {
        var row = document.createElement('div');
        row.className = 'pay-line';
        row.innerHTML = '<div class="pay-how" role="group" aria-label="Paid by">' +
                '<button type="button" data-t="cash"><i class="fa-solid fa-money-bill-wave"></i> Cash</button>' +
                '<button type="button" data-t="bank"><i class="fa-solid fa-building-columns"></i> Bank</button></div>' +
            '<div class="pay-acc"><select></select></div>' +
            '<div class="pay-amt"><span class="cur-sym">Rs</span><input type="number" min="0" step="any" placeholder="0"></div>';
        $('payLines').appendChild(row);

        var select = row.querySelector('select');
        var input = row.querySelector('input');
        var line = { row: row, select: select, input: input, type: 'cash' };
        payLines.push(line);

        var acc = accounts.filter(function (a) { return String(a.id) === String(accountId); })[0] || cashAccount();
        var type = acc && acc.type !== 'cash' ? 'bank' : 'cash';
        if (!accountsOf('bank').length) { row.querySelector('[data-t="bank"]').disabled = true; }
        if (!accountsOf('cash').length) { row.querySelector('[data-t="cash"]').disabled = true; }
        setHow(line, type, acc ? acc.id : null);
        input.value = amount ? String(amount) : '';

        select.addEventListener('change', updatePay);
        input.addEventListener('input', updatePay);
        row.querySelector('.pay-how').addEventListener('click', function (e) {
            var b = e.target.closest('button[data-t]');
            if (!b || b.disabled || b.getAttribute('data-t') === line.type) { return; }
            setHow(line, b.getAttribute('data-t'), null);
        });

        if (typeof applyCurrency === 'function') { applyCurrency(); }
        return line;
    }

    function statusLabel(s) { return { paid: 'Paid', partial: 'Partial', unpaid: 'Unpaid' }[String(s).toLowerCase()] || s; }
    function statusChip(s) { var k = String(s || '').toLowerCase(); return '<span class="st-chip st-' + esc(k) + '">' + esc(statusLabel(k)) + '</span>'; }
    function payLabel(p) { return p.method === 'Bank' && p.account ? 'Bank - ' + p.account : (p.method || p.account); }

    function isCash(line) { return AccountPicker.isCash(line.select); }

    // Paisa kitna laga, change kitna, udhaar kitna
    function payResult() {
        var c = calc();
        var cashIn = 0, other = 0;

        payLines.forEach(function (l) {
            var v = num(l.input.value);
            if (isCash(l)) { cashIn += v; } else { other += v; }
        });

        cashIn = round2(cashIn); other = round2(other);

        var over = other > c.total + 0.004;
        var cashApplied = over ? 0 : round2(Math.min(cashIn, c.total - other));
        var change = round2(cashIn - cashApplied);
        var applied = round2(cashApplied + (over ? 0 : other));
        var remaining = round2(c.total - applied);

        return { total: c.total, cashIn: cashIn, other: other, over: over, cashApplied: cashApplied, change: change, applied: applied, remaining: remaining, received: round2(cashIn + other) };
    }

    function updatePay() {
        var r = payResult();
        var walkin = !customerId;

        $('payRecv').textContent = money(r.received);
        $('payChangeRow').hidden = r.change <= 0;
        $('payChange').textContent = money(r.change);
        $('payCreditRow').hidden = r.remaining <= 0.004 || walkin;
        $('payRemain').textContent = money(r.remaining);
        $('payCreditBox').hidden = walkin || r.remaining <= 0.004;
        $('payCredit').hidden = walkin;

        var msg = '';
        if (r.over) { msg = 'Bank/other payments are more than the bill.'; }
        else if (walkin && r.remaining > 0.004) { msg = 'Walk-in customers must pay in full. Still to pay: ' + money(r.remaining) + '.'; }

        // Udhaar ka note: balance aur limit
        if (!walkin && r.remaining > 0.004 && customerInfo) {
            var after = round2(customerInfo.balance + r.remaining);
            var over = customerInfo.limit > 0 && after > customerInfo.limit + 0.004;
            $('payCreditNote').className = 'pay-credit-note' + (over ? ' bad' : '');
            $('payCreditNote').textContent = 'Balance after this sale: ' + money(after) + (customerInfo.limit > 0 ? ' (limit ' + money(customerInfo.limit) + ')' : '');
            if (over && !msg) { msg = 'This would go over the credit limit.'; }
        }

        // Payment status: Paid / Partial / Unpaid
        var st = r.remaining <= 0.004 ? 'paid' : (r.applied > 0.004 ? 'partial' : 'unpaid');
        $('payStatus').innerHTML = '<span class="st-chip st-' + st + '">' + statusLabel(st) + '</span>' +
            (st === 'partial' ? '<small>' + esc(money(r.applied)) + ' received, ' + esc(money(r.remaining)) + ' due</small>' : '') +
            (st === 'unpaid' ? '<small>Nothing received, full ' + esc(money(r.remaining)) + ' on credit</small>' : '');

        $('payError').textContent = msg;
        $('payDone').disabled = !!msg || saving;
    }

    function openPay() {
        if (!cart.length) { return; }
        var c = calc();
        if (c.total <= 0) { toast('Total must be more than 0', 'err'); return; }
        if (!accounts.length) { toast('No active Cash or Bank account found', 'err'); return; }

        $('payLines').innerHTML = '';
        payLines = [];
        var cash = cashAccount();
        addPayLine(cash ? cash.id : null, customerId ? '' : c.total);

        $('payWho').textContent = customerId ? ((customers.filter(function (x) { return x.id === customerId; })[0] || {}).name || 'Customer') : 'Walk-in Customer';
        $('payTotal').textContent = money(c.total);
        $('payDue').value = inDays(7);
        $('payDue').min = today();
        $('payError').textContent = '';
        updatePay();
        openModal('payModal');
        setTimeout(function () { if (payLines[0]) { payLines[0].input.focus(); payLines[0].input.select(); } }, 60);
    }

    function completeSale() {
        if (saving) { return; }
        var r = payResult();
        var c = calc();

        // Cash ki lines mein sirf lagi hui rakam (change nikal kar)
        var left = r.cashApplied;
        var payments = [];

        payLines.forEach(function (l) {
            var v = num(l.input.value);
            if (v <= 0) { return; }

            if (isCash(l)) {
                var take = round2(Math.min(v, left));
                left = round2(left - take);
                if (take > 0) { payments.push({ account_id: parseInt(l.select.value, 10), amount: take }); }
            } else {
                payments.push({ account_id: parseInt(l.select.value, 10), amount: round2(v) });
            }
        });

        var body = {
            items: cart.map(function (l) { return { product_id: l.id, qty: l.qty }; }),
            discount: c.disc,
            tax: c.tax,
            payments: payments
        };
        if (customerId) { body.customer_id = customerId; }
        if (r.remaining > 0.004) { body.due = $('payDue').value || inDays(7); }

        saving = true;
        $('payDone').disabled = true;

        api('POST', '/pos/sales', body)
            .then(function (res) {
                lastReceipt = res.receipt;
                lastChange = r.change;
                closeModal('payModal');
                showReceipt(res.receipt, r.change);
                cart = [];
                $('posDisc').value = '';
                $('posTax').value = '';
                setCustomer(null);
                loadData().then(renderAll);
            })
            .catch(function (e) {
                var er = e.errors || {};
                var m = (er.items && er.items[0]) || (er.payments && er.payments[0]) || (er.discount && er.discount[0]) || (er.due && er.due[0]) || e.message;
                $('payError').textContent = m;
                toast(m, 'err');
            })
            .then(function () { saving = false; updatePay(); });
    }

    // ---------- Receipt ----------
    function receiptHtml(r, change) {
        var name = company.name || (window.APP_BRAND && window.APP_BRAND.title) || 'Store';
        var lines = r.items.map(function (i) {
            return '<tr><td>' + esc(i.name) + '<div class="rc-s">' + esc(qtyText(i.qty)) + ' x ' + esc(money(i.price)) + '</div></td><td class="rc-n">' + esc(money(i.total)) + '</td></tr>';
        }).join('');

        var pays = r.payments.map(function (p) {
            return '<div class="rc-row"><span>' + esc(payLabel(p)) + '</span><span>' + esc(money(p.amount)) + '</span></div>';
        }).join('');

        return '<div class="rc">' +
            '<div class="rc-head"><b>' + esc(name) + '</b>' +
            (company.address ? '<div>' + esc(company.address) + '</div>' : '') +
            (company.phone ? '<div>' + esc(company.phone) + '</div>' : '') + '</div>' +
            '<div class="rc-meta"><div class="rc-row"><span>Receipt</span><span>' + esc(r.no) + '</span></div>' +
            '<div class="rc-row"><span>Date</span><span>' + esc(r.date) + ' ' + esc(r.time) + '</span></div>' +
            '<div class="rc-row"><span>Customer</span><span>' + esc(r.customer) + '</span></div>' +
            (r.cashier ? '<div class="rc-row"><span>Cashier</span><span>' + esc(r.cashier) + '</span></div>' : '') +
            (r.status ? '<div class="rc-row"><span>Status</span><span class="rc-st rc-st-' + esc(String(r.status).toLowerCase()) + '">' + esc(String(r.status).toUpperCase()) + '</span></div>' : '') + '</div>' +
            '<table class="rc-items">' + lines + '</table>' +
            '<div class="rc-tot">' +
            '<div class="rc-row"><span>Subtotal</span><span>' + esc(money(r.subtotal)) + '</span></div>' +
            (r.discount > 0 ? '<div class="rc-row"><span>Discount</span><span>-' + esc(money(r.discount)) + '</span></div>' : '') +
            (r.tax_percent > 0 ? '<div class="rc-row"><span>Tax ' + esc(qtyText(r.tax_percent)) + '%</span><span>' + esc(money(r.tax_amount)) + '</span></div>' : '') +
            '<div class="rc-row rc-big"><span>TOTAL</span><span>' + esc(money(r.total)) + '</span></div>' + pays +
            (change > 0 ? '<div class="rc-row"><span>Change</span><span>' + esc(money(change)) + '</span></div>' : '') +
            (r.balance > 0 ? '<div class="rc-row rc-due"><span>Balance due' + (r.due ? ' (' + esc(r.due) + ')' : '') + '</span><span>' + esc(money(r.balance)) + '</span></div>' : '') +
            '</div><div class="rc-foot">Thank you!</div></div>';
    }

    function showReceipt(r, change) {
        $('receiptBox').innerHTML = receiptHtml(r, change);
        openModal('receiptModal');
    }

    function printReceipt(r, change) {
        var w = window.open('', '_blank', 'width=380,height=640');
        if (!w) { toast('Allow pop-ups to print the receipt', 'err'); return; }

        var css = 'body{font-family:Consolas,Menlo,monospace;font-size:12px;color:#000;margin:0;padding:8px;width:280px}' +
            '.rc-head{text-align:center;margin-bottom:8px}.rc-head b{font-size:15px}' +
            '.rc-row{display:flex;justify-content:space-between;gap:8px;padding:1px 0}' +
            '.rc-meta{border-top:1px dashed #000;border-bottom:1px dashed #000;padding:6px 0;margin-bottom:6px}' +
            'table{width:100%;border-collapse:collapse}td{padding:3px 0;vertical-align:top}.rc-n{text-align:right;white-space:nowrap}.rc-s{font-size:11px;color:#444}' +
            '.rc-tot{border-top:1px dashed #000;margin-top:6px;padding-top:6px}.rc-big{font-size:14px;font-weight:bold;padding:4px 0}' +
            '.rc-st{font-weight:bold}.rc-due{font-weight:bold}.rc-foot{text-align:center;margin-top:10px;border-top:1px dashed #000;padding-top:6px}';

        w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(r.no) + '</title><style>' + css + '</style></head><body>' + receiptHtml(r, change) + '</body></html>');
        w.document.close();
        w.focus();
        setTimeout(function () { w.print(); }, 250);
    }

    // ---------- Hold / Recall ----------
    function getHeld() {
        try { return JSON.parse(localStorage.getItem(HELD_KEY) || '[]') || []; } catch (e) { return []; }
    }
    function saveHeld(list) {
        try { localStorage.setItem(HELD_KEY, JSON.stringify(list)); } catch (e) { toast('Could not save the held sale on this browser', 'err'); }
        $('posHeldCount').textContent = list.length;
        $('posHeldCount').classList.toggle('on', list.length > 0);
    }

    function holdCurrent(silent) {
        if (!cart.length) { return false; }
        var c = calc();
        var cust = customerId ? (customers.filter(function (x) { return x.id === customerId; })[0] || {}).name : '';
        var list = getHeld();
        var now = new Date();

        list.unshift({
            id: Date.now(),
            time: pad(now.getHours()) + ':' + pad(now.getMinutes()),
            label: cust || 'Walk-in',
            customerId: customerId,
            items: cart.map(function (l) { return { id: l.id, qty: l.qty }; }),
            discount: $('posDisc').value,
            discType: discType,
            tax: $('posTax').value,
            total: c.total
        });

        saveHeld(list.slice(0, 20));
        if (!silent) { toast('Sale put on hold'); }
        return true;
    }

    function clearCart() {
        cart = [];
        $('posDisc').value = '';
        $('posTax').value = '';
        setCustomer(null);
        renderAll();
    }

    function renderHeld() {
        var list = getHeld();
        $('heldList').innerHTML = list.length ? list.map(function (h) {
            var count = h.items.reduce(function (n, i) { return n + i.qty; }, 0);
            return '<div class="held-row" data-id="' + h.id + '"><span class="held-ic"><i class="fa-solid fa-pause"></i></span>' +
                '<div class="held-tx"><b>' + esc(h.label) + '</b><small>' + esc(h.time) + ' &middot; ' + esc(qtyText(count)) + ' items</small></div>' +
                '<b class="held-amt">' + esc(money(h.total)) + '</b>' +
                '<button type="button" class="vd-btn-primary" data-a="recall">Recall</button>' +
                '<button type="button" class="held-del" data-a="del" title="Delete"><i class="fa-regular fa-trash-can"></i></button></div>';
        }).join('') : '<div class="pos-empty"><i class="fa-solid fa-pause"></i>No held sales</div>';
    }

    function recall(id) {
        var list = getHeld();
        var h = list.filter(function (x) { return x.id === id; })[0];
        if (!h) { return; }

        holdCurrent(true);                         // abhi ka cart khona na pare
        list = getHeld().filter(function (x) { return x.id !== id; });
        saveHeld(list);

        var skipped = 0;
        cart = [];
        h.items.forEach(function (i) {
            var p = product(i.id);
            if (!p || p.stock <= 0) { skipped++; return; }
            cart.push({ id: i.id, qty: Math.min(i.qty, p.stock) });
        });

        $('posDisc').value = h.discount || '';
        $('posTax').value = h.tax || '';
        discType = h.discType || 'amount';
        discPicker.set(discType);
        setCustomer(h.customerId && customers.some(function (c) { return c.id === h.customerId; }) ? h.customerId : null);
        renderAll();
        closeModal('heldModal');
        toast(skipped ? 'Recalled. ' + skipped + ' item(s) are no longer available.' : 'Sale recalled');
    }

    // ---------- Aaj ki sales ----------
    function loadToday() {
        $('todayBox').innerHTML = '<div class="pos-empty">Loading...</div>';
        openModal('todayModal');

        api('GET', '/pos/today').then(function (d) {
            var t = d.totals;
            var cards = [
                ['Sales', t.count, 'fa-receipt'], ['Total', money(t.total), 'fa-coins'], ['Cash', money(t.cash), 'fa-money-bill-wave'],
                ['Bank', money(t.bank), 'fa-building-columns'], ['On credit', money(t.credit), 'fa-clock'], ['Items sold', qtyText(t.items), 'fa-box']
            ].map(function (c) {
                return '<div class="td-card"><i class="fa-solid ' + c[2] + '"></i><div><small>' + c[0] + '</small><b>' + esc(c[1]) + '</b></div></div>';
            }).join('');

            var top = d.top.length ? '<div class="td-top"><h4>Top products</h4>' + d.top.map(function (p) {
                return '<span class="td-chip">' + esc(p.name) + ' <b>' + esc(qtyText(p.qty)) + '</b></span>';
            }).join('') + '</div>' : '';

            var rows = d.sales.length ? d.sales.map(function (s) {
                return '<tr data-no="' + esc(s.no) + '"><td><b>' + esc(s.no) + '</b><div class="td-sub">' + esc(s.time) + '</div></td><td>' + esc(s.customer) + '</td>' +
                    '<td>' + esc(s.method) + '</td><td>' + statusChip(s.status) + '</td>' +
                    '<td class="td-n">' + esc(money(s.total)) + '</td><td class="td-n">' + (s.balance > 0 ? '<span class="td-due">' + esc(money(s.balance)) + '</span>' : '-') + '</td>' +
                    '<td class="td-act"><button type="button" class="vd-btn-ghost" data-a="print"><i class="fa-solid fa-print"></i></button>' +
                    (d.can_void ? '<button type="button" class="td-void" data-a="void" title="Cancel this sale"><i class="fa-solid fa-rotate-left"></i> Cancel</button>' : '') + '</td></tr>';
            }).join('') : '<tr><td colspan="7" class="pos-empty">No POS sales yet today</td></tr>';

            $('todayBox').innerHTML = '<div class="td-cards">' + cards + '</div>' + top +
                '<div class="td-wrap"><table class="td-table"><thead><tr><th>Receipt</th><th>Customer</th><th>Paid by</th><th>Status</th><th class="td-n">Total</th><th class="td-n">Due</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>';
        }).catch(function (e) { $('todayBox').innerHTML = '<div class="pos-empty">' + esc(e.message) + '</div>'; });
    }

    // ---------- Data ----------
    function loadData() {
        return api('GET', '/pos/data').then(function (d) {
            products = d.products;
            customers = d.customers;
            canVoid = d.can_void;
            renderCats();
        });
    }

    // ---------- Discount type (SelectPicker) ----------
    var discPicker = SelectPicker.create({
        noIcon: true,   // bohat chhota box hai, sirf Rs / % dikhao
        options: [{ value: 'amount', label: 'Rs' }, { value: 'percent', label: '%' }],
        value: 'amount',
        onChange: function (v) { discType = v; renderTotals(); }
    });
    $('posDiscType').appendChild(discPicker.el);

    // ---------- Events ----------
    $('posGrid').addEventListener('click', function (e) {
        var b = e.target.closest('.pos-card');
        if (b && !b.disabled) { addToCart(parseInt(b.getAttribute('data-id'), 10), 1); }
    });

    $('posCats').addEventListener('click', function (e) {
        var b = e.target.closest('.pos-cat');
        if (!b) { return; }
        category = b.getAttribute('data-c');
        renderCats(); renderGrid();
    });

    $('posSearch').addEventListener('input', function () { query = this.value; renderGrid(); });
    $('posSearch').addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); onSearchEnter(); }
        if (e.key === 'Escape') { this.value = ''; query = ''; renderGrid(); }
    });

    $('posCart').addEventListener('click', function (e) {
        var btn = e.target.closest('[data-a]');
        var row = e.target.closest('.pos-line');
        if (!btn || !row) { return; }
        var id = parseInt(row.getAttribute('data-id'), 10);
        var line = cart.filter(function (l) { return l.id === id; })[0];
        if (!line) { return; }
        var a = btn.getAttribute('data-a');
        if (a === 'inc') { setQty(id, line.qty + 1); }
        if (a === 'dec') { setQty(id, line.qty - 1); }
        if (a === 'del') { setQty(id, 0); }
    });
    $('posCart').addEventListener('change', function (e) {
        if (e.target.getAttribute('data-a') !== 'qty') { return; }
        setQty(parseInt(e.target.closest('.pos-line').getAttribute('data-id'), 10), parseFloat(e.target.value));
    });

    $('posDisc').addEventListener('input', renderTotals);
    $('posTax').addEventListener('input', renderTotals);
    $('posCustX').addEventListener('click', function () { setCustomer(null); });
    $('posPay').addEventListener('click', openPay);
    $('posHold').addEventListener('click', function () { if (holdCurrent(false)) { clearCart(); } });
    $('posClear').addEventListener('click', clearCart);
    $('posHeldBtn').addEventListener('click', function () { renderHeld(); openModal('heldModal'); });
    $('posTodayBtn').addEventListener('click', loadToday);

    $('payCredit').addEventListener('click', function () {
        payLines.forEach(function (l) { l.input.value = ''; });
        updatePay();
    });

    $('payDone').addEventListener('click', completeSale);
    $('receiptPrint').addEventListener('click', function () { if (lastReceipt) { printReceipt(lastReceipt, lastChange); } });
    $('receiptNew').addEventListener('click', function () { closeModal('receiptModal'); $('posSearch').focus(); });
    if ($('receiptInvoice')) {
        $('receiptInvoice').addEventListener('click', function () {
            if (lastReceipt) { window.open('/invoices?open=' + encodeURIComponent(lastReceipt.no), '_blank'); }
        });
    }

    $('heldList').addEventListener('click', function (e) {
        var btn = e.target.closest('[data-a]');
        var row = e.target.closest('.held-row');
        if (!btn || !row) { return; }
        var id = parseInt(row.getAttribute('data-id'), 10);
        if (btn.getAttribute('data-a') === 'recall') { recall(id); }
        if (btn.getAttribute('data-a') === 'del') { saveHeld(getHeld().filter(function (h) { return h.id !== id; })); renderHeld(); }
    });

    $('todayBox').addEventListener('click', function (e) {
        var btn = e.target.closest('[data-a]');
        var row = e.target.closest('tr[data-no]');
        if (!btn || !row) { return; }
        var no = row.getAttribute('data-no');

        if (btn.getAttribute('data-a') === 'print') {
            api('GET', '/pos/sales/' + encodeURIComponent(no)).then(function (r) { printReceipt(r, 0); }).catch(function (er) { toast(er.message, 'err'); });
        }

        if (btn.getAttribute('data-a') === 'void') {
            // Do tap: pehle "Sure?", phir cancel
            if (btn.getAttribute('data-sure') !== '1') {
                btn.setAttribute('data-sure', '1');
                btn.innerHTML = 'Sure?';
                setTimeout(function () { if (btn.parentNode) { btn.removeAttribute('data-sure'); btn.innerHTML = '<i class="fa-solid fa-rotate-left"></i> Cancel'; } }, 3500);
                return;
            }
            api('DELETE', '/pos/sales/' + encodeURIComponent(no))
                .then(function () { toast(no + ' cancelled'); loadData().then(function () { renderAll(); loadToday(); }); })
                .catch(function (er) { toast(er.message, 'err'); });
        }
    });

    document.addEventListener('click', function (e) {
        var closer = e.target.closest('[data-close]');
        if (closer) { closeModal(closer.getAttribute('data-close')); return; }
        if (e.target.classList && e.target.classList.contains('vd-modal-overlay')) { e.target.classList.remove('open'); }
    });

    document.addEventListener('keydown', function (e) {
        var anyOpen = document.querySelector('.vd-modal-overlay.open');

        if (e.key === 'Escape' && anyOpen) { anyOpen.classList.remove('open'); return; }
        if (e.key === 'F2') { e.preventDefault(); $('posSearch').focus(); $('posSearch').select(); }
        if (e.key === 'F4') { e.preventDefault(); customerPicker.el.click(); }
        if (e.key === 'F8') { e.preventDefault(); if (!anyOpen) { openPay(); } }
        if (e.key === 'F9') { e.preventDefault(); if (!anyOpen && holdCurrent(false)) { clearCart(); } }
        if (e.key === 'Enter' && $('payModal').classList.contains('open') && !$('payDone').disabled && e.target.tagName === 'INPUT') {
            e.preventDefault();
            completeSale();
        }
    });

    // ---------- Start ----------
    function start() {
        saveHeld(getHeld());
        if (typeof applyCurrency === 'function') { applyCurrency(); }
        relabelWalkin();
        setCustomer(null);
        renderAll();

        fetch('/company/info', { headers: { 'Accept': 'application/json' } })
            .then(function (r) { return r.ok ? r.json() : {}; }).then(function (c) { company = c || {}; }).catch(function () {});

        Promise.all([loadData(), AccountPicker.load()]).then(function (res) {
            accounts = res[1] || [];
            renderAll();
            $('posSearch').focus();
        }).catch(function (e) { toast(e.message || 'Could not load products', 'err'); });
    }

    start();
})();