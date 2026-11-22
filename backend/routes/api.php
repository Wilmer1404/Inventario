<?php

use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\BienController;
use App\Http\Controllers\Api\V1\CampanaController;
use App\Http\Controllers\Api\V1\HealthController;
use App\Http\Controllers\Api\V1\KitController;
use App\Http\Controllers\Api\V1\OficinaController;
use App\Http\Controllers\Api\V1\QrLoteController;
use App\Http\Controllers\Api\V1\ReporteController;
use App\Http\Controllers\Api\V1\TrabajadorController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Rutas API Versionadas (/api/v1) - Sistema Patrimonio Marcona
|--------------------------------------------------------------------------
*/

Route::prefix('v1')->group(function () {
    // Diagnóstico y salud del servicio
    Route::get('/health', [HealthController::class, 'check']);

    // Autenticación pública
    Route::prefix('auth')->group(function () {
        Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:10,1');
    });

    // Rutas protegidas mediante tokens Bearer Sanctum
    Route::middleware('auth:sanctum')->group(function () {
        // Autenticación y sesión
        Route::prefix('auth')->group(function () {
            Route::get('/me', [AuthController::class, 'me']);
            Route::post('/logout', [AuthController::class, 'logout']);
        });

        // Oficinas municipales
        Route::get('/oficinas', [OficinaController::class, 'index']);
        Route::post('/oficinas', [OficinaController::class, 'store']);
        Route::put('/oficinas/{oficina}', [OficinaController::class, 'update']);

        // Trabajadores municipales
        Route::get('/trabajadores', [TrabajadorController::class, 'index']);
        Route::post('/trabajadores', [TrabajadorController::class, 'store']);
        Route::put('/trabajadores/{trabajador}', [TrabajadorController::class, 'update']);
        Route::patch('/trabajadores/{trabajador}/baja', [TrabajadorController::class, 'baja']);

        // Bienes patrimoniales y escaneo QR
        Route::get('/bienes/qr/{codigo_qr}', [BienController::class, 'showByQr']);
        Route::post('/bienes/{bien}/foto', [BienController::class, 'subirFoto']);
        Route::patch('/bienes/{bien}/baja', [BienController::class, 'baja']);
        Route::apiResource('bienes', BienController::class)->parameters(['bienes' => 'bien']);

        // Vinculación y gestión de Kits de trabajo
        Route::prefix('kits')->group(function () {
            Route::post('/vincular', [KitController::class, 'vincular']);
            Route::get('/trabajador/{trabajador_id}', [KitController::class, 'getByTrabajador']);
        });

        // Campañas de inventario y verificaciones
        Route::prefix('campanas')->group(function () {
            Route::get('/', [CampanaController::class, 'index']);
            Route::post('/', [CampanaController::class, 'store']);
            Route::get('/activa', [CampanaController::class, 'activa']);
            Route::patch('/{campana}/cerrar', [CampanaController::class, 'cerrar']);
            Route::get('/{campana_id}/resumen', [CampanaController::class, 'verificaciones']);
        });

        Route::post('/verificaciones', [CampanaController::class, 'storeVerificacion']);

        // Reportes oficiales para auditoría y emisión de actas
        Route::prefix('reportes')->group(function () {
            Route::get('/inventario-general', [ReporteController::class, 'inventarioGeneral']);
            Route::get('/faltantes', [ReporteController::class, 'faltantes']);
            Route::get('/por-oficina', [ReporteController::class, 'porOficina']);
            Route::get('/movimientos', [ReporteController::class, 'movimientos']);
            Route::get('/acta-trabajador/{trabajador}', [ReporteController::class, 'actaTrabajador']);
        });

        // Control de lotes y correlativos QR
        Route::prefix('qr')->group(function () {
            Route::get('/siguiente', [QrLoteController::class, 'siguiente']);
            Route::post('/generar-lote', [QrLoteController::class, 'generarLote']);
            Route::get('/lotes', [QrLoteController::class, 'lotes']);
        });
    });
});
