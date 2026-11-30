<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TrabajadorResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'dni' => $this->dni,
            'nombre_completo' => $this->nombre_completo,
            'cargo' => $this->cargo,
            'oficina_id' => $this->oficina_id,
            'activo' => (bool) $this->activo,
            'motivo_baja' => $this->motivo_baja,
            'fecha_baja' => $this->fecha_baja?->toIso8601String(),
            'usuario_baja' => $this->whenLoaded('usuarioBaja', function () {
                return $this->usuarioBaja ? [
                    'id' => $this->usuarioBaja->id,
                    'name' => $this->usuarioBaja->name,
                ] : null;
            }),
            'bienes_count' => (int) ($this->bienes_count ?? 0),
            'inventariados_count' => (int) ($this->inventariados_count ?? 0),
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
            'bienes' => BienResource::collection($this->whenLoaded('bienes')),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
