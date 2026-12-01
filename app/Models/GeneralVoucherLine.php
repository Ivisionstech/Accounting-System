<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Schema;

class GeneralVoucherLine extends Model
{
    protected $fillable = ['voucher_id', 'party_type', 'party_id', 'credit', 'debit', 'description'];

    protected $casts = [
        'credit' => 'float',
        'debit' => 'float',
    ];

    private static ?bool $ready = null;

    // Agar `php artisan migrate` abhi nahi chala to General Entry ke tables nahi hote.
    // Tab Customers, Vendors, Dashboard wagera ko tootne se bachane ke liye ye check hota hai.
    public static function tableReady(): bool
    {
        if (self::$ready === null) {
            self::$ready = Schema::hasTable('general_vouchers') && Schema::hasTable('general_voucher_lines');
        }

        return self::$ready;
    }

    public static function forgetTableCache(): void
    {
        self::$ready = null;
    }

    public function voucher()
    {
        return $this->belongsTo(GeneralVoucher::class, 'voucher_id');
    }
}