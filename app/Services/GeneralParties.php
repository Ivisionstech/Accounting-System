<?php

namespace App\Services;

use App\Models\Account;
use App\Models\Customer;
use App\Models\Vendor;

// General Entry ki lines mein jin cheezon ka naam aata hai (Cash/Bank, Customer, Vendor, Other)
class GeneralParties
{
    // Ye accounts ki tarah nahi, bas jorr ke liye hain (owner ka paisa, loan wagera)
    public const OTHER = [
        1 => ['name' => 'Owner / Capital', 'note' => 'Owner puts in or takes out money'],
        2 => ['name' => 'Loan', 'note' => 'Loan taken or repaid'],
        3 => ['name' => 'Other Income / Expense', 'note' => 'Anything else'],
        4 => ['name' => 'Salary', 'note' => 'Salaries and wages'],
        5 => ['name' => 'Rent & Utilities', 'note' => 'Rent, electricity, gas, internet'],
        6 => ['name' => 'Advance', 'note' => 'Advance given or received'],
        7 => ['name' => 'Refund', 'note' => 'Refund received'],
    ];

    public const TYPES = ['account', 'customer', 'vendor', 'other'];

    // ["customer:5" => "Ali Traders", ...] un lines ke liye jo di jayein
    public static function names($lines): array
    {
        $by = collect($lines)->groupBy('party_type');
        $names = [];

        $ids = function ($type) use ($by) {
            return $by->get($type, collect())->pluck('party_id')->unique()->values();
        };

        foreach (Account::whereIn('id', $ids('account'))->get() as $a) {
            $names['account:' . $a->id] = $a->name;
        }
        foreach (Customer::whereIn('id', $ids('customer'))->get(['id', 'name']) as $c) {
            $names['customer:' . $c->id] = $c->name;
        }
        foreach (Vendor::whereIn('id', $ids('vendor'))->get(['id', 'name']) as $v) {
            $names['vendor:' . $v->id] = $v->name;
        }
        foreach (self::OTHER as $id => $o) {
            $names['other:' . $id] = $o['name'];
        }

        return $names;
    }
}