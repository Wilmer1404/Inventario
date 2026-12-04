<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Oficina;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class OficinaController extends Controller
{
    use ApiResponse;

    /**
     * Listar oficinas municipales con conteo de bienes y trabajadores.
     * Soporta paginación opt-in con ?per_page y búsqueda con ?search=.
     */
    public function index(Request $request): JsonResponse
    {
        $query = Oficina::withCount([
            'bienes' => fn ($q) => $q->where('estado_registro', 'ACTIVO'),
            'trabajadores' => fn ($q) => $q->where('activo', true),
        ])
            ->orderBy('nombre', 'asc');

        if ($request->filled('search')) {
            $search = trim($request->input('search'));
            $query->where(function ($q) use ($search) {
                $q->where('codigo', 'like', "%{$search}%")
                  ->orWhere('nombre', 'like', "%{$search}%")
                  ->orWhere('sigla', 'like', "%{$search}%");
            });
        }

        if ($request->filled('per_page')) {
            $perPage = max(1, min(100, (int) $request->input('per_page')));
            $paginated = $query->paginate($perPage);

            $data = [
                'items' => $paginated->items(),
                'meta' => [
                    'current_page' => $paginated->currentPage(),
                    'last_page' => $paginated->lastPage(),
                    'per_page' => $paginated->perPage(),
                    'total' => $paginated->total(),
                    'from' => $paginated->firstItem() ?? 0,
                    'to' => $paginated->lastItem() ?? 0,
                ],
            ];

            return $this->successResponse($data, 'Listado de oficinas recuperado.')
                ->header('Cache-Control', 'no-store, no-cache, must-revalidate');
        }

        $oficinas = $query->get();

        return $this->successResponse($oficinas, 'Listado de oficinas recuperado.')
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }

    /**
     * Helper para generar la Sigla institucional a partir del nombre.
     */
    public static function generarSigla(string $nombre): string
    {
        $limpio = strtoupper(trim(Str::ascii($nombre)));
        preg_match_all('/[A-Z0-9]+/', $limpio, $matches);
        $todasPalabras = $matches[0] ?? [];

        if (empty($todasPalabras)) {
            return 'OF';
        }

        $conectores = [
            'DE', 'DEL', 'LA', 'LAS', 'LOS', 'EL', 'Y', 'E', 'EN', 'PARA', 'POR', 'CON', 'A', 'AL'
        ];

        $prefijosGenericos = [
            'GERENCIA', 'SUBGERENCIA', 'OFICINA', 'AREA', 'UNIDAD', 'DEPARTAMENTO',
            'DIRECCION', 'DESPACHO', 'DIVISION', 'JEFATURA'
        ];

        // Eliminar conectores
        $palabrasSinConectores = array_values(array_filter($todasPalabras, fn($w) => !in_array($w, $conectores)));
        if (empty($palabrasSinConectores)) {
            $palabrasSinConectores = $todasPalabras;
        }

        // Eliminar prefijos genéricos siempre que quede al menos 1 palabra útil
        $palabrasUtiles = array_values(array_filter($palabrasSinConectores, fn($w) => !in_array($w, $prefijosGenericos)));
        $palabrasFinales = !empty($palabrasUtiles) ? $palabrasUtiles : $palabrasSinConectores;

        if (count($palabrasFinales) === 1) {
            return substr($palabrasFinales[0], 0, 3);
        }

        $sigla = '';
        foreach (array_slice($palabrasFinales, 0, 4) as $p) {
            $sigla .= substr($p, 0, 1);
        }

        return $sigla;
    }

    /**
     * Helper para calcular el siguiente código correlativo único.
     */
    public static function generarCodigoUnico(string $sigla, ?int $ignorarId = null): string
    {
        $sigla = strtoupper(trim($sigla));
        $prefix = "OF-{$sigla}-";

        $query = Oficina::where('codigo', 'like', $prefix . '%');
        if ($ignorarId) {
            $query->where('id', '!=', $ignorarId);
        }
        $existentes = $query->pluck('codigo')->toArray();

        $usados = [];
        foreach ($existentes as $cod) {
            if (preg_match('/^OF-' . preg_quote($sigla, '/') . '-(\d+)$/i', $cod, $m)) {
                $usados[] = (int) $m[1];
            }
        }

        $correlativo = 1;
        while (in_array($correlativo, $usados, true)) {
            $correlativo++;
        }

        $codigo = sprintf('OF-%s-%02d', $sigla, $correlativo);

        while (Oficina::where('codigo', $codigo)->when($ignorarId, fn($q) => $q->where('id', '!=', $ignorarId))->exists()) {
            $correlativo++;
            $codigo = sprintf('OF-%s-%02d', $sigla, $correlativo);
        }

        return $codigo;
    }

    /**
     * Registrar una nueva oficina municipal.
     */
    public function store(Request $request): JsonResponse
    {
        $normalize = [];
        if ($request->has('nombre') && is_string($request->input('nombre'))) {
            $normalize['nombre'] = trim($request->input('nombre'));
        }
        if ($request->has('codigo') && is_string($request->input('codigo'))) {
            $trimmed = strtoupper(trim($request->input('codigo')));
            $normalize['codigo'] = $trimmed === '' ? null : $trimmed;
        }
        if ($request->has('sigla') && is_string($request->input('sigla'))) {
            $trimmed = strtoupper(trim($request->input('sigla')));
            $normalize['sigla'] = $trimmed === '' ? null : $trimmed;
        }
        if ($normalize) {
            $request->merge($normalize);
        }

        $validated = $request->validate([
            'nombre' => ['required', 'string', 'max:255'],
            'codigo' => ['nullable', 'string', 'max:20', 'unique:oficinas,codigo'],
            'sigla' => ['nullable', 'string', 'max:20'],
            'gerencia' => ['nullable', 'string', 'max:150'],
            'subgerencia' => ['nullable', 'string', 'max:150'],
            'activo' => ['nullable', 'boolean'],
        ]);

        $nombre = $validated['nombre'];
        $sigla = ! empty($validated['sigla']) ? $validated['sigla'] : self::generarSigla($nombre);
        $codigo = ! empty($validated['codigo']) ? $validated['codigo'] : self::generarCodigoUnico($sigla);
        $gerencia = isset($validated['gerencia']) && trim((string) $validated['gerencia']) !== '' ? trim((string) $validated['gerencia']) : null;
        $subgerencia = isset($validated['subgerencia']) && trim((string) $validated['subgerencia']) !== '' ? trim((string) $validated['subgerencia']) : null;

        $oficina = Oficina::create([
            'codigo' => $codigo,
            'nombre' => $nombre,
            'sigla' => $sigla,
            'gerencia' => $gerencia,
            'subgerencia' => $subgerencia,
            'activo' => $validated['activo'] ?? true,
        ]);

        $oficina->loadCount([
            'bienes' => fn ($q) => $q->where('estado_registro', 'ACTIVO'),
            'trabajadores' => fn ($q) => $q->where('activo', true),
        ]);

        return $this->successResponse($oficina, 'Oficina registrada exitosamente.', 201)
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }

    /**
     * Actualizar datos de una oficina municipal.
     */
    public function update(Request $request, Oficina $oficina): JsonResponse
    {
        $normalize = [];
        if ($request->has('codigo') && is_string($request->input('codigo'))) {
            $normalize['codigo'] = strtoupper(trim($request->input('codigo')));
        }
        if ($request->has('nombre') && is_string($request->input('nombre'))) {
            $normalize['nombre'] = trim($request->input('nombre'));
        }
        if ($request->has('sigla') && is_string($request->input('sigla'))) {
            $normalize['sigla'] = strtoupper(trim($request->input('sigla')));
        }
        if ($normalize) {
            $request->merge($normalize);
        }

        $validated = $request->validate([
            'codigo' => ['sometimes', 'required', 'string', 'max:20', Rule::unique('oficinas', 'codigo')->ignore($oficina->id)],
            'nombre' => ['sometimes', 'required', 'string', 'max:255'],
            'sigla' => ['sometimes', 'required', 'string', 'max:20'],
            'gerencia' => ['nullable', 'string', 'max:150'],
            'subgerencia' => ['nullable', 'string', 'max:150'],
            'activo' => ['nullable', 'boolean'],
        ]);

        $dataToUpdate = [
            'codigo' => $validated['codigo'] ?? $oficina->codigo,
            'nombre' => $validated['nombre'] ?? $oficina->nombre,
            'sigla' => $validated['sigla'] ?? $oficina->sigla,
            'activo' => $validated['activo'] ?? $oficina->activo,
        ];

        if (array_key_exists('gerencia', $validated)) {
            $dataToUpdate['gerencia'] = ($validated['gerencia'] !== null && trim((string) $validated['gerencia']) !== '') ? trim((string) $validated['gerencia']) : null;
        }

        if (array_key_exists('subgerencia', $validated)) {
            $dataToUpdate['subgerencia'] = ($validated['subgerencia'] !== null && trim((string) $validated['subgerencia']) !== '') ? trim((string) $validated['subgerencia']) : null;
        }

        $oficina->update($dataToUpdate);
        $oficina->refresh();

        $oficina->loadCount([
            'bienes' => fn ($q) => $q->where('estado_registro', 'ACTIVO'),
            'trabajadores' => fn ($q) => $q->where('activo', true),
        ]);

        return $this->successResponse($oficina, 'Oficina actualizada exitosamente.')
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }

    /**
     * Eliminar una oficina municipal si no posee bienes ni trabajadores asociados.
     */
    public function destroy(Oficina $oficina): JsonResponse
    {
        if ($oficina->bienes()->exists() || $oficina->trabajadores()->exists()) {
            return $this->errorResponse(
                'No se puede eliminar esta oficina porque posee bienes o trabajadores asignados. Reasígnelos antes de eliminarla.',
                422
            );
        }

        $oficina->delete();

        return $this->successResponse(null, 'Oficina eliminada exitosamente.')
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }
}
