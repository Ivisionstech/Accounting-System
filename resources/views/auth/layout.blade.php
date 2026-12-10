<!DOCTYPE html>
<html lang="en">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>@yield('title') - AccountPro</title>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap">
    <link rel="stylesheet" href="{{ asset('css/auth/auth.css') }}">
</head>

<body class="ax-body">
    <div class="ax-grid"></div>
    <div class="ax-glow g1"></div>
    <div class="ax-glow g2"></div>
    <div class="ax-glow g3"></div>
    <div class="ax-rain" id="axRain" aria-hidden="true"></div>

    <main class="ax-wrap">

        <!-- ===== Left: brand + 3D accounting scene ===== -->
        <section class="ax-art">
            <div class="ax-brand">
                <span class="ax-logo-chip"><img class="ax-logo" src="{{ asset('images/ivisionstech-logo.png') }}" alt="iVisionsTech" onerror="this.onerror=null;this.src='https://ivisionstech.com/wp-content/uploads/2024/02/cropped-ivt-black-logo-1-e1749545860631.webp'"></span>
            </div>

            <h2 class="ax-hero">Your books,<br><em>always balanced.</em></h2>
            <p class="ax-hero-sub">One place for <b class="ax-rot" id="axRot">Invoices</b>, with every entry on record.</p>

            <div class="ax-scene">
                <div class="ax-stage" id="axStage">

                    <div class="ax-aura"></div>

                    <!-- Asli 3D: khambon wala chart, jis par sikke rakhe hain -->
                    <div class="ax-world">
                        <div class="ax-plat"></div>
                        <div class="ax-bar" style="--x:-3;--h:70px;--i:0"><b class="f"></b><b class="bk"></b><b class="r"></b><b class="l"></b><b class="t"></b></div>
                        <div class="ax-bar" style="--x:-2;--h:110px;--i:1"><b class="f"></b><b class="bk"></b><b class="r"></b><b class="l"></b><b class="t"></b></div>
                        <div class="ax-bar" style="--x:-1;--h:90px;--i:2"><b class="f"></b><b class="bk"></b><b class="r"></b><b class="l"></b><b class="t"></b></div>
                        <div class="ax-bar" style="--x:0;--h:150px;--i:3"><b class="f"></b><b class="bk"></b><b class="r"></b><b class="l"></b><b class="t"></b></div>
                        <div class="ax-bar" style="--x:1;--h:130px;--i:4"><b class="f"></b><b class="bk"></b><b class="r"></b><b class="l"></b><b class="t"></b></div>
                        <div class="ax-bar" style="--x:2;--h:190px;--i:5"><b class="f"></b><b class="bk"></b><b class="r"></b><b class="l"></b><b class="t"></b></div>
                        <div class="ax-bar gold" style="--x:3;--h:240px;--i:6"><b class="f"></b><b class="bk"></b><b class="r"></b><b class="l"></b><b class="t"></b></div>

                        <div class="ax-topcoin" style="--x:3;--b:262px;--s:1"><div class="ax-stack"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><div class="ax-face">Rs</div></div></div>
                        <div class="ax-topcoin" style="--x:0;--b:172px;--s:.62"><div class="ax-stack"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><div class="ax-face">Rs</div></div></div>
                        <div class="ax-topcoin" style="--x:-2;--b:132px;--s:.5"><div class="ax-stack"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><div class="ax-face">Rs</div></div></div>
                    </div>

                    <!-- Invoice -->
                    <div class="ax-c ax-invoice" style="--z:120px;--d:0s">
                        <div class="ax-cardhead"><i class="fa-solid fa-file-invoice"></i> Invoice <span>#INV-0042</span></div>
                        <div class="ax-line w80"></div>
                        <div class="ax-line w60"></div>
                        <div class="ax-total"><small>Total</small><b>Rs 48,500</b></div>
                        <div class="ax-stamp">PAID</div>
                    </div>

                    <!-- Cash in hand -->
                    <div class="ax-c ax-cash" style="--z:110px;--d:-3s">
                        <div class="ax-cash-ic"><i class="fa-solid fa-wallet"></i></div>
                        <div><small>Cash in hand</small><b>Rs <span id="axCount" data-to="125000">0</span></b></div>
                    </div>

                    <!-- Debit = Credit -->
                    <div class="ax-c ax-bal" style="--z:140px;--d:-1.5s">
                        <span class="ax-bal-ic"><i class="fa-solid fa-scale-balanced"></i></span>
                        <div><small>Journal JV-0042</small><b>Debit = Credit <i class="fa-solid fa-circle-check"></i></b></div>
                    </div>

                    <span class="ax-chip c1"><i class="fa-solid fa-arrow-trend-up"></i> Profit +24%</span>
                    <span class="ax-chip c2"><i class="fa-solid fa-circle-check"></i> Books balanced</span>
                </div>
            </div>

            <ul class="ax-trust">
                <li><i class="fa-solid fa-shield-halved"></i> Role-based access</li>
                <li><i class="fa-solid fa-clock-rotate-left"></i> Every entry on record</li>
                <li><i class="fa-solid fa-bolt"></i> Live balances</li>
            </ul>
        </section>

        <!-- ===== Right: form ===== -->
        <section class="ax-formside">
            <div class="ax-shell">
                <div class="ax-mobile-brand"><img class="ax-logo" src="{{ asset('images/ivisionstech-logo.png') }}" alt="iVisionsTech" onerror="this.onerror=null;this.src='https://ivisionstech.com/wp-content/uploads/2024/02/cropped-ivt-black-logo-1-e1749545860631.webp'"></div>
                @yield('form')
            </div>
        </section>
    </main>

    <script>
        (function () {
            var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

            // 3D scene mouse ke saath hilta hai
            var stage = document.getElementById('axStage');
            if (stage && !still) {
                document.addEventListener('mousemove', function (e) {
                    var x = e.clientX / window.innerWidth - 0.5;
                    var y = e.clientY / window.innerHeight - 0.5;
                    stage.style.transform = 'rotateX(' + (-y * 10) + 'deg) rotateY(' + (x * 16) + 'deg)';
                });
            }

            // Peeche gir-ne wale accounting digits
            var rain = document.getElementById('axRain');
            if (rain && !still) {
                var marks = ['0', '1', '5', '8', '9', 'Rs', '%', '+', '=', '00'];
                for (var i = 0; i < 16; i++) {
                    var s = document.createElement('span');
                    s.textContent = marks[Math.floor(Math.random() * marks.length)];
                    s.style.left = (Math.random() * 100) + '%';
                    s.style.fontSize = (12 + Math.random() * 16) + 'px';
                    s.style.animationDuration = (14 + Math.random() * 16) + 's';
                    s.style.animationDelay = (-Math.random() * 26) + 's';
                    rain.appendChild(s);
                }
            }

            // Badalte lafz: Invoices, Stock, ...
            var rot = document.getElementById('axRot');
            if (rot && !still) {
                var words = ['Invoices', 'Stock', 'Day Book', 'Reports', 'Payments', 'Customers'];
                var n = 0;
                setInterval(function () {
                    rot.classList.add('out');
                    setTimeout(function () {
                        n = (n + 1) % words.length;
                        rot.textContent = words[n];
                        rot.classList.remove('out');
                    }, 350);
                }, 2400);
            }

            // Cash wala number ginti ki tarah chalta hai
            var cnt = document.getElementById('axCount');
            if (cnt) {
                var to = parseInt(cnt.getAttribute('data-to'), 10) || 0;
                if (still) { cnt.textContent = to.toLocaleString('en-IN'); }
                else {
                    var t0 = null;
                    (function step(ts) {
                        if (t0 === null) { t0 = ts; }
                        var p = Math.min((ts - t0) / 1800, 1);
                        cnt.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))).toLocaleString('en-IN');
                        if (p < 1) { requestAnimationFrame(step); }
                    })(performance.now());
                }
            }

            // Password dekhne wali aankh + Caps Lock ki yaad dehani
            document.querySelectorAll('.ax-input input[type="password"]').forEach(function (input) {
                input.classList.add('has-eye');
                var eye = document.createElement('button');
                eye.type = 'button';
                eye.className = 'ax-eye';
                eye.setAttribute('aria-label', 'Show or hide password');
                eye.innerHTML = '<i class="fa-regular fa-eye"></i>';
                eye.addEventListener('click', function () {
                    var show = input.type === 'password';
                    input.type = show ? 'text' : 'password';
                    eye.innerHTML = show ? '<i class="fa-regular fa-eye-slash"></i>' : '<i class="fa-regular fa-eye"></i>';
                });
                input.parentNode.appendChild(eye);

                var warn = document.createElement('small');
                warn.className = 'ax-caps';
                warn.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Caps Lock is on';
                input.closest('.ax-field').appendChild(warn);
                input.addEventListener('keyup', function (e) {
                    warn.classList.toggle('on', !!(e.getModifierState && e.getModifierState('CapsLock')));
                });
                input.addEventListener('blur', function () { warn.classList.remove('on'); });
            });

            // Naya password kitna mazboot hai
            var meter = document.getElementById('axStrength');
            var newPw = document.querySelector('input[autocomplete="new-password"]');
            if (meter && newPw) {
                newPw.addEventListener('input', function () {
                    var v = newPw.value, score = 0;
                    if (v.length >= 8) { score++; }
                    if (/[a-z]/.test(v) && /[A-Z]/.test(v)) { score++; }
                    if (/\d/.test(v)) { score++; }
                    if (/[^A-Za-z0-9]/.test(v) || v.length >= 12) { score++; }
                    if (v && score === 0) { score = 1; }
                    if (!v) { score = 0; }
                    meter.setAttribute('data-s', String(score));
                    meter.querySelector('b').textContent = ['', 'Weak', 'Okay', 'Good', 'Strong'][score];
                });
            }

            // Khali fields ki check aur loading
            var form = document.getElementById('authForm');
            if (form) {
                form.addEventListener('submit', function (e) {
                    var ok = true;
                    form.querySelectorAll('[data-required]').forEach(function (input) {
                        var wrap = input.closest('.ax-field');
                        var err = wrap.querySelector('.ax-err');
                        var bad = input.value.trim() === '';
                        wrap.querySelector('.ax-input').classList.toggle('bad', bad);
                        if (bad) { err.textContent = input.getAttribute('data-required'); ok = false; }
                        else if (!err.hasAttribute('data-server')) { err.textContent = ''; }
                    });
                    if (!ok) {
                        e.preventDefault();
                        form.classList.remove('shake');
                        void form.offsetWidth;
                        form.classList.add('shake');
                        return;
                    }
                    document.getElementById('authBtn').classList.add('loading');
                });
            }
        })();
    </script>
</body>

</html>