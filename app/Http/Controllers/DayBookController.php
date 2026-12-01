<?php

namespace App\Http\Controllers;

use App\Models\Account;
use App\Models\AccountTransaction;
use App\Models\Expense;
use App\Models\GeneralVoucherLine;
use App\Models\Invoice;
use App\Models\InvoicePayment;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\PurchasePayment;
use App\Models\StockAdjustment;
use App\Models\User;
use App\Models\Vendor;
use App\Models\VendorPayment;
use App\Services\GeneralParties;
use Carbon\Carbon;
use Illuminate\Http\Request;

// Day Book: aik din (ya kuch dinon) mein jo bhi hua, tarteeb se aik jagah.
//  - Documents (bill): Sales, POS sales, Purchases, Stock adjustments
//  - Paisa (Cash/Bank): Receipts, Payments, Expenses, General Entries, Deposit, Transfer...
// Paisa wali rows aur Cash/Bank ka opening/closing seedha account ki entries se aate hain, is liye
// Cash aur Bank pages ke balance se hamesha mel khate hain.
class DayBookController extends Controller
{
    private const POS = 'POS-';

    private function fail(string $message)
    {
        return response()->json(['message' => $message, 'errors' => ['range' => [$message]]], 422);
    }

    private function money($n): float
    {
        return round((float) $n, 2);
    }

    private function time($model): string
    {
        return $model->created_at ? $model->created_at->format('H:i') : '';
    }

    private function sortKey(string $date, $model, int $id): string
    {
        return $date . ' ' . ($model->created_at ? $model->created_at->format('H:i:s') : '00:00:00') . ' ' . str_pad((string) $id, 10, '0', STR_PAD_LEFT);
    }

    // Is muddat ke paisa wale (Cash/Bank) rows
    private function moneyRows($transactions, $accounts, $users): array
    {
        $by = function ($type) use ($transactions) {
            return $transactions->where('source_type', $type)->pluck('source_id')->filter()->unique()->values();
        };

        // ---- Customer receipts: payment -> invoice -> customer ----
        $payments = InvoicePayment::whereIn('id', $by('invoice_payment'))->get(['id', 'invoice_id'])->keyBy('id');
        $invoices = Invoice::with('customer')->whereIn('id', $payments->pluck('invoice_id')->unique())->get()->keyBy('id');

        // ---- Vendor payments ----
        $purchasePays = PurchasePayment::whereIn('id', $by('purchase_payment'))->get(['id', 'purchase_id'])->keyBy('id');
        $purchases = Purchase::with('vendor')->whereIn('id', $purchasePays->pluck('purchase_id')->unique())->get()->keyBy('id');
        $vendorPays = VendorPayment::whereIn('id', $by('vendor_payment'))->get(['id', 'vendor_id'])->keyBy('id');
        $vendors = Vendor::whereIn('id', $vendorPays->pluck('vendor_id')->unique())->pluck('name', 'id');

        // ---- Expenses ----
        $expenses = Expense::whereIn('id', $by('expense'))->get()->keyBy('id');

        // ---- General Entry ----
        $general = collect();
        $generalNames = [];
        $generalSiblings = collect();
        if (GeneralVoucherLine::tableReady()) {
            $general = GeneralVoucherLine::with('voucher')->whereIn('id', $by('general_line'))->get()->keyBy('id');
            $generalSiblings = GeneralVoucherLine::whereIn('voucher_id', $general->pluck('voucher_id')->unique())->get()->groupBy('voucher_id');
            $generalNames = GeneralParties::names($generalSiblings->flatten());
        }

        $kindType = ['deposit' => 'deposit', 'withdraw' => 'withdraw', 'transfer' => 'transfer', 'adjustment' => 'adjustment'];
        $kindTitle = ['deposit' => 'Money added', 'withdraw' => 'Money taken out', 'transfer' => 'Transfer', 'adjustment' => 'Cash count adjustment'];

        return $transactions->map(function ($t) use (
            $accounts, $users, $payments, $invoices, $purchasePays, $purchases, $vendorPays, $vendors,
            $expenses, $general, $generalSiblings, $generalNames, $kindType, $kindTitle
        ) {
            $type = $kindType[$t->kind] ?? 'other';
            $ref = '';
            $title = $kindTitle[$t->kind] ?? ucfirst((string) $t->kind);
            $pos = false;

            if ($t->source_type === 'invoice_payment') {
                $pay = $payments->get($t->source_id);
                $inv = $pay ? $invoices->get($pay->invoice_id) : null;
                $type = 'receipt';
                $ref = $inv ? $inv->no : '';
                $title = $inv && $inv->customer ? $inv->customer->name : 'Customer receipt';
                $pos = $inv ? str_starts_with($inv->no, self::POS) : false;
            } elseif ($t->source_type === 'purchase_payment') {
                $pay = $purchasePays->get($t->source_id);
                $pur = $pay ? $purchases->get($pay->purchase_id) : null;
                $type = 'payment';
                $ref = $pur ? $pur->no : '';
                $title = $pur && $pur->vendor ? $pur->vendor->name : 'Vendor payment';
            } elseif ($t->source_type === 'vendor_payment') {
                $pay = $vendorPays->get($t->source_id);
                $type = 'payment';
                $ref = 'Opening balance';
                $title = $pay ? ($vendors[$pay->vendor_id] ?? 'Vendor payment') : 'Vendor payment';
            } elseif ($t->source_type === 'expense') {
                $e = $expenses->get($t->source_id);
                $type = 'expense';
                $ref = $e ? $e->category : '';
                $title = $e ? $e->title : 'Expense';
            } elseif ($t->source_type === 'general_line') {
                $line = $general->get($t->source_id);
                $type = 'general';
                $ref = $line && $line->voucher ? $line->voucher->number() : '';
                $title = 'General entry';

                if ($line) {
                    $with = $generalSiblings->get($line->voucher_id, collect())
                        ->filter(function ($x) use ($line) { return $x->id !== $line->id; })
                        ->map(function ($x) use ($generalNames) { return $generalNames[$x->party_type . ':' . $x->party_id] ?? ''; })
                        ->filter()->unique()->take(3)->implode(', ');
                    $title = $with !== '' ? 'General entry with ' . $with : 'General entry';
                }
            }

            $detail = trim(implode(' - ', array_filter([
                $t->method,
                $t->reference ? 'Ref ' . $t->reference : '',
                $t->note,
            ])));

            return [
                'id' => 'tx' . $t->id,
                'sort' => $this->sortKey((string) $t->date, $t, $t->id),
                'date' => (string) $t->date,
                'time' => $this->time($t),
                'type' => $type,
                'pos' => $pos,
                'ref' => $ref,
                'title' => $title,
                'detail' => $detail,
                'account_id' => $t->account_id,
                'account' => $accounts->get($t->account_id) ? $accounts->get($t->account_id)->name : '',
                'bill' => null,
                'in' => $t->direction === 'in' ? $this->money($t->amount) : null,
                'out' => $t->direction === 'out' ? $this->money($t->amount) : null,
                'by' => $t->created_by ? ($users[$t->created_by] ?? '') : '',
            ];
        })->values()->all();
    }

    // Is muddat ke documents: Sale, POS, Purchase, Stock
    private function documentRows(string $from, string $to, $users, array &$stats): array
    {
        $rows = [];

        // ---- Sales (aur POS) ----
        $invoices = Invoice::with(['items', 'customer', 'payments'])->whereBetween('date', [$from, $to])->orderBy('id')->get();

        foreach ($invoices as $inv) {
            $total = $inv->total();
            $isPos = str_starts_with($inv->no, self::POS);
            $sub = $inv->subtotal();
            $discount = min((float) $inv->discount, $sub);
            $profit = (float) $inv->items->sum(function ($i) { return $i->qty * ($i->price - $i->cost); }) - $discount;

            $stats['sales_count']++;
            $stats['sales_total'] += $total;
            $stats['items_sold'] += (float) $inv->items->sum('qty');
            $stats['gross_profit'] += $profit;
            $stats['discount'] += $discount;

            if ($isPos) {
                $stats['pos_count']++;
                $stats['pos_total'] += $total;
            }

            $paid = $inv->paidAmount();
            $detail = 'Paid ' . number_format($paid, 2) . ($inv->balance() > 0 ? ', due ' . number_format($inv->balance(), 2) : '');

            $rows[] = [
                'id' => 'inv' . $inv->id,
                'sort' => $this->sortKey((string) $inv->date, $inv, $inv->id),
                'date' => (string) $inv->date,
                'time' => $this->time($inv),
                'type' => $isPos ? 'pos' : 'sale',
                'pos' => $isPos,
                'ref' => $inv->no,
                'title' => $inv->customer ? $inv->customer->name : '',
                'detail' => $detail,
                'account_id' => null,
                'account' => '',
                'bill' => $total,
                'in' => null,
                'out' => null,
                'by' => !empty($inv->created_by) ? ($users[$inv->created_by] ?? '') : '',
            ];
        }

        // ---- Purchases ----
        $purchases = Purchase::with(['items', 'vendor'])->whereBetween('date', [$from, $to])->orderBy('id')->get();

        foreach ($purchases as $p) {
            $total = $p->total();
            $stats['purchase_count']++;
            $stats['purchase_total'] += $total;

            $rows[] = [
                'id' => 'pur' . $p->id,
                'sort' => $this->sortKey((string) $p->date, $p, $p->id),
                'date' => (string) $p->date,
                'time' => $this->time($p),
                'type' => 'purchase',
                'pos' => false,
                'ref' => $p->no,
                'title' => $p->vendor ? $p->vendor->name : '',
                'detail' => '',
                'account_id' => null,
                'account' => '',
                'bill' => $total,
                'in' => null,
                'out' => null,
                'by' => '',
            ];
        }

        // ---- Stock adjustments ----
        $adjustments = StockAdjustment::whereBetween('date', [$from, $to])->orderBy('id')->get();
        $products = Product::whereIn('id', $adjustments->pluck('product_id')->unique())->pluck('name', 'id');

        foreach ($adjustments as $a) {
            $rows[] = [
                'id' => 'adj' . $a->id,
                'sort' => $this->sortKey((string) $a->date, $a, $a->id),
                'date' => (string) $a->date,
                'time' => $this->time($a),
                'type' => 'stock',
                'pos' => false,
                'ref' => $a->reason ?? '',
                'title' => $products[$a->product_id] ?? 'Product',
                'detail' => ($a->qty > 0 ? '+' : '') . $a->qty . ($a->note ? ' - ' . $a->note : ''),
                'account_id' => null,
                'account' => '',
                'bill' => null,
                'in' => null,
                'out' => null,
                'by' => '',
            ];
        }

        return $rows;
    }

    public function data(Request $request)
    {
        $v = $request->validate([
            'from' => 'nullable|date',
            'to' => 'nullable|date',
        ]);

        $from = Carbon::parse($v['from'] ?? now()->toDateString())->toDateString();
        $to = Carbon::parse($v['to'] ?? $from)->toDateString();

        if ($to < $from) {
            [$from, $to] = [$to, $from];
        }

        if ((int) Carbon::parse($from)->diffInDays(Carbon::parse($to)) > 366) {
            return $this->fail('Choose a range of up to one year.');
        }

        $users = User::pluck('name', 'id');
        $accounts = Account::orderByRaw("type = 'cash' desc")->orderBy('name')->get()->keyBy('id');

        // ---------- Cash / Bank ----------
        $transactions = AccountTransaction::whereBetween('date', [$from, $to])->orderBy('date')->orderBy('id')->get();

        $before = AccountTransaction::where('date', '<', $from)
            ->selectRaw('account_id, direction, sum(amount) as total')
            ->groupBy('account_id', 'direction')->get()->groupBy('account_id');

        $inRange = $transactions->groupBy('account_id');

        $accountSummary = $accounts->map(function ($a) use ($before, $inRange) {
            $b = $before->get($a->id, collect());
            $opening = $this->money($a->opening
                + (float) optional($b->firstWhere('direction', 'in'))->total
                - (float) optional($b->firstWhere('direction', 'out'))->total);

            $rows = $inRange->get($a->id, collect());
            $in = $this->money($rows->where('direction', 'in')->sum('amount'));
            $out = $this->money($rows->where('direction', 'out')->sum('amount'));

            return [
                'id' => $a->id,
                'name' => $a->type === 'cash' ? $a->name : $a->name . ($a->last4 ? ' (' . $a->last4 . ')' : ''),
                'type' => $a->type,
                'active' => (bool) $a->active,
                'opening' => $opening,
                'in' => $in,
                'out' => $out,
                'closing' => $this->money($opening + $in - $out),
            ];
        })->filter(function ($a) {
            // Band account tab hi dikhao jab us mein kuch hua ho ya balance ho
            return $a['active'] || $a['in'] > 0 || $a['out'] > 0 || $a['opening'] != 0;
        })->values();

        $money = [
            'opening' => $this->money($accountSummary->sum('opening')),
            'in' => $this->money($accountSummary->sum('in')),
            'out' => $this->money($accountSummary->sum('out')),
            'closing' => $this->money($accountSummary->sum('closing')),
        ];

        // ---------- Documents aur paisa wali rows ----------
        $stats = [
            'sales_count' => 0, 'sales_total' => 0.0, 'pos_count' => 0, 'pos_total' => 0.0,
            'purchase_count' => 0, 'purchase_total' => 0.0, 'items_sold' => 0.0, 'gross_profit' => 0.0, 'discount' => 0.0,
        ];

        $rows = array_merge(
            $this->documentRows($from, $to, $users, $stats),
            $this->moneyRows($transactions, $accounts, $users)
        );

        // Jin expenses ki account entry nahi (purane), unhein bhi dikhao taake koi kharcha na chhute
        $linked = $transactions->where('source_type', 'expense')->pluck('source_id')->filter()->all();
        foreach (Expense::whereBetween('date', [$from, $to])->whereNotIn('id', $linked ?: [0])->get() as $e) {
            $rows[] = [
                'id' => 'exp' . $e->id,
                'sort' => $this->sortKey((string) $e->date, $e, $e->id),
                'date' => (string) $e->date,
                'time' => $this->time($e),
                'type' => 'expense',
                'pos' => false,
                'ref' => $e->category,
                'title' => $e->title,
                'detail' => 'Not linked to Cash/Bank',
                'account_id' => null,
                'account' => '',
                'bill' => $this->money($e->amount),
                'in' => null,
                'out' => null,
                'by' => '',
            ];
        }

        usort($rows, function ($a, $b) { return strcmp($a['sort'], $b['sort']); });

        // ---------- Business ke numbers ----------
        $collected = collect($rows)->where('type', 'receipt')->sum('in');
        $paidOut = collect($rows)->where('type', 'payment')->sum('out');
        $expenseTotal = $transactions->where('kind', 'expense')->sum('amount')
            + collect($rows)->where('type', 'expense')->whereNotNull('bill')->sum('bill');

        // ---------- Pichli muddat se mukabla (barabar din pehle) ----------
        $days = (int) Carbon::parse($from)->diffInDays(Carbon::parse($to)) + 1;
        $prevTo = Carbon::parse($from)->subDay()->toDateString();
        $prevFrom = Carbon::parse($from)->subDays($days)->toDateString();

        $prevSales = 0.0;
        foreach (Invoice::with('items')->whereBetween('date', [$prevFrom, $prevTo])->get() as $inv) {
            $prevSales += $inv->total();
        }

        $prevTx = AccountTransaction::whereBetween('date', [$prevFrom, $prevTo]);

        // ---------- Type ke hisab se ----------
        $byType = collect($rows)->groupBy('type')->map(function ($g, $type) {
            return [
                'type' => $type,
                'count' => $g->count(),
                'bill' => $this->money($g->sum('bill')),
                'in' => $this->money($g->sum('in')),
                'out' => $this->money($g->sum('out')),
            ];
        })->values();

        return response()->json([
            'from' => $from,
            'to' => $to,
            'days' => $days,
            'accounts' => $accountSummary,
            'money' => $money,
            'business' => [
                'sales_count' => $stats['sales_count'],
                'sales_total' => $this->money($stats['sales_total']),
                'pos_count' => $stats['pos_count'],
                'pos_total' => $this->money($stats['pos_total']),
                'items_sold' => round($stats['items_sold'], 3),
                'discount' => $this->money($stats['discount']),
                'gross_profit' => $this->money($stats['gross_profit']),
                'purchase_count' => $stats['purchase_count'],
                'purchase_total' => $this->money($stats['purchase_total']),
                'collected' => $this->money($collected),
                'paid_out' => $this->money($paidOut),
                'expenses' => $this->money($expenseTotal),
            ],
            'previous' => [
                'from' => $prevFrom,
                'to' => $prevTo,
                'sales_total' => $this->money($prevSales),
                'money_in' => $this->money((clone $prevTx)->where('direction', 'in')->sum('amount')),
                'money_out' => $this->money((clone $prevTx)->where('direction', 'out')->sum('amount')),
            ],
            'by_type' => $byType,
            'rows' => $rows,
            'includes_today' => $from <= now()->toDateString() && $to >= now()->toDateString(),
            'can_count_cash' => (bool) auth()->user()->hasPermission('accounts'),
        ]);
    }
}