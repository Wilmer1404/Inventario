<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\BienResource;
use App\Models\Bien;
use App\Models\CampanaInventario;
use App\Models\Oficina;
use App\Models\VerificacionInventario;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class CampanaController extends Controller
{
    use ApiResponse;

    /**
     * Listado de campañas de inventario con métricas de cierre/avance.
     * Soporta paginación opt-in con ?per_page=.
     */
    public function index(Request $request): JsonResponse
    {
        $totalBienesActual = Bien::count();
        $query = CampanaInventario::orderBy('anio', 'desc')->orderBy('id', 'desc');

        if ($request->filled('per_page')) {
            $perPage = max(1, min(100, (int) $request->input('per_page')));
            $paginated = $query->paginate($perPage);

            $campanaIds = collect($paginated->items())->pluck('id');
            $verifsPerCampana = VerificacionInventario::whereNotIn('estado_verificado', ['FALTANTE', 'NO_LOCALIZADO'])
                ->whereIn('campana_id', $campanaIds)
                ->selectRaw('campana_id, count(distinct bien_id) as inventariados')
                ->groupBy('campana_id')
                ->pluck('inventariados', 'campana_id');

            $items = collect($paginated->items())->map(function ($c) use ($totalBienesActual, $verifsPerCampana) {
                $inv = (int) ($verifsPerCampana[$c->id] ?? 0);
                $pct = $totalBienesActual > 0 ? (int) round(($inv / $totalBienesActual) * 100) : 0;

                return [
                    'id' => $c->id,
                    'nombre' => $c->nombre,
                    'anio' => $c->anio,
                    'fecha_inicio' => $c->fecha_inicio?->format('Y-m-d') ?? $c->fecha_inicio,
                    'fecha_fin' => $c->fecha_fin?->format('Y-m-d') ?? $c->fecha_fin,
                    'estado' => $c->estado,
                    'total_bienes' => $totalBienesActual,
                    'inventariados' => $inv,
                    'porcentaje_avance' => $pct,
                    'created_at' => $c->created_at?->toIso8601String(),
                ];
            })->all();

            return $this->successResponse([
                'items' => $items,
                'meta' => [
                    'current_page' => $paginated->currentPage(),
                    'last_page' => $paginated->lastPage(),
                    'per_page' => $paginated->perPage(),
                    'total' => $paginated->total(),
                    'from' => $paginated->firstItem() ?? 0,
                    'to' => $paginated->lastItem() ?? 0,
                ],
            ], 'Listado de campañas obtenido.')
                ->header('Cache-Control', 'no-store, no-cache, must-revalidate');
        }

        $campanas = $query->get();

        $verifsPerCampana = VerificacionInventario::whereNotIn('estado_verificado', ['FALTANTE', 'NO_LOCALIZADO'])
            ->selectRaw('campana_id, count(distinct bien_id) as inventariados')
            ->groupBy('campana_id')
            ->pluck('inventariados', 'campana_id');

        $data = $campanas->map(function ($c) use ($totalBienesActual, $verifsPerCampana) {
            $inv = (int) ($verifsPerCampana[$c->id] ?? 0);
            $pct = $totalBienesActual > 0 ? (int) round(($inv / $totalBienesActual) * 100) : 0;

            return [
                'id' => $c->id,
                'nombre' => $c->nombre,
                'anio' => $c->anio,
                'fecha_inicio' => $c->fecha_inicio?->format('Y-m-d') ?? $c->fecha_inicio,
                'fecha_fin' => $c->fecha_fin?->format('Y-m-d') ?? $c->fecha_fin,
                'estado' => $c->estado,
                'total_bienes' => $totalBienesActual,
                'inventariados' => $inv,
                'porcentaje_avance' => $pct,
                'created_at' => $c->created_at?->toIso8601String(),
            ];
        });

        return $this->successResponse($data, 'Listado de campañas obtenido.');
    }

    /**
     * Campaña de inventario activa con métricas de avance global, desglose por oficina y escaneos recientes.
     * Excluye estrictamente bienes con estado_registro = 'BAJA'.
     */
    public function activa(): JsonResponse
    {
        $campana = CampanaInventario::where('estado', 'ACTIVA')
            ->orderBy('id', 'desc')
            ->first();

        if (! $campana) {
            return $this->successResponse(null, 'No hay campaña activa.');
        }

        $totalBienes = Bien::where('estado_registro', 'ACTIVO')->count();
        $campanaId = $campana->id;

        // Conteos agregados directamente en la base de datos (excluyendo bienes dados de baja)
        $faltantesCount = VerificacionInventario::join('bienes', 'verificaciones_inventario.bien_id', '=', 'bienes.id')
            ->where('bienes.estado_registro', 'ACTIVO')
            ->where('verificaciones_inventario.campana_id', $campanaId)
            ->whereIn('verificaciones_inventario.estado_verificado', ['FALTANTE', 'NO_LOCALIZADO'])
            ->count();

        $inventariadosCount = VerificacionInventario::join('bienes', 'verificaciones_inventario.bien_id', '=', 'bienes.id')
            ->where('bienes.estado_registro', 'ACTIVO')
            ->where('verificaciones_inventario.campana_id', $campanaId)
            ->whereNotIn('verificaciones_inventario.estado_verificado', ['FALTANTE', 'NO_LOCALIZADO'])
            ->count();

        $verificadosCount = VerificacionInventario::join('bienes', 'verificaciones_inventario.bien_id', '=', 'bienes.id')
            ->where('bienes.estado_registro', 'ACTIVO')
            ->where('verificaciones_inventario.campana_id', $campanaId)
            ->distinct('verificaciones_inventario.bien_id')
            ->count('verificaciones_inventario.bien_id');

        $pendientesCount = max(0, $totalBienes - $verificadosCount);
        $porcentajeAvance = $totalBienes > 0 ? (int) round(($inventariadosCount / $totalBienes) * 100) : 0;

        // Avance de inventario desglosado por oficina (excluyendo bajas)
        $oficinas = Oficina::where('activo', true)->orderBy('nombre')->get(['id', 'nombre', 'sigla']);

        $bienesPerOficina = Bien::where('estado_registro', 'ACTIVO')
            ->selectRaw('oficina_id, count(*) as total')
            ->groupBy('oficina_id')
            ->pluck('total', 'oficina_id');

        $inventariadosPerOficina = VerificacionInventario::join('bienes', 'verificaciones_inventario.bien_id', '=', 'bienes.id')
            ->where('bienes.estado_registro', 'ACTIVO')
            ->where('verificaciones_inventario.campana_id', $campanaId)
            ->whereNotIn('verificaciones_inventario.estado_verificado', ['FALTANTE', 'NO_LOCALIZADO'])
            ->selectRaw('bienes.oficina_id, count(distinct verificaciones_inventario.bien_id) as inventariados')
            ->groupBy('bienes.oficina_id')
            ->pluck('inventariados', 'oficina_id');

        $avancePorOficina = $oficinas->map(function ($of) use ($bienesPerOficina, $inventariadosPerOficina) {
            $tot = (int) ($bienesPerOficina[$of->id] ?? 0);
            $inv = (int) ($inventariadosPerOficina[$of->id] ?? 0);
            $pct = $tot > 0 ? (int) round(($inv / $tot) * 100) : 0;

            return [
                'oficina_id' => $of->id,
                'nombre' => $of->nombre,
                'sigla' => $of->sigla,
                'total_bienes' => $tot,
                'inventariados' => $inv,
                'porcentaje' => $pct,
            ];
        })->values()->all();

        // Últimos 5 bienes verificados con eager loading específico de columnas
        $escaneosRecientes = VerificacionInventario::where('campana_id', $campanaId)
            ->with([
                'bien:id,codigo_qr,nombre,categoria,foto_url,oficina_id,estado_registro',
                'bien.oficina:id,codigo,nombre,sigla,gerencia,subgerencia',
            ])
            ->latest('fecha_verificacion')
            ->take(5)
            ->get()
            ->map(function ($verif) {
                return [
                    'id' => $verif->id,
                    'bien_id' => $verif->bien_id,
                    'codigo_qr' => $verif->bien?->codigo_qr,
                    'nombre' => $verif->bien?->nombre,
                    'categoria' => $verif->bien?->categoria,
                    'foto_url' => $verif->bien?->foto_url,
                    'oficina' => $verif->bien?->oficina?->nombre ?? $verif->bien?->oficina?->sigla,
                    'estado_verificado' => $verif->estado_verificado,
                    'fecha_verificacion' => $verif->fecha_verificacion?->toIso8601String(),
                ];
            });

        return $this->successResponse([
            'id' => $campana->id,
            'nombre' => $campana->nombre,
            'anio' => $campana->anio,
            'fecha_inicio' => $campana->fecha_inicio?->format('Y-m-d') ?? $campana->fecha_inicio,
            'fecha_fin' => $campana->fecha_fin?->format('Y-m-d') ?? $campana->fecha_fin,
            'estado' => $campana->estado,
            'total_bienes' => $totalBienes,
            'inventariados' => $inventariadosCount,
            'pendientes' => $pendientesCount,
            'faltantes' => $faltantesCount,
            'porcentaje_avance' => $porcentajeAvance,
            'avance_por_oficina' => $avancePorOficina,
            'escaneos_recientes' => $escaneosRecientes,
        ], 'Campaña de inventario activa recuperada exitosamente.')
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }

    /**
     * Crear una nueva campaña de inventario.
     * Si se crea como ACTIVA, marca la anterior como CERRADA en una transacción.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'nombre' => ['required', 'string', 'max:255'],
            'anio' => ['required', 'integer', 'min:2020', 'max:2050'],
            'fecha_inicio' => ['required', 'date'],
            'fecha_fin' => ['required', 'date', 'after_or_equal:fecha_inicio'],
            'estado' => ['nullable', 'in:ACTIVA,CERRADA'],
        ]);

        $estado = $validated['estado'] ?? 'ACTIVA';
        $campana = null;

        DB::transaction(function () use ($validated, $estado, &$campana) {
            if ($estado === 'ACTIVA') {
                CampanaInventario::where('estado', 'ACTIVA')->update(['estado' => 'CERRADA']);
            }

            $campana = CampanaInventario::create([
                'nombre' => $validated['nombre'],
                'anio' => $validated['anio'],
                'fecha_inicio' => $validated['fecha_inicio'],
                'fecha_fin' => $validated['fecha_fin'],
                'estado' => $estado,
            ]);

            BienResource::resetCache();
        });

        return $this->successResponse($campana, 'Campaña de inventario registrada exitosamente.', 201);
    }

    /**
     * Cerrar formalmente una campaña de inventario.
     */
    public function cerrar(CampanaInventario $campana): JsonResponse
    {
        $campana->update(['estado' => 'CERRADA']);
        BienResource::resetCache();

        return $this->successResponse($campana, 'Campaña de inventario cerrada exitosamente.');
    }

    /**
     * Resumen y estadísticas de verificaciones de una campaña (excluyendo bienes en BAJA).
     */
    public function verificaciones(int $campana_id): JsonResponse
    {
        $campana = CampanaInventario::find($campana_id);

        if (! $campana) {
            return $this->errorResponse('Campaña no encontrada.', 404);
        }

        $totalVerificados = VerificacionInventario::join('bienes', 'verificaciones_inventario.bien_id', '=', 'bienes.id')
            ->where('bienes.estado_registro', 'ACTIVO')
            ->where('verificaciones_inventario.campana_id', $campana_id)
            ->count();

        return $this->successResponse([
            'campana' => $campana,
            'total_verificados' => $totalVerificados,
        ], 'Resumen de verificaciones obtenido.');
    }

    /**
     * Registrar verificación física de un bien en una campaña.
     */
    public function storeVerificacion(Request $request): JsonResponse
    {
        $request->validate([
            'campana_id' => ['required', 'exists:campanas_inventario,id'],
            'bien_id' => ['required', 'exists:bienes,id'],
            'estado_verificado' => ['required', 'string'],
            'observacion' => ['nullable', 'string'],
        ]);

        $bien = Bien::findOrFail($request->input('bien_id'));
        if ($bien->estado_registro === 'BAJA') {
            return $this->errorResponse('No se puede inventariar un bien que ha sido dado de baja.', 422);
        }

        $verificacion = VerificacionInventario::updateOrCreate(
            [
                'campana_id' => $request->input('campana_id'),
                'bien_id' => $request->input('bien_id'),
            ],
            [
                'user_id' => $request->user()->id,
                'estado_verificado' => $request->input('estado_verificado'),
                'observacion' => $request->input('observacion'),
                'fecha_verificacion' => now(),
            ]
        );

        $verificacion->load(['bien.oficina', 'bien.trabajador']);

        return $this->successResponse($verificacion, 'Verificación registrada exitosamente.', 201)
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }
}
