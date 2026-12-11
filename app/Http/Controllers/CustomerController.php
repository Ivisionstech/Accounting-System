<?php

namespace App\Http\Controllers;
use App\Models\Customer;
use App\Models\Vendor;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use App\Models\Account;
use App\Services\AccountLedger;
use App\Services\PartyBalance;
use App\Models\GeneralVoucherLine;
use Illuminate\Validation\Rule;

class CustomerController extends Controller
{
    public function index()
    {
        // General Entry ki lines jo customer par hain
        $general = GeneralVoucherLine::tableReady()
            ? GeneralVoucherLine::with('voucher')->where('party_type', 'customer')->get()->groupBy('party_id')
            : collect();

        $customers = Customer::with('invoices.items', 'invoices.payments.account')->latest()->get()->map(function ($c) use ($general) {
            $ledger = [];
            $invoiceList = [];

            foreach ($general->get($c->id, collect()) as $line) {
                $got = $line->debit > 0;   // debit = customer ne hamein diya
                $no = $line->voucher ? $line->voucher->number() : 'General entry';

                // Humne customer ko diya (credit) = uska lena barhta hai (ledger ka Debit). Usne diya = kam hota hai (Credit)
                $ledger[] = [
                    'date' => $line->voucher ? $line->voucher->date : null,
                    'desc' => ($got ? 'Payment received' : 'Money given') . ' (' . $no . ')',
                    'title' => $got ? 'Payment received from ' . $c->name : 'Money given to ' . $c->name,
                    'detail' => $this->generalSummary($line, $no),
                    'debit' => $got ? 0 : (float) $line->credit,
                    'credit' => $got ? (float) $line->debit : 0,
                    'order' => 1,
                ];
            }

            foreach ($c->invoices as $inv) {
                // POS ki sale statement mein alag pehchani jaye, status (Paid / Partial / Unpaid) ke saath
                $isPos = str_starts_with((string) $inv->no, 'POS-');

                $ledger[] = [
                    'date' => $inv->date,
                    'desc' => ($isPos ? 'POS Sale ' : 'Invoice ') . $inv->no,
                    'title' => ($isPos ? 'POS Sale to ' : 'Sale Invoice to ') . $c->name,
                    'detail' => trim($inv->no . ' - ' . $this->itemsSummary($inv) . ' - ' . $inv->status(), ' -'),
                    'debit' => $inv->total(),
                    'credit' => 0,
                    'order' => 0,
                ];
    
                foreach ($inv->payments as $p) {
                    $ledger[] = [
                        'date' => $p->date,
                        'desc' => 'Payment received (' . $inv->no . ')',
                        'title' => 'Payment received from ' . $c->name,
                        'detail' => $this->paymentSummary($p, $inv),
                        'debit' => 0,
                        'credit' => $p->amount,
                        'order' => 1,
                    ];
                }
    
                $invoiceList[] = [
                    'no' => $inv->no,
                    'date' => $inv->date,
                    'amount' => $inv->total(),
                    'balance' => $inv->balance(),
                    'status' => $inv->status(),
                ];
            }
    
            usort($ledger, function ($a, $b) {
                return [$a['date'], $a['order']] <=> [$b['date'], $b['order']];
            });
    
            $row = $c->makeHidden('invoices')->toArray();
            $row['ledger'] = $ledger;
            $row['invoices'] = $invoiceList;
    
            return $row;
        });
    
        return response()->json($customers);
    }

    // Statement ke liye chhoti line: kya becha gaya, jaise "2 x Rice, 1 x Flour +2 more"
    private function itemsSummary($inv): string
    {
        $items = $inv->items;

        if ($items->isEmpty()) {
            return '';
        }

        $parts = $items->take(3)->map(function ($i) {
            $qty = rtrim(rtrim(number_format((float) $i->qty, 2, '.', ''), '0'), '.');

            $text = $qty . ' x ' . mb_strimwidth((string) $i->name, 0, 40, '...');

            // Invoice banate waqt jo description likhi thi wo bracket mein
            if (!empty($i->description)) {
                $text .= ' (' . mb_strimwidth((string) $i->description, 0, 60, '...') . ')';
            }

            return $text;
        })->all();

        $text = implode(', ', $parts);

        if ($items->count() > 3) {
            $text .= ' +' . ($items->count() - 3) . ' more';
        }

        return $text;
    }

    private function generalSummary($line, string $no): string
    {
        $parts = [$no];

        if ($line->voucher && !empty($line->voucher->reference)) {
            $parts[] = 'Ref ' . $line->voucher->reference;
        }

        if (!empty($line->description)) {
            $parts[] = $line->description;
        }

        return implode(' - ', $parts);
    }

    // Payment ki chhoti line: invoice number, tareeqa aur reference (agar save ho)
    private function paymentSummary($p, $inv): string
    {
        $parts = [$inv->no];

        if (trim((string) $p->method) !== '') {
            $parts[] = trim((string) $p->method);
        }

        // Bank ho to bank ka naam bhi (Cash ke saath naam dohrane ki zaroorat nahi)
        if ($p->account && $p->account->type !== 'cash' && !empty($p->account->name)) {
            $parts[] = $p->account->name;
        }

        if (!empty($p->reference)) {
            $parts[] = 'Ref ' . $p->reference;
        }

        return implode(' - ', $parts);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'phone' => 'required|string|max:50',
            'whatsapp' => 'nullable|string|max:50',
            'email' => 'nullable|email',
            'city' => 'nullable|string|max:100',
            'address' => 'nullable|string',
            'limit' => 'required|numeric',
            'opening' => 'required|numeric',
            'notes' => 'nullable|string',
            'also_vendor' => 'nullable|boolean',
        ]);

        // "Customer & Vendor" chuna ho to vendor bhi banta hai (sirf unke liye jinke paas Purchases ki ijazat ho)
        $alsoVendor = !empty($data['also_vendor']) && $request->user()->hasPermission('purchases');
        unset($data['also_vendor']);

        $data['party_type'] = $alsoVendor ? 'both' : 'customer';

        $vendorId = null;

        $customer = DB::transaction(function () use ($data, $alsoVendor, &$vendorId) {
            $customer = Customer::create($data);

            if ($alsoVendor) {
                $vendor = Vendor::create([
                    'name' => $customer->name,
                    'category' => 'Raw Material',
                    'phone' => $this->vendorPhone((string) $customer->phone),
                    'email' => $customer->email,
                    'city' => $customer->city,
                    'address' => $customer->address,
                    'notes' => $customer->notes,
                    'status' => 'active',
                    'terms' => 30,
                    'opening' => 0,
                    'party_type' => 'both',
                    'customer_id' => $customer->id,
                ]);

                $customer->update(['vendor_id' => $vendor->id]);
                $vendorId = $vendor->id;
            }

            return $customer;
        });

        return response()->json(['id' => $customer->id, 'vendor_id' => $vendorId]);
    }

    private function vendorPhone(string $phone): string
    {
        $digits = preg_replace('/\D/', '', $phone);

        return strlen($digits) === 11 ? substr($digits, 0, 4) . '-' . substr($digits, 4) : $phone;
    }

    public function update(Request $request, Customer $customer)
    {
        $data = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'phone' => 'sometimes|required|string|max:50',
            'whatsapp' => 'nullable|string|max:50',
            'email' => 'nullable|email',
            'city' => 'nullable|string|max:100',
            'address' => 'nullable|string',
            'limit' => 'sometimes|numeric',
            'opening' => 'sometimes|numeric',
            'notes' => 'nullable|string',
            'active' => 'sometimes|boolean',
        ]);

        $customer->update($data);

        return response()->json(['ok' => true]);
    }

    // Receive one payment from a customer. It is split over the unpaid invoices, oldest first.
    public function receive(Request $request, Customer $customer)
    {
        $customer->load('invoices.items', 'invoices.payments');

        $open = $customer->invoices
            ->filter(function ($inv) { return $inv->balance() > 0; })
            ->sortBy(function ($inv) { return $inv->date . '-' . str_pad($inv->id, 8, '0', STR_PAD_LEFT); });

        $totalDue = round($open->sum(function ($inv) { return $inv->balance(); }), 2);

        if ($totalDue <= 0) {
            return response()->json(['message' => 'This customer has no unpaid invoices.'], 422);
        }

        // Agar customer ka advance (General Entry) pehle se jama hai to utna kam wasool ho sakta hai
        $balance = PartyBalance::customerBalance($customer, PartyBalance::delta('customer', $customer->id));
        $totalDue = round(min($totalDue, $balance), 2);

        if ($totalDue <= 0) {
            return response()->json(['message' => 'This customer has nothing left to pay (advance already received).'], 422);
        }

        $data = $request->validate([
            'amount' => 'required|numeric|gt:0|lte:' . $totalDue,
            'date' => 'required|date|before_or_equal:today',
            'account_id' => ['required', Rule::exists('accounts', 'id')->where('active', true)],
            'reference' => 'nullable|string|max:60',
        ], [
            'account_id.required' => 'Choose where the money was received.',
            'account_id.exists' => 'This account is not available.',
        ]);

        $account = Account::findOrFail($data['account_id']);
        $method = $account->type === 'cash' ? 'Cash' : 'Bank';

        DB::transaction(function () use ($open, $data, $account, $method, $customer) {
            $left = round((float) $data['amount'], 2);

            foreach ($open as $inv) {
                if ($left <= 0) { break; }

                $pay = min($left, $inv->balance());

                $payment = $inv->payments()->create([
                    'amount' => $pay,
                    'date' => $data['date'],
                    'account_id' => $account->id,
                    'method' => $method,
                    'reference' => $data['reference'] ?? null,
                ]);

                if (\Illuminate\Support\Facades\Schema::hasColumn('invoice_payments', 'created_by')) {
                    $payment->forceFill(['created_by' => auth()->id()])->save();
                }

                AccountLedger::post(
                    $account,
                    'in',
                    (float) $pay,
                    $data['date'],
                    'payment_in',
                    'invoice_payment',
                    $payment->id,
                    $method,
                    $data['reference'] ?? null,
                    'Received ' . $inv->no . ' from ' . $customer->name
                );

                $left = round($left - $pay, 2);
            }
        });
        return response()->json(['ok' => true]);
    }
}