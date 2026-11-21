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
        Schema::create('lotes_qr', function (Blueprint $table) {
            $table->id();
            $table->string('prefijo')->index();
            $table->unsignedInteger('numero_inicio');
            $table->unsignedInteger('numero_fin');
            $table->unsignedInteger('cantidad');
            $table->string('formato')->default('A4_24');
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('lotes_qr');
    }
};
