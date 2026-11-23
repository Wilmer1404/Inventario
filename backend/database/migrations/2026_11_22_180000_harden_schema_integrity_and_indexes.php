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
        // A) Hacer marca y modelo opcionales en bienes, e indexar categoria si no existe
        Schema::table('bienes', function (Blueprint $table) {
            $table->string('marca')->nullable()->change();
            $table->string('modelo')->nullable()->change();
        });

        $hasCategoriaIndex = false;
        foreach (Schema::getIndexes('bienes') as $idx) {
            if (($idx['columns'] ?? []) === ['categoria'] || ($idx['name'] ?? '') === 'bienes_categoria_index') {
                $hasCategoriaIndex = true;
                break;
            }
        }
        if (! $hasCategoriaIndex) {
            Schema::table('bienes', function (Blueprint $table) {
                $table->index('categoria');
            });
        }

        // B) Proteger integridad histórica (cambiar cascadeOnDelete a restrictOnDelete)
        Schema::table('verificaciones_inventario', function (Blueprint $table) {
            $table->dropForeign(['campana_id']);
            $table->dropForeign(['bien_id']);
            $table->foreign('campana_id')->references('id')->on('campanas_inventario')->cascadeOnUpdate()->restrictOnDelete();
            $table->foreign('bien_id')->references('id')->on('bienes')->cascadeOnUpdate()->restrictOnDelete();
        });

        Schema::table('historial_movimientos', function (Blueprint $table) {
            $table->dropForeign(['bien_id']);
            $table->foreign('bien_id')->references('id')->on('bienes')->cascadeOnUpdate()->restrictOnDelete();
        });

        // C) Limpiar índices estrictamente duplicados
        $safeDropDuplicateIndex = function (string $tableName, string $indexName, string $columnName) {
            if (! Schema::hasTable($tableName)) {
                return;
            }
            $indexes = Schema::getIndexes($tableName);
            $targetIndexExists = false;
            $coveringIndexCount = 0;

            foreach ($indexes as $idx) {
                if (($idx['name'] ?? '') === $indexName) {
                    $targetIndexExists = true;
                }
                $cols = $idx['columns'] ?? [];
                if (! empty($cols) && $cols[0] === $columnName) {
                    $coveringIndexCount++;
                }
            }

            // Eliminar solo si existe el índice Y existe al menos otro índice que cubra la columna
            if ($targetIndexExists && $coveringIndexCount > 1) {
                Schema::table($tableName, function (Blueprint $table) use ($indexName) {
                    $table->dropIndex($indexName);
                });
            }
        };

        // 1. bienes: bienes_codigo_qr_index (duplicado de bienes_codigo_qr_unique)
        $safeDropDuplicateIndex('bienes', 'bienes_codigo_qr_index', 'codigo_qr');

        // 2. verificaciones_inventario: verificaciones_inventario_campana_id_index (cubierto por unique campana_id, bien_id)
        $safeDropDuplicateIndex('verificaciones_inventario', 'verificaciones_inventario_campana_id_index', 'campana_id');

        // 3. FK indexes en bienes y trabajadores (únicamente si existen duplicados para evitar error MySQL 1553)
        $safeDropDuplicateIndex('bienes', 'bienes_oficina_id_index', 'oficina_id');
        $safeDropDuplicateIndex('bienes', 'bienes_trabajador_id_index', 'trabajador_id');
        $safeDropDuplicateIndex('trabajadores', 'trabajadores_oficina_id_index', 'oficina_id');

        // D) Nuevos índices de rendimiento útiles
        if (Schema::hasTable('lotes_qr')) {
            $hasPrefFin = false;
            foreach (Schema::getIndexes('lotes_qr') as $idx) {
                if (($idx['columns'] ?? []) === ['prefijo', 'numero_fin'] || ($idx['name'] ?? '') === 'lotes_qr_prefijo_numero_fin_index') {
                    $hasPrefFin = true;
                    break;
                }
            }
            if (! $hasPrefFin) {
                Schema::table('lotes_qr', function (Blueprint $table) {
                    $table->index(['prefijo', 'numero_fin']);
                });
            }
        }

        if (Schema::hasTable('historial_movimientos')) {
            $hasCreatedAt = false;
            foreach (Schema::getIndexes('historial_movimientos') as $idx) {
                if (($idx['columns'] ?? []) === ['created_at'] || ($idx['name'] ?? '') === 'historial_movimientos_created_at_index') {
                    $hasCreatedAt = true;
                    break;
                }
            }
            if (! $hasCreatedAt) {
                Schema::table('historial_movimientos', function (Blueprint $table) {
                    $table->index('created_at');
                });
            }
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (Schema::hasTable('historial_movimientos')) {
            $indexes = Schema::getIndexes('historial_movimientos');
            foreach ($indexes as $idx) {
                if (($idx['name'] ?? '') === 'historial_movimientos_created_at_index' || ($idx['columns'] ?? []) === ['created_at']) {
                    Schema::table('historial_movimientos', function (Blueprint $table) {
                        $table->dropIndex(['created_at']);
                    });
                    break;
                }
            }

            Schema::table('historial_movimientos', function (Blueprint $table) {
                $table->dropForeign(['bien_id']);
                $table->foreign('bien_id')->references('id')->on('bienes')->cascadeOnUpdate()->cascadeOnDelete();
            });
        }

        if (Schema::hasTable('lotes_qr')) {
            $indexes = Schema::getIndexes('lotes_qr');
            foreach ($indexes as $idx) {
                if (($idx['name'] ?? '') === 'lotes_qr_prefijo_numero_fin_index' || ($idx['columns'] ?? []) === ['prefijo', 'numero_fin']) {
                    Schema::table('lotes_qr', function (Blueprint $table) {
                        $table->dropIndex(['prefijo', 'numero_fin']);
                    });
                    break;
                }
            }
        }

        if (Schema::hasTable('verificaciones_inventario')) {
            Schema::table('verificaciones_inventario', function (Blueprint $table) {
                $table->dropForeign(['campana_id']);
                $table->dropForeign(['bien_id']);
                $table->foreign('campana_id')->references('id')->on('campanas_inventario')->cascadeOnUpdate()->cascadeOnDelete();
                $table->foreign('bien_id')->references('id')->on('bienes')->cascadeOnUpdate()->cascadeOnDelete();
            });
        }

        if (Schema::hasTable('bienes')) {
            $indexes = Schema::getIndexes('bienes');
            foreach ($indexes as $idx) {
                if (($idx['name'] ?? '') === 'bienes_categoria_index' || ($idx['columns'] ?? []) === ['categoria']) {
                    Schema::table('bienes', function (Blueprint $table) {
                        $table->dropIndex(['categoria']);
                    });
                    break;
                }
            }
        }
    }
};
