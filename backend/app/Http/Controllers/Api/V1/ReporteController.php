<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\BienResource;
use App\Models\Bien;
use App\Models\CampanaInventario;
use App\Models\HistorialMovimiento;
use App\Models\Oficina;
use App\Models\Trabajador;
use App\Models\VerificacionInventario;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReporteController extends Controller
{
    use ApiResponse;

    /**
     * Reporte 1: Inventario General Físico / Valorizado.
     * Soporta filtros por campaña, oficina, estado de inventario y estado de conservación.
     */
    public function inventarioGeneral(Request $request): JsonResponse
    {
        $campanaId = $request->input('campana_id');
        $campana = $campanaId
            ? CampanaInventario::find($campanaId)
            : CampanaInventario::where('estado', 'ACTIVA')->orderBy('id', 'desc')->first();

        $query = Bien::with([
            'oficina:id,codigo,nombre,sigla,gerencia,subgerencia',
            'trabajador:id,dni,nombre_completo,cargo,oficina_id',
        ])->where('estado_registro', 'ACTIVO');

        if ($request->filled('oficina_id')) {
            $query->where('oficina_id', $request->input('oficina_id'));
        }

        if ($request->filled('estado_conservacion') && strtoupper($request->input('estado_conservacion')) !== 'TODOS') {
            $query->where('estado_conservacion', strtoupper(trim($request->input('estado_conservacion'))));
        }

        if ($campana && $request->filled('estado_inventario') && strtoupper($request->input('estado_inventario')) !== 'TODOS') {
            $estadoFiltro = strtoupper(trim($request->input('estado_inventario')));
            if ($estadoFiltro === 'INVENTARIADO') {
                $query->whereHas('verificaciones', function ($sub) use ($campana) {
                    $sub->where('campana_id', $campana->id)
                        ->whereNotIn('estado_verificado', ['FALTANTE', 'NO_LOCALIZADO']);
                });
            } elseif ($estadoFiltro === 'FALTANTE') {
                $query->whereHas('verificaciones', function ($sub) use ($campana) {
                    $sub->where('campana_id', $campana->id)
                        ->whereIn('estado_verificado', ['FALTANTE', 'NO_LOCALIZADO']);
                });
            } elseif ($estadoFiltro === 'PENDIENTE') {
                $query->whereDoesntHave('verificaciones', function ($sub) use ($campana) {
                    $sub->where('campana_id', $campana->id);
                });
            }
        }

        $bienes = $query->orderBy('codigo_qr', 'asc')->get();

        // Cargar verificaciones de la campaña en una sola consulta
        $verificaciones = collect();
        if ($campana && $bienes->isNotEmpty()) {
            $verificaciones = VerificacionInventario::where('campana_id', $campana->id)
                ->whereIn('bien_id', $bienes->pluck('id'))
                ->with('user:id,name')
                ->get()
                ->keyBy('bien_id');
        }

        $items = $bienes->map(function ($bien) use ($verificaciones) {
            $verif = $verificaciones->get($bien->id);
            $estadoInventario = 'PENDIENTE';
            if ($verif) {
                $est = strtoupper($verif->estado_verificado);
                $estadoInventario = in_array($est, ['FALTANTE', 'NO_LOCALIZADO']) ? 'FALTANTE' : 'INVENTARIADO';
            }

            return [
                'id' => $bien->id,
                'codigo_qr' => $bien->codigo_qr,
                'codigo_patrimonial' => $bien->codigo_patrimonial,
                'nombre' => $bien->nombre,
                'categoria' => $bien->categoria,
                'marca' => $bien->marca,
                'modelo' => $bien->modelo,
                'numero_serie' => $bien->numero_serie,
                'estado_conservacion' => $bien->estado_conservacion,
                'oficina' => $bien->oficina ? [
                    'id' => $bien->oficina->id,
                    'codigo' => $bien->oficina->codigo,
                    'nombre' => $bien->oficina->nombre,
                    'sigla' => $bien->oficina->sigla,
                    'gerencia' => $bien->oficina->gerencia,
                    'subgerencia' => $bien->oficina->subgerencia,
                ] : null,
                'trabajador' => $bien->trabajador ? [
                    'id' => $bien->trabajador->id,
                    'dni' => $bien->trabajador->dni,
                    'nombre_completo' => $bien->trabajador->nombre_completo,
                    'cargo' => $bien->trabajador->cargo,
                ] : null,
                'estado_inventario' => $estadoInventario,
                'ultima_verificacion' => $verif ? [
                    'fecha' => $verif->fecha_verificacion?->toIso8601String(),
                    'estado' => $verif->estado_verificado,
                    'usuario' => $verif->user?->name,
                    'observacion' => $verif->observacion,
                ] : null,
            ];
        });

        return $this->successResponse([
            'campana' => $campana ? [
                'id' => $campana->id,
                'nombre' => $campana->nombre,
                'anio' => $campana->anio,
                'estado' => $campana->estado,
            ] : null,
            'total_registros' => $items->count(),
            'items' => $items,
        ], 'Reporte de inventario general generado exitosamente.');
    }

    /**
     * Reporte 2: Bienes Faltantes, No Localizados o en Estado Crítico (Malo/En Reparación).
     */
    public function faltantes(Request $request): JsonResponse
    {
        $campanaId = $request->input('campana_id');
        $campana = $campanaId
            ? CampanaInventario::find($campanaId)
            : CampanaInventario::where('estado', 'ACTIVA')->orderBy('id', 'desc')->first();

        $query = Bien::with([
            'oficina:id,codigo,nombre,sigla,gerencia,subgerencia',
            'trabajador:id,dni,nombre_completo,cargo,oficina_id',
        ])->where('estado_registro', 'ACTIVO');

        if ($campana) {
            // Bienes que:
            // 1) Fueron marcados como FALTANTE o NO_LOCALIZADO en la verificación
            // 2) O aún no han sido verificados (PENDIENTE)
            // 3) O su estado de conservación es MALO o EN_REPARACION
            $query->where(function ($q) use ($campana) {
                $q->whereHas('verificaciones', function ($sub) use ($campana) {
                    $sub->where('campana_id', $campana->id)
                        ->whereIn('estado_verificado', ['FALTANTE', 'NO_LOCALIZADO']);
                })
                ->orWhereDoesntHave('verificaciones', function ($sub) use ($campana) {
                    $sub->where('campana_id', $campana->id);
                })
                ->orWhereIn('estado_conservacion', ['MALO', 'EN_REPARACION']);
            });
        } else {
            $query->whereIn('estado_conservacion', ['MALO', 'EN_REPARACION']);
        }

        $bienes = $query->orderBy('codigo_qr', 'asc')->get();

        $verificaciones = collect();
        if ($campana && $bienes->isNotEmpty()) {
            $verificaciones = VerificacionInventario::where('campana_id', $campana->id)
                ->whereIn('bien_id', $bienes->pluck('id'))
                ->with('user:id,name')
                ->get()
                ->keyBy('bien_id');
        }

        $items = $bienes->map(function ($bien) use ($verificaciones) {
            $verif = $verificaciones->get($bien->id);
            $estadoInventario = 'PENDIENTE';
            $motivoFaltante = 'Sin verificación física';

            if ($verif) {
                $est = strtoupper($verif->estado_verificado);
                if (in_array($est, ['FALTANTE', 'NO_LOCALIZADO'])) {
                    $estadoInventario = 'FALTANTE';
                    $motivoFaltante = 'Reportado como ' . $verif->estado_verificado;
                } else {
                    $estadoInventario = 'INVENTARIADO';
                    $motivoFaltante = 'Observación en estado: ' . $bien->estado_conservacion;
                }
            }

            return [
                'id' => $bien->id,
                'codigo_qr' => $bien->codigo_qr,
                'codigo_patrimonial' => $bien->codigo_patrimonial,
                'nombre' => $bien->nombre,
                'categoria' => $bien->categoria,
                'marca' => $bien->marca,
                'modelo' => $bien->modelo,
                'numero_serie' => $bien->numero_serie,
                'estado_conservacion' => $bien->estado_conservacion,
                'estado_inventario' => $estadoInventario,
                'motivo_alerta' => $motivoFaltante,
                'oficina' => $bien->oficina ? $bien->oficina->nombre : 'Sin oficina asignada',
                'responsable' => $bien->trabajador ? $bien->trabajador->nombre_completo : 'Sin responsable asignado',
                'observacion_verificacion' => $verif?->observacion,
            ];
        });

        return $this->successResponse([
            'campana' => $campana ? [
                'id' => $campana->id,
                'nombre' => $campana->nombre,
            ] : null,
            'total_alertas' => $items->count(),
            'items' => $items,
        ], 'Reporte de bienes faltantes u observados generado exitosamente.');
    }

    /**
     * Reporte 3: Consolidado de Avance por Oficina / Gerencia.
     */
    public function porOficina(Request $request): JsonResponse
    {
        $campanaId = $request->input('campana_id');
        $campana = $campanaId
            ? CampanaInventario::find($campanaId)
            : CampanaInventario::where('estado', 'ACTIVA')->orderBy('id', 'desc')->first();

        $oficinas = Oficina::where('activo', true)->orderBy('nombre')->get();

        $bienesPerOficina = Bien::where('estado_registro', 'ACTIVO')
            ->selectRaw('oficina_id, count(*) as total')
            ->groupBy('oficina_id')
            ->pluck('total', 'oficina_id');

        $inventariadosPerOficina = collect();
        $faltantesPerOficina = collect();

        if ($campana) {
            $inventariadosPerOficina = VerificacionInventario::join('bienes', 'verificaciones_inventario.bien_id', '=', 'bienes.id')
                ->where('bienes.estado_registro', 'ACTIVO')
                ->where('verificaciones_inventario.campana_id', $campana->id)
                ->whereNotIn('verificaciones_inventario.estado_verificado', ['FALTANTE', 'NO_LOCALIZADO'])
                ->selectRaw('bienes.oficina_id, count(distinct verificaciones_inventario.bien_id) as total')
                ->groupBy('bienes.oficina_id')
                ->pluck('total', 'bienes.oficina_id');

            $faltantesPerOficina = VerificacionInventario::join('bienes', 'verificaciones_inventario.bien_id', '=', 'bienes.id')
                ->where('bienes.estado_registro', 'ACTIVO')
                ->where('verificaciones_inventario.campana_id', $campana->id)
                ->whereIn('verificaciones_inventario.estado_verificado', ['FALTANTE', 'NO_LOCALIZADO'])
                ->selectRaw('bienes.oficina_id, count(distinct verificaciones_inventario.bien_id) as total')
                ->groupBy('bienes.oficina_id')
                ->pluck('total', 'bienes.oficina_id');
        }

        $resumen = $oficinas->map(function ($of) use ($bienesPerOficina, $inventariadosPerOficina, $faltantesPerOficina) {
            $total = (int) ($bienesPerOficina[$of->id] ?? 0);
            $inv = (int) ($inventariadosPerOficina[$of->id] ?? 0);
            $falt = (int) ($faltantesPerOficina[$of->id] ?? 0);
            $pend = max(0, $total - $inv - $falt);
            $pct = $total > 0 ? (int) round(($inv / $total) * 100) : 0;

            return [
                'oficina_id' => $of->id,
                'codigo' => $of->codigo,
                'nombre' => $of->nombre,
                'sigla' => $of->sigla,
                'total_bienes' => $total,
                'inventariados' => $inv,
                'pendientes' => $pend,
                'faltantes' => $falt,
                'porcentaje' => $pct,
            ];
        });

        return $this->successResponse([
            'campana' => $campana ? [
                'id' => $campana->id,
                'nombre' => $campana->nombre,
            ] : null,
            'oficinas' => $resumen,
        ], 'Consolidado por oficina generado exitosamente.');
    }

    /**
     * Reporte 4: Bitácora completa de Historial de Movimientos y Reasignaciones.
     */
    public function movimientos(): JsonResponse
    {
        $movimientos = HistorialMovimiento::with([
            'bien:id,codigo_qr,nombre,categoria,marca,modelo',
            'trabajadorAnterior:id,dni,nombre_completo,cargo',
            'trabajadorNuevo:id,dni,nombre_completo,cargo',
            'user:id,name,email',
        ])
            ->latest('id')
            ->take(200)
            ->get()
            ->map(function ($m) {
                return [
                    'id' => $m->id,
                    'bien_id' => $m->bien_id,
                    'codigo_qr' => $m->bien?->codigo_qr,
                    'bien_nombre' => $m->bien?->nombre,
                    'tipo_accion' => $m->tipo_accion,
                    'detalle' => $m->detalle,
                    'custodio_anterior' => $m->trabajadorAnterior?->nombre_completo,
                    'custodio_nuevo' => $m->trabajadorNuevo?->nombre_completo,
                    'operador' => $m->user?->name,
                    'fecha' => $m->created_at?->toIso8601String(),
                ];
            });

        return $this->successResponse($movimientos, 'Bitácora de movimientos obtenida exitosamente.');
    }

    /**
     * Reporte 5: Datos completos para emisión de Acta de Cargo Patrimonial de un Trabajador.
     */
    public function actaTrabajador(Trabajador $trabajador): JsonResponse
    {
        $trabajador->load('oficina');

        $campanaActiva = CampanaInventario::where('estado', 'ACTIVA')->orderBy('id', 'desc')->first();

        $bienes = Bien::where('trabajador_id', $trabajador->id)
            ->where('estado_registro', 'ACTIVO')
            ->orderBy('nombre')
            ->get();

        $verificaciones = collect();
        if ($campanaActiva && $bienes->isNotEmpty()) {
            $verificaciones = VerificacionInventario::where('campana_id', $campanaActiva->id)
                ->whereIn('bien_id', $bienes->pluck('id'))
                ->get()
                ->keyBy('bien_id');
        }

        $bienesDetalle = $bienes->map(function ($bien) use ($verificaciones) {
            $verif = $verificaciones->get($bien->id);
            $estado = 'PENDIENTE';
            if ($verif) {
                $est = strtoupper($verif->estado_verificado);
                $estado = in_array($est, ['FALTANTE', 'NO_LOCALIZADO']) ? 'FALTANTE' : 'INVENTARIADO';
            }

            return [
                'id' => $bien->id,
                'codigo_qr' => $bien->codigo_qr,
                'codigo_patrimonial' => $bien->codigo_patrimonial,
                'nombre' => $bien->nombre,
                'categoria' => $bien->categoria,
                'marca' => $bien->marca,
                'modelo' => $bien->modelo,
                'numero_serie' => $bien->numero_serie,
                'estado_conservacion' => $bien->estado_conservacion,
                'estado_inventario' => $estado,
                'observaciones' => $bien->observaciones,
            ];
        });

        return $this->successResponse([
            'fecha_emision' => now()->toIso8601String(),
            'institucion' => 'Municipalidad Distrital de Marcona',
            'subgerencia' => 'Subgerencia de Logística y Control Patrimonial',
            'campana' => $campanaActiva ? [
                'id' => $campanaActiva->id,
                'nombre' => $campanaActiva->nombre,
                'anio' => $campanaActiva->anio,
            ] : null,
            'trabajador' => [
                'id' => $trabajador->id,
                'dni' => $trabajador->dni,
                'nombre_completo' => $trabajador->nombre_completo,
                'cargo' => $trabajador->cargo,
                'oficina' => $trabajador->oficina?->nombre,
                'oficina_sigla' => $trabajador->oficina?->sigla,
            ],
            'total_bienes' => $bienesDetalle->count(),
            'bienes' => $bienesDetalle,
        ], 'Datos del acta de cargo patrimonial generados exitosamente.');
    }
}
