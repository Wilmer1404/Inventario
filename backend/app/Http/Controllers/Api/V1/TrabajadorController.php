<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\BienResource;
use App\Http\Resources\Api\V1\TrabajadorResource;
use App\Models\Bien;
use App\Models\HistorialMovimiento;
use App\Models\Trabajador;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class TrabajadorController extends Controller
{
    use ApiResponse;

    /**
     * Listar trabajadores municipales con soporte para búsqueda, filtro por oficina y conteos de kit.
     */
    public function index(Request $request): JsonResponse
    {
        $campanaActiva = BienResource::getCampanaActiva();
        $query = Trabajador::with(['oficina', 'usuarioBaja']);

        // Filtro por estado del trabajador (ACTIVOS por defecto, o BAJAS, o TODOS)
        $estado = strtoupper(trim((string) $request->input('estado', 'ACTIVOS')));
        if ($estado === 'ACTIVOS') {
            $query->where('activo', true);
        } elseif ($estado === 'BAJAS') {
            $query->where('activo', false);
        }

        if ($request->filled('oficina_id')) {
            $query->where('oficina_id', $request->input('oficina_id'));
        }

        if ($request->filled('search')) {
            $search = trim($request->input('search'));
            $query->where(function ($q) use ($search) {
                $q->where('nombre_completo', 'like', "%{$search}%")
                  ->orWhere('dni', 'like', "%{$search}%")
                  ->orWhere('cargo', 'like', "%{$search}%");
            });
        }

        $query->withCount([
            'bienes' => function ($q) {
                $q->where('estado_registro', 'ACTIVO');
            },
            'bienes as inventariados_count' => function ($q) use ($campanaActiva) {
                $q->where('estado_registro', 'ACTIVO');
                if ($campanaActiva) {
                    $q->whereHas('verificaciones', function ($sub) use ($campanaActiva) {
                        $sub->where('campana_id', $campanaActiva->id)
                            ->whereNotIn('estado_verificado', ['FALTANTE', 'NO_LOCALIZADO']);
                    });
                } else {
                    $q->whereRaw('1 = 0');
                }
            },
        ]);

        if ($request->filled('per_page')) {
            $perPage = max(1, min(100, (int) $request->input('per_page')));
            $paginated = $query->orderBy('nombre_completo', 'asc')->paginate($perPage);

            return $this->successResponse([
                'items' => TrabajadorResource::collection($paginated->items()),
                'meta' => [
                    'current_page' => $paginated->currentPage(),
                    'last_page' => $paginated->lastPage(),
                    'per_page' => $paginated->perPage(),
                    'total' => $paginated->total(),
                    'from' => $paginated->firstItem() ?? 0,
                    'to' => $paginated->lastItem() ?? 0,
                ],
            ], 'Listado de trabajadores recuperado exitosamente.')
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate');
        }

        $trabajadores = $query->orderBy('nombre_completo', 'asc')->get();

        return $this->successResponse(
            TrabajadorResource::collection($trabajadores),
            'Listado de trabajadores recuperado exitosamente.'
        )->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }

    /**
     * Registro de trabajador municipal.
     */
    public function store(Request $request): JsonResponse
    {
        $request->merge([
            'dni' => is_string($request->input('dni')) ? trim($request->input('dni')) : $request->input('dni'),
            'nombre_completo' => is_string($request->input('nombre_completo')) ? trim($request->input('nombre_completo')) : $request->input('nombre_completo'),
            'cargo' => is_string($request->input('cargo')) ? trim($request->input('cargo')) : $request->input('cargo'),
        ]);

        $validated = $request->validate([
            'dni' => ['required', 'string', 'size:8', 'unique:trabajadores,dni'],
            'nombre_completo' => ['required', 'string', 'max:255'],
            'cargo' => ['required', 'string', 'max:255'],
            'oficina_id' => ['required', 'integer', 'exists:oficinas,id'],
            'activo' => ['nullable', 'boolean'],
        ]);

        $trabajador = Trabajador::create([
            'dni' => $validated['dni'],
            'nombre_completo' => $validated['nombre_completo'],
            'cargo' => $validated['cargo'],
            'oficina_id' => (int) $validated['oficina_id'],
            'activo' => $validated['activo'] ?? true,
        ]);

        $trabajador->load('oficina');
        $trabajador->bienes_count = 0;
        $trabajador->inventariados_count = 0;

        return $this->successResponse(
            new TrabajadorResource($trabajador),
            'Trabajador registrado exitosamente.',
            201
        )->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }

    /**
     * Actualizar datos de un trabajador municipal.
     */
    public function update(Request $request, Trabajador $trabajador): JsonResponse
    {
        $normalize = [];
        foreach (['dni', 'nombre_completo', 'cargo'] as $field) {
            if ($request->has($field) && is_string($request->input($field))) {
                $normalize[$field] = trim($request->input($field));
            }
        }
        if ($request->has('oficina_id') && is_numeric($request->input('oficina_id'))) {
            $normalize['oficina_id'] = (int) $request->input('oficina_id');
        }
        if ($normalize) {
            $request->merge($normalize);
        }

        $validated = $request->validate([
            'dni' => ['sometimes', 'required', 'string', 'size:8', Rule::unique('trabajadores', 'dni')->ignore($trabajador->id)],
            'nombre_completo' => ['sometimes', 'required', 'string', 'max:255'],
            'cargo' => ['sometimes', 'required', 'string', 'max:255'],
            'oficina_id' => ['sometimes', 'required', 'integer', 'exists:oficinas,id'],
            'activo' => ['nullable', 'boolean'],
        ]);

        $trabajador->update([
            'dni' => $validated['dni'] ?? $trabajador->dni,
            'nombre_completo' => $validated['nombre_completo'] ?? $trabajador->nombre_completo,
            'cargo' => $validated['cargo'] ?? $trabajador->cargo,
            'oficina_id' => $validated['oficina_id'] ?? $trabajador->oficina_id,
            'activo' => $validated['activo'] ?? $trabajador->activo,
        ]);

        $campanaActiva = BienResource::getCampanaActiva();
        $trabajador->refresh();
        $trabajador->load(['oficina', 'usuarioBaja']);
        $trabajador->loadCount([
            'bienes' => fn ($q) => $q->where('estado_registro', 'ACTIVO'),
            'bienes as inventariados_count' => function ($q) use ($campanaActiva) {
                $q->where('estado_registro', 'ACTIVO');
                if ($campanaActiva) {
                    $q->whereHas('verificaciones', function ($sub) use ($campanaActiva) {
                        $sub->where('campana_id', $campanaActiva->id)
                            ->whereNotIn('estado_verificado', ['FALTANTE', 'NO_LOCALIZADO']);
                    });
                } else {
                    $q->whereRaw('1 = 0');
                }
            },
        ]);

        return $this->successResponse(
            new TrabajadorResource($trabajador),
            'Trabajador actualizado exitosamente.'
        )->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }

    /**
     * Eliminar físicamente un trabajador sin bienes ni historial asociado.
     */
    public function destroy(Trabajador $trabajador): JsonResponse
    {
        $tieneBienes = $trabajador->bienes()->exists();
        $tieneHistorial = HistorialMovimiento::where('trabajador_anterior_id', $trabajador->id)
            ->orWhere('trabajador_nuevo_id', $trabajador->id)
            ->exists();

        if ($tieneBienes || $tieneHistorial) {
            return $this->errorResponse(
                'No se puede eliminar físicamente este trabajador porque posee bienes o historial de movimientos asociados. Utilice la opción Dar de baja.',
                422
            );
        }

        $trabajador->delete();

        return $this->successResponse(null, 'Trabajador eliminado exitosamente.')
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }

    /**
     * Registrar la baja o cese formal de un trabajador con CANDADO PATRIMONIAL.
     */
    public function baja(Request $request, Trabajador $trabajador): JsonResponse
    {
        $request->validate([
            'motivo_baja' => ['required', 'string', 'min:5', 'max:500'],
        ]);

        if (! $trabajador->activo) {
            return $this->errorResponse('El trabajador ya se encuentra en estado de baja o cesado.', 422);
        }

        // CANDADO PATRIMONIAL OBLIGATORIO:
        // Contar bienes patrimoniales activos a cargo del trabajador
        $count = Bien::where('trabajador_id', $trabajador->id)
            ->where('estado_registro', 'ACTIVO')
            ->count();

        if ($count > 0) {
            return response()->json([
                'success' => false,
                'message' => "No se puede dar de baja al trabajador porque tiene {$count} bien(es) patrimonial(es) activo(s) a su cargo. Reasigne o dé de baja esos bienes primero.",
                'data' => [
                    'bienes_activos_count' => $count,
                ],
            ], 422);
        }

        $trabajador->update([
            'activo' => false,
            'motivo_baja' => trim($request->input('motivo_baja')),
            'fecha_baja' => now(),
            'usuario_baja_id' => $request->user()->id,
        ]);

        $trabajador->refresh();
        $trabajador->load(['oficina', 'usuarioBaja']);
        $trabajador->loadCount(['bienes' => fn ($q) => $q->where('estado_registro', 'ACTIVO')]);

        return $this->successResponse(
            new TrabajadorResource($trabajador),
            'Trabajador dado de baja exitosamente.'
        )->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }
}
