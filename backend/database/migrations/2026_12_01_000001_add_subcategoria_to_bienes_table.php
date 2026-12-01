<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('bienes', 'subcategoria')) {
            Schema::table('bienes', function (Blueprint $table) {
                $table->string('subcategoria', 100)->nullable()->after('categoria');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('bienes', 'subcategoria')) {
            Schema::table('bienes', function (Blueprint $table) {
                $table->dropColumn('subcategoria');
            });
        }
    }
};
