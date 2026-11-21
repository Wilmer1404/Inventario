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
            'bienes_count' => (int) ($this->bienes_count ?? 0),
            'inventariados_count' => (int) ($this->inventariados_count ?? 0),
            'oficina' => $this->whenLoaded('oficina', function () {
                return $this->oficina ? [
                    'id' => $this->oficina->id,
                    'codigo' => $this->oficina->codigo,
                    'nombre' => $this->oficina->nombre,
                    'sigla' => $this->oficina->sigla,
                ] : null;
            }),
            'bienes' => BienResource::collection($this->whenLoaded('bienes')),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
