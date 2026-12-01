<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Aik General Entry (voucher) mein kai lines hoti hain
        Schema::create('general_vouchers', function (Blueprint $table) {
            $table->id();
            $table->date('date');
            $table->string('reference', 60)->nullable();
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamps();

            $table->index('date');
        });

        // Har line: kis account mein paisa aaya (credit) ya gaya (debit)
        // party_type: account (Cash/Bank) | customer | vendor | other
        Schema::create('general_voucher_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('voucher_id')->constrained('general_vouchers')->cascadeOnDelete();
            $table->string('party_type', 10);
            $table->unsignedBigInteger('party_id');
            $table->decimal('credit', 15, 2)->default(0);
            $table->decimal('debit', 15, 2)->default(0);
            $table->string('description', 150)->nullable();
            $table->timestamps();

            $table->index(['party_type', 'party_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('general_voucher_lines');
        Schema::dropIfExists('general_vouchers');
    }
};