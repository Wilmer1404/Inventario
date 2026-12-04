<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('bienes', 'requiere_reimpresion')) {
            Schema::table('bienes', function (Blueprint $table) {
                $table->boolean('requiere_reimpresion')
                    ->default(false)
                    ->index()
                    ->after('observaciones');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('bienes', 'requiere_reimpresion')) {
            Schema::table('bienes', function (Blueprint $table) {
                $table->dropIndex(['requiere_reimpresion']);
                $table->dropColumn('requiere_reimpresion');
            });
        }
    }
};
