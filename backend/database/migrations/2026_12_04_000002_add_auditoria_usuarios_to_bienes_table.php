<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('bienes', function (Blueprint $table) {
            if (! Schema::hasColumn('bienes', 'registrado_por_id')) {
                $table->foreignId('registrado_por_id')
                    ->nullable()
                    ->after('requiere_reimpresion')
                    ->constrained('users')
                    ->nullOnDelete();
                $table->index('registrado_por_id');
            }

            if (! Schema::hasColumn('bienes', 'actualizado_por_id')) {
                $table->foreignId('actualizado_por_id')
                    ->nullable()
                    ->after('registrado_por_id')
                    ->constrained('users')
                    ->nullOnDelete();
                $table->index('actualizado_por_id');
            }
        });

        // Backfill seguro (compatible con MySQL 8 y SQLite) usando el primer movimiento histórico del bien
        if (
            Schema::hasTable('historial_movimientos') &&
            Schema::hasColumn('historial_movimientos', 'bien_id') &&
            Schema::hasColumn('historial_movimientos', 'user_id')
        ) {
            $validUserIds = DB::table('users')->pluck('id')->all();
            $validUserSet = array_flip($validUserIds);

            $bienesSinRegistrador = DB::table('bienes')
                ->whereNull('registrado_por_id')
                ->pluck('id');

            foreach ($bienesSinRegistrador as $bienId) {
                $primerMovimiento = DB::table('historial_movimientos')
                    ->where('bien_id', $bienId)
                    ->whereNotNull('user_id')
                    ->orderBy('created_at', 'asc')
                    ->orderBy('id', 'asc')
                    ->first(['user_id']);

                if ($primerMovimiento && isset($validUserSet[$primerMovimiento->user_id])) {
                    DB::table('bienes')
                        ->where('id', $bienId)
                        ->whereNull('registrado_por_id')
                        ->update(['registrado_por_id' => $primerMovimiento->user_id]);
                }
            }
        }
    }

    public function down(): void
    {
        Schema::table('bienes', function (Blueprint $table) {
            if (Schema::hasColumn('bienes', 'actualizado_por_id')) {
                $table->dropForeign(['actualizado_por_id']);
                $table->dropIndex(['actualizado_por_id']);
                $table->dropColumn('actualizado_por_id');
            }

            if (Schema::hasColumn('bienes', 'registrado_por_id')) {
                $table->dropForeign(['registrado_por_id']);
                $table->dropIndex(['registrado_por_id']);
                $table->dropColumn('registrado_por_id');
            }
        });
    }
};
