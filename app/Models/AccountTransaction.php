<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AccountTransaction extends Model
{
    use \App\Models\Concerns\Auditable;

    protected $fillable = [
        'account_id', 'date', 'direction', 'amount', 'kind', 'category', 'party', 'party_type', 'party_id', 'method', 'reference', 'note',
        'source_type', 'source_id', 'transfer_key', 'created_by',
    ];

    protected $casts = [
        'amount' => 'float',
    ];

    // General Entry ka voucher number, jaise GE-00012
    public function voucher(): string
    {
        return 'GE-' . str_pad((string) $this->id, 5, '0', STR_PAD_LEFT);
    }

    public function account()
    {
        return $this->belongsTo(Account::class);
    }
}