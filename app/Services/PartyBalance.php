<?php

namespace App\Services;

use App\Models\Customer;
use App\Models\GeneralVoucherLine;
use App\Models\Vendor;

// Customer aur Vendor ka balance nikalne ka AIK hi jagah. Customers, Vendors, Dashboard aur
// General Entry sab isi ko use karte hain, is liye kahin bhi hisab alag alag nahi hota.
//
// General Entry ki line: Credit = us account mein paisa AAYA, Debit = us account se paisa GAYA.
//   Customer: humne customer ko diya (credit) -> uska lena barhta hai; usne hamein diya (debit) -> kam hota hai.
//   Vendor:   humne vendor ko diya (credit)   -> hamara dena kam hota hai; usne hamein diya (debit) -> barhta hai.
// Ye "on account" hai: balance par asar karti hai, kisi khaas invoice/purchase par nahi.
// Koi alag balance save nahi hota, sab kuch lines se hi nikalta hai, is liye voucher delete karne par
// balance khud wapas theek ho jata hai.
class PartyBalance
{
    private static function change(string $type, float $credit, float $debit): float
    {
        return round($type === 'customer' ? $credit - $debit : $debit - $credit, 2);
    }

    // Har party ke liye balance mein tabdeeli. [party_id => rakam]
    public static function deltaAll(string $type): array
    {
        if (!GeneralVoucherLine::tableReady()) {
            return [];
        }

        $rows = GeneralVoucherLine::where('party_type', $type)
            ->selectRaw('party_id, sum(credit) as c, sum(debit) as d')
            ->groupBy('party_id')
            ->get();

        $map = [];

        foreach ($rows as $r) {
            $map[$r->party_id] = self::change($type, (float) $r->c, (float) $r->d);
        }

        return $map;
    }

    public static function delta(string $type, int $id): float
    {
        if (!GeneralVoucherLine::tableReady()) {
            return 0.0;
        }

        $r = GeneralVoucherLine::where('party_type', $type)->where('party_id', $id)
            ->selectRaw('sum(credit) as c, sum(debit) as d')->first();

        return self::change($type, (float) ($r->c ?? 0), (float) ($r->d ?? 0));
    }

    // Customer: plus = customer ne hamein dena hai, minus = hum ne customer ko dena hai (us ka advance)
    public static function customerBalance(Customer $c, float $delta): float
    {
        $c->loadMissing('invoices.items', 'invoices.payments');

        $b = (float) $c->opening;

        foreach ($c->invoices as $i) {
            $b += $i->total() - $i->paidAmount();
        }

        return round($b + $delta, 2);
    }

    // Vendor: plus = hum ne vendor ko dena hai, minus = vendor ke paas hamara advance para hai
    public static function vendorBalance(Vendor $v, float $delta): float
    {
        $v->loadMissing('payments', 'purchases.items', 'purchases.payments');

        $openingLeft = max(round($v->opening - (float) $v->payments->sum('amount'), 2), 0);
        $due = (float) $v->purchases->sum(function ($p) { return $p->balance(); });

        return round($openingLeft + $due + $delta, 2);
    }
}