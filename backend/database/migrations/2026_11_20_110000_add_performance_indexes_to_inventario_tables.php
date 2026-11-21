<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('bienes', function (Blueprint $table) {
            $table->index('oficina_id');
            $table->index('trabajador_id');
            $table->index('numero_serie');
            $table->index('estado_conservacion');
        });

        Schema::table('verificaciones_inventario', function (Blueprint $table) {
            $table->index('campana_id');
            $table->index('fecha_verificacion');
        });

        Schema::table('trabajadores', function (Blueprint $table) {
            $table->index('oficina_id');
            $table->index('nombre_completo');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('trabajadores', function (Blueprint $table) {
            $table->dropIndex(['oficina_id']);
            $table->dropIndex(['nombre_completo']);
        });

        Schema::table('verificaciones_inventario', function (Blueprint $table) {
            $table->dropIndex(['campana_id']);
            $table->dropIndex(['fecha_verificacion']);
        });

        Schema::table('bienes', function (Blueprint $table) {
            $table->dropIndex(['oficina_id']);
            $table->dropIndex(['trabajador_id']);
            $table->dropIndex(['numero_serie']);
            $table->dropIndex(['estado_conservacion']);
        });
    }
};
