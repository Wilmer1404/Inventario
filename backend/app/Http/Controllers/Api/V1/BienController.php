<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\StoreBienRequest;
use App\Http\Resources\Api\V1\BienResource;
use App\Models\Bien;
use App\Models\HistorialMovimiento;
use App\Models\Oficina;
use App\Models\User;
use App\Models\VerificacionInventario;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class BienController extends Controller
{
    use ApiResponse;

    /**
     * Listar bienes patrimoniales con filtros opcionales (search, oficina, estado_inventario).
     * Optimizado sin N+1, con eager loading estricto y resolución masiva de verificaciones.
     */
    public function index(Request $request): JsonResponse
    {
        $query = Bien::with([
            'oficina:id,codigo,nombre,sigla,gerencia,subgerencia',
            'trabajador:id,dni,nombre_completo,cargo,oficina_id',
            'usuarioBaja:id,name',
            'registradoPor:id,name,email,rol',
            'actualizadoPor:id,name,email,rol',
        ]);

        // Filtro por estado de registro (ACTIVO por defecto, o BAJA, o TODOS)
        $estadoRegistro = strtoupper(trim((string) $request->input('estado_registro', 'ACTIVO')));
        if ($estadoRegistro === 'ACTIVO') {
            $query->where('estado_registro', 'ACTIVO');
        } elseif ($estadoRegistro === 'BAJA') {
            $query->where('estado_registro', 'BAJA');
        }

        // Filtro por oficina
        if ($request->filled('oficina_id')) {
            $query->where('oficina_id', $request->input('oficina_id'));
        }

        // Filtro por trabajador
        if ($request->filled('trabajador_id')) {
            $query->where('trabajador_id', $request->input('trabajador_id'));
        }

        // Filtro por texto de búsqueda (search o q)
        $searchTerm = $request->input('search', $request->input('q'));
        if (! empty($searchTerm)) {
            $search = trim($searchTerm);
            $query->where(function ($q) use ($search) {
                $q->where('codigo_qr', 'like', "%{$search}%")
                  ->orWhere('numero_serie', 'like', "%{$search}%")
                  ->orWhere('nombre', 'like', "%{$search}%")
                  ->orWhere('descripcion', 'like', "%{$search}%")
                  ->orWhere('marca', 'like', "%{$search}%")
                  ->orWhere('codigo_patrimonial', 'like', "%{$search}%")
                  ->orWhereHas('trabajador', function ($sub) use ($search) {
                      $sub->where('nombre_completo', 'like', "%{$search}%")
                          ->orWhere('dni', 'like', "%{$search}%");
                  });
            });
        }

        // Filtro por estado de conservación (BUENO, REGULAR, MALO, EN_REPARACION, BAJA)
        if ($request->filled('estado_conservacion') && strtoupper($request->input('estado_conservacion')) !== 'TODOS') {
            $query->where('estado_conservacion', strtoupper(trim($request->input('estado_conservacion'))));
        }

        // Filtro por categoría
        if ($request->filled('categoria') && strtoupper($request->input('categoria')) !== 'TODOS') {
            $query->where('categoria', trim($request->input('categoria')));
        }

        if ($request->filled('subcategoria') && strtoupper($request->input('subcategoria')) !== 'TODOS') {
            $query->where('subcategoria', trim($request->input('subcategoria')));
        }

        // Filtro de bienes pendientes de reimprimir etiqueta
        if ($request->filled('requiere_reimpresion') && filter_var($request->input('requiere_reimpresion'), FILTER_VALIDATE_BOOLEAN)) {
            $query->where('requiere_reimpresion', true);
        }

        // Filtro por usuario registrador
        if ($request->filled('registrado_por_id') && is_numeric($request->input('registrado_por_id'))) {
            $query->where('registrado_por_id', (int) $request->input('registrado_por_id'));
        }

        // Campaña activa para filtros de inventario y resolución de estados
        $campanaActiva = BienResource::getCampanaActiva();

        // Filtro por estado en campaña activa (TODOS, INVENTARIADO, PENDIENTE, FALTANTE)
        if ($request->filled('estado_inventario') && $campanaActiva) {
            $estadoFiltro = strtoupper(trim($request->input('estado_inventario')));

            if ($estadoFiltro === 'INVENTARIADO') {
                $query->whereHas('verificaciones', function ($sub) use ($campanaActiva) {
                    $sub->where('campana_id', $campanaActiva->id)
                        ->whereNotIn('estado_verificado', ['FALTANTE', 'NO_LOCALIZADO']);
                });
            } elseif ($estadoFiltro === 'FALTANTE') {
                $query->whereHas('verificaciones', function ($sub) use ($campanaActiva) {
                    $sub->where('campana_id', $campanaActiva->id)
                        ->whereIn('estado_verificado', ['FALTANTE', 'NO_LOCALIZADO']);
                });
            } elseif ($estadoFiltro === 'PENDIENTE') {
                $query->whereDoesntHave('verificaciones', function ($sub) use ($campanaActiva) {
                    $sub->where('campana_id', $campanaActiva->id);
                });
            }
        }

        $perPage = max(1, min(100, (int) $request->input('per_page', 10)));
        $bienes = $query->orderBy('id', 'desc')->paginate($perPage);

        // Optimización N+1: cargar en UNA sola consulta todas las verificaciones de la página actual
        if ($campanaActiva && $bienes->isNotEmpty()) {
            $bienIds = $bienes->pluck('id');
            $verificaciones = VerificacionInventario::where('campana_id', $campanaActiva->id)
                ->whereIn('bien_id', $bienIds)
                ->with('user:id,name')
                ->get()
                ->keyBy('bien_id');

            foreach ($bienes as $bien) {
                $bien->include_otros_bienes = false;
                $verif = $verificaciones->get($bien->id);
                if ($verif) {
                    $bien->setRelation('activeVerificacion', $verif);
                    $est = strtoupper($verif->estado_verificado);
                    $bien->estado_inventario_calculado = in_array($est, ['FALTANTE', 'NO_LOCALIZADO']) ? 'FALTANTE' : 'INVENTARIADO';
                } else {
                    $bien->estado_inventario_calculado = 'PENDIENTE';
                }
            }
        } else {
            foreach ($bienes as $bien) {
                $bien->include_otros_bienes = false;
                $bien->estado_inventario_calculado = 'PENDIENTE';
            }
        }

        $paginationData = [
            'current_page' => $bienes->currentPage(),
            'last_page' => $bienes->lastPage(),
            'per_page' => $bienes->perPage(),
            'total' => $bienes->total(),
            'from' => $bienes->firstItem() ?? 0,
            'to' => $bienes->lastItem() ?? 0,
        ];

        $pendientesReimpresionCount = Bien::where('estado_registro', 'ACTIVO')
            ->where('requiere_reimpresion', true)
            ->count();

        return $this->successResponse([
            'items' => BienResource::collection($bienes),
            'pagination' => $paginationData,
            'meta' => $paginationData,
            'pendientes_reimpresion_count' => $pendientesReimpresionCount,
        ], 'Listado de bienes obtenido.')
        ->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }

    /**
     * Listar usuarios registradores con la cantidad real de bienes ingresados por cada uno.
     */
    public function registradores(): JsonResponse
    {
        $conteos = Bien::whereNotNull('registrado_por_id')
            ->selectRaw('registrado_por_id, count(*) as total_bienes')
            ->groupBy('registrado_por_id')
            ->pluck('total_bienes', 'registrado_por_id');

        $registradores = User::orderBy('name', 'asc')
            ->get(['id', 'name', 'email', 'rol'])
            ->map(function (User $u) use ($conteos) {
                return [
                    'id' => $u->id,
                    'nombre' => $u->name,
                    'email' => $u->email,
                    'rol' => $u->rol,
                    'total_bienes' => (int) ($conteos[$u->id] ?? 0),
                ];
            })
            ->sortBy([
                ['total_bienes', 'desc'],
                ['nombre', 'asc'],
            ])
            ->values()
            ->all();

        return $this->successResponse($registradores, 'Listado de usuarios registradores obtenido.')
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }

    /**
     * Localizar bien patrimonial mediante su código QR.
     * Carga completa de detalles y kit vinculado en <= 3-4 consultas totales.
     * Devuelve el bien INCLUSO si está en BAJA con su trazabilidad.
     */
    public function showByQr(string $codigo_qr): JsonResponse
    {
        $bien = Bien::with([
            'oficina:id,codigo,nombre,sigla,gerencia,subgerencia',
            'trabajador:id,dni,nombre_completo,cargo,oficina_id',
            'usuarioBaja:id,name',
            'registradoPor:id,name,email,rol',
            'actualizadoPor:id,name,email,rol',
        ])
            ->where('codigo_qr', trim($codigo_qr))
            ->first();

        if (! $bien) {
            return $this->errorResponse("No se encontró ningún bien patrimonial con el código QR '{$codigo_qr}'.", 404);
        }

        $this->hydrateBienDetalle($bien);

        return $this->successResponse(new BienResource($bien), 'Bien patrimonial localizado exitosamente.')
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }

    /**
     * Registrar la baja formal de un bien patrimonial con motivo y trazabilidad.
     */
    public function baja(Request $request, Bien $bien): JsonResponse
    {
        $request->validate([
            'motivo_baja' => ['required', 'string', 'min:5', 'max:500'],
        ]);

        if ($bien->estado_registro === 'BAJA') {
            return $this->errorResponse('El bien patrimonial ya se encuentra en estado de baja.', 422);
        }

        DB::transaction(function () use ($request, $bien) {
            $trabajadorAnteriorId = $bien->trabajador_id;
            $motivo = trim($request->input('motivo_baja'));

            $bien->estado_registro = 'BAJA';
            $bien->motivo_baja = $motivo;
            $bien->fecha_baja = now();
            $bien->usuario_baja_id = $request->user()->id;
            $bien->trabajador_id = null;
            $bien->save();

            HistorialMovimiento::create([
                'bien_id' => $bien->id,
                'trabajador_anterior_id' => $trabajadorAnteriorId,
                'trabajador_nuevo_id' => null,
                'user_id' => $request->user()->id,
                'tipo_accion' => 'BAJA_PATRIMONIAL',
                'detalle' => 'Baja patrimonial: ' . $motivo,
            ]);
        });

        $bien->refresh();
        $this->hydrateBienDetalle($bien, true);

        return $this->successResponse(new BienResource($bien), 'Bien patrimonial dado de baja exitosamente.')
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }

    /**
     * Registrar un nuevo bien patrimonial.
     */
    public function store(StoreBienRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $validated['especificaciones'] = Bien::normalizeEspecificaciones($validated['especificaciones'] ?? null);
        $validated['tipo_gestion'] = ! empty($validated['tipo_gestion']) ? $validated['tipo_gestion'] : 'ACTIVO_UNICO';
        $validated['estado_conservacion'] = ! empty($validated['estado_conservacion']) ? $validated['estado_conservacion'] : 'BUENO';

        $userId = $request->user()?->id;

        $bien = DB::transaction(function () use ($validated, $userId) {
            $codigoQr = isset($validated['codigo_qr']) ? trim((string) $validated['codigo_qr']) : '';

            if ($codigoQr !== '') {
                $validated['codigo_qr'] = strtoupper($codigoQr);
            } else {
                $oficinaId = ! empty($validated['oficina_id']) ? (int) $validated['oficina_id'] : null;
                $validated['codigo_qr'] = $this->generarSiguienteCodigoQr($oficinaId);
            }

            $nuevoBien = new Bien($validated);
            $nuevoBien->registrado_por_id = $userId;
            $nuevoBien->actualizado_por_id = null;
            $nuevoBien->save();

            return $nuevoBien;
        });

        $this->hydrateBienDetalle($bien, true);

        return $this->successResponse(new BienResource($bien), 'Bien patrimonial registrado exitosamente.', 201)
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }

    /**
     * Obtener detalle de un bien por Route Model Binding (Bien $bien).
     */
    public function show(Bien $bien): JsonResponse
    {
        $this->hydrateBienDetalle($bien);

        return $this->successResponse(new BienResource($bien), 'Detalle del bien recuperado.')
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }

    /**
     * Actualizar datos de un bien patrimonial.
     */
    public function update(Request $request, Bien $bien): JsonResponse
    {
        $normalize = [];
        $trimNullableFields = [
            'codigo_patrimonial',
            'nombre',
            'descripcion',
            'categoria',
            'subcategoria',
            'marca',
            'modelo',
            'numero_serie',
            'observaciones',
            'estado_conservacion',
        ];
        foreach ($trimNullableFields as $field) {
            if ($request->has($field) && is_string($request->input($field))) {
                $trimmed = trim($request->input($field));
                $normalize[$field] = ($trimmed === '' ? null : $trimmed);
            }
        }
        foreach (['oficina_id', 'trabajador_id'] as $idField) {
            if ($request->has($idField)) {
                $rawVal = $request->input($idField);
                if ($rawVal === '' || $rawVal === 0 || $rawVal === '0' || $rawVal === null) {
                    $normalize[$idField] = null;
                } elseif (is_numeric($rawVal)) {
                    $normalize[$idField] = (int) $rawVal;
                }
            }
        }
        if ($request->has('especificaciones') && is_array($request->input('especificaciones'))) {
            $normalize['especificaciones'] = Bien::normalizeEspecificaciones($request->input('especificaciones'));
        }
        if ($normalize) {
            $request->merge($normalize);
        }

        $validated = $request->validate([
            'codigo_patrimonial' => ['nullable', 'string', 'max:50'],
            'nombre' => ['nullable', 'string', 'max:255'],
            'descripcion' => ['nullable', 'string', 'max:2000'],
            'categoria' => ['nullable', 'string', 'max:100'],
            'subcategoria' => ['nullable', 'string', 'max:100'],
            'especificaciones' => ['nullable', 'array'],
            'especificaciones.procesador' => ['nullable', 'string', 'max:50'],
            'especificaciones.memoria_ram' => ['nullable', 'string', 'max:50'],
            'especificaciones.tipos_almacenamiento' => ['nullable', 'array'],
            'especificaciones.tipos_almacenamiento.*' => ['string', 'in:HDD,SSD'],
            'especificaciones.capacidad_hdd' => ['nullable', 'string', 'max:50'],
            'especificaciones.capacidad_ssd' => ['nullable', 'string', 'max:50'],
            'especificaciones.tipo_almacenamiento' => ['nullable', 'string', 'max:50'],
            'especificaciones.capacidad_almacenamiento' => ['nullable', 'string', 'max:50'],
            'marca' => ['nullable', 'string', 'max:120'],
            'modelo' => ['nullable', 'string', 'max:120'],
            'numero_serie' => ['nullable', 'string', 'max:100'],
            'estado_conservacion' => ['nullable', 'in:BUENO,REGULAR,MALO,EN_REPARACION,BAJA'],
            'oficina_id' => ['nullable', 'integer', 'exists:oficinas,id'],
            'trabajador_id' => ['nullable', 'integer', 'exists:trabajadores,id'],
            'foto_url' => ['nullable', 'string'],
            'observaciones' => ['nullable', 'string'],
            'requiere_reimpresion' => ['nullable', 'boolean'],
        ]);

        if (array_key_exists('estado_conservacion', $validated) && empty($validated['estado_conservacion'])) {
            $validated['estado_conservacion'] = $bien->estado_conservacion ?: 'BUENO';
        }

        if (array_key_exists('especificaciones', $validated)) {
            $validated['especificaciones'] = Bien::normalizeEspecificaciones($validated['especificaciones']);
        }

        $explicitReimpresion = array_key_exists('requiere_reimpresion', $validated) && $validated['requiere_reimpresion'] !== null
            ? (bool) $validated['requiere_reimpresion']
            : null;

        $qrRegenerated = false;
        $previousCodigoQr = (string) $bien->codigo_qr;

        DB::transaction(function () use (
            $request,
            $bien,
            &$validated,
            $explicitReimpresion,
            &$qrRegenerated,
            $previousCodigoQr
        ) {
            $previousOficinaId = $bien->oficina_id !== null ? (int) $bien->oficina_id : null;
            $previousNombre = $bien->nombre;
            $previousCategoria = $bien->categoria;
            $previousSubcategoria = $bien->subcategoria;
            $previousTrabajadorId = $bien->trabajador_id !== null ? (int) $bien->trabajador_id : null;

            $oficinaFieldSent = array_key_exists('oficina_id', $validated);
            $newOficinaId = $oficinaFieldSent
                ? ($validated['oficina_id'] !== null ? (int) $validated['oficina_id'] : null)
                : $previousOficinaId;
            $oficinaChanged = $oficinaFieldSent && ($newOficinaId !== $previousOficinaId);

            if ($oficinaChanged) {
                $oldSigla = $this->resolverSiglaActualBien($previousOficinaId, $previousCodigoQr);
                $newSigla = $this->resolverSiglaOficina($newOficinaId);

                if ($newSigla !== $oldSigla) {
                    $validated['codigo_qr'] = $this->generarSiguienteCodigoQr($newOficinaId, $bien->id);
                    $qrRegenerated = true;
                }
            }

            $nombreChanged = array_key_exists('nombre', $validated) && ($validated['nombre'] !== $previousNombre);
            $categoriaChanged = array_key_exists('categoria', $validated) && ($validated['categoria'] !== $previousCategoria);
            $subcategoriaChanged = array_key_exists('subcategoria', $validated) && ($validated['subcategoria'] !== $previousSubcategoria);

            $labelDataChanged = $oficinaChanged || $qrRegenerated || $nombreChanged || $categoriaChanged || $subcategoriaChanged;

            if ($explicitReimpresion !== null) {
                $validated['requiere_reimpresion'] = $explicitReimpresion;
            } elseif ($labelDataChanged) {
                $validated['requiere_reimpresion'] = true;
            } else {
                unset($validated['requiere_reimpresion']);
            }

            $bien->fill($validated);
            $bien->actualizado_por_id = $request->user()?->id;
            $bien->save();

            // Registrar trazabilidad en historial cuando hay traslado de oficina o cambio de código QR
            if ($oficinaChanged || $qrRegenerated) {
                $ofAnterior = $previousOficinaId ? Oficina::find($previousOficinaId) : null;
                $ofNueva = $newOficinaId ? Oficina::find($newOficinaId) : null;

                $labelAnterior = $ofAnterior ? "{$ofAnterior->nombre} [{$ofAnterior->sigla}]" : 'Sin oficina (MDM)';
                $labelNueva = $ofNueva ? "{$ofNueva->nombre} [{$ofNueva->sigla}]" : 'Sin oficina (MDM)';

                $detalle = "Cambio de área: {$labelAnterior} → {$labelNueva}";
                if ($qrRegenerated) {
                    $detalle .= " · QR anterior: {$previousCodigoQr} → Nuevo QR: {$bien->codigo_qr}";
                }

                HistorialMovimiento::create([
                    'bien_id' => $bien->id,
                    'trabajador_anterior_id' => $previousTrabajadorId,
                    'trabajador_nuevo_id' => $bien->trabajador_id,
                    'user_id' => $request->user()->id,
                    'tipo_accion' => 'TRASLADO',
                    'detalle' => $detalle,
                ]);
            }
        });

        $bien->refresh();
        $this->hydrateBienDetalle($bien, true);

        return response()->json([
            'success' => true,
            'message' => 'Bien patrimonial actualizado exitosamente.',
            'data' => new BienResource($bien),
            'meta' => [
                'qr_regenerated' => $qrRegenerated,
                'previous_codigo_qr' => $qrRegenerated ? $previousCodigoQr : null,
                'requiere_reimpresion' => (bool) $bien->requiere_reimpresion,
            ],
        ], 200)->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }

    /**
     * Marcar la etiqueta térmica de un bien como ya impresa (requiere_reimpresion = false).
     */
    public function marcarImpreso(Bien $bien): JsonResponse
    {
        $bien->requiere_reimpresion = false;
        $bien->save();

        $bien->refresh();
        $this->hydrateBienDetalle($bien, true);

        return $this->successResponse(new BienResource($bien), 'Etiqueta marcada como impresa.')
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }

    /**
     * Resuelve la sigla institucional normalizada de una oficina (o MDM si no existe).
     */
    protected function resolverSiglaOficina(?int $oficinaId): string
    {
        if (! $oficinaId) {
            return 'MDM';
        }

        $oficina = Oficina::find($oficinaId);
        if (! $oficina) {
            return 'MDM';
        }

        $siglaLimpia = preg_replace('/[^A-Za-z0-9]/', '', (string) $oficina->sigla);

        return ! empty($siglaLimpia) ? strtoupper($siglaLimpia) : 'MDM';
    }

    /**
     * Obtiene la sigla previa de un bien usando su oficina anterior o el prefijo del QR actual.
     */
    protected function resolverSiglaActualBien(?int $oficinaId, string $codigoQr): string
    {
        if ($oficinaId) {
            return $this->resolverSiglaOficina($oficinaId);
        }

        $partes = explode('-', trim($codigoQr));
        $prefijo = preg_replace('/[^A-Za-z0-9]/', '', (string) ($partes[0] ?? ''));

        return ! empty($prefijo) ? strtoupper($prefijo) : 'MDM';
    }

    /**
     * Genera de forma atómica el siguiente código QR correlativo libre para la sigla de la oficina.
     */
    protected function generarSiguienteCodigoQr(?int $oficinaId, ?int $ignorarBienId = null): string
    {
        $sigla = $this->resolverSiglaOficina($oficinaId);
        $anio = now()->format('Y');
        $prefix = "{$sigla}-{$anio}-";

        $query = Bien::where('codigo_qr', 'like', "{$prefix}%");
        if ($ignorarBienId) {
            $query->where('id', '!=', $ignorarBienId);
        }

        $codigosExistentes = $query->lockForUpdate()->pluck('codigo_qr');

        $maxCorrelativo = 0;
        foreach ($codigosExistentes as $codigo) {
            $partes = explode('-', (string) $codigo);
            $ultimo = end($partes);
            if (is_numeric($ultimo)) {
                $num = (int) $ultimo;
                if ($num > $maxCorrelativo) {
                    $maxCorrelativo = $num;
                }
            }
        }

        $next = $maxCorrelativo + 1;
        $generatedCode = $prefix . str_pad((string) $next, 4, '0', STR_PAD_LEFT);

        while (
            Bien::where('codigo_qr', $generatedCode)
                ->when($ignorarBienId, fn ($q) => $q->where('id', '!=', $ignorarBienId))
                ->exists()
        ) {
            $next++;
            $generatedCode = $prefix . str_pad((string) $next, 4, '0', STR_PAD_LEFT);
        }

        return $generatedCode;
    }

    /**
     * Eliminar un bien patrimonial.
     */
    public function destroy(Bien $bien): JsonResponse
    {
        if ($bien->verificaciones()->exists() || $bien->historialMovimientos()->exists()) {
            return $this->errorResponse('No se puede eliminar físicamente este bien porque posee historial o verificaciones de inventario. Utilice la opción Dar de baja.', 422);
        }

        if ($bien->foto_url) {
            $ruta = null;
            if (str_contains($bien->foto_url, '/storage/')) {
                $ruta = substr($bien->foto_url, strpos($bien->foto_url, '/storage/') + strlen('/storage/'));
            } elseif (! str_starts_with($bien->foto_url, 'http') && ! str_starts_with($bien->foto_url, '/')) {
                $ruta = $bien->foto_url;
            }
            if ($ruta && Storage::disk('public')->exists($ruta)) {
                Storage::disk('public')->delete($ruta);
            }
        }

        $bien->delete();

        return $this->successResponse(null, 'Bien patrimonial eliminado exitosamente.')
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }

    /**
     * Subir foto del bien patrimonial (multipart/form-data).
     */
    public function subirFoto(Request $request, Bien $bien): JsonResponse
    {
        $request->validate([
            'foto' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:1536'],
        ]);

        $file = $request->file('foto');

        // Extraer ruta de foto anterior para limpieza
        $fotoAnterior = $bien->foto_url;
        $rutaAnterior = null;
        if ($fotoAnterior) {
            if (str_contains($fotoAnterior, '/storage/')) {
                $rutaAnterior = substr($fotoAnterior, strpos($fotoAnterior, '/storage/') + strlen('/storage/'));
            } elseif (! str_starts_with($fotoAnterior, 'http') && ! str_starts_with($fotoAnterior, '/')) {
                $rutaAnterior = $fotoAnterior;
            }
        }

        $timestamp = (int) (microtime(true) * 1000);
        $fileName = 'bien_' . $bien->id . '_' . $timestamp . '.jpg';
        $rutaRelativa = 'bienes/' . $fileName;

        if (function_exists('imagecreatefromstring')) {
            $bytes = file_get_contents($file->getRealPath());
            $srcImage = @imagecreatefromstring($bytes);

            if ($srcImage !== false) {
                // Corrección de orientación EXIF si es JPEG
                if (function_exists('exif_read_data')) {
                    try {
                        $exif = @exif_read_data($file->getRealPath());
                        if (! empty($exif['Orientation'])) {
                            switch ($exif['Orientation']) {
                                case 3:
                                    $srcImage = imagerotate($srcImage, 180, 0);
                                    break;
                                case 6:
                                    $srcImage = imagerotate($srcImage, -90, 0);
                                    break;
                                case 8:
                                    $srcImage = imagerotate($srcImage, 90, 0);
                                    break;
                            }
                        }
                    } catch (\Throwable $e) {
                        // Continuar si no se puede leer EXIF
                    }
                }

                $width = imagesx($srcImage);
                $height = imagesy($srcImage);
                $fileSize = $file->getSize();

                // Redimensionar proporcionalmente si supera 1024px o 250 KB
                $maxDimension = 1024;
                $needsResize = ($width > $maxDimension || $height > $maxDimension || $fileSize > 256000);

                if ($needsResize) {
                    if ($width >= $height && $width > $maxDimension) {
                        $newWidth = $maxDimension;
                        $newHeight = (int) round(($height / $width) * $maxDimension);
                    } elseif ($height > $width && $height > $maxDimension) {
                        $newHeight = $maxDimension;
                        $newWidth = (int) round(($width / $height) * $maxDimension);
                    } else {
                        $newWidth = $width;
                        $newHeight = $height;
                    }

                    $dstImage = imagecreatetruecolor($newWidth, $newHeight);

                    // Fondo blanco antes de copiar (evita fondos negros en transparencias)
                    $white = imagecolorallocate($dstImage, 255, 255, 255);
                    imagefill($dstImage, 0, 0, $white);

                    imagecopyresampled($dstImage, $srcImage, 0, 0, 0, 0, $newWidth, $newHeight, $width, $height);
                    imagedestroy($srcImage);
                    $finalImage = $dstImage;
                } else {
                    $finalImage = $srcImage;
                }

                // Codificar como JPEG con calidad 65%
                ob_start();
                imagejpeg($finalImage, null, 65);
                $compressedBytes = ob_get_clean();
                imagedestroy($finalImage);

                Storage::disk('public')->put($rutaRelativa, $compressedBytes);
            } else {
                $file->storeAs('bienes', $fileName, 'public');
            }
        } else {
            $file->storeAs('bienes', $fileName, 'public');
        }

        // Generar URL pública absoluta
        $fotoUrl = url(Storage::disk('public')->url($rutaRelativa));

        $bien->foto_url = $fotoUrl;
        $bien->save();

        // Limpieza de foto anterior en disco (cero archivos basura)
        if ($rutaAnterior && $rutaAnterior !== $rutaRelativa && Storage::disk('public')->exists($rutaAnterior)) {
            Storage::disk('public')->delete($rutaAnterior);
        }

        $bien->refresh();
        $this->hydrateBienDetalle($bien, true);

        return $this->successResponse([
            'foto_url' => $fotoUrl,
            'bien' => new BienResource($bien),
        ], 'Foto del bien subida y actualizada exitosamente.')
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }

    /**
     * Helper de alto rendimiento: carga en un máximo de 3-4 consultas SQL
     * las relaciones, verificación activa y otros bienes vinculados al responsable.
     */
    protected function hydrateBienDetalle(Bien $bien, bool $forceReload = false): void
    {
        if (
            $forceReload ||
            ! $bien->relationLoaded('oficina') ||
            ! $bien->relationLoaded('trabajador') ||
            ! $bien->relationLoaded('usuarioBaja') ||
            ! $bien->relationLoaded('registradoPor') ||
            ! $bien->relationLoaded('actualizadoPor')
        ) {
            $bien->load([
                'oficina:id,codigo,nombre,sigla,gerencia,subgerencia',
                'trabajador:id,dni,nombre_completo,cargo,oficina_id',
                'usuarioBaja:id,name',
                'registradoPor:id,name,email,rol',
                'actualizadoPor:id,name,email,rol',
            ]);
        }

        $campanaActiva = BienResource::getCampanaActiva();

        // Query 1 de verificación activa
        $verificacion = null;
        if ($campanaActiva) {
            $verificacion = VerificacionInventario::where('campana_id', $campanaActiva->id)
                ->where('bien_id', $bien->id)
                ->with('user:id,name')
                ->latest('fecha_verificacion')
                ->first();
        }

        $bien->setRelation('activeVerificacion', $verificacion);

        if ($verificacion) {
            $est = strtoupper($verificacion->estado_verificado);
            $bien->estado_inventario_calculado = in_array($est, ['FALTANTE', 'NO_LOCALIZADO']) ? 'FALTANTE' : 'INVENTARIADO';
        } else {
            $bien->estado_inventario_calculado = 'PENDIENTE';
        }

        // Query 2 de otros bienes asignados al mismo trabajador con sus estados
        $otrosBienesFormateados = [];
        if ($bien->trabajador_id) {
            $otros = Bien::where('trabajador_id', $bien->trabajador_id)
                ->where('estado_registro', 'ACTIVO')
                ->where('id', '!=', $bien->id)
                ->select('id', 'codigo_qr', 'nombre', 'foto_url')
                ->with(['verificaciones' => function ($q) use ($campanaActiva) {
                    if ($campanaActiva) {
                        $q->where('campana_id', $campanaActiva->id);
                    }
                }])
                ->get();

            $otrosBienesFormateados = $otros->map(function ($otro) use ($campanaActiva) {
                $verifOtro = $campanaActiva ? $otro->verificaciones->firstWhere('campana_id', $campanaActiva->id) : null;
                $estadoOtro = 'PENDIENTE';
                if ($verifOtro) {
                    $est = strtoupper($verifOtro->estado_verificado);
                    $estadoOtro = in_array($est, ['FALTANTE', 'NO_LOCALIZADO']) ? 'FALTANTE' : 'INVENTARIADO';
                }

                return [
                    'id' => $otro->id,
                    'codigo_qr' => $otro->codigo_qr,
                    'nombre' => $otro->nombre,
                    'foto_url' => $otro->foto_url,
                    'estado_inventario_actual' => $estadoOtro,
                ];
            })->values()->all();
        }

        $bien->otros_bienes_formateados = $otrosBienesFormateados;
        $bien->include_otros_bienes = true;
    }
}
