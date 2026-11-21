<?php

namespace Tests\Feature;

use App\Models\Bien;
use App\Models\CampanaInventario;
use App\Models\Oficina;
use App\Models\Trabajador;
use App\Models\User;
use Database\Seeders\MarconaSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ApiV1Test extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(MarconaSeeder::class);
    }

    public function test_health_check_returns_success(): void
    {
        $response = $this->getJson('/api/v1/health');

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'status' => 'UP',
                ],
            ]);
    }

    public function test_user_can_login_with_dni(): void
    {
        $response = $this->postJson('/api/v1/auth/login', [
            'login' => '10000001',
            'password' => 'password',
            'device_name' => 'Automated Test',
        ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'message' => 'Autenticación exitosa.',
            ])
            ->assertJsonStructure([
                'data' => [
                    'token',
                    'token_type',
                    'user' => ['id', 'name', 'email', 'dni', 'rol'],
                ],
            ]);
    }

    public function test_authenticated_user_can_access_me_profile(): void
    {
        $user = User::where('dni', '10000001')->first();

        $response = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/auth/me');

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'dni' => '10000001',
                    'rol' => 'ADMIN',
                ],
            ]);
    }

    public function test_can_list_oficinas(): void
    {
        $user = User::where('dni', '10000001')->first();

        $response = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/oficinas');

        $response->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonCount(4, 'data');
    }

    public function test_can_list_and_search_trabajadores(): void
    {
        $user = User::where('dni', '10000001')->first();

        // Lista completa
        $response = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/trabajadores');

        $response->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonCount(2, 'data');

        // Búsqueda por nombre o dni
        $searchResponse = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/trabajadores?search=Mendoza');

        $searchResponse->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonCount(1, 'data');
    }

    public function test_can_create_trabajador(): void
    {
        $user = User::where('dni', '10000001')->first();
        $oficina = Oficina::first();

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/trabajadores', [
                'dni' => '87654321',
                'nombre_completo' => 'Lic. Pedro Salazar',
                'cargo' => 'Asistente Administrativo',
                'oficina_id' => $oficina->id,
            ]);

        $response->assertStatus(201)
            ->assertJson([
                'success' => true,
                'data' => [
                    'dni' => '87654321',
                    'nombre_completo' => 'Lic. Pedro Salazar',
                ],
            ]);
    }

    public function test_can_search_bien_by_qr_with_otros_bienes_vinculados(): void
    {
        $user = User::where('dni', '10000001')->first();

        $response = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/bienes/qr/MARCONA-EQ-001');

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'codigo_qr' => 'MARCONA-EQ-001',
                    'nombre' => 'Laptop Lenovo ThinkPad T14 Gen 3',
                    'estado_inventario_actual' => 'PENDIENTE',
                ],
            ])
            ->assertJsonStructure([
                'data' => [
                    'otros_bienes_vinculados',
                    'oficina',
                    'trabajador',
                ],
            ]);

        // Los otros 3 bienes asignados al mismo trabajador deben estar en la lista
        $this->assertCount(3, $response->json('data.otros_bienes_vinculados'));
    }

    public function test_can_filter_bienes_by_search_oficina_and_estado_inventario(): void
    {
        $user = User::where('dni', '10000001')->first();
        $oficina = Oficina::where('sigla', 'LOG')->first();

        // Filtro por search
        $resSearch = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/bienes?search=ThinkPad');
        $resSearch->assertStatus(200);
        $this->assertGreaterThanOrEqual(1, count($resSearch->json('data.items')));

        // Filtro por oficina
        $resOficina = $this->actingAs($user, 'sanctum')
            ->getJson("/api/v1/bienes?oficina_id={$oficina->id}");
        $resOficina->assertStatus(200);
        $this->assertCount(4, $resOficina->json('data.items'));

        // Filtro por estado_inventario
        $resPendientes = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/bienes?estado_inventario=PENDIENTE');
        $resPendientes->assertStatus(200);
        $this->assertCount(4, $resPendientes->json('data.items'));
    }

    public function test_can_link_kit_to_trabajador(): void
    {
        $user = User::where('dni', '10000001')->first();
        $trabajador = Trabajador::first();
        $bienes = Bien::take(2)->pluck('id')->toArray();

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/kits/vincular', [
                'trabajador_id' => $trabajador->id,
                'bienes_ids' => $bienes,
                'motivo' => 'Kit de prueba',
            ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'trabajador_id' => $trabajador->id,
                    'total_vinculados' => 2,
                ],
            ]);
    }

    public function test_campana_activa_returns_summary_and_escaneos_recientes(): void
    {
        $user = User::where('dni', '10000001')->first();
        $bien = Bien::first();

        // Registrar una verificación
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/verificaciones', [
                'campana_id' => 1,
                'bien_id' => $bien->id,
                'estado_verificado' => 'CONFORME',
                'observacion' => 'Equipo auditado',
            ])->assertStatus(201);

        $response = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/campanas/activa');

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'nombre' => 'Inventario Físico 2026',
                    'total_bienes' => 4,
                    'inventariados' => 1,
                    'pendientes' => 3,
                    'faltantes' => 0,
                    'porcentaje_avance' => 25,
                ],
            ])
            ->assertJsonStructure([
                'data' => [
                    'escaneos_recientes',
                ],
            ]);

        $this->assertCount(1, $response->json('data.escaneos_recientes'));
    }

    public function test_can_upload_foto_to_bien(): void
    {
        Storage::fake('public');
        $user = User::where('dni', '10000001')->first();
        $bien = Bien::first();

        $file = UploadedFile::fake()->image('laptop.jpg', 600, 600);

        $response = $this->actingAs($user, 'sanctum')
            ->postJson("/api/v1/bienes/{$bien->id}/foto", [
                'foto' => $file,
            ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
            ])
            ->assertJsonStructure([
                'data' => [
                    'foto_url',
                    'bien',
                ],
            ]);

        $bien->refresh();
        $this->assertNotNull($bien->foto_url);
    }

    public function test_bienes_endpoint_supports_pagination_and_responds_fast(): void
    {
        $user = User::where('dni', '10000001')->first();

        $start = microtime(true);
        $response = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/bienes?per_page=2');
        $duration = microtime(true) - $start;

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'pagination' => [
                        'per_page' => 2,
                        'total' => 4,
                        'current_page' => 1,
                    ],
                ],
            ])
            ->assertJsonStructure([
                'data' => [
                    'items',
                    'pagination' => ['current_page', 'last_page', 'per_page', 'total'],
                    'meta' => ['current_page', 'last_page', 'per_page', 'total'],
                ],
            ]);

        $this->assertCount(2, $response->json('data.items'));
        // Verifica que otros_bienes_vinculados esté vacío en el listado masivo para evitar N+1
        $this->assertEmpty($response->json('data.items.0.otros_bienes_vinculados'));
        // Verifica tiempo de respuesta menor a 500ms
        $this->assertLessThan(0.5, $duration);
    }

    public function test_oficinas_endpoint_returns_cache_control_header(): void
    {
        $user = User::where('dni', '10000001')->first();

        $response = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/oficinas');

        $response->assertStatus(200);
        $this->assertStringContainsString('no-store', (string) $response->headers->get('Cache-Control'));
        // Conteo de bienes y trabajadores incluido
        $this->assertArrayHasKey('bienes_count', $response->json('data.0'));
        $this->assertArrayHasKey('trabajadores_count', $response->json('data.0'));
    }

    public function test_campana_activa_returns_null_data_when_no_active_campaign(): void
    {
        $user = User::where('dni', '10000001')->first();

        // Cerrar todas las campañas
        CampanaInventario::query()->update(['estado' => 'CERRADA']);

        $response = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/campanas/activa');

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'message' => 'No hay campaña activa.',
                'data' => null,
            ]);
    }

    public function test_can_create_and_update_oficina(): void
    {
        $user = User::where('dni', '10000001')->first();

        // Crear oficina
        $resCreate = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/oficinas', [
                'codigo' => 'OF-TI-01',
                'nombre' => 'Tecnologías de la Información',
                'sigla' => 'TI',
            ]);
        $resCreate->assertStatus(201)
            ->assertJson([
                'success' => true,
                'data' => [
                    'codigo' => 'OF-TI-01',
                    'sigla' => 'TI',
                ],
            ]);

        $oficinaId = $resCreate->json('data.id');

        // Editar oficina
        $resUpdate = $this->actingAs($user, 'sanctum')
            ->putJson("/api/v1/oficinas/{$oficinaId}", [
                'nombre' => 'Subgerencia de Tecnologías e Informática',
                'sigla' => 'STI',
            ]);
        $resUpdate->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'nombre' => 'Subgerencia de Tecnologías e Informática',
                    'sigla' => 'STI',
                ],
            ]);
    }

    public function test_can_update_trabajador(): void
    {
        $user = User::where('dni', '10000001')->first();
        $trabajador = Trabajador::first();

        $response = $this->actingAs($user, 'sanctum')
            ->putJson("/api/v1/trabajadores/{$trabajador->id}", [
                'cargo' => 'Jefe de Operaciones Patrimoniales',
            ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'cargo' => 'Jefe de Operaciones Patrimoniales',
                ],
            ]);
    }

    public function test_campana_activa_includes_avance_por_oficina(): void
    {
        $user = User::where('dni', '10000001')->first();

        $response = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/campanas/activa');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'data' => [
                    'avance_por_oficina' => [
                        '*' => ['oficina_id', 'nombre', 'sigla', 'total_bienes', 'inventariados', 'porcentaje'],
                    ],
                ],
            ]);

        $this->assertNotEmpty($response->json('data.avance_por_oficina'));
    }

    public function test_can_create_and_close_campana(): void
    {
        $user = User::where('dni', '10000001')->first();

        // Crear nueva campaña activa (debe cerrar la anterior)
        $resCreate = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/campanas', [
                'nombre' => 'Inventario Extraordinario 2027',
                'anio' => 2027,
                'fecha_inicio' => '2027-01-01',
                'fecha_fin' => '2027-03-31',
                'estado' => 'ACTIVA',
            ]);

        $resCreate->assertStatus(201)
            ->assertJson([
                'success' => true,
                'data' => [
                    'nombre' => 'Inventario Extraordinario 2027',
                    'estado' => 'ACTIVA',
                ],
            ]);

        $newCampanaId = $resCreate->json('data.id');

        // Cerrar campaña
        $resCerrar = $this->actingAs($user, 'sanctum')
            ->patchJson("/api/v1/campanas/{$newCampanaId}/cerrar");

        $resCerrar->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'id' => $newCampanaId,
                    'estado' => 'CERRADA',
                ],
            ]);
    }

    public function test_reportes_endpoints_return_structured_json(): void
    {
        $user = User::where('dni', '10000001')->first();
        $trabajador = Trabajador::first();

        // 1. Inventario General
        $resGeneral = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/reportes/inventario-general');
        $resGeneral->assertStatus(200)
            ->assertJsonStructure([
                'data' => ['campana', 'total_registros', 'items'],
            ]);

        // 2. Faltantes
        $resFaltantes = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/reportes/faltantes');
        $resFaltantes->assertStatus(200)
            ->assertJsonStructure([
                'data' => ['campana', 'total_alertas', 'items'],
            ]);

        // 3. Por Oficina
        $resOficina = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/reportes/por-oficina');
        $resOficina->assertStatus(200)
            ->assertJsonStructure([
                'data' => ['campana', 'oficinas'],
            ]);

        // 4. Movimientos
        $resMov = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/reportes/movimientos');
        $resMov->assertStatus(200);

        // 5. Acta Trabajador
        $resActa = $this->actingAs($user, 'sanctum')
            ->getJson("/api/v1/reportes/acta-trabajador/{$trabajador->id}");
        $resActa->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'institucion' => 'Municipalidad Distrital de Marcona',
                    'trabajador' => [
                        'id' => $trabajador->id,
                        'dni' => $trabajador->dni,
                    ],
                ],
            ])
            ->assertJsonStructure([
                'data' => ['bienes', 'total_bienes'],
            ]);
    }

    public function test_bienes_endpoint_supports_filters_by_conservacion_and_categoria(): void
    {
        $user = User::where('dni', '10000001')->first();

        $response = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/bienes?estado_conservacion=BUENO&categoria=Equipos de Cómputo');

        $response->assertStatus(200)
            ->assertJson(['success' => true]);
        $this->assertNotEmpty($response->json('data.items'));
    }

    public function test_qr_lote_generacion_y_correlativos(): void
    {
        $user = User::where('dni', '10000001')->first();
        $prefijo = 'TEST-2026-';

        // 1. Siguiente correlativo inicial
        $resSig = $this->actingAs($user, 'sanctum')
            ->getJson("/api/v1/qr/siguiente?prefijo={$prefijo}");
        $resSig->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'prefijo' => $prefijo,
                    'siguiente_numero' => 1,
                    'siguiente_codigo' => 'TEST-2026-0001',
                ],
            ]);

        // 2. Generar primer lote de 5 códigos (0001 .. 0005)
        $resLote1 = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/qr/generar-lote', [
                'prefijo' => $prefijo,
                'cantidad' => 5,
                'formato' => 'A4_24',
            ]);
        $resLote1->assertStatus(201)
            ->assertJson([
                'success' => true,
                'data' => [
                    'siguiente_numero' => 6,
                    'siguiente_codigo' => 'TEST-2026-0006',
                    'codigos' => [
                        'TEST-2026-0001',
                        'TEST-2026-0002',
                        'TEST-2026-0003',
                        'TEST-2026-0004',
                        'TEST-2026-0005',
                    ],
                ],
            ]);

        // 3. Generar segundo lote inmediatamente (0006 .. 0010) sin repetir
        $resLote2 = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/qr/generar-lote', [
                'prefijo' => $prefijo,
                'cantidad' => 5,
                'formato' => 'A4_24',
            ]);
        $resLote2->assertStatus(201)
            ->assertJson([
                'success' => true,
                'data' => [
                    'siguiente_numero' => 11,
                    'siguiente_codigo' => 'TEST-2026-0011',
                    'codigos' => [
                        'TEST-2026-0006',
                        'TEST-2026-0007',
                        'TEST-2026-0008',
                        'TEST-2026-0009',
                        'TEST-2026-0010',
                    ],
                ],
            ]);

        // 4. Si ya existe un bien registrado manualmente como TEST-2026-0015
        $oficina = Oficina::first();
        Bien::create([
            'codigo_qr' => 'TEST-2026-0015',
            'nombre' => 'Laptop de Prueba Manual',
            'categoria' => 'Equipos de Cómputo',
            'marca' => 'Dell',
            'modelo' => 'Latitude 5420',
            'oficina_id' => $oficina->id,
            'estado_conservacion' => 'BUENO',
        ]);

        // El siguiente correlativo sugerido debe saltar automáticamente a 0016
        $resSigManual = $this->actingAs($user, 'sanctum')
            ->getJson("/api/v1/qr/siguiente?prefijo={$prefijo}");
        $resSigManual->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'prefijo' => $prefijo,
                    'siguiente_numero' => 16,
                    'siguiente_codigo' => 'TEST-2026-0016',
                ],
            ]);

        // Al generar el tercer lote, salta a 0016 y 0017
        $resLote3 = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/qr/generar-lote', [
                'prefijo' => $prefijo,
                'cantidad' => 2,
            ]);
        $resLote3->assertStatus(201)
            ->assertJson([
                'success' => true,
                'data' => [
                    'siguiente_numero' => 18,
                    'siguiente_codigo' => 'TEST-2026-0018',
                    'codigos' => [
                        'TEST-2026-0016',
                        'TEST-2026-0017',
                    ],
                ],
            ]);
    }
}



