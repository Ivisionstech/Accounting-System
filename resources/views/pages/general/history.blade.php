@extends('layout.app')

@section('title', 'Entries History')

@push('styles')
<link rel="stylesheet" href="{{ asset('css/vendors/vendors.css') }}">
<link rel="stylesheet" href="{{ asset('css/accounts/accounts.css') }}">
<link rel="stylesheet" href="{{ asset('css/shared/product-ui.css') }}">
<link rel="stylesheet" href="{{ asset('css/general/general.css') }}">
@endpush

@push('scripts')
<script src="{{ asset('js/shared/select-picker.js') }}"></script>
<script src="{{ asset('js/general/general-common.js') }}"></script>
<script src="{{ asset('js/general/party-picker.js') }}"></script>
<script src="{{ asset('js/general/history.js') }}"></script>
@endpush

@section('content')

<div class="vd-head">
    <div>
        <h1 class="vd-title">Entries History</h1>
        <p class="vd-sub">Every general entry in one place. Filter, search, print a voucher or export to Excel.</p>
    </div>
    <div class="ac-tools">
        <button type="button" class="vd-btn-ghost" id="ghExport"><i class="fa-solid fa-file-csv"></i> Export CSV</button>
        <a href="/general-entry" class="vd-btn-primary"><i class="fa-solid fa-plus"></i> New Entry</a>
    </div>
</div>

<!-- Summary -->
<div class="gh-cards">
    <div class="gh-card gh-cnt"><span class="gh-ic"><i class="fa-solid fa-receipt"></i></span><div><small>Entries</small><b id="ghCount">0</b></div></div>
    <div class="gh-card gh-net"><span class="gh-ic"><i class="fa-solid fa-right-left"></i></span><div><small>Total moved</small><b id="ghMoved">0</b></div></div>
    <div class="gh-card gh-in"><span class="gh-ic"><i class="fa-solid fa-arrow-down"></i></span><div><small>Cash &amp; Bank in</small><b id="ghIn">0</b></div></div>
    <div class="gh-card gh-out"><span class="gh-ic"><i class="fa-solid fa-arrow-up"></i></span><div><small>Cash &amp; Bank out</small><b id="ghOut">0</b></div></div>
</div>

<!-- Sab se zyada istemal hone wale accounts -->
<div class="vd-panel gh-group" id="ghTop"></div>

<div class="vd-panel">
    <div class="gh-filters">
        <div class="gh-presets" id="ghPresets">
            <button type="button" data-p="all" class="active">All time</button>
            <button type="button" data-p="today">Today</button>
            <button type="button" data-p="7">7 days</button>
            <button type="button" data-p="month">This month</button>
        </div>
        <div class="gh-dates">
            <input type="date" class="vd-input" id="ghFrom" title="From">
            <span>to</span>
            <input type="date" class="vd-input" id="ghTo" title="To">
        </div>
    </div>

    <div class="gh-bar-tools">
        <div class="gh-partyfilter" id="ghPartyHost"></div>
        <div class="ac-search">
            <i class="fa-solid fa-magnifying-glass"></i>
            <input type="text" class="vd-input" id="ghSearch" placeholder="Search name, description, voucher...">
        </div>
    </div>

    <div class="vd-table-wrap">
        <table class="vd-table ac-table gh-table">
            <thead>
                <tr>
                    <th>Voucher</th>
                    <th>Entries</th>
                    <th class="ac-num">Amount</th>
                    <th>By</th>
                </tr>
            </thead>
            <tbody id="ghRows"></tbody>
        </table>
    </div>

    <div class="ac-pager">
        <span id="ghPageInfo"></span>
        <div class="ac-pager-ctl">
            <div class="gh-sizehost" id="ghSizeHost"></div>
            <button type="button" class="vd-btn-ghost" id="ghPrev"><i class="fa-solid fa-chevron-left"></i> Prev</button>
            <button type="button" class="vd-btn-ghost" id="ghNext">Next <i class="fa-solid fa-chevron-right"></i></button>
        </div>
    </div>
</div>

<!-- Entry detail -->
<div class="vd-modal-overlay" id="ghDetail">
    <div class="vd-modal gh-modal">
        <div class="vd-modal-head">
            <h3 id="ghdTitle">Entry</h3>
            <button type="button" class="vd-close" data-close="ghDetail"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="vd-modal-body" id="ghdBody"></div>
        <div class="vd-modal-foot">
            <button type="button" class="vd-btn-danger" id="ghdDelete"><i class="fa-regular fa-trash-can"></i> Delete</button>
            <button type="button" class="vd-btn-primary" id="ghdPrint"><i class="fa-solid fa-print"></i> Print voucher</button>
        </div>
    </div>
</div>

<!-- Delete confirm -->
<div class="vd-modal-overlay" id="ghConfirm">
    <div class="vd-modal vd-modal-sm">
        <div class="vd-modal-body vd-confirm">
            <div class="vd-confirm-icon"><i class="fa-regular fa-trash-can"></i></div>
            <h3>Delete this entry?</h3>
            <p id="ghConfirmText"></p>
        </div>
        <div class="vd-modal-foot">
            <button type="button" class="vd-btn-ghost" data-close="ghConfirm">Cancel</button>
            <button type="button" class="vd-btn-danger" id="ghConfirmOk">Yes, delete</button>
        </div>
    </div>
</div>

<div class="vd-toast" id="geToast"></div>

@endsection