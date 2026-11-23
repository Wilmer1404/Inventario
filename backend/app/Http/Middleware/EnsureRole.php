<?php

namespace App\Http\Middleware;

use App\Traits\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureRole
{
    use ApiResponse;

    /**
     * Handle an incoming request.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     */
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();

        if (! $user) {
            return $this->errorResponse('No autenticado.', 401);
        }

        if (! $user->activo) {
            return $this->errorResponse('Tu cuenta ha sido desactivada. Contacta al Administrador de Control Patrimonial.', 403);
        }

        $userRole = strtoupper((string) $user->rol);
        $allowedRoles = array_map('strtoupper', $roles);

        if (! in_array($userRole, $allowedRoles, true)) {
            return $this->errorResponse('No tienes permisos para realizar esta acción.', 403);
        }

        return $next($request);
    }
}
