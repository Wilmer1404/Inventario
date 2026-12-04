<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\UsuarioResource;
use App\Models\User;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class UsuarioController extends Controller
{
    use ApiResponse;

    /**
     * Listado de usuarios del sistema con filtros y paginación opt-in.
     */
    public function index(Request $request): JsonResponse
    {
        $query = User::query()->orderBy('name', 'asc');

        if ($request->filled('search')) {
            $search = trim($request->input('search'));
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('dni', 'like', "%{$search}%")
                  ->orWhere('email', 'like', "%{$search}%");
            });
        }

        if ($request->filled('rol') && in_array(strtoupper($request->input('rol')), ['ADMIN', 'INVENTARIADOR'])) {
            $query->where('rol', strtoupper($request->input('rol')));
        }

        if ($request->filled('estado')) {
            $estado = strtoupper($request->input('estado'));
            if ($estado === 'ACTIVOS') {
                $query->where('activo', true);
            } elseif ($estado === 'INACTIVOS') {
                $query->where('activo', false);
            }
        }

        if ($request->filled('per_page')) {
            $perPage = max(1, min(100, (int) $request->input('per_page')));
            $paginated = $query->paginate($perPage);

            $data = [
                'items' => UsuarioResource::collection($paginated->items()),
                'meta' => [
                    'current_page' => $paginated->currentPage(),
                    'last_page' => $paginated->lastPage(),
                    'per_page' => $paginated->perPage(),
                    'total' => $paginated->total(),
                    'from' => $paginated->firstItem() ?? 0,
                    'to' => $paginated->lastItem() ?? 0,
                ],
            ];

            return $this->successResponse($data, 'Listado de usuarios recuperado.')
                ->header('Cache-Control', 'no-store, no-cache, must-revalidate');
        }

        $usuarios = $query->get();

        return $this->successResponse(UsuarioResource::collection($usuarios), 'Listado de usuarios recuperado.')
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }

    /**
     * Crear un nuevo usuario del sistema.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'dni' => ['required', 'digits:8', 'unique:users,dni'],
            'email' => ['nullable', 'email', 'max:150', 'unique:users,email'],
            'rol' => ['required', 'in:ADMIN,INVENTARIADOR'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
            'activo' => ['sometimes', 'boolean'],
        ]);

        $email = $validated['email'] ?? null;
        if (empty($email)) {
            $email = "{$validated['dni']}@marcona.gob.pe";
            if (User::where('email', $email)->exists()) {
                $email = "{$validated['dni']}." . time() . "@marcona.gob.pe";
            }
        }

        $usuario = User::create([
            'name' => $validated['name'],
            'dni' => $validated['dni'],
            'email' => $email,
            'rol' => strtoupper($validated['rol']),
            'password' => $validated['password'],
            'activo' => $request->has('activo') ? $request->boolean('activo') : true,
        ]);

        return $this->successResponse(new UsuarioResource($usuario), 'Usuario creado exitosamente.', 201);
    }

    /**
     * Actualizar datos de un usuario existente.
     */
    public function update(Request $request, User $usuario): JsonResponse
    {
        // Candado de seguridad: No quitarse a sí mismo el rol ADMIN
        if ($request->user()->id === $usuario->id && $request->filled('rol') && strtoupper($request->input('rol')) !== 'ADMIN') {
            return $this->errorResponse('No puedes quitarte el rol de Administrador a tu propia cuenta.', 422);
        }

        $request->merge([
            'name' => is_string($request->input('name')) ? trim($request->input('name')) : $request->input('name'),
            'dni' => is_string($request->input('dni')) ? trim($request->input('dni')) : $request->input('dni'),
            'email' => is_string($request->input('email')) ? (trim($request->input('email')) === '' ? null : trim($request->input('email'))) : $request->input('email'),
        ]);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'dni' => ['required', 'digits:8', Rule::unique('users', 'dni')->ignore($usuario->id)],
            'email' => ['nullable', 'email', 'max:150', Rule::unique('users', 'email')->ignore($usuario->id)],
            'rol' => ['required', 'in:ADMIN,INVENTARIADOR'],
        ]);

        $email = $validated['email'] ?? null;
        if (empty($email)) {
            $email = "{$validated['dni']}@marcona.gob.pe";
            if (User::where('email', $email)->where('id', '!=', $usuario->id)->exists()) {
                $email = "{$validated['dni']}." . time() . "@marcona.gob.pe";
            }
        }

        $usuario->update([
            'name' => $validated['name'],
            'dni' => $validated['dni'],
            'email' => $email,
            'rol' => strtoupper($validated['rol']),
        ]);

        return $this->successResponse(new UsuarioResource($usuario->fresh()), 'Usuario actualizado exitosamente.')
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate');
    }

    /**
     * Restablecer contraseña de un usuario y revocar tokens activos.
     */
    public function updatePassword(Request $request, User $usuario): JsonResponse
    {
        $validated = $request->validate([
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $usuario->password = $validated['password'];
        $usuario->save();

        if ($request->user()->id === $usuario->id) {
            $currentTokenId = $request->user()->currentAccessToken()?->id;
            if ($currentTokenId) {
                $usuario->tokens()->where('id', '!=', $currentTokenId)->delete();
            }
        } else {
            $usuario->tokens()->delete();
        }

        return $this->successResponse(null, 'Contraseña actualizada correctamente y sesiones revocadas.');
    }

    /**
     * Cambiar estado activo/inactivo de un usuario.
     */
    public function updateEstado(Request $request, User $usuario): JsonResponse
    {
        $validated = $request->validate([
            'activo' => ['required', 'boolean'],
        ]);

        $nuevoEstado = (bool) $validated['activo'];

        // Candado de seguridad: No desactivar la propia cuenta
        if ($request->user()->id === $usuario->id && ! $nuevoEstado) {
            return $this->errorResponse('No puedes desactivar tu propia cuenta.', 422);
        }

        $usuario->activo = $nuevoEstado;
        $usuario->save();

        if (! $nuevoEstado) {
            $usuario->tokens()->delete();
        }

        $mensaje = $nuevoEstado ? 'Usuario activado exitosamente.' : 'Usuario desactivado exitosamente y sesiones cerradas.';

        return $this->successResponse(new UsuarioResource($usuario->fresh()), $mensaje);
    }
}
