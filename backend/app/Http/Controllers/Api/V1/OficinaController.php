<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Oficina;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OficinaController extends Controller
{
    use ApiResponse;

    /**
     * Listar oficinas municipales con conteo de bienes y trabajadores.
     */
    public function index(): JsonResponse
    {
        $oficinas = Oficina::withCount(['bienes', 'trabajadores'])
            ->orderBy('nombre', 'asc')
            ->get();

        return $this->successResponse($oficinas, 'Listado de oficinas recuperado.')
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }

    /**
     * Registrar una nueva oficina municipal.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'codigo' => ['required', 'string', 'max:20', 'unique:oficinas,codigo'],
            'nombre' => ['required', 'string', 'max:255'],
            'sigla' => ['required', 'string', 'max:20'],
            'activo' => ['nullable', 'boolean'],
        ]);

        $oficina = Oficina::create([
            'codigo' => trim($validated['codigo']),
            'nombre' => trim($validated['nombre']),
            'sigla' => strtoupper(trim($validated['sigla'])),
            'activo' => $validated['activo'] ?? true,
        ]);

        $oficina->loadCount(['bienes', 'trabajadores']);

        return $this->successResponse($oficina, 'Oficina registrada exitosamente.', 201);
    }

    /**
     * Actualizar datos de una oficina municipal.
     */
    public function update(Request $request, Oficina $oficina): JsonResponse
    {
        $validated = $request->validate([
            'codigo' => ['sometimes', 'required', 'string', 'max:20', 'unique:oficinas,codigo,' . $oficina->id],
            'nombre' => ['sometimes', 'required', 'string', 'max:255'],
            'sigla' => ['sometimes', 'required', 'string', 'max:20'],
            'activo' => ['nullable', 'boolean'],
        ]);

        $oficina->update([
            'codigo' => isset($validated['codigo']) ? trim($validated['codigo']) : $oficina->codigo,
            'nombre' => isset($validated['nombre']) ? trim($validated['nombre']) : $oficina->nombre,
            'sigla' => isset($validated['sigla']) ? strtoupper(trim($validated['sigla'])) : $oficina->sigla,
            'activo' => $validated['activo'] ?? $oficina->activo,
        ]);

        $oficina->loadCount(['bienes', 'trabajadores']);

        return $this->successResponse($oficina, 'Oficina actualizada exitosamente.');
    }
}
