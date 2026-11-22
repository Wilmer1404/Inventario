<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Bien;
use App\Models\LoteQr;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class QrLoteController extends Controller
{
    use ApiResponse;

    /**
     * Obtener el mayor correlativo numérico registrado en bienes para un prefijo dado.
     */
    private function getMaxNumeroBien(string $prefijo): int
    {
        $maxNum = 0;
        $prefixLen = strlen($prefijo);
        $codigos = Bien::where('codigo_qr', 'like', $prefijo . '%')->pluck('codigo_qr');

        foreach ($codigos as $codigo) {
            $suffix = substr($codigo, $prefixLen);
            if (is_numeric($suffix)) {
                $num = (int) $suffix;
                if ($num > $maxNum) {
                    $maxNum = $num;
                }
            } elseif (preg_match('/(\d+)$/', $codigo, $matches)) {
                $num = (int) $matches[1];
                if ($num > $maxNum) {
                    $maxNum = $num;
                }
            }
        }

        return $maxNum;
    }

    /**
     * Formatear un código QR con su prefijo y número a 4 dígitos mínimo.
     */
    private function formatCodigo(string $prefijo, int $numero): string
    {
        return sprintf('%s%04d', $prefijo, $numero);
    }

    /**
     * Consultar el siguiente correlativo numérico disponible para un prefijo.
     */
    public function siguiente(Request $request): JsonResponse
    {
        $prefijo = $request->query('prefijo', 'MDM-2026-');
        if (empty($prefijo)) {
            $prefijo = 'MDM-2026-';
        }

        $maxLote = (int) LoteQr::where('prefijo', $prefijo)->max('numero_fin');
        $maxBien = $this->getMaxNumeroBien($prefijo);
        $maxActual = max($maxLote, $maxBien);

        $siguienteNumero = $maxActual + 1;
        $siguienteCodigo = $this->formatCodigo($prefijo, $siguienteNumero);

        $lotesRecientes = LoteQr::with('user:id,name')
            ->orderByDesc('id')
            ->limit(15)
            ->get()
            ->map(function (LoteQr $l) {
                $codigos = [];
                for ($i = $l->numero_inicio; $i <= $l->numero_fin; $i++) {
                    $codigos[] = $this->formatCodigo($l->prefijo, $i);
                }

                return [
                    'id' => $l->id,
                    'prefijo' => $l->prefijo,
                    'numero_inicio' => $l->numero_inicio,
                    'numero_fin' => $l->numero_fin,
                    'rango' => sprintf('%s%04d → %s%04d', $l->prefijo, $l->numero_inicio, $l->prefijo, $l->numero_fin),
                    'cantidad' => $l->cantidad,
                    'formato' => $l->formato,
                    'fecha' => $l->created_at?->format('Y-m-d H:i') ?? '',
                    'usuario' => $l->user?->name ?? 'Sistema',
                    'codigos' => $codigos,
                ];
            });

        return $this->successResponse([
            'prefijo' => $prefijo,
            'siguiente_numero' => $siguienteNumero,
            'siguiente_codigo' => $siguienteCodigo,
            'lotes_recientes' => $lotesRecientes,
        ], 'Siguiente correlativo QR obtenido exitosamente.');
    }

    /**
     * Generar un nuevo lote correlativo atómicamente.
     */
    public function generarLote(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'prefijo' => ['required', 'string', 'max:50'],
            'cantidad' => ['required', 'integer', 'min:1', 'max:500'],
            'formato' => ['nullable', 'string', 'max:50'],
        ]);

        $prefijo = trim($validated['prefijo']);
        $cantidad = (int) $validated['cantidad'];
        $formato = $validated['formato'] ?? 'A4_24';
        $userId = $request->user()?->id;

        $resultado = DB::transaction(function () use ($prefijo, $cantidad, $formato, $userId) {
            // Bloqueo pesimista para evitar colisiones atómicas entre usuarios concurrentes
            $maxLote = (int) LoteQr::where('prefijo', $prefijo)
                ->lockForUpdate()
                ->max('numero_fin');

            $maxBien = $this->getMaxNumeroBien($prefijo);
            $maxActual = max($maxLote, $maxBien);

            $numeroInicio = $maxActual + 1;
            $numeroFin = $numeroInicio + $cantidad - 1;

            $lote = LoteQr::create([
                'prefijo' => $prefijo,
                'numero_inicio' => $numeroInicio,
                'numero_fin' => $numeroFin,
                'cantidad' => $cantidad,
                'formato' => $formato,
                'user_id' => $userId,
            ]);

            $codigos = [];
            for ($i = $numeroInicio; $i <= $numeroFin; $i++) {
                $codigos[] = $this->formatCodigo($prefijo, $i);
            }

            $siguienteNumero = $numeroFin + 1;
            $siguienteCodigo = $this->formatCodigo($prefijo, $siguienteNumero);

            return [
                'lote' => $lote,
                'codigos' => $codigos,
                'siguiente_numero' => $siguienteNumero,
                'siguiente_codigo' => $siguienteCodigo,
            ];
        });

        return $this->successResponse($resultado, 'Lote QR generado exitosamente.', 201);
    }

    /**
     * Listar el historial de lotes emitidos para reimpresión.
     * Soporta paginación opt-in con ?per_page=.
     */
    public function lotes(Request $request): JsonResponse
    {
        $query = LoteQr::with('user:id,name')->orderByDesc('id');

        if ($request->filled('prefijo')) {
            $query->where('prefijo', $request->query('prefijo'));
        }

        if ($request->filled('per_page')) {
            $perPage = max(1, min(100, (int) $request->input('per_page')));
            $paginated = $query->paginate($perPage);

            $items = collect($paginated->items())->map(function (LoteQr $l) {
                $codigos = [];
                for ($i = $l->numero_inicio; $i <= $l->numero_fin; $i++) {
                    $codigos[] = $this->formatCodigo($l->prefijo, $i);
                }

                return [
                    'id' => $l->id,
                    'prefijo' => $l->prefijo,
                    'numero_inicio' => $l->numero_inicio,
                    'numero_fin' => $l->numero_fin,
                    'rango' => sprintf('%s%04d → %s%04d', $l->prefijo, $l->numero_inicio, $l->prefijo, $l->numero_fin),
                    'cantidad' => $l->cantidad,
                    'formato' => $l->formato,
                    'fecha' => $l->created_at?->format('Y-m-d H:i') ?? '',
                    'usuario' => $l->user?->name ?? 'Sistema',
                    'codigos' => $codigos,
                ];
            })->all();

            return $this->successResponse([
                'items' => $items,
                'meta' => [
                    'current_page' => $paginated->currentPage(),
                    'last_page' => $paginated->lastPage(),
                    'per_page' => $paginated->perPage(),
                    'total' => $paginated->total(),
                    'from' => $paginated->firstItem() ?? 0,
                    'to' => $paginated->lastItem() ?? 0,
                ],
            ], 'Historial de lotes QR obtenido.');
        }

        $lotes = $query->limit(50)->get()->map(function (LoteQr $l) {
            $codigos = [];
            for ($i = $l->numero_inicio; $i <= $l->numero_fin; $i++) {
                $codigos[] = $this->formatCodigo($l->prefijo, $i);
            }

            return [
                'id' => $l->id,
                'prefijo' => $l->prefijo,
                'numero_inicio' => $l->numero_inicio,
                'numero_fin' => $l->numero_fin,
                'rango' => sprintf('%s%04d → %s%04d', $l->prefijo, $l->numero_inicio, $l->prefijo, $l->numero_fin),
                'cantidad' => $l->cantidad,
                'formato' => $l->formato,
                'fecha' => $l->created_at?->format('Y-m-d H:i') ?? '',
                'usuario' => $l->user?->name ?? 'Sistema',
                'codigos' => $codigos,
            ];
        });

        return $this->successResponse($lotes, 'Historial de lotes QR obtenido.');
    }
}
