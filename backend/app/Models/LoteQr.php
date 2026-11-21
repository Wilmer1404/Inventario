<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LoteQr extends Model
{
    use HasFactory;

    protected $table = 'lotes_qr';

    protected $fillable = [
        'prefijo',
        'numero_inicio',
        'numero_fin',
        'cantidad',
        'formato',
        'user_id',
    ];

    protected $casts = [
        'numero_inicio' => 'integer',
        'numero_fin' => 'integer',
        'cantidad' => 'integer',
    ];

    /**
     * Usuario que emitió el lote de etiquetas.
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
