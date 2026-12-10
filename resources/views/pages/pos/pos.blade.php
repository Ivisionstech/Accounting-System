@extends('layout.app')

@section('title', 'Point of Sale')

@push('styles')
<link rel="stylesheet" href="{{ asset('css/vendors/vendors.css') }}">
<link rel="stylesheet" href="{{ asset('css/shared/product-ui.css') }}">
<link rel="stylesheet" href="{{ asset('css/pos/pos.css') }}">
@endpush

@push('scripts')
<script src="{{ asset('js/shared/select-picker.js') }}"></script>
<script src="{{ asset('js/shared/customer-picker.js') }}"></script>
<script src="{{ asset('js/accounts/account-picker.js') }}"></script>
<script src="{{ asset('js/pos/pos.js') }}"></script>
@endpush

@section('content')

<div class="pos">

    <!-- Products -->
    <section class="pos-left">
        <div class="pos-bar">
            <div class="pos-search">
                <i class="fa-solid fa-magnifying-glass"></i>
                <input type="text" id="posSearch" placeholder="Search product, or scan barcode / SKU" autocomplete="off">
                <kbd>F2</kbd>
            </div>
            <button type="button" class="vd-btn-ghost" id="posTodayBtn"><i class="fa-solid fa-chart-simple"></i> Today</button>
            <button type="button" class="vd-btn-ghost" id="posHeldBtn"><i class="fa-solid fa-pause"></i> Held <span class="pos-badge" id="posHeldCount">0</span></button>
            @if (auth()->user()->hasPermission('sales'))
            <a href="/invoices" class="vd-btn-ghost" id="posInvoiceBtn" style="text-decoration:none;"><i class="fa-solid fa-file-invoice"></i> Invoice</a>
            @endif
        </div>
        <div class="pos-cats" id="posCats"></div>
        <div class="pos-grid" id="posGrid"></div>
    </section>

    <!-- Cart -->
    <aside class="pos-right">
        <div class="pos-cust">
            <label>Customer <kbd>F4</kbd></label>
            <div class="pos-cust-row">
                <div id="posCustHost"></div>
                <button type="button" class="pos-cust-x" id="posCustX" title="Back to Walk-in" hidden><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div class="pos-cust-info" id="posCustInfo"></div>
        </div>

        <div class="pos-cart" id="posCart"></div>

        <div class="pos-sum">
            <div class="pos-row"><span>Subtotal</span><b id="posSub">0</b></div>
            <div class="pos-row pos-row-in">
                <span>Discount</span>
                <div class="pos-disc">
                    <input type="number" min="0" step="any" id="posDisc" placeholder="0">
                    <div id="posDiscType"></div>
                </div>
            </div>
            <div class="pos-row pos-row-in">
                <span>Tax %</span>
                <div class="pos-disc"><input type="number" min="0" max="100" step="any" id="posTax" placeholder="0"></div>
            </div>
            <div class="pos-total"><span>Total</span><b id="posTotal">0</b></div>
        </div>

        <div class="pos-actions">
            <button type="button" class="vd-btn-ghost" id="posHold" title="F9"><i class="fa-solid fa-pause"></i> Hold</button>
            <button type="button" class="vd-btn-ghost" id="posClear"><i class="fa-regular fa-trash-can"></i> Clear</button>
            <button type="button" class="pos-pay" id="posPay" disabled><i class="fa-solid fa-circle-check"></i> <span id="posPayText">Pay</span> <kbd>F8</kbd></button>
        </div>
    </aside>
</div>

<!-- Payment -->
<div class="vd-modal-overlay" id="payModal">
    <div class="vd-modal pos-modal">
        <div class="vd-modal-head">
            <h3>Payment</h3>
            <button type="button" class="vd-close" data-close="payModal"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="vd-modal-body">
            <div class="pay-total"><span id="payWho">Walk-in Customer</span><b id="payTotal">0</b></div>
            <div class="pay-status-row"><span>Payment status</span><div id="payStatus"></div></div>

            <div id="payLines"></div>
            <div class="pay-tools">
                <button type="button" class="pay-link" id="payCredit" hidden><i class="fa-regular fa-clock"></i> Sell all on credit</button>
            </div>

            <div class="pay-box">
                <div class="pay-row"><span>Received</span><b id="payRecv">0</b></div>
                <div class="pay-row pay-change" id="payChangeRow" hidden><span>Change to give back</span><b id="payChange">0</b></div>
                <div class="pay-row pay-credit" id="payCreditRow" hidden><span>On credit (customer owes)</span><b id="payRemain">0</b></div>
            </div>

            <div class="pay-credit-box" id="payCreditBox" hidden>
                <label>Due date</label>
                <input type="date" class="vd-input" id="payDue">
                <div class="pay-credit-note" id="payCreditNote"></div>
            </div>

            <div class="pay-error" id="payError"></div>
        </div>
        <div class="vd-modal-foot">
            <button type="button" class="vd-btn-ghost" data-close="payModal">Back</button>
            <button type="button" class="vd-btn-primary" id="payDone"><i class="fa-solid fa-check"></i> Complete sale</button>
        </div>
    </div>
</div>

<!-- Receipt -->
<div class="vd-modal-overlay" id="receiptModal">
    <div class="vd-modal pos-modal pos-modal-sm">
        <div class="vd-modal-head">
            <h3><i class="fa-solid fa-circle-check" style="color:#16a34a"></i> Sale complete</h3>
            <button type="button" class="vd-close" data-close="receiptModal"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="vd-modal-body">
            <div id="receiptBox"></div>
            @if (auth()->user()->hasPermission('sales'))
            <button type="button" class="vd-btn-ghost" id="receiptInvoice" style="width:100%;margin-top:12px;justify-content:center;">
                <i class="fa-solid fa-file-invoice"></i> View Invoice
            </button>
            @endif
        </div>
        <div class="vd-modal-foot">
            <button type="button" class="vd-btn-ghost" id="receiptPrint"><i class="fa-solid fa-print"></i> Print receipt</button>
            <button type="button" class="vd-btn-primary" id="receiptNew"><i class="fa-solid fa-plus"></i> New sale</button>
        </div>
    </div>
</div>

<!-- Held sales -->
<div class="vd-modal-overlay" id="heldModal">
    <div class="vd-modal pos-modal">
        <div class="vd-modal-head">
            <h3>Held sales</h3>
            <button type="button" class="vd-close" data-close="heldModal"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="vd-modal-body"><div id="heldList"></div></div>
    </div>
</div>

<!-- Today -->
<div class="vd-modal-overlay" id="todayModal">
    <div class="vd-modal pos-modal pos-modal-lg">
        <div class="vd-modal-head">
            <h3>Today's POS sales</h3>
            <button type="button" class="vd-close" data-close="todayModal"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="vd-modal-body"><div id="todayBox"></div></div>
    </div>
</div>

<div class="vd-toast" id="posToast"></div>

@endsection