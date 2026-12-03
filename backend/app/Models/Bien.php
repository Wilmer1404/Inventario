<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Bien extends Model
{
    use HasFactory;

    protected $table = 'bienes';

    protected $fillable = [
        'codigo_qr',
        'codigo_patrimonial',
        'tipo_gestion',
        'nombre',
        'categoria',
        'subcategoria',
        'especificaciones',
        'marca',
        'modelo',
        'numero_serie',
        'estado_conservacion',
        'estado_registro',
        'motivo_baja',
        'fecha_baja',
        'usuario_baja_id',
        'oficina_id',
        'trabajador_id',
        'foto_url',
        'observaciones',
    ];

    protected function casts(): array
    {
        return [
            'fecha_baja' => 'datetime',
            'especificaciones' => 'array',
        ];
    }

    /**
     * Limpia y normaliza el bloque JSON de especificaciones técnicas.
     * Devuelve null si está vacío o todas sus claves carecen de valor.
     */
    public static function normalizeEspecificaciones(mixed $raw): ?array
    {
        if (! is_array($raw)) {
            return null;
        }

        $allowedKeys = [
            'procesador',
            'memoria_ram',
            'tipo_almacenamiento',
            'capacidad_almacenamiento',
        ];

        $cleaned = [];
        foreach ($allowedKeys as $key) {
            if (! array_key_exists($key, $raw)) {
                continue;
            }
            $value = $raw[$key];
            if (is_string($value)) {
                $trimmed = trim($value);
                if ($trimmed !== '') {
                    $cleaned[$key] = $trimmed;
                }
            }
        }

        return count($cleaned) > 0 ? $cleaned : null;
    }

    /**
     * Scope para filtrar únicamente bienes con registro activo.
     */
    public function scopeActivos($query)
    {
        return $query->where('estado_registro', 'ACTIVO');
    }

    /**
     * Scope para filtrar únicamente bienes dados de baja.
     */
    public function scopeBajas($query)
    {
        return $query->where('estado_registro', 'BAJA');
    }

    /**
     * Usuario que registró la baja patrimonial.
     */
    public function usuarioBaja(): BelongsTo
    {
        return $this->belongsTo(User::class, 'usuario_baja_id');
    }

    /**
     * Oficina donde se encuentra asignado o ubicado el bien.
     */
    public function oficina(): BelongsTo
    {
        return $this->belongsTo(Oficina::class, 'oficina_id');
    }

    /**
     * Trabajador que custodia actualmente el bien (si aplica).
     */
    public function trabajador(): BelongsTo
    {
        return $this->belongsTo(Trabajador::class, 'trabajador_id');
    }

    /**
     * Verificaciones históricas de inventario para este bien.
     */
    public function verificaciones(): HasMany
    {
        return $this->hasMany(VerificacionInventario::class, 'bien_id');
    }

    /**
     * Trazabilidad y movimientos de este bien.
     */
    public function historialMovimientos(): HasMany
    {
        return $this->hasMany(HistorialMovimiento::class, 'bien_id');
    }
}

