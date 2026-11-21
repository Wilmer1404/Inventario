<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\BienResource;
use App\Http\Resources\Api\V1\TrabajadorResource;
use App\Models\Trabajador;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TrabajadorController extends Controller
{
    use ApiResponse;

    /**
     * Listar trabajadores municipales con soporte para búsqueda, filtro por oficina y conteos de kit.
     */
    public function index(Request $request): JsonResponse
    {
        $campanaActiva = BienResource::getCampanaActiva();
        $query = Trabajador::with('oficina')->where('activo', true);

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
            'bienes',
            'bienes as inventariados_count' => function ($q) use ($campanaActiva) {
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

        $trabajadores = $query->orderBy('nombre_completo', 'asc')->get();

        return $this->successResponse(
            TrabajadorResource::collection($trabajadores),
            'Listado de trabajadores recuperado exitosamente.'
        );
    }

    /**
     * Registro de trabajador municipal.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'dni' => ['required', 'string', 'size:8', 'unique:trabajadores,dni'],
            'nombre_completo' => ['required', 'string', 'max:255'],
            'cargo' => ['required', 'string', 'max:255'],
            'oficina_id' => ['required', 'integer', 'exists:oficinas,id'],
            'activo' => ['nullable', 'boolean'],
        ]);

        $trabajador = Trabajador::create([
            'dni' => trim($validated['dni']),
            'nombre_completo' => trim($validated['nombre_completo']),
            'cargo' => trim($validated['cargo']),
            'oficina_id' => $validated['oficina_id'],
            'activo' => $validated['activo'] ?? true,
        ]);

        $trabajador->load('oficina');
        $trabajador->bienes_count = 0;
        $trabajador->inventariados_count = 0;

        return $this->successResponse(
            new TrabajadorResource($trabajador),
            'Trabajador registrado exitosamente.',
            201
        );
    }

    /**
     * Actualizar datos de un trabajador municipal.
     */
    public function update(Request $request, Trabajador $trabajador): JsonResponse
    {
        $validated = $request->validate([
            'dni' => ['sometimes', 'required', 'string', 'size:8', 'unique:trabajadores,dni,' . $trabajador->id],
            'nombre_completo' => ['sometimes', 'required', 'string', 'max:255'],
            'cargo' => ['sometimes', 'required', 'string', 'max:255'],
            'oficina_id' => ['sometimes', 'required', 'integer', 'exists:oficinas,id'],
            'activo' => ['nullable', 'boolean'],
        ]);

        $trabajador->update([
            'dni' => isset($validated['dni']) ? trim($validated['dni']) : $trabajador->dni,
            'nombre_completo' => isset($validated['nombre_completo']) ? trim($validated['nombre_completo']) : $trabajador->nombre_completo,
            'cargo' => isset($validated['cargo']) ? trim($validated['cargo']) : $trabajador->cargo,
            'oficina_id' => $validated['oficina_id'] ?? $trabajador->oficina_id,
            'activo' => $validated['activo'] ?? $trabajador->activo,
        ]);

        $trabajador->load('oficina');
        $trabajador->loadCount('bienes');

        return $this->successResponse(
            new TrabajadorResource($trabajador),
            'Trabajador actualizado exitosamente.'
        );
    }
}
