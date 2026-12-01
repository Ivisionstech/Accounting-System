@extends('layout.app')

@section('title', 'General Entry')

@push('styles')
<link rel="stylesheet" href="{{ asset('css/vendors/vendors.css') }}">
<link rel="stylesheet" href="{{ asset('css/shared/product-ui.css') }}">
<link rel="stylesheet" href="{{ asset('css/general/general.css') }}">
@endpush

@push('scripts')
<script src="{{ asset('js/general/general-common.js') }}"></script>
<script src="{{ asset('js/general/party-picker.js') }}"></script>
<script src="{{ asset('js/general/entry.js') }}"></script>
@endpush

@section('content')

<div class="ge-notice" id="geNotice" hidden></div>

<!-- Upar ke 4 summary cards -->
<div class="gx-summary">
    <div class="gx-sum">
        <i class="fa-solid fa-building-columns gx-ic-bank"></i>
        <small>Bank Amount</small>
        <b class="gx-bank" id="gxBank">0.00</b>
    </div>
    <div class="gx-sum">
        <i class="fa-solid fa-money-bill-1-wave gx-ic-cash"></i>
        <small>Cash Amount</small>
        <b class="gx-cash" id="gxCash">0.00</b>
    </div>
    <div class="gx-sum">
        <i class="fa-solid fa-wallet gx-ic-total"></i>
        <small>Total Amount</small>
        <b class="gx-total" id="gxTotal">0.00</b>
    </div>
    <div class="gx-sum">
        <i class="fa-solid fa-arrow-trend-down gx-ic-exp"></i>
        <small>Total Expense</small>
        <b class="gx-exp" id="gxExpense">0.00</b>
    </div>
</div>

<!-- Page ka heading aur date -->
<div class="gx-head">
    <span class="gx-head-ic"><i class="fa-solid fa-book-open"></i></span>
    <div class="gx-head-tx">
        <h1>General Entry</h1>
        <p>Create new General entry with automatic due management</p>
    </div>
    <div class="gx-date">
        <label for="date">Entry Date</label>
        <input type="date" class="vd-input" id="date">
        <small class="vd-err" data-err="date"></small>
    </div>
    <a href="/general-history" class="vd-btn-ghost gx-hist"><i class="fa-solid fa-clock-rotate-left"></i> Entries History</a>
</div>

<!-- Due Management ka note (band kiya ja sakta hai) -->
<div class="gx-info" id="gxInfo">
    <i class="fa-solid fa-circle-info gx-info-ic"></i>
    <div class="gx-info-tx">
        <b>Due Management System:</b>
        <ul>
            <li><b>Bank &amp; Cash:</b> Cannot go negative. System will block if balance is insufficient.</li>
            <li><b>Customer &amp; Vendor:</b> Can go negative (creates DUE entry).</li>
        </ul>
    </div>
    <button type="button" class="gx-info-x" id="gxInfoX" aria-label="Close"><i class="fa-solid fa-xmark"></i></button>
</div>

<div class="ge-layout">
<div class="ge-main">

<div class="vd-panel ge-card">
    <div class="ge-card-head">
        <h2>General Entries</h2>
        <button type="button" class="ge-add" id="geAdd"><i class="fa-regular fa-circle-plus"></i> Add New Entry</button>
    </div>

    <div class="ge-saved" id="geSaved" hidden></div>

    <details class="gx-more">
        <summary><i class="fa-solid fa-wand-magic-sparkles"></i> Quick entry types and reference no.</summary>
        <div class="ge-meta">
            <div class="vd-field">
                <label>Entry type</label>
                <div id="geTplHost"></div>
            </div>
            <div class="vd-field">
                <label>Reference no.</label>
                <input type="text" class="vd-input" id="reference" maxlength="60" placeholder="Optional">
            </div>
        </div>
    </details>

    <div id="geLines"></div>
    <small class="vd-err ge-lines-err" data-err="lines"></small>

    <div class="ge-totals">
        <div class="ge-tot-row"><span>Total Debit</span><b class="out" id="geDebit">0.00</b></div>
        <div class="ge-tot-row"><span>Total Credit</span><b class="in" id="geCredit">0.00</b></div>
        <div class="ge-tot-row ge-tot-diff"><span>Difference</span><b id="geDiff">0.00</b></div>
        <div class="ge-tot-state" id="geState"></div>
        <button type="button" class="ge-fill" id="geFill" hidden><i class="fa-solid fa-wand-magic-sparkles"></i> Fill the difference</button>
        <div class="ge-words" id="geWords"></div>
    </div>

    <div class="ge-foot">
        <span class="ge-keys"><i class="fa-regular fa-keyboard"></i> Ctrl + Enter to save</span>
        <div class="ge-foot-btns">
            <button type="button" class="gx-btn-cancel" id="geCancel"><i class="fa-solid fa-xmark"></i> Cancel</button>
            <button type="button" class="gx-btn-save" id="geSave"><i class="fa-regular fa-floppy-disk"></i> Save Entry</button>
        </div>
    </div>
</div>

<details class="vd-panel ge-recent gx-recent">
    <summary><i class="fa-solid fa-clock-rotate-left"></i> Repeat a recent entry</summary>
    <div id="geRecent"></div>
</details>

</div>

<!-- Purana live preview: ab chhupa rehta hai (page ka code isay use karta hai) -->
<aside class="ge-side" hidden>
    <div class="ge-prev" id="gePrev"></div>
</aside>
</div>

<div class="vd-toast" id="geToast"></div>

@endsection