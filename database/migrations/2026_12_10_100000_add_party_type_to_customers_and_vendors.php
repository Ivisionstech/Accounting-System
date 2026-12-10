<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('customers', function (Blueprint $table) {
            $table->string('party_type')->default('customer');
        });

        Schema::table('vendors', function (Blueprint $table) {
            $table->string('party_type')->default('vendor');
        });
    }

    public function down(): void
    {
        Schema::table('customers', function (Blueprint $table) {
            $table->dropColumn('party_type');
        });

        Schema::table('vendors', function (Blueprint $table) {
            $table->dropColumn('party_type');
        });
    }
};
