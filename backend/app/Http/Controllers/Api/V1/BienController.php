<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\StoreBienRequest;
use App\Http\Resources\Api\V1\BienResource;
use App\Models\Bien;
use App\Models\HistorialMovimiento;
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
            'oficina:id,codigo,nombre,sigla',
            'trabajador:id,dni,nombre_completo,cargo,oficina_id',
            'usuarioBaja:id,name',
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

        return $this->successResponse([
            'items' => BienResource::collection($bienes),
            'pagination' => $paginationData,
            'meta' => $paginationData,
        ], 'Listado de bienes obtenido.');
    }

    /**
     * Localizar bien patrimonial mediante su código QR.
     * Carga completa de detalles y kit vinculado en <= 3-4 consultas totales.
     * Devuelve el bien INCLUSO si está en BAJA con su trazabilidad.
     */
    public function showByQr(string $codigo_qr): JsonResponse
    {
        $bien = Bien::with([
            'oficina:id,codigo,nombre,sigla',
            'trabajador:id,dni,nombre_completo,cargo,oficina_id',
            'usuarioBaja:id,name',
        ])
            ->where('codigo_qr', trim($codigo_qr))
            ->first();

        if (! $bien) {
            return $this->errorResponse("No se encontró ningún bien patrimonial con el código QR '{$codigo_qr}'.", 404);
        }

        $this->hydrateBienDetalle($bien);

        return $this->successResponse(new BienResource($bien), 'Bien patrimonial localizado exitosamente.');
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

        $bien->load(['oficina', 'usuarioBaja']);
        $this->hydrateBienDetalle($bien);

        return $this->successResponse(new BienResource($bien), 'Bien patrimonial dado de baja exitosamente.');
    }

    /**
     * Registrar un nuevo bien patrimonial.
     */
    public function store(StoreBienRequest $request): JsonResponse
    {
        $bien = Bien::create($request->validated());
        $this->hydrateBienDetalle($bien);

        return $this->successResponse(new BienResource($bien), 'Bien patrimonial registrado exitosamente.', 201);
    }

    /**
     * Obtener detalle de un bien por Route Model Binding (Bien $bien).
     */
    public function show(Bien $bien): JsonResponse
    {
        $this->hydrateBienDetalle($bien);

        return $this->successResponse(new BienResource($bien), 'Detalle del bien recuperado.');
    }

    /**
     * Actualizar datos de un bien patrimonial.
     */
    public function update(Request $request, Bien $bien): JsonResponse
    {
        $bien->update($request->only([
            'codigo_patrimonial',
            'nombre',
            'categoria',
            'marca',
            'modelo',
            'numero_serie',
            'estado_conservacion',
            'oficina_id',
            'trabajador_id',
            'foto_url',
            'observaciones',
        ]));

        $this->hydrateBienDetalle($bien);

        return $this->successResponse(new BienResource($bien), 'Bien patrimonial actualizado exitosamente.');
    }

    /**
     * Eliminar un bien patrimonial.
     */
    public function destroy(Bien $bien): JsonResponse
    {
        $bien->delete();

        return $this->successResponse(null, 'Bien patrimonial eliminado exitosamente.');
    }

    /**
     * Subir foto del bien patrimonial (multipart/form-data).
     */
    public function subirFoto(Request $request, Bien $bien): JsonResponse
    {
        $request->validate([
            'foto' => ['required', 'file', 'image', 'mimes:jpeg,png,jpg,webp', 'max:4096'],
        ]);

        $file = $request->file('foto');
        $fileName = 'bien_' . $bien->id . '_' . time() . '.' . $file->getClientOriginalExtension();

        // Almacenar en storage/app/public/bienes
        $path = $file->storeAs('bienes', $fileName, 'public');

        // Generar URL pública
        $fotoUrl = Storage::disk('public')->url($path);

        $bien->foto_url = $fotoUrl;
        $bien->save();

        $this->hydrateBienDetalle($bien);

        return $this->successResponse([
            'foto_url' => $fotoUrl,
            'bien' => new BienResource($bien),
        ], 'Foto del bien subida y actualizada exitosamente.');
    }

    /**
     * Helper de alto rendimiento: carga en un máximo de 3-4 consultas SQL
     * las relaciones, verificación activa y otros bienes vinculados al responsable.
     */
    protected function hydrateBienDetalle(Bien $bien): void
    {
        if (! $bien->relationLoaded('oficina') || ! $bien->relationLoaded('trabajador') || ! $bien->relationLoaded('usuarioBaja')) {
            $bien->load([
                'oficina:id,codigo,nombre,sigla',
                'trabajador:id,dni,nombre_completo,cargo,oficina_id',
                'usuarioBaja:id,name',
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
