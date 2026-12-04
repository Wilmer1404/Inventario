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
use App\Http\Controllers\Api\V1\UsuarioController;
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

    // Rutas protegidas para usuarios autenticados (ADMIN e INVENTARIADOR)
    Route::middleware('auth:sanctum')->group(function () {
        // Autenticación y sesión
        Route::prefix('auth')->group(function () {
            Route::get('/me', [AuthController::class, 'me']);
            Route::post('/logout', [AuthController::class, 'logout']);
        });

        // Lectura de oficinas y trabajadores (ADMIN e INVENTARIADOR)
        Route::get('/oficinas', [OficinaController::class, 'index']);
        Route::get('/trabajadores', [TrabajadorController::class, 'index']);

        // Bienes patrimoniales y escaneo QR (ADMIN e INVENTARIADOR)
        Route::get('/bienes/registradores', [BienController::class, 'registradores']);
        Route::get('/bienes/qr/{codigo_qr}', [BienController::class, 'showByQr']);
        Route::post('/bienes/{bien}/foto', [BienController::class, 'subirFoto']);
        Route::post('/bienes/{bien}/marcar-impreso', [BienController::class, 'marcarImpreso']);
        Route::apiResource('bienes', BienController::class)->except(['destroy'])->parameters(['bienes' => 'bien']);

        // Vinculación y gestión de Kits de trabajo (ADMIN e INVENTARIADOR)
        Route::prefix('kits')->group(function () {
            Route::post('/vincular', [KitController::class, 'vincular']);
            Route::get('/trabajador/{trabajador_id}', [KitController::class, 'getByTrabajador']);
        });

        // Campañas de inventario: consultas y verificaciones (ADMIN e INVENTARIADOR)
        Route::prefix('campanas')->group(function () {
            Route::get('/', [CampanaController::class, 'index']);
            Route::get('/activa', [CampanaController::class, 'activa']);
            Route::get('/{campana_id}/resumen', [CampanaController::class, 'verificaciones']);
        });
        Route::post('/verificaciones', [CampanaController::class, 'storeVerificacion']);

        // Reportes oficiales para auditoría y emisión de actas (ADMIN e INVENTARIADOR)
        Route::prefix('reportes')->group(function () {
            Route::get('/inventario-general', [ReporteController::class, 'inventarioGeneral']);
            Route::get('/faltantes', [ReporteController::class, 'faltantes']);
            Route::get('/por-oficina', [ReporteController::class, 'porOficina']);
            Route::get('/movimientos', [ReporteController::class, 'movimientos']);
            Route::get('/acta-trabajador/{trabajador}', [ReporteController::class, 'actaTrabajador']);
        });

        // ------------------------------------------------------------------
        // Rutas EXCLUSIVAS de ADMIN ('role:ADMIN')
        // ------------------------------------------------------------------
        Route::middleware('role:ADMIN')->group(function () {
            // Gestión de Usuarios del Sistema
            Route::prefix('usuarios')->group(function () {
                Route::get('/', [UsuarioController::class, 'index']);
                Route::post('/', [UsuarioController::class, 'store']);
                Route::put('/{usuario}', [UsuarioController::class, 'update']);
                Route::patch('/{usuario}/password', [UsuarioController::class, 'updatePassword']);
                Route::patch('/{usuario}/estado', [UsuarioController::class, 'updateEstado']);
            });

            // Generación y control de lotes QR
            Route::prefix('qr')->group(function () {
                Route::get('/siguiente', [QrLoteController::class, 'siguiente']);
                Route::post('/generar-lote', [QrLoteController::class, 'generarLote']);
                Route::get('/lotes', [QrLoteController::class, 'lotes']);
            });

            // Escritura y modificaciones en Oficinas
            Route::post('/oficinas', [OficinaController::class, 'store']);
            Route::put('/oficinas/{oficina}', [OficinaController::class, 'update']);
            Route::delete('/oficinas/{oficina}', [OficinaController::class, 'destroy']);

            // Escritura y modificaciones en Trabajadores
            Route::post('/trabajadores', [TrabajadorController::class, 'store']);
            Route::put('/trabajadores/{trabajador}', [TrabajadorController::class, 'update']);
            Route::patch('/trabajadores/{trabajador}/baja', [TrabajadorController::class, 'baja']);
            Route::delete('/trabajadores/{trabajador}', [TrabajadorController::class, 'destroy']);

            // Eliminación y baja de Bienes
            Route::delete('/bienes/{bien}', [BienController::class, 'destroy']);
            Route::patch('/bienes/{bien}/baja', [BienController::class, 'baja']);

            // Apertura y cierre de Campañas de Inventario
            Route::post('/campanas', [CampanaController::class, 'store']);
            Route::patch('/campanas/{campana}/cerrar', [CampanaController::class, 'cerrar']);
        });
    });
});
