<?php

namespace App\Http\Resources\Api\V1;

use App\Models\Bien;
use App\Models\CampanaInventario;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BienResource extends JsonResource
{
    protected static ?CampanaInventario $cachedCampanaActiva = null;
    protected static bool $campanaActivaLoaded = false;

    /**
     * Obtiene o cachea la campaña activa durante el ciclo de vida de la petición.
     */
    public static function getCampanaActiva(): ?CampanaInventario
    {
        if (! static::$campanaActivaLoaded) {
            static::$cachedCampanaActiva = CampanaInventario::where('estado', 'ACTIVA')->first();
            static::$campanaActivaLoaded = true;
        }

        return static::$cachedCampanaActiva;
    }

    /**
     * Permite fijar o resetear la campaña activa en pruebas o contextos controlados.
     */
    public static function setCampanaActiva(?CampanaInventario $campana): void
    {
        static::$cachedCampanaActiva = $campana;
        static::$campanaActivaLoaded = true;
    }

    public static function resetCache(): void
    {
        static::$cachedCampanaActiva = null;
        static::$campanaActivaLoaded = false;
    }

    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $campanaActiva = static::getCampanaActiva();

        // 1. Determinar verificación activa
        $verificacion = null;
        if ($this->resource->relationLoaded('activeVerificacion')) {
            $verificacion = $this->resource->activeVerificacion;
        } elseif ($campanaActiva && $this->relationLoaded('verificaciones')) {
            $verificacion = $this->verificaciones->firstWhere('campana_id', $campanaActiva->id);
        } elseif ($campanaActiva) {
            $verificacion = $this->verificaciones()
                ->where('campana_id', $campanaActiva->id)
                ->with('user:id,name')
                ->latest('fecha_verificacion')
                ->first();
        }

        // 2. Determinar estado de inventario
        $estadoInventario = $this->resource->estado_inventario_calculado ?? null;
        if (! $estadoInventario) {
            if ($verificacion) {
                $estadoStr = strtoupper($verificacion->estado_verificado);
                $estadoInventario = in_array($estadoStr, ['FALTANTE', 'NO_LOCALIZADO']) ? 'FALTANTE' : 'INVENTARIADO';
            } else {
                $estadoInventario = 'PENDIENTE';
            }
        }

        // 3. Otros bienes asignados al mismo trabajador:
        // Solo se incluyen en detalle individual (show / showByQr) evitando N+1 en index
        $otrosBienes = [];
        $includeOtros = (bool) ($this->resource->include_otros_bienes ?? false);

        if ($includeOtros) {
            if (isset($this->resource->otros_bienes_formateados)) {
                $otrosBienes = $this->resource->otros_bienes_formateados;
            } elseif ($this->trabajador_id) {
                $otros = Bien::where('trabajador_id', $this->trabajador_id)
                    ->where('estado_registro', 'ACTIVO')
                    ->where('id', '!=', $this->id)
                    ->select('id', 'codigo_qr', 'nombre', 'foto_url')
                    ->with(['verificaciones' => function ($q) use ($campanaActiva) {
                        if ($campanaActiva) {
                            $q->where('campana_id', $campanaActiva->id);
                        }
                    }])
                    ->get();

                $otrosBienes = $otros->map(function ($otro) use ($campanaActiva) {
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
                        'foto_url' => $this->formatFotoUrl($otro->foto_url),
                        'estado_inventario_actual' => $estadoOtro,
                    ];
                })->values()->all();
            }
        }

        return [
            'id' => $this->id,
            'codigo_qr' => $this->codigo_qr,
            'codigo_patrimonial' => $this->codigo_patrimonial,
            'tipo_gestion' => $this->tipo_gestion,
            'nombre' => $this->nombre,
            'descripcion' => $this->descripcion,
            'categoria' => $this->categoria,
            'subcategoria' => $this->subcategoria,
            'especificaciones' => $this->especificaciones,
            'marca' => $this->marca,
            'modelo' => $this->modelo,
            'numero_serie' => $this->numero_serie,
            'estado_conservacion' => $this->estado_conservacion,
            'estado_registro' => $this->estado_registro ?? 'ACTIVO',
            'motivo_baja' => $this->motivo_baja,
            'fecha_baja' => $this->fecha_baja?->toIso8601String(),
            'usuario_baja' => $this->whenLoaded('usuarioBaja', function () {
                return $this->usuarioBaja ? [
                    'id' => $this->usuarioBaja->id,
                    'name' => $this->usuarioBaja->name,
                ] : null;
            }),
            'foto_url' => $this->formatFotoUrl($this->foto_url),
            'observaciones' => $this->observaciones,
            'requiere_reimpresion' => (bool) $this->requiere_reimpresion,
            'oficina_id' => $this->oficina_id,
            'oficina' => $this->whenLoaded('oficina', function () {
                return $this->oficina ? [
                    'id' => $this->oficina->id,
                    'codigo' => $this->oficina->codigo,
                    'nombre' => $this->oficina->nombre,
                    'sigla' => $this->oficina->sigla,
                    'gerencia' => $this->oficina->gerencia,
                    'subgerencia' => $this->oficina->subgerencia,
                ] : null;
            }),
            'trabajador_id' => $this->trabajador_id,
            'trabajador' => $this->whenLoaded('trabajador', function () {
                return $this->trabajador ? [
                    'id' => $this->trabajador->id,
                    'dni' => $this->trabajador->dni,
                    'nombre_completo' => $this->trabajador->nombre_completo,
                    'cargo' => $this->trabajador->cargo,
                ] : null;
            }),
            'estado_inventario_actual' => $estadoInventario,
            'registrado_por_id' => $this->registrado_por_id,
            'registrado_por' => $this->whenLoaded('registradoPor', function () {
                return $this->registradoPor ? [
                    'id' => $this->registradoPor->id,
                    'nombre' => $this->registradoPor->name,
                    'email' => $this->registradoPor->email,
                    'rol' => $this->registradoPor->rol,
                ] : null;
            }),
            'actualizado_por_id' => $this->actualizado_por_id,
            'actualizado_por' => $this->whenLoaded('actualizadoPor', function () {
                return $this->actualizadoPor ? [
                    'id' => $this->actualizadoPor->id,
                    'nombre' => $this->actualizadoPor->name,
                    'email' => $this->actualizadoPor->email,
                    'rol' => $this->actualizadoPor->rol,
                ] : null;
            }),
            'ultima_verificacion' => $verificacion ? [
                'id' => $verificacion->id,
                'fecha' => $verificacion->fecha_verificacion?->toIso8601String(),
                'estado' => $verificacion->estado_verificado,
                'usuario' => $verificacion->user?->name,
                'observacion' => $verificacion->observacion,
            ] : null,
            'otros_bienes_vinculados' => $otrosBienes,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }

    /**
     * Devuelve una URL absoluta consistente para la foto del bien.
     */
    protected function formatFotoUrl(?string $fotoUrl): ?string
    {
        if (! $fotoUrl) {
            return null;
        }

        if (str_starts_with($fotoUrl, 'http://') || str_starts_with($fotoUrl, 'https://')) {
            $path = parse_url($fotoUrl, PHP_URL_PATH);
            if ($path && str_starts_with($path, '/storage/')) {
                return url($path);
            }
            return $fotoUrl;
        }

        $cleanPath = ltrim($fotoUrl, '/');
        if (! str_starts_with($cleanPath, 'storage/')) {
            $cleanPath = 'storage/' . $cleanPath;
        }

        return asset($cleanPath);
    }
}
