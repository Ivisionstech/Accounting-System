<?php

namespace App\Http\Controllers;

use App\Models\Account;
use App\Models\AccountTransaction;
use App\Models\Customer;
use App\Models\GeneralVoucher;
use App\Models\GeneralVoucherLine;
use App\Models\User;
use App\Models\Vendor;
use App\Services\GeneralParties;
use App\Services\PartyBalance;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

// General Entry (voucher): aik entry mein kai lines. Har line mein aik account (Cash/Bank, Customer,
// Vendor ya Other) hota hai aur us mein paisa AAYA (Credit) ya GAYA (Debit).
// Paisa kahin se niklay aur kahin jaye, is liye Total Debit aur Total Credit barabar hone chahiye.
// Cash/Bank lines ke liye Cash aur Bank ki entries bhi ban jati hain, is liye unka balance khud theek rehta hai.
class GeneralEntryController extends Controller
{
    private function fail(string $message, string $field = 'lines')
    {
        return response()->json(['message' => $message, 'errors' => [$field => [$message]]], 422);
    }

    // `php artisan migrate` abhi nahi chala to saaf message de, error page nahi
    private function notReady()
    {
        if (GeneralVoucherLine::tableReady()) {
            return null;
        }

        return response()->json(['message' => 'General Entry tables are missing. Run "php artisan migrate" once, then refresh this page.'], 503);
    }

    private function money($n): string
    {
        return number_format((float) $n, 2);
    }

    private function accountLabel(Account $a): string
    {
        return $a->type === 'cash' ? $a->name : $a->name . ($a->last4 ? ' (' . $a->last4 . ')' : '');
    }

    // ---------- Vouchers ko JSON mein badalna ----------
    private function rows($vouchers): array
    {
        $vouchers = collect($vouchers);
        $lines = $vouchers->flatMap(function ($v) { return $v->lines; });
        $names = GeneralParties::names($lines);
        $users = User::whereIn('id', $vouchers->pluck('created_by')->filter()->unique())->pluck('name', 'id');

        return $vouchers->map(function ($v) use ($names, $users) {
            return [
                'id' => $v->id,
                'voucher' => $v->number(),
                'date' => $v->date,
                'reference' => $v->reference ?? '',
                'total' => round((float) $v->lines->sum('debit'), 2),
                'by' => $v->created_by ? ($users[$v->created_by] ?? '') : '',
                'created' => $v->created_at ? $v->created_at->format('Y-m-d H:i') : '',
                'lines' => $v->lines->map(function ($l) use ($names) {
                    return [
                        'type' => $l->party_type,
                        'id' => $l->party_id,
                        'key' => $l->party_type . ':' . $l->party_id,
                        'name' => $names[$l->party_type . ':' . $l->party_id] ?? 'Deleted',
                        'credit' => (float) $l->credit,
                        'debit' => (float) $l->debit,
                        'description' => $l->description ?? '',
                    ];
                })->values()->all(),
            ];
        })->values()->all();
    }

    // ---------- Entry page ke liye accounts, customers, vendors ----------
    public function meta(Request $request)
    {
        // Accounts, customers aur vendors in tables par nahi, is liye migrate se pehle bhi list dikhti hai.
        // Sirf "recent" ke liye General Entry ke tables chahiye.
        $ready = GeneralVoucherLine::tableReady();
        $all = $request->boolean('all');

        $accounts = Account::when(!$all, function ($q) { $q->where('active', true); })
            ->orderByRaw("type = 'cash' desc")->orderBy('name')->get()
            ->map(function ($a) {
                return [
                    'key' => 'account:' . $a->id,
                    'type' => $a->type,
                    'name' => $this->accountLabel($a),
                    'note' => 'Balance ' . $this->money($a->balance()),
                    'balance' => $a->balance(),
                ];
            })->values();

        $customers = Customer::when(!$all, function ($q) { $q->where('active', true); })
            ->orderBy('name')->get(['id', 'name', 'phone'])
            ->map(function ($c) { return ['key' => 'customer:' . $c->id, 'name' => $c->name, 'note' => $c->phone ?: 'Customer']; })->values();

        $vendors = Vendor::when(!$all, function ($q) { $q->where('status', 'active'); })
            ->orderBy('name')->get(['id', 'name', 'company'])
            ->map(function ($v) { return ['key' => 'vendor:' . $v->id, 'name' => $v->name, 'note' => $v->company ?: 'Vendor']; })->values();

        $others = collect(GeneralParties::OTHER)->map(function ($o, $id) {
            return ['key' => 'other:' . $id, 'name' => $o['name'], 'note' => $o['note']];
        })->values();

        $recent = ($all || !$ready) ? [] : $this->rows(GeneralVoucher::with('lines')->orderByDesc('id')->limit(5)->get());

        return response()->json([
            'accounts' => $accounts,
            'customers' => $customers,
            'vendors' => $vendors,
            'others' => $others,
            'recent' => $recent,
            'ready' => $ready,
            // Upar ke summary cards ke liye: ab tak ka total expense
            'expense' => round((float) \App\Models\Expense::sum('amount'), 2),
        ]);
    }

    // ---------- Customer / Vendor ka maujooda balance (line ke neeche dikhane ke liye) ----------
    public function party(Request $request)
    {
        if ($blocked = $this->notReady()) {
            return $blocked;
        }

        $v = $request->validate([
            'type' => 'required|in:customer,vendor',
            'id' => 'required|integer',
        ]);

        $model = $v['type'] === 'customer' ? Customer::find($v['id']) : Vendor::find($v['id']);

        if (!$model) {
            return $this->fail('This ' . $v['type'] . ' was not found.', 'party');
        }

        $delta = PartyBalance::delta($v['type'], $model->id);

        return response()->json([
            'type' => $v['type'],
            'id' => $model->id,
            'name' => $model->name,
            'balance' => $v['type'] === 'customer'
                ? PartyBalance::customerBalance($model, $delta)
                : PartyBalance::vendorBalance($model, $delta),
        ]);
    }

    // ---------- Nayi entry ----------
    public function store(Request $request)
    {
        if ($blocked = $this->notReady()) {
            return $blocked;
        }

        $data = $request->validate([
            'date' => 'required|date|before_or_equal:today',
            'reference' => 'nullable|string|max:60',
            'lines' => 'required|array|min:2|max:30',
            'lines.*.type' => 'required|in:account,customer,vendor,other',
            'lines.*.id' => 'required|integer|min:1',
            'lines.*.credit' => 'nullable|numeric|min:0|max:100000000',
            'lines.*.debit' => 'nullable|numeric|min:0|max:100000000',
            'lines.*.description' => 'nullable|string|max:150',
        ], [
            'lines.required' => 'Add at least two entries.',
            'lines.min' => 'Add at least two entries.',
            'lines.*.type.required' => 'Choose an account for every entry.',
            'lines.*.id.required' => 'Choose an account for every entry.',
            'date.before_or_equal' => 'Date cannot be in the future.',
        ]);

        // Har line mein Credit ya Debit, dono nahi
        $lines = [];
        $credit = 0;
        $debit = 0;

        foreach ($data['lines'] as $i => $l) {
            $c = round((float) ($l['credit'] ?? 0), 2);
            $d = round((float) ($l['debit'] ?? 0), 2);

            if (($c > 0) === ($d > 0)) {
                return $this->fail('Entry ' . ($i + 1) . ': enter either Credit or Debit, not both and not empty.');
            }

            $lines[] = ['type' => $l['type'], 'id' => (int) $l['id'], 'credit' => $c, 'debit' => $d, 'description' => trim((string) ($l['description'] ?? '')) ?: null];
            $credit += $c;
            $debit += $d;
        }

        $credit = round($credit, 2);
        $debit = round($debit, 2);

        if (abs($credit - $debit) > 0.004) {
            return $this->fail('Total Debit and Total Credit must be equal. Difference: ' . $this->money(abs($credit - $debit)) . '.');
        }

        return DB::transaction(function () use ($data, $lines) {
            // Jo accounts / customers / vendors chune gaye wo maujood aur active hon
            $accountIds = collect($lines)->where('type', 'account')->pluck('id')->unique()->sort()->values();
            $accounts = Account::whereIn('id', $accountIds)->orderBy('id')->lockForUpdate()->get()->keyBy('id');

            foreach ($lines as $i => $l) {
                $n = $i + 1;

                if ($l['type'] === 'account') {
                    $a = $accounts->get($l['id']);
                    if (!$a || !$a->active) { return $this->fail('Entry ' . $n . ': this Cash/Bank account is not available.'); }
                } elseif ($l['type'] === 'customer') {
                    $c = Customer::find($l['id']);
                    if (!$c) { return $this->fail('Entry ' . $n . ': customer not found.'); }
                    if (!$c->active) { return $this->fail('Entry ' . $n . ': ' . $c->name . ' is inactive.'); }
                } elseif ($l['type'] === 'vendor') {
                    $v = Vendor::find($l['id']);
                    if (!$v) { return $this->fail('Entry ' . $n . ': vendor not found.'); }
                    if ($v->status !== 'active') { return $this->fail('Entry ' . $n . ': ' . $v->name . ' is inactive.'); }
                } elseif (!isset(GeneralParties::OTHER[$l['id']])) {
                    return $this->fail('Entry ' . $n . ': choose a valid account.');
                }
            }

            if (collect($lines)->where('type', '!=', 'other')->isEmpty()) {
                return $this->fail('Add at least one Cash/Bank, Customer or Vendor entry.');
            }

            // Cash / Bank kabhi 0 se neeche nahi ja sakta (voucher ki sab lines ko mila kar)
            $net = [];
            foreach ($lines as $l) {
                if ($l['type'] === 'account') {
                    $net[$l['id']] = ($net[$l['id']] ?? 0) + $l['credit'] - $l['debit'];
                }
            }

            foreach ($net as $id => $change) {
                $a = $accounts[$id];
                if ($a->balance() + $change < -0.004) {
                    return $this->fail('Not enough money in ' . $this->accountLabel($a) . '. Available: ' . $this->money($a->balance()) . '.');
                }
            }

            $voucher = GeneralVoucher::create([
                'date' => $data['date'],
                'reference' => trim((string) ($data['reference'] ?? '')) ?: null,
                'created_by' => auth()->id(),
            ]);

            foreach ($lines as $l) {
                $line = GeneralVoucherLine::create([
                    'voucher_id' => $voucher->id,
                    'party_type' => $l['type'],
                    'party_id' => $l['id'],
                    'credit' => $l['credit'],
                    'debit' => $l['debit'],
                    'description' => $l['description'],
                ]);

                if ($l['type'] === 'account') {
                    $a = $accounts[$l['id']];

                    AccountTransaction::create([
                        'account_id' => $a->id,
                        'date' => $data['date'],
                        'direction' => $l['credit'] > 0 ? 'in' : 'out',
                        'amount' => $l['credit'] > 0 ? $l['credit'] : $l['debit'],
                        'kind' => 'general',
                        'method' => $a->type === 'cash' ? 'Cash' : 'Bank',
                        'reference' => $voucher->reference,
                        'note' => $l['description'],
                        'source_type' => 'general_line',
                        'source_id' => $line->id,
                        'created_by' => auth()->id(),
                    ]);
                }
            }

            return response()->json(['id' => $voucher->id, 'voucher' => $voucher->number()]);
        });
    }

    // ---------- History ke filters (page aur CSV dono yahi use karte hain) ----------
    private function filtered(Request $request)
    {
        $v = $request->validate([
            'from' => 'nullable|date',
            'to' => 'nullable|date',
            'party' => ['nullable', 'regex:/^(account|customer|vendor|other):\d+$/'],
            'q' => 'nullable|string|max:80',
        ]);

        $query = GeneralVoucher::query();

        if (!empty($v['from'])) {
            $query->where('date', '>=', $v['from']);
        }
        if (!empty($v['to'])) {
            $query->where('date', '<=', $v['to']);
        }

        if (!empty($v['party'])) {
            [$type, $id] = explode(':', $v['party']);
            $query->whereHas('lines', function ($l) use ($type, $id) {
                $l->where('party_type', $type)->where('party_id', (int) $id);
            });
        }

        $term = trim((string) ($v['q'] ?? ''));
        if ($term !== '') {
            $like = '%' . $term . '%';
            $customerIds = Customer::where('name', 'like', $like)->pluck('id');
            $vendorIds = Vendor::where('name', 'like', $like)->pluck('id');
            $accountIds = Account::where('name', 'like', $like)->pluck('id');
            $otherIds = collect(GeneralParties::OTHER)->filter(function ($o) use ($term) {
                return stripos($o['name'], $term) !== false;
            })->keys();

            $query->where(function ($w) use ($like, $term, $customerIds, $vendorIds, $accountIds, $otherIds) {
                $w->where('reference', 'like', $like)
                    ->orWhereHas('lines', function ($l) use ($like, $customerIds, $vendorIds, $accountIds, $otherIds) {
                        $l->where(function ($x) use ($like, $customerIds, $vendorIds, $accountIds, $otherIds) {
                            $x->where('description', 'like', $like)
                                ->orWhere(function ($y) use ($customerIds) { $y->where('party_type', 'customer')->whereIn('party_id', $customerIds); })
                                ->orWhere(function ($y) use ($vendorIds) { $y->where('party_type', 'vendor')->whereIn('party_id', $vendorIds); })
                                ->orWhere(function ($y) use ($accountIds) { $y->where('party_type', 'account')->whereIn('party_id', $accountIds); })
                                ->orWhere(function ($y) use ($otherIds) { $y->where('party_type', 'other')->whereIn('party_id', $otherIds); });
                        });
                    });

                // "GE-00012" ya "12" likhne par voucher number se bhi mil jaye
                if (preg_match('/^(?:GE-?)?0*(\d+)$/i', $term, $m)) {
                    $w->orWhere('id', (int) $m[1]);
                }
            });
        }

        return $query;
    }

    public function history(Request $request)
    {
        if ($blocked = $this->notReady()) {
            return $blocked;
        }

        $base = $this->filtered($request);

        $perPage = (int) $request->input('per_page', 10);
        $perPage = in_array($perPage, [10, 25, 50, 100], true) ? $perPage : 10;

        $lineQuery = function () use ($base) {
            return GeneralVoucherLine::whereIn('voucher_id', (clone $base)->select('general_vouchers.id'));
        };

        $moved = (float) $lineQuery()->sum('debit');
        $cashIn = (float) $lineQuery()->where('party_type', 'account')->sum('credit');
        $cashOut = (float) $lineQuery()->where('party_type', 'account')->sum('debit');

        // Sab se zyada istemal hone wale accounts
        $top = $lineQuery()
            ->selectRaw('party_type, party_id, sum(credit + debit) as total, count(distinct voucher_id) as n')
            ->groupBy('party_type', 'party_id')
            ->orderByDesc('total')
            ->limit(6)
            ->get();

        $topNames = GeneralParties::names($top);

        $page = (clone $base)->with('lines')->orderByDesc('date')->orderByDesc('id')->paginate($perPage);

        return response()->json([
            'summary' => [
                'count' => $page->total(),
                'moved' => round($moved, 2),
                'cash_in' => round($cashIn, 2),
                'cash_out' => round($cashOut, 2),
            ],
            'top' => $top->map(function ($t) use ($topNames) {
                return [
                    'key' => $t->party_type . ':' . $t->party_id,
                    'type' => $t->party_type,
                    'name' => $topNames[$t->party_type . ':' . $t->party_id] ?? 'Deleted',
                    'total' => round((float) $t->total, 2),
                    'count' => (int) $t->n,
                ];
            })->values(),
            'rows' => $this->rows($page->items()),
            'page' => $page->currentPage(),
            'last_page' => $page->lastPage(),
            'total' => $page->total(),
            'per_page' => $perPage,
        ]);
    }

    // ---------- CSV (Excel mein khulti hai) ----------
    public function export(Request $request)
    {
        if ($blocked = $this->notReady()) {
            return $blocked;
        }

        $query = $this->filtered($request);

        // Excel formula na chala de, is liye = + - @ se shuru hone wale text ke aage ' laga dete hain
        $safe = function ($v) {
            $v = (string) $v;

            return $v !== '' && strpbrk($v[0], "=+-@\t\r") !== false ? "'" . $v : $v;
        };

        $labels = ['account' => 'Cash/Bank', 'customer' => 'Customer', 'vendor' => 'Vendor', 'other' => 'Other'];
        $file = 'general-entries-' . now()->format('Y-m-d') . '.csv';

        return response()->streamDownload(function () use ($query, $safe, $labels) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Voucher', 'Date', 'Account type', 'Account', 'Credit (money in)', 'Debit (money out)', 'Description', 'Reference', 'Entered by']);

            $query->with('lines')->orderByDesc('date')->orderByDesc('id')->chunk(200, function ($chunk) use ($out, $safe, $labels) {
                foreach ($this->rows($chunk) as $r) {
                    foreach ($r['lines'] as $l) {
                        fputcsv($out, [
                            $r['voucher'],
                            $r['date'],
                            $labels[$l['type']] ?? '',
                            $safe($l['name']),
                            $l['credit'] > 0 ? $l['credit'] : '',
                            $l['debit'] > 0 ? $l['debit'] : '',
                            $safe($l['description']),
                            $safe($r['reference']),
                            $safe($r['by']),
                        ]);
                    }
                }
            });

            fclose($out);
        }, $file, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    // ---------- Delete ----------
    public function destroy($id)
    {
        if ($blocked = $this->notReady()) {
            return $blocked;
        }

        $voucher = GeneralVoucher::findOrFail($id);

        return DB::transaction(function () use ($voucher) {
            $voucher->load('lines');

            $ids = $voucher->lines->where('party_type', 'account')->pluck('party_id')->unique()->sort()->values();
            $accounts = Account::whereIn('id', $ids)->orderBy('id')->lockForUpdate()->get()->keyBy('id');

            // Is entry ko hatane se koi Cash/Bank 0 se neeche na jaye
            $net = [];
            foreach ($voucher->lines->where('party_type', 'account') as $l) {
                $net[$l->party_id] = ($net[$l->party_id] ?? 0) + $l->credit - $l->debit;
            }

            foreach ($net as $id => $change) {
                $a = $accounts->get($id);
                if ($a && $a->balance() - $change < -0.004) {
                    return $this->fail('This money has already been spent. Deleting it would take ' . $this->accountLabel($a) . ' below 0.', 'voucher');
                }
            }

            foreach ($voucher->lines as $l) {
                AccountTransaction::where('source_type', 'general_line')->where('source_id', $l->id)->delete();
            }

            GeneralVoucherLine::where('voucher_id', $voucher->id)->delete();
            $voucher->delete();

            return response()->json(['ok' => true]);
        });
    }
}