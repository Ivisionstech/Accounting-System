var pending = {};

// Brand settings saved in the database (sent by layout/app.blade.php)
var BRAND = window.APP_BRAND || {};

var themes = {
    emerald: ['#0f766e', '#10b981'],
    ocean: ['#1d4ed8', '#3b82f6'],
    purple: ['#6d28d9', '#8b5cf6'],
    sunset: ['#c2410c', '#f97316'],
    rose: ['#be123c', '#f43f5e'],
    sky: ['#0e7490', '#06b6d4']
};

var darkThemes = {
    emerald: ['#14b8a6', '#34d399'],
    ocean: ['#60a5fa', '#93c5fd'],
    purple: ['#a78bfa', '#c4b5fd'],
    sunset: ['#fb923c', '#fdba74'],
    rose: ['#fb7185', '#fda4af'],
    sky: ['#22d3ee', '#67e8f9']
};

var fonts = {
    segoe: '"Segoe UI", Arial, sans-serif',
    poppins: '"Poppins", sans-serif',
    roboto: '"Roboto", sans-serif',
    notoserif: '"Noto Serif", serif'
};

var currentThemeName = 'emerald';

// ---------- Custom color helpers ----------
function lighten(hex, amt) {
    var n = parseInt(hex.slice(1), 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.round(r + (255 - r) * amt);
    g = Math.round(g + (255 - g) * amt);
    b = Math.round(b + (255 - b) * amt);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

function setCustomTheme(color) {
    var light = lighten(color, 0.35);
    themes.custom = [color, light];
    darkThemes.custom = [color, light];
}

// ---------- Apply functions ----------
function applyTheme(name) {
    if (!themes[name]) name = 'emerald';
    currentThemeName = name;

    var isDark = document.documentElement.getAttribute('data-mode') === 'dark';
    var colors = isDark ? darkThemes[name] : themes[name];

    document.documentElement.style.setProperty('--main', colors[0]);
    document.documentElement.style.setProperty('--main-light', colors[1]);
}

function applyMode(mode) {
    if (mode === 'dark') {
        document.documentElement.setAttribute('data-mode', 'dark');
    } else {
        document.documentElement.removeAttribute('data-mode');
    }
    applyTheme(currentThemeName);
}

function applyFont(name) {
    if (!fonts[name]) name = 'segoe';
    document.documentElement.style.setProperty('--font', fonts[name]);
}

// ---------- Apply the saved settings as the page opens ----------
// Theme color, font, title, footer and logo come from the database (company-wide).
// Light / Dark mode stays in this browser, because it is a personal choice.
var savedCustom = BRAND.customColor;
if (savedCustom) setCustomTheme(savedCustom);

applyMode(localStorage.getItem('mode') || 'light');
applyTheme(BRAND.theme || 'emerald');
applyFont(BRAND.font || 'segoe');

// ---------- Settings page: Custom color Save button ----------
document.addEventListener('DOMContentLoaded', function () {
    var input = document.getElementById('customColor');
    var saveBtn = document.getElementById('saveColor');
    var msg = document.getElementById('colorMsg');
    if (!input || !saveBtn) return;

    if (savedCustom) input.value = savedCustom;

    saveBtn.addEventListener('click', function () {
        var value = input.value.trim();
        if (value.charAt(0) !== '#') value = '#' + value;

        if (!/^#[0-9a-fA-F]{6}$/.test(value)) {
            if (msg) { msg.textContent = 'Write code correctly #ff5500'; msg.className = 'color-msg error'; }
            return;
        }

        setCustomTheme(value);
        pending.customColor = value;
        pending.theme = 'custom';
        applyTheme('custom');
        input.value = value;
        if (msg) { msg.textContent = 'Preview on. Click Save Changes to keep it'; msg.className = 'color-msg ok'; }
    });
});

// Sidebar logo: Settings mein logo na ho to iVisionsTech ka logo dikhta hai
var DEFAULT_LOGO = '/images/ivisionstech-logo.png';
var DEFAULT_LOGO_FALLBACK = 'https://ivisionstech.com/wp-content/uploads/2024/02/cropped-ivt-black-logo-1-e1749545860631.webp';

function applySidebarLogo() {
    var img = document.getElementById('sidebarLogo');
    var icon = document.getElementById('sidebarIcon');
    if (!img || !icon) { return; }

    var title = document.getElementById('sidebarTitle');

    img.onerror = function () { img.onerror = null; img.src = DEFAULT_LOGO_FALLBACK; };
    img.src = BRAND.logo || DEFAULT_LOGO;
    img.style.display = 'block';
    icon.style.display = 'none';
    if (title) { title.style.display = 'none'; }   // logo ho to naam nahi dikhana
}

document.addEventListener('DOMContentLoaded', applySidebarLogo);

// Title: browser tab and sidebar name
function applyTitle() {
    var t = BRAND.title;
    if (!t) { return; }

    var parts = document.title.split(' - ');
    document.title = parts[0] + ' - ' + t;

    var h = document.getElementById('sidebarTitle');
    if (h) { h.textContent = t; }
}

document.addEventListener('DOMContentLoaded', applyTitle);

// Currency: one common function for the whole site
var currencySymbols = { PKR: 'Rs', USD: '$', AED: 'AED', SAR: 'SAR', EUR: '€' };

function appCurrency() {
    var s = window.APP_SETTINGS || {};
    return {
        code: s.currency || 'PKR',
        pos: s.symbolPosition || 'before'
    };
}

function formatMoney(amount) {
    var c = appCurrency();
    var sym = currencySymbols[c.code] || c.code;
    var amt = Number(amount).toLocaleString('en-US');
    return c.pos === 'before' ? sym + ' ' + amt : amt + ' ' + sym;
}

function applyCurrency() {
    var c = appCurrency();
    var sym = currencySymbols[c.code] || c.code;

    document.querySelectorAll('.money').forEach(function (el) {
        el.textContent = formatMoney(el.dataset.amount);
    });
    document.querySelectorAll('.cur-sym').forEach(function (el) {
        el.textContent = sym;
    });
}

document.addEventListener('DOMContentLoaded', applyCurrency);

// ---------- Tareekh aur waqt: Settings ke Date format / Time format ke mutabiq ----------
// s = "2026-11-09" (ya usse shuru hone wali koi bhi tareekh). Samajh na aaye to jaisi hai waisi wapas.
function formatDate(s) {
    if (!s) { return ''; }

    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s));
    if (!m) { return String(s); }

    var f = (window.APP_SETTINGS && window.APP_SETTINGS.dateFormat) || 'DD-MM-YYYY';

    if (f === 'YYYY-MM-DD') { return m[1] + '-' + m[2] + '-' + m[3]; }
    if (f === 'MM-DD-YYYY') { return m[2] + '-' + m[3] + '-' + m[1]; }

    return m[3] + '-' + m[2] + '-' + m[1];
}

// d = JavaScript ki Date. 12 ghante (02:30 PM) ya 24 ghante (14:30)
function formatTime(d) {
    var f = String((window.APP_SETTINGS && window.APP_SETTINGS.timeFormat) || '12');
    var h = d.getHours();
    var min = ('0' + d.getMinutes()).slice(-2);

    if (f.indexOf('24') === 0) { return ('0' + h).slice(-2) + ':' + min; }

    var ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;

    return ('0' + h).slice(-2) + ':' + min + ' ' + ap;
}