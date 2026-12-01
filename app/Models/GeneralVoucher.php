<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class GeneralVoucher extends Model
{
    use \App\Models\Concerns\Auditable;

    protected $fillable = ['date', 'reference', 'created_by'];

    // Voucher number, jaise GE-00012
    public function number(): string
    {
        return 'GE-' . str_pad((string) $this->id, 5, '0', STR_PAD_LEFT);
    }

    public function lines()
    {
        return $this->hasMany(GeneralVoucherLine::class, 'voucher_id')->orderBy('id');
    }
}