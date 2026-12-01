<?php

namespace App\Http\Controllers;

use App\Models\Account;
use App\Models\Customer;
use App\Models\Invoice;
use App\Models\Product;
use App\Models\User;
use App\Services\AccountLedger;
use App\Services\PartyBalance;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;

// Point of Sale: tez counter sale. Har sale aik asli Invoice (POS-0001...) ban jati hai, is liye
// Invoices, Customers, Stock, Cash/Bank, Dashboard aur Reports sab khud theek rehte hain.
// Koi alag table nahi: POS ki sale ko number ke "POS-" se pehchana jata hai.
class PosController extends Controller
{
    private const PREFIX = 'POS-';
    private const WALKIN_PHONE = 'WALK-IN';

    private function fail(string $message, string $field = 'sale', int $status = 422)
    {
        return response()->json(['message' => $message, 'errors' => [$field => [$message]]], $status);
    }

    // Jo customer us waqt paise de kar jata hai, uske liye aik hi "Walk-in Customer" bana rehta hai
    private function walkin(): Customer
    {
        $c = Customer::where('phone', self::WALKIN_PHONE)->first();

        if (!$c) {
            $c = Customer::create([
                'name' => 'Walk-in Customer',
                'phone' => self::WALKIN_PHONE,
                'limit' => 0,
                'opening' => 0,
                'notes' => 'Used by Point of Sale for customers who pay on the spot.',
                'active' => true,
            ]);
        }

        return $c;
    }

    private function stamp($model): void
    {
        if (Schema::hasColumn($model->getTable(), 'created_by')) {
            $model->forceFill(['created_by' => auth()->id()])->save();
        }
    }

    private function canVoid(): bool
    {
        return (bool) auth()->user()->hasPermission('accounts');
    }

    // Sale ka paisa kis se aaya: Cash, Bank, Cash + Bank, ya kuch nahi mila to Credit
    private function methodText(Invoice $inv): string
    {
        $types = $inv->payments->map(function ($p) {
            return $p->account && $p->account->type === 'cash' ? 'Cash' : 'Bank';
        })->unique()->sort()->reverse()->values();

        return $types->isEmpty() ? 'Credit' : $types->implode(' + ');
    }

    // ---------- Page ka data ----------
    public function data()
    {
        $products = Product::where('active', true)
            ->withSum('purchaseItems as purchased', 'qty')
            ->withSum('invoiceItems as sold', 'qty')
            ->withSum('adjustments as adjusted', 'qty')
            ->orderBy('name')
            ->get()
            ->map(function ($p) {
                return [
                    'id' => $p->id,
                    'name' => $p->name,
                    'sku' => $p->sku ?? '',
                    'category' => $p->category ?: 'General',
                    'unit' => $p->unit ?: 'pcs',
                    'image' => $p->image ? asset($p->image) : '',
                    'price' => (float) $p->sale_price,
                    'stock' => round($p->opening_stock + (float) $p->purchased - (float) $p->sold + (float) $p->adjusted, 4),
                    'reorder' => (float) $p->reorder_level,
                ];
            })->values();

        $customers = Customer::where('active', true)
            ->where('phone', '!=', self::WALKIN_PHONE)
            ->orderBy('name')
            ->get(['id', 'name', 'phone'])
            ->values();

        return response()->json([
            'products' => $products,
            'customers' => $customers,
            'can_void' => $this->canVoid(),
        ]);
    }

    // ---------- Customer ka balance aur limit (credit sale se pehle) ----------
    public function customer(Customer $customer)
    {
        $balance = PartyBalance::customerBalance($customer, PartyBalance::delta('customer', $customer->id));

        return response()->json([
            'id' => $customer->id,
            'name' => $customer->name,
            'limit' => (float) $customer->limit,
            'balance' => $balance,
        ]);
    }

    // ---------- Receipt ----------
    private function receipt(Invoice $inv): array
    {
        $inv->load(['items', 'customer', 'payments.account']);

        $sub = $inv->subtotal();
        $disc = min($inv->discount, $sub);
        $total = $inv->total();
        $cashier = !empty($inv->created_by) ? User::where('id', $inv->created_by)->value('name') : null;

        return [
            'no' => $inv->no,
            'date' => $inv->date,
            'time' => $inv->created_at ? $inv->created_at->format('H:i') : '',
            'customer' => $inv->customer ? $inv->customer->name : '',
            'walkin' => $inv->customer && $inv->customer->phone === self::WALKIN_PHONE,
            'cashier' => $cashier ?: '',
            'items' => $inv->items->map(function ($i) {
                return [
                    'name' => $i->name,
                    'qty' => (float) $i->qty,
                    'price' => (float) $i->price,
                    'total' => round($i->qty * $i->price, 2),
                ];
            })->values(),
            'subtotal' => round($sub, 2),
            'discount' => round($disc, 2),
            'tax_percent' => (float) $inv->tax,
            'tax_amount' => round($total - ($sub - $disc), 2),
            'total' => $total,
            'paid' => $inv->paidAmount(),
            'balance' => $inv->balance(),
            'status' => $inv->status(),
            'due' => $inv->due,
            'payments' => $inv->payments->map(function ($p) {
                return [
                    'account' => $p->account ? $p->account->name : '',
                    'method' => $p->method ?? '',
                    'amount' => (float) $p->amount,
                ];
            })->values(),
        ];
    }

    // ---------- Nayi sale ----------
    public function sale(Request $request)
    {
        $data = $request->validate([
            'customer_id' => 'nullable|integer|exists:customers,id',
            'items' => 'required|array|min:1|max:100',
            'items.*.product_id' => 'required|integer|exists:products,id',
            'items.*.qty' => 'required|numeric|gt:0|max:1000000',
            'discount' => 'nullable|numeric|min:0',
            'tax' => 'nullable|numeric|min:0|max:100',
            'due' => 'nullable|date|after_or_equal:today',
            'payments' => 'nullable|array|max:6',
            'payments.*.account_id' => ['required', Rule::exists('accounts', 'id')->where('active', true)],
            'payments.*.amount' => 'required|numeric|gt:0|max:100000000',
            'payments.*.reference' => 'nullable|string|max:60',
        ], [
            'items.required' => 'Add at least one item.',
            'items.min' => 'Add at least one item.',
            'items.*.qty.gt' => 'Quantity must be more than 0.',
            'tax.max' => 'Tax cannot be more than 100%.',
            'due.after_or_equal' => 'Due date cannot be before today.',
            'payments.*.account_id.required' => 'Choose where the money was received.',
            'payments.*.account_id.exists' => 'This account is not available.',
            'payments.*.amount.gt' => 'Payment amount must be more than 0.',
        ]);

        // Aik product do dafa ho to qty jama kar do
        $wanted = [];
        foreach ($data['items'] as $i) {
            $wanted[(int) $i['product_id']] = round(($wanted[(int) $i['product_id']] ?? 0) + (float) $i['qty'], 3);
        }

        return DB::transaction(function () use ($data, $wanted) {
            // Do cashier aik hi waqt par bechein to stock se zyada na bik jaye
            $products = Product::whereIn('id', array_keys($wanted))->lockForUpdate()->get()->keyBy('id');
            $products->load(['purchaseItems', 'invoiceItems', 'adjustments']);

            $subtotal = 0;
            $rows = [];

            foreach ($wanted as $pid => $qty) {
                $p = $products[$pid];

                if (!$p->active) {
                    return $this->fail($p->name . ' is inactive.', 'items');
                }
                if ($p->sale_price <= 0) {
                    return $this->fail($p->name . ' has no sale price. Set it in Inventory first.', 'items');
                }
                if ($qty > $p->stock()) {
                    return $this->fail('Only ' . $p->stock() . ' ' . $p->unit . ' of "' . $p->name . '" in stock.', 'items');
                }

                $subtotal += $qty * $p->sale_price;
                $rows[] = [
                    'product_id' => $p->id,
                    'name' => $p->name,
                    'description' => null,
                    'qty' => $qty,
                    'price' => $p->sale_price,
                    'cost' => $p->cost_price,
                ];
            }

            $subtotal = round($subtotal, 2);
            $discount = round((float) ($data['discount'] ?? 0), 2);
            $tax = (float) ($data['tax'] ?? 0);

            if ($discount > $subtotal) {
                return $this->fail('Discount cannot be more than the subtotal.', 'discount');
            }

            $total = round(($subtotal - $discount) * (1 + $tax / 100), 2);

            // Customer: chuna na ho to Walk-in
            $customer = !empty($data['customer_id']) ? Customer::find($data['customer_id']) : $this->walkin();

            if (!$customer->active) {
                return $this->fail($customer->name . ' is inactive.', 'customer_id');
            }

            $payments = collect($data['payments'] ?? []);
            $paid = round((float) $payments->sum('amount'), 2);

            if ($paid > $total + 0.004) {
                return $this->fail('The payment is more than the bill (' . number_format($total, 2) . ').', 'payments');
            }

            $remaining = round($total - $paid, 2);
            $isWalkin = $customer->phone === self::WALKIN_PHONE;

            if ($remaining > 0.004) {
                if ($isWalkin) {
                    return $this->fail('Walk-in customers must pay in full. Choose a customer to sell on credit.', 'payments');
                }

                // Udhaar: customer ki limit se zyada nahi
                if ($customer->limit > 0) {
                    $balance = PartyBalance::customerBalance($customer, PartyBalance::delta('customer', $customer->id));

                    if ($balance + $remaining > $customer->limit + 0.004) {
                        return $this->fail(
                            $customer->name . ' would go over the credit limit (' . number_format($customer->limit, 2) . '). Current balance: ' . number_format($balance, 2) . '.',
                            'payments'
                        );
                    }
                }
            }

            $today = now()->toDateString();
            $next = (Invoice::max('id') ?? 0) + 1;

            $invoice = Invoice::create([
                'no' => self::PREFIX . str_pad((string) $next, 4, '0', STR_PAD_LEFT),
                'customer_id' => $customer->id,
                'date' => $today,
                'due' => $remaining > 0.004 ? ($data['due'] ?? now()->addDays(7)->toDateString()) : $today,
                'discount' => $discount,
                'tax' => $tax,
            ]);

            $this->stamp($invoice);
            $invoice->items()->createMany($rows);

            // Har payment: Invoice ki payment + Cash/Bank mein entry (bilkul Invoices page ki tarah)
            foreach ($payments as $pay) {
                $account = Account::findOrFail($pay['account_id']);
                $amount = round((float) $pay['amount'], 2);

                $payment = $invoice->payments()->create([
                    'amount' => $amount,
                    'date' => $today,
                    'account_id' => $account->id,
                    'method' => $account->type === 'cash' ? 'Cash' : 'Bank',
                    'reference' => $pay['reference'] ?? null,
                ]);

                $this->stamp($payment);

                AccountLedger::post(
                    $account,
                    'in',
                    $amount,
                    $today,
                    'payment_in',
                    'invoice_payment',
                    $payment->id,
                    $payment->method,
                    $payment->reference,
                    'POS ' . $invoice->no . ' from ' . $customer->name
                );
            }

            return response()->json([
                'no' => $invoice->no,
                'receipt' => $this->receipt($invoice->fresh()),
            ]);
        });
    }

    // ---------- Aaj ki POS sales ----------
    public function today()
    {
        $today = now()->toDateString();

        $invoices = Invoice::with(['items', 'customer', 'payments.account'])
            ->where('no', 'like', self::PREFIX . '%')
            ->where('date', $today)
            ->orderByDesc('id')
            ->get();

        $cash = 0;
        $bank = 0;
        $items = [];

        $sales = $invoices->map(function ($inv) use (&$cash, &$bank, &$items) {
            $c = (float) $inv->payments->filter(function ($p) { return $p->account && $p->account->type === 'cash'; })->sum('amount');
            $b = (float) $inv->payments->filter(function ($p) { return !$p->account || $p->account->type !== 'cash'; })->sum('amount');
            $cash += $c;
            $bank += $b;

            foreach ($inv->items as $i) {
                $items[$i->name] = [
                    'name' => $i->name,
                    'qty' => ($items[$i->name]['qty'] ?? 0) + (float) $i->qty,
                    'revenue' => ($items[$i->name]['revenue'] ?? 0) + round($i->qty * $i->price, 2),
                ];
            }

            return [
                'no' => $inv->no,
                'time' => $inv->created_at ? $inv->created_at->format('H:i') : '',
                'customer' => $inv->customer ? $inv->customer->name : '',
                'qty' => (float) $inv->items->sum('qty'),
                'total' => $inv->total(),
                'paid' => $inv->paidAmount(),
                'balance' => $inv->balance(),
                'status' => $inv->status(),
                'method' => $this->methodText($inv),
            ];
        })->values();

        $top = collect($items)->sortByDesc('qty')->take(5)->values()->map(function ($t) {
            return ['name' => $t['name'], 'qty' => round($t['qty'], 3), 'revenue' => round($t['revenue'], 2)];
        });

        return response()->json([
            'sales' => $sales,
            'totals' => [
                'count' => $sales->count(),
                'total' => round((float) $sales->sum('total'), 2),
                'cash' => round($cash, 2),
                'bank' => round($bank, 2),
                'credit' => round((float) $sales->sum('balance'), 2),
                'items' => round((float) $sales->sum('qty'), 3),
            ],
            'top' => $top,
            'can_void' => $this->canVoid(),
        ]);
    }

    private function findSale(string $no): Invoice
    {
        return Invoice::where('no', $no)->where('no', 'like', self::PREFIX . '%')->firstOrFail();
    }

    // ---------- Purani receipt dobara ----------
    public function show(string $no)
    {
        return response()->json($this->receipt($this->findSale($no)));
    }

    // ---------- Sale wapas (sirf aaj ki, aur sirf jin ko Cash/Bank ka access ho) ----------
    public function void(string $no)
    {
        if (!$this->canVoid()) {
            return $this->fail('Only a manager or accountant can cancel a sale.', 'sale', 403);
        }

        $invoice = $this->findSale($no);

        if ($invoice->date !== now()->toDateString()) {
            return $this->fail('Only today\'s sales can be cancelled.');
        }

        return DB::transaction(function () use ($invoice) {
            $invoice->load('payments');

            $byAccount = $invoice->payments->groupBy('account_id')->map(function ($rows) { return (float) $rows->sum('amount'); });
            $accounts = Account::whereIn('id', $byAccount->keys())->orderBy('id')->lockForUpdate()->get()->keyBy('id');

            // Is sale ka paisa kharch ho chuka ho to Cash/Bank 0 se neeche na jaye
            foreach ($byAccount as $id => $amount) {
                $a = $accounts->get($id);
                if ($a && $a->balance() - $amount < -0.004) {
                    return $this->fail('The money from this sale has already been spent. Cancelling it would take ' . $a->name . ' below 0.');
                }
            }

            foreach ($invoice->payments as $p) {
                AccountLedger::forget('invoice_payment', $p->id);
                $p->delete();
            }

            $invoice->items()->delete();
            $invoice->delete();

            return response()->json(['ok' => true]);
        });
    }
}