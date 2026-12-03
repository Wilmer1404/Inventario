<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('bienes', 'descripcion')) {
            Schema::table('bienes', function (Blueprint $table) {
                $table->text('descripcion')->nullable()->after('nombre');
            });
        }

        // Hacer nullable todos los campos editables por el usuario
        Schema::table('bienes', function (Blueprint $table) {
            $table->string('nombre')->nullable()->change();
            $table->string('categoria')->nullable()->change();
            $table->string('marca')->nullable()->change();
            $table->string('modelo')->nullable()->change();
            $table->string('numero_serie')->nullable()->change();
            $table->string('codigo_patrimonial')->nullable()->change();
            $table->text('observaciones')->nullable()->change();
        });

        // Cambiar oficina_id a nullable de forma segura en MySQL 8 y SQLite
        $hasOficinaFk = false;
        foreach (Schema::getForeignKeys('bienes') as $fk) {
            if (($fk['columns'] ?? []) === ['oficina_id']) {
                $hasOficinaFk = true;
                break;
            }
        }

        if ($hasOficinaFk) {
            Schema::table('bienes', function (Blueprint $table) {
                $table->dropForeign(['oficina_id']);
            });
        }

        Schema::table('bienes', function (Blueprint $table) {
            $table->unsignedBigInteger('oficina_id')->nullable()->change();
        });

        Schema::table('bienes', function (Blueprint $table) {
            $table->foreign('oficina_id')
                ->references('id')
                ->on('oficinas')
                ->cascadeOnUpdate()
                ->nullOnDelete();
        });
    }

    public function down(): void
    {
        if (Schema::hasColumn('bienes', 'descripcion')) {
            Schema::table('bienes', function (Blueprint $table) {
                $table->dropColumn('descripcion');
            });
        }
    }
};
