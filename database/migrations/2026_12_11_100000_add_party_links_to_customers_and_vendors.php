<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('customers', function (Blueprint $table) {
            if (!Schema::hasColumn('customers', 'party_type')) {
                $table->string('party_type')->default('customer');
            }
            if (!Schema::hasColumn('customers', 'vendor_id')) {
                $table->unsignedBigInteger('vendor_id')->nullable();
            }
        });

        Schema::table('vendors', function (Blueprint $table) {
            if (!Schema::hasColumn('vendors', 'party_type')) {
                $table->string('party_type')->default('vendor');
            }
            if (!Schema::hasColumn('vendors', 'customer_id')) {
                $table->unsignedBigInteger('customer_id')->nullable();
            }
        });
    }

    public function down(): void
    {
        Schema::table('customers', function (Blueprint $table) {
            $table->dropColumn('vendor_id');
        });

        Schema::table('vendors', function (Blueprint $table) {
            $table->dropColumn('customer_id');
        });
    }
};