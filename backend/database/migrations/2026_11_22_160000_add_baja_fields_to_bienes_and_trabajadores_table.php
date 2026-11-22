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
            $table->string('estado_registro', 20)->default('ACTIVO')->index()->after('estado_conservacion');
            $table->text('motivo_baja')->nullable()->after('observaciones');
            $table->timestamp('fecha_baja')->nullable()->after('motivo_baja');
            $table->foreignId('usuario_baja_id')->nullable()->after('fecha_baja')->constrained('users')->nullOnDelete();
        });

        Schema::table('trabajadores', function (Blueprint $table) {
            $table->text('motivo_baja')->nullable()->after('activo');
            $table->timestamp('fecha_baja')->nullable()->after('motivo_baja');
            $table->foreignId('usuario_baja_id')->nullable()->after('fecha_baja')->constrained('users')->nullOnDelete();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('bienes', function (Blueprint $table) {
            $table->dropForeign(['usuario_baja_id']);
            $table->dropColumn(['usuario_baja_id', 'fecha_baja', 'motivo_baja', 'estado_registro']);
        });

        Schema::table('trabajadores', function (Blueprint $table) {
            $table->dropForeign(['usuario_baja_id']);
            $table->dropColumn(['usuario_baja_id', 'fecha_baja', 'motivo_baja']);
        });
    }
};
