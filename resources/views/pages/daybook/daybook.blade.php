@extends('layout.app')

@section('title', 'Day Book')

@push('styles')
<link rel="stylesheet" href="{{ asset('css/vendors/vendors.css') }}">
<link rel="stylesheet" href="{{ asset('css/shared/product-ui.css') }}">
<link rel="stylesheet" href="{{ asset('css/daybook/daybook.css') }}">
@endpush

@push('scripts')
<script src="{{ asset('js/shared/select-picker.js') }}"></script>
<script src="{{ asset('js/daybook/daybook.js') }}"></script>
@endpush

@section('content')

<div class="vd-head">
    <div>
        <h1 class="vd-title">Day Book</h1>
        <p class="vd-sub">A simple diary of your business: what you sold, who paid you, what you spent, and how your Cash and Bank moved.</p>
    </div>
    <div class="db-tools">
        <button type="button" class="vd-btn-ghost" id="dbCount" hidden><i class="fa-solid fa-scale-balanced"></i> Count cash</button>
        <button type="button" class="vd-btn-ghost" id="dbCsv"><i class="fa-solid fa-file-csv"></i> Export CSV</button>
        <button type="button" class="vd-btn-primary" id="dbPrint"><i class="fa-solid fa-print"></i> Print</button>
    </div>
</div>

<!-- Date -->
<div class="db-dates db-panel-soft">
    <span class="db-dates-label"><i class="fa-regular fa-calendar-days"></i> Choose period</span>
    <div class="db-nav">
        <button type="button" id="dbPrev" title="Previous day"><i class="fa-solid fa-chevron-left"></i></button>
        <input type="date" class="vd-input" id="dbFrom">
        <span>to</span>
        <input type="date" class="vd-input" id="dbTo">
        <button type="button" id="dbNext" title="Next day"><i class="fa-solid fa-chevron-right"></i></button>
    </div>
    <div class="db-presets" id="dbPresets">
        <button type="button" data-p="today" class="active">Today</button>
        <button type="button" data-p="yesterday">Yesterday</button>
        <button type="button" data-p="week">This week</button>
        <button type="button" data-p="month">This month</button>
        <button type="button" data-p="lastmonth">Last month</button>
    </div>
    <div class="db-range" id="dbRange"></div>
</div>

<!-- Cash and Bank -->
<div class="db-sec">
    <h3 class="db-h"><i class="fa-solid fa-vault"></i> Cash &amp; Bank <small>Where is my money?</small></h3>
    <p class="db-formula">Opening <i>+</i> Money in <i>&minus;</i> Money out <i>=</i> Closing</p>
</div>
<div class="db-cards">
    <div class="db-card db-open"><span class="db-card-ic"><i class="fa-solid fa-flag"></i></span><div><small>Opening balance</small><b id="dbOpen">0</b><em>Money at the start</em></div></div>
    <div class="db-card db-in"><span class="db-card-ic"><i class="fa-solid fa-arrow-down"></i></span><div><small>Money in</small><b id="dbIn">0</b><em>Received</em></div></div>
    <div class="db-card db-out"><span class="db-card-ic"><i class="fa-solid fa-arrow-up"></i></span><div><small>Money out</small><b id="dbOut">0</b><em>Paid or spent</em></div></div>
    <div class="db-card db-close"><span class="db-card-ic"><i class="fa-solid fa-lock"></i></span><div><small>Closing balance</small><b id="dbClose">0</b><em>Money at the end</em></div></div>
</div>
<div class="vd-panel db-acc" id="dbAcc"></div>

<!-- Business -->
<div class="db-sec"><h3 class="db-h"><i class="fa-solid fa-chart-line"></i> Business <small>How did the business do?</small></h3></div>
<div class="db-biz" id="dbBiz"></div>

<div class="db-sec"><h3 class="db-h"><i class="fa-solid fa-chart-pie"></i> What happened <small>Tap a type to see only those entries</small></h3></div>
<div class="vd-panel db-types" id="dbTypes"></div>

<div class="db-sec"><h3 class="db-h"><i class="fa-solid fa-list-ul"></i> All entries <small>Every entry in time order</small></h3></div>

<!-- Timeline -->
<div class="vd-panel db-table-panel">
    <div class="db-filters">
        <div class="db-f-type" id="dbTypeHost"></div>
        <div class="db-f-acc" id="dbAccHost"></div>
        <div class="db-search"><i class="fa-solid fa-magnifying-glass"></i><input type="text" class="vd-input" id="dbSearch" placeholder="Search name, reference, note..."></div>
        <label class="db-pos"><input type="checkbox" id="dbPosOnly"> POS only</label>
        <div class="db-f-sort" id="dbSortHost"></div>
    </div>

    <div class="vd-table-wrap">
        <table class="vd-table db-table">
            <thead>
                <tr>
                    <th>Time</th>
                    <th>Type</th>
                    <th>Details</th>
                    <th>Account</th>
                    <th class="db-n">Bill</th>
                    <th class="db-n">Money in</th>
                    <th class="db-n">Money out</th>
                    <th>By</th>
                </tr>
            </thead>
            <tbody id="dbRows"></tbody>
            <tfoot id="dbFoot"></tfoot>
        </table>
    </div>

    <div class="db-pager">
        <span id="dbPageInfo"></span>
        <div class="db-pager-ctl">
            <button type="button" class="vd-btn-ghost" id="dbPgPrev"><i class="fa-solid fa-chevron-left"></i> Prev</button>
            <button type="button" class="vd-btn-ghost" id="dbPgNext">Next <i class="fa-solid fa-chevron-right"></i></button>
        </div>
    </div>
</div>

<!-- Count cash -->
<div class="vd-modal-overlay" id="countModal">
    <div class="vd-modal db-modal">
        <div class="vd-modal-head">
            <h3>Count cash</h3>
            <button type="button" class="vd-close" data-close="countModal"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="vd-modal-body">
            <p class="db-count-help">Count the cash in your drawer and type it here. If it is different from the books, the difference is saved as a "Cash count adjustment".</p>
            <div class="db-count-row"><span>Cash in the books</span><b id="countExpected">0</b></div>
            <div class="vd-field">
                <label>Cash you counted (<span class="cur-sym">Rs</span>)</label>
                <input type="number" min="0" step="any" class="vd-input" id="countActual" placeholder="0">
            </div>
            <div class="db-count-diff" id="countDiff"></div>
            <div class="db-count-err" id="countErr"></div>
        </div>
        <div class="vd-modal-foot">
            <button type="button" class="vd-btn-ghost" data-close="countModal">Cancel</button>
            <button type="button" class="vd-btn-primary" id="countSave"><i class="fa-solid fa-check"></i> Save count</button>
        </div>
    </div>
</div>

<div class="vd-toast" id="dbToast"></div>

@endsection