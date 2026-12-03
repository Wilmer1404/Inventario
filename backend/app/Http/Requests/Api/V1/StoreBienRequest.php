<?php

namespace App\Http\Requests\Api\V1;

use App\Models\Bien;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;

class StoreBienRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $merge = [];
        $trimNullableFields = [
            'codigo_qr',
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
            'tipo_gestion',
        ];

        foreach ($trimNullableFields as $field) {
            if ($this->has($field)) {
                $val = $this->input($field);
                if (is_string($val)) {
                    $trimmed = trim($val);
                    $merge[$field] = $trimmed === '' ? null : $trimmed;
                }
            }
        }

        foreach (['oficina_id', 'trabajador_id'] as $idField) {
            if ($this->has($idField) && $this->input($idField) === '') {
                $merge[$idField] = null;
            }
        }

        if ($this->has('especificaciones') && is_array($this->input('especificaciones'))) {
            $merge['especificaciones'] = Bien::normalizeEspecificaciones($this->input('especificaciones'));
        }

        if ($merge) {
            $this->merge($merge);
        }
    }

    public function rules(): array
    {
        return [
            'codigo_qr' => ['nullable', 'string', 'max:60', 'unique:bienes,codigo_qr'],
            'codigo_patrimonial' => ['nullable', 'string', 'max:50'],
            'tipo_gestion' => ['nullable', 'in:ACTIVO_UNICO,CONSUMIBLE'],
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
            'oficina_id' => ['nullable', 'exists:oficinas,id'],
            'trabajador_id' => ['nullable', 'exists:trabajadores,id'],
            'foto_url' => ['nullable', 'string'],
            'observaciones' => ['nullable', 'string'],
        ];
    }

    protected function failedValidation(Validator $validator)
    {
        throw new HttpResponseException(response()->json([
            'success' => false,
            'message' => 'Datos de validación inválidos.',
            'errors' => $validator->errors(),
        ], 422));
    }
}
