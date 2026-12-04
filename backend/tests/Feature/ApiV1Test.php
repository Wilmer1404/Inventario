<?php

namespace Tests\Feature;

use App\Models\Bien;
use App\Models\CampanaInventario;
use App\Models\HistorialMovimiento;
use App\Models\Oficina;
use App\Models\Trabajador;
use App\Models\User;
use App\Models\VerificacionInventario;
use Database\Seeders\MarconaSeeder;
use Database\Seeders\UnidadesOrganicasMarconaSeeder;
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

    public function test_subir_foto_grande_redimensiona_con_gd_y_devuelve_foto_url(): void
    {
        Storage::fake('public');
        $user = User::where('dni', '10000001')->first();
        $bien = Bien::first();

        $file = UploadedFile::fake()->image('equipo.jpg', 2000, 1500);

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

        // Extraer ruta relativa guardada en el disco public
        $path = substr($bien->foto_url, strpos($bien->foto_url, '/storage/') + strlen('/storage/'));
        Storage::disk('public')->assertExists($path);

        $bytes = Storage::disk('public')->get($path);
        $img = imagecreatefromstring($bytes);
        $this->assertNotFalse($img);
        $this->assertLessThanOrEqual(1024, imagesx($img));
        $this->assertLessThanOrEqual(1024, imagesy($img));
        imagedestroy($img);
    }

    public function test_subir_segunda_foto_elimina_archivo_anterior_en_storage(): void
    {
        Storage::fake('public');
        $user = User::where('dni', '10000001')->first();
        $bien = Bien::first();

        // 1. Primera foto
        $file1 = UploadedFile::fake()->image('foto1.jpg', 800, 600);
        $res1 = $this->actingAs($user, 'sanctum')
            ->postJson("/api/v1/bienes/{$bien->id}/foto", ['foto' => $file1]);
        $res1->assertStatus(200);

        $bien->refresh();
        $path1 = substr($bien->foto_url, strpos($bien->foto_url, '/storage/') + strlen('/storage/'));
        Storage::disk('public')->assertExists($path1);

        // 2. Segunda foto
        $file2 = UploadedFile::fake()->image('foto2.jpg', 900, 700);
        $res2 = $this->actingAs($user, 'sanctum')
            ->postJson("/api/v1/bienes/{$bien->id}/foto", ['foto' => $file2]);
        $res2->assertStatus(200);

        $bien->refresh();
        $path2 = substr($bien->foto_url, strpos($bien->foto_url, '/storage/') + strlen('/storage/'));

        // El primer archivo debe haber sido eliminado del disco y el nuevo debe existir
        Storage::disk('public')->assertMissing($path1);
        Storage::disk('public')->assertExists($path2);
    }

    public function test_subir_foto_invalida_o_muy_pesada_responde_422(): void
    {
        Storage::fake('public');
        $user = User::where('dni', '10000001')->first();
        $bien = Bien::first();

        // Archivo que excede 1.5 MB (1536 KB)
        $heavyFile = UploadedFile::fake()->create('pesado.jpg', 2048, 'image/jpeg');
        $res1 = $this->actingAs($user, 'sanctum')
            ->postJson("/api/v1/bienes/{$bien->id}/foto", ['foto' => $heavyFile]);
        $res1->assertStatus(422)
            ->assertJsonValidationErrors(['foto']);

        // Archivo con extensión no permitida (PDF)
        $pdfFile = UploadedFile::fake()->create('documento.pdf', 100, 'application/pdf');
        $res2 = $this->actingAs($user, 'sanctum')
            ->postJson("/api/v1/bienes/{$bien->id}/foto", ['foto' => $pdfFile]);
        $res2->assertStatus(422)
            ->assertJsonValidationErrors(['foto']);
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

    public function test_crear_oficina_con_autogeneracion_de_sigla_y_codigo(): void
    {
        $user = User::where('dni', '10000001')->first();

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/oficinas', [
                'nombre' => 'Oficina de Agua',
            ]);

        $response->assertStatus(201)
            ->assertJson([
                'success' => true,
                'data' => [
                    'nombre' => 'Oficina de Agua',
                    'sigla' => 'AGU',
                    'codigo' => 'OF-AGU-01',
                ],
            ]);

        $this->assertDatabaseHas('oficinas', [
            'nombre' => 'Oficina de Agua',
            'sigla' => 'AGU',
            'codigo' => 'OF-AGU-01',
        ]);
    }

    public function test_security_headers_are_present_on_api_routes(): void
    {
        $response = $this->getJson('/api/v1/health');

        $response->assertStatus(200);
        $response->assertHeader('X-Content-Type-Options', 'nosniff');
        $response->assertHeader('X-Frame-Options', 'DENY');
        $response->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    }

    public function test_oficinas_and_trabajadores_support_opt_in_pagination_with_meta(): void
    {
        $user = User::where('dni', '10000001')->first();

        // 1. Oficinas con paginación
        $resOficinas = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/oficinas?per_page=10&page=1');

        $resOficinas->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonStructure([
                'data' => [
                    'items',
                    'meta' => ['current_page', 'last_page', 'per_page', 'total', 'from', 'to'],
                ],
            ]);
        $this->assertLessThanOrEqual(10, count($resOficinas->json('data.items')));
        $this->assertEquals(1, $resOficinas->json('data.meta.current_page'));

        // 2. Trabajadores con paginación
        $resTrabajadores = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/trabajadores?per_page=10&page=1');

        $resTrabajadores->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonStructure([
                'data' => [
                    'items',
                    'meta' => ['current_page', 'last_page', 'per_page', 'total', 'from', 'to'],
                ],
            ]);
        $this->assertLessThanOrEqual(10, count($resTrabajadores->json('data.items')));
        $this->assertEquals(1, $resTrabajadores->json('data.meta.current_page'));
    }

    public function test_dar_de_baja_bien_patrimonial_actualiza_estado_y_bloquea_operaciones(): void
    {
        $user = User::where('dni', '10000001')->first();
        $bien = Bien::first();
        $campana = CampanaInventario::where('estado', 'ACTIVA')->first();

        // 1. Dar de baja el bien
        $response = $this->actingAs($user, 'sanctum')
            ->patchJson("/api/v1/bienes/{$bien->id}/baja", [
                'motivo_baja' => 'Obsolescencia tecnológica y daño irreparable',
            ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'id' => $bien->id,
                    'estado_registro' => 'BAJA',
                    'motivo_baja' => 'Obsolescencia tecnológica y daño irreparable',
                ],
            ]);

        $bien->refresh();
        $this->assertEquals('BAJA', $bien->estado_registro);
        $this->assertNull($bien->trabajador_id);
        $this->assertNotNull($bien->fecha_baja);
        $this->assertEquals($user->id, $bien->usuario_baja_id);

        // Verifica que se registró en historial_movimientos
        $this->assertDatabaseHas('historial_movimientos', [
            'bien_id' => $bien->id,
            'tipo_accion' => 'BAJA_PATRIMONIAL',
            'user_id' => $user->id,
        ]);

        // 2. Si ya está en BAJA, intentar darle de baja de nuevo responde 422
        $resReBaja = $this->actingAs($user, 'sanctum')
            ->patchJson("/api/v1/bienes/{$bien->id}/baja", [
                'motivo_baja' => 'Intento repetido de dar de baja',
            ]);
        $resReBaja->assertStatus(422);

        // 3. Bloquea verificación en campaña activa con 422
        if ($campana) {
            $resVerif = $this->actingAs($user, 'sanctum')
                ->postJson('/api/v1/verificaciones', [
                    'campana_id' => $campana->id,
                    'bien_id' => $bien->id,
                    'estado_verificado' => 'BUENO',
                ]);
            $resVerif->assertStatus(422)
                ->assertJson([
                    'success' => false,
                    'message' => 'No se puede inventariar un bien que ha sido dado de baja.',
                ]);
        }

        // 4. Bloquea vinculación en kit con 422
        $trabajador = Trabajador::where('activo', true)->first();
        $resKit = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/kits/vincular', [
                'trabajador_id' => $trabajador->id,
                'bienes_ids' => [$bien->id],
            ]);
        $resKit->assertStatus(422);

        // 5. Excluye el bien de GET /bienes por defecto
        $resIndex = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/bienes');
        $resIndex->assertStatus(200);
        $ids = collect($resIndex->json('data.items'))->pluck('id')->toArray();
        $this->assertNotContains($bien->id, $ids);

        // 6. Pero showByQr lo devuelve incluso si está en BAJA
        $resQr = $this->actingAs($user, 'sanctum')
            ->getJson("/api/v1/bienes/qr/{$bien->codigo_qr}");
        $resQr->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'id' => $bien->id,
                    'estado_registro' => 'BAJA',
                ],
            ]);
    }

    public function test_candado_patrimonial_en_baja_de_trabajador(): void
    {
        $user = User::where('dni', '10000001')->first();
        $trabajador = Trabajador::where('activo', true)->first();

        // Aseguramos que el trabajador tenga al menos 1 bien ACTIVO asignado
        $bien = Bien::where('estado_registro', 'ACTIVO')->first();
        $bien->trabajador_id = $trabajador->id;
        $bien->save();

        // 1. Intentar dar de baja con bien activo debe ser BLOQUEADO con 422 (Candado Patrimonial)
        $resBloqueo = $this->actingAs($user, 'sanctum')
            ->patchJson("/api/v1/trabajadores/{$trabajador->id}/baja", [
                'motivo_baja' => 'Renuncia voluntaria del cargo',
            ]);

        $resBloqueo->assertStatus(422)
            ->assertJson([
                'success' => false,
            ])
            ->assertJsonStructure([
                'data' => ['bienes_activos_count'],
            ]);
        $this->assertGreaterThan(0, $resBloqueo->json('data.bienes_activos_count'));
        $this->assertStringContainsString('No se puede dar de baja al trabajador', $resBloqueo->json('message'));

        // 2. Damos de baja (o desvinculamos) los bienes activos asignados al trabajador
        Bien::where('trabajador_id', $trabajador->id)->update([
            'estado_registro' => 'BAJA',
            'trabajador_id' => null,
            'fecha_baja' => now(),
            'usuario_baja_id' => $user->id,
        ]);

        // 3. Ahora que tiene 0 bienes activos, la baja del trabajador debe responder 200
        $resBaja = $this->actingAs($user, 'sanctum')
            ->patchJson("/api/v1/trabajadores/{$trabajador->id}/baja", [
                'motivo_baja' => 'Renuncia voluntaria del cargo',
            ]);

        $resBaja->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'id' => $trabajador->id,
                    'activo' => false,
                    'motivo_baja' => 'Renuncia voluntaria del cargo',
                ],
            ]);

        $trabajador->refresh();
        $this->assertFalse($trabajador->activo);
        $this->assertNotNull($trabajador->fecha_baja);
        $this->assertEquals($user->id, $trabajador->usuario_baja_id);

        // 4. Intentar vincularle un kit a un trabajador cesado responde 422
        $bienActivo = Bien::where('estado_registro', 'ACTIVO')->first();
        if ($bienActivo) {
            $resKit = $this->actingAs($user, 'sanctum')
                ->postJson('/api/v1/kits/vincular', [
                    'trabajador_id' => $trabajador->id,
                    'bienes_ids' => [$bienActivo->id],
                ]);
            $resKit->assertStatus(422);
        }
    }

    public function test_admin_puede_gestionar_usuarios_y_ciclo_de_vida(): void
    {
        $admin = User::where('dni', '10000001')->first();

        // 1. Admin crea un inventariador
        $resCreate = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/usuarios', [
                'name' => 'Pedro Operador',
                'dni' => '87654321',
                'email' => 'pedro@marcona.gob.pe',
                'rol' => 'INVENTARIADOR',
                'password' => 'secret1234',
                'password_confirmation' => 'secret1234',
                'activo' => true,
            ]);

        $resCreate->assertStatus(201)
            ->assertJson([
                'success' => true,
                'data' => [
                    'dni' => '87654321',
                    'rol' => 'INVENTARIADOR',
                    'activo' => true,
                ],
            ]);

        $nuevoUsuarioId = $resCreate->json('data.id');

        // 2. Admin edita el usuario
        $resUpdate = $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/usuarios/{$nuevoUsuarioId}", [
                'name' => 'Pedro Operador Editado',
                'dni' => '87654321',
                'email' => 'pedro.editado@marcona.gob.pe',
                'rol' => 'INVENTARIADOR',
            ]);

        $resUpdate->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'name' => 'Pedro Operador Editado',
                    'email' => 'pedro.editado@marcona.gob.pe',
                ],
            ]);

        // 3. Admin restablece contraseña
        $resPass = $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/v1/usuarios/{$nuevoUsuarioId}/password", [
                'password' => 'nueva_clave_99',
                'password_confirmation' => 'nueva_clave_99',
            ]);

        $resPass->assertStatus(200);

        // 4. Usuario puede iniciar sesión con nueva contraseña
        $resLogin = $this->postJson('/api/v1/auth/login', [
            'login' => '87654321',
            'password' => 'nueva_clave_99',
        ]);

        $resLogin->assertStatus(200);
        $userToken = $resLogin->json('data.token');
        $this->assertNotEmpty($userToken);

        // 5. Admin lista usuarios con ?per_page=10
        $resList = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/usuarios?per_page=10');

        $resList->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data' => [
                    'items',
                    'meta' => ['current_page', 'last_page', 'per_page', 'total'],
                ],
            ]);

        // 6. Admin desactiva al usuario
        $resEstado = $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/v1/usuarios/{$nuevoUsuarioId}/estado", [
                'activo' => false,
            ]);

        $resEstado->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'activo' => false,
                ],
            ]);

        // 7. El login de usuario desactivado es rechazado con 403
        $resLoginInactivo = $this->postJson('/api/v1/auth/login', [
            'login' => '87654321',
            'password' => 'nueva_clave_99',
        ]);

        $resLoginInactivo->assertStatus(403)
            ->assertJson([
                'success' => false,
                'message' => 'Tu cuenta ha sido desactivada. Contacta al Administrador de Control Patrimonial.',
            ]);
    }

    public function test_candados_de_autoproteccion_del_admin(): void
    {
        $admin = User::where('dni', '10000001')->first();

        // Admin intenta desactivarse a sí mismo -> 422
        $resDesactivar = $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/v1/usuarios/{$admin->id}/estado", [
                'activo' => false,
            ]);

        $resDesactivar->assertStatus(422)
            ->assertJson([
                'success' => false,
                'message' => 'No puedes desactivar tu propia cuenta.',
            ]);

        // Admin intenta quitarse el rol ADMIN -> 422
        $resQuitarRol = $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/usuarios/{$admin->id}", [
                'name' => $admin->name,
                'dni' => $admin->dni,
                'email' => $admin->email,
                'rol' => 'INVENTARIADOR',
            ]);

        $resQuitarRol->assertStatus(422)
            ->assertJson([
                'success' => false,
                'message' => 'No puedes quitarte el rol de Administrador a tu propia cuenta.',
            ]);
    }

    public function test_matriz_de_permisos_de_inventariador(): void
    {
        $inventariador = User::create([
            'name' => 'Luis Campo',
            'dni' => '99887766',
            'email' => 'luis.campo@marcona.gob.pe',
            'rol' => 'INVENTARIADOR',
            'password' => 'password123',
            'activo' => true,
        ]);

        $oficina = Oficina::first();
        $bien = Bien::where('estado_registro', 'ACTIVO')->first();
        $campana = CampanaInventario::first();

        // 1. Operaciones permitidas a INVENTARIADOR (200 o 201)
        $this->actingAs($inventariador, 'sanctum')
            ->getJson('/api/v1/campanas/activa')
            ->assertStatus(200);

        $this->actingAs($inventariador, 'sanctum')
            ->getJson('/api/v1/bienes')
            ->assertStatus(200);

        $this->actingAs($inventariador, 'sanctum')
            ->postJson('/api/v1/bienes', [
                'codigo_patrimonial' => 'TEST-INV-001',
                'codigo_qr' => 'MDM-2026-9999',
                'nombre' => 'Mouse USB de Campo',
                'marca' => 'Genérica',
                'modelo' => 'Óptico USB',
                'categoria' => 'ACCESORIO',
                'estado_conservacion' => 'BUENO',
                'oficina_id' => $oficina->id,
            ])
            ->assertStatus(201);

        $this->actingAs($inventariador, 'sanctum')
            ->getJson('/api/v1/reportes/inventario-general')
            ->assertStatus(200);

        // 2. Operaciones EXCLUSIVAS de ADMIN -> INVENTARIADOR recibe 403
        $this->actingAs($inventariador, 'sanctum')
            ->getJson('/api/v1/usuarios')
            ->assertStatus(403);

        $this->actingAs($inventariador, 'sanctum')
            ->postJson('/api/v1/qr/generar-lote', [
                'prefijo' => 'MDM',
                'anio' => 2026,
                'cantidad' => 10,
            ])
            ->assertStatus(403);

        $this->actingAs($inventariador, 'sanctum')
            ->postJson('/api/v1/oficinas', [
                'nombre' => 'Nueva Oficina Denegada',
                'sigla' => 'NOD',
                'codigo' => 'OF-NOD-99',
            ])
            ->assertStatus(403);

        $this->actingAs($inventariador, 'sanctum')
            ->postJson('/api/v1/trabajadores', [
                'nombre_completo' => 'Trabajador Denegado',
                'dni' => '11223344',
                'cargo' => 'Asistente',
                'oficina_id' => $oficina->id,
            ])
            ->assertStatus(403);

        if ($bien) {
            $this->actingAs($inventariador, 'sanctum')
                ->patchJson("/api/v1/bienes/{$bien->id}/baja", [
                    'motivo_baja' => 'Intento de baja por inventariador',
                ])
                ->assertStatus(403);

            $this->actingAs($inventariador, 'sanctum')
                ->deleteJson("/api/v1/bienes/{$bien->id}")
                ->assertStatus(403);
        }

        $this->actingAs($inventariador, 'sanctum')
            ->postJson('/api/v1/campanas', [
                'nombre' => 'Campaña no autorizada',
                'anio' => 2026,
                'fecha_inicio' => '2026-01-01',
            ])
            ->assertStatus(403);

        if ($campana) {
            $this->actingAs($inventariador, 'sanctum')
                ->patchJson("/api/v1/campanas/{$campana->id}/cerrar")
                ->assertStatus(403);
        }
    }

    public function test_registro_de_bien_con_marca_y_modelo_nulos_o_vacios(): void
    {
        $admin = User::first() ?? User::factory()->create(['rol' => 'ADMIN', 'activo' => true]);
        $oficina = Oficina::first() ?? Oficina::create(['nombre' => 'Almacén Central', 'codigo' => 'ALM-01', 'sigla' => 'ALM']);

        $response = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/bienes', [
                'codigo_qr' => 'MARCONA-MOB-001',
                'nombre' => 'Silla Ergonómica Giratoria',
                'categoria' => 'Mobiliario',
                'marca' => null,
                'modelo' => '',
                'oficina_id' => $oficina->id,
                'estado_conservacion' => 'BUENO',
            ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.codigo_qr', 'MARCONA-MOB-001')
            ->assertJsonPath('data.nombre', 'Silla Ergonómica Giratoria');

        $this->assertDatabaseHas('bienes', [
            'codigo_qr' => 'MARCONA-MOB-001',
            'marca' => null,
        ]);
    }

    public function test_eliminar_fisicamente_bien_con_historial_o_verificaciones_retorna_422(): void
    {
        $admin = User::first() ?? User::factory()->create(['rol' => 'ADMIN', 'activo' => true]);
        $oficina = Oficina::first() ?? Oficina::create(['nombre' => 'Almacén Central', 'codigo' => 'ALM-01', 'sigla' => 'ALM']);
        $campana = CampanaInventario::first() ?? CampanaInventario::create([
            'nombre' => 'Campaña Anual 2026',
            'anio' => 2026,
            'fecha_inicio' => '2026-01-01',
            'fecha_fin' => '2026-12-31',
            'estado' => 'ACTIVA',
        ]);

        $bien = Bien::create([
            'codigo_qr' => 'MARCONA-HIST-001',
            'nombre' => 'Escritorio Gerencial de Madera',
            'categoria' => 'Mobiliario',
            'marca' => null,
            'modelo' => null,
            'oficina_id' => $oficina->id,
            'estado_conservacion' => 'BUENO',
        ]);

        // Registrar una verificación
        VerificacionInventario::create([
            'campana_id' => $campana->id,
            'bien_id' => $bien->id,
            'user_id' => $admin->id,
            'estado_verificado' => 'CONFORME',
            'fecha_verificacion' => now(),
        ]);

        // Intento de eliminación física por Admin
        $response = $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/v1/bienes/{$bien->id}");

        $response->assertStatus(422)
            ->assertJsonPath('success', false)
            ->assertJsonPath('message', 'No se puede eliminar físicamente este bien porque posee historial o verificaciones de inventario. Utilice la opción Dar de baja.');

        // Verificar que el bien y la verificación siguen existiendo en BD
        $this->assertDatabaseHas('bienes', ['id' => $bien->id]);
        $this->assertDatabaseHas('verificaciones_inventario', ['bien_id' => $bien->id]);
    }

    public function test_eliminar_fisicamente_bien_sin_historial_ni_verificaciones_elimina_correctamente(): void
    {
        $admin = User::first() ?? User::factory()->create(['rol' => 'ADMIN', 'activo' => true]);
        $oficina = Oficina::first() ?? Oficina::create(['nombre' => 'Almacén Central', 'codigo' => 'ALM-01', 'sigla' => 'ALM']);

        $bien = Bien::create([
            'codigo_qr' => 'MARCONA-DEL-001',
            'nombre' => 'Mueble Temporal Erróneo',
            'categoria' => 'Mobiliario',
            'marca' => null,
            'modelo' => null,
            'oficina_id' => $oficina->id,
            'estado_conservacion' => 'BUENO',
        ]);

        $response = $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/v1/bienes/{$bien->id}");

        $response->assertStatus(200)
            ->assertJsonPath('success', true);

        $this->assertDatabaseMissing('bienes', ['id' => $bien->id]);
    }

    public function test_vincular_kit_and_verify_kit_trabajador_counts_and_show_by_qr(): void
    {
        $user = User::where('dni', '10000001')->first();
        $oficina = Oficina::first();
        $trabajador = Trabajador::create([
            'dni' => '77665544',
            'nombre_completo' => 'Wilmer Test Responsable',
            'cargo' => 'Analista de Patrimonio',
            'oficina_id' => $oficina->id,
            'activo' => true,
        ]);
        $bienes = Bien::where('estado_registro', 'ACTIVO')->take(2)->get();
        $this->assertCount(2, $bienes);

        $bien1 = $bienes[0];
        $bien2 = $bienes[1];

        // 1. Vincular kit de 2 bienes vía POST /api/v1/kits/vincular
        $vincularRes = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/kits/vincular', [
                'trabajador_id' => $trabajador->id,
                'oficina_id' => $trabajador->oficina_id,
                'bienes_ids' => [$bien1->id, $bien2->id],
                'motivo' => 'Asignación de Kit Completo',
            ]);

        $vincularRes->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.total_vinculados', 2);

        // 2. GET /api/v1/kits/trabajador/{id} devuelve los 2 bienes bajo data.bienes
        $kitRes = $this->actingAs($user, 'sanctum')
            ->getJson("/api/v1/kits/trabajador/{$trabajador->id}");

        $kitRes->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.total_bienes', 2)
            ->assertJsonCount(2, 'data.bienes');

        $bienesKit = $kitRes->json('data.bienes');
        $this->assertEquals($trabajador->id, $bienesKit[0]['trabajador_id']);
        $this->assertEquals($trabajador->nombre_completo, $bienesKit[0]['trabajador']['nombre_completo']);

        // 3. GET /api/v1/trabajadores devuelve bienes_count: 2 para ese trabajador
        $trabRes = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/trabajadores?per_page=100');

        $trabRes->assertStatus(200)
            ->assertJsonPath('success', true);

        $trabajadoresList = $trabRes->json('data.items') ?? $trabRes->json('data');
        $matchedWorker = collect($trabajadoresList)->firstWhere('id', $trabajador->id);
        $this->assertNotNull($matchedWorker);
        $this->assertEquals(2, $matchedWorker['bienes_count']);

        // 4. GET /api/v1/bienes/qr/{codigo_qr} devuelve trabajador.nombre_completo y otros_bienes_vinculados
        $qrRes = $this->actingAs($user, 'sanctum')
            ->getJson("/api/v1/bienes/qr/{$bien1->codigo_qr}");

        $qrRes->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.trabajador.nombre_completo', $trabajador->nombre_completo)
            ->assertJsonPath('data.trabajador_id', $trabajador->id);

        $otrosVinculados = $qrRes->json('data.otros_bienes_vinculados');
        $this->assertNotEmpty($otrosVinculados);
        $this->assertEquals($bien2->codigo_qr, $otrosVinculados[0]['codigo_qr']);
    }

    public function test_crear_actualizar_oficina_con_gerencia_y_subgerencia_y_exposicion_en_bienes(): void
    {
        $admin = User::where('dni', '10000001')->first();

        // 1. Crear oficina con gerencia y subgerencia
        $resCreate = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/oficinas', [
                'nombre' => 'Gerencia de Desarrollo Urbano',
                'sigla' => 'GDU',
                'gerencia' => 'Gerencia de Infraestructura y Desarrollo',
                'subgerencia' => 'Subgerencia de Obras Públicas',
            ]);

        $resCreate->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.gerencia', 'Gerencia de Infraestructura y Desarrollo')
            ->assertJsonPath('data.subgerencia', 'Subgerencia de Obras Públicas');

        $oficinaId = $resCreate->json('data.id');

        // 2. Actualizar oficina modificando gerencia y subgerencia
        $resUpdate = $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/oficinas/{$oficinaId}", [
                'nombre' => 'Gerencia de Desarrollo Urbano Actualizada',
                'sigla' => 'GDU',
                'gerencia' => 'Gerencia de Desarrollo Urbano y Territorial',
                'subgerencia' => 'Subgerencia de Catastro y Obras',
            ]);

        $resUpdate->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.gerencia', 'Gerencia de Desarrollo Urbano y Territorial')
            ->assertJsonPath('data.subgerencia', 'Subgerencia de Catastro y Obras');

        // 3. Verificar en GET /api/v1/oficinas
        $resList = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/oficinas');

        $resList->assertStatus(200)
            ->assertJsonPath('success', true);

        $oficinas = $resList->json('data.items') ?? $resList->json('data');
        $oficinaEncontrada = collect($oficinas)->firstWhere('id', $oficinaId);
        $this->assertNotNull($oficinaEncontrada);
        $this->assertEquals('Gerencia de Desarrollo Urbano y Territorial', $oficinaEncontrada['gerencia']);
        $this->assertEquals('Subgerencia de Catastro y Obras', $oficinaEncontrada['subgerencia']);

        // 4. Registrar un bien en esa oficina
        $resBien = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/bienes', [
                'codigo_qr' => 'GDU-TEST-001',
                'nombre' => 'Teodolito Electrónico',
                'categoria' => 'Topografía',
                'marca' => 'Topcon',
                'modelo' => 'ES-105',
                'oficina_id' => $oficinaId,
            ]);

        $resBien->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.oficina.gerencia', 'Gerencia de Desarrollo Urbano y Territorial')
            ->assertJsonPath('data.oficina.subgerencia', 'Subgerencia de Catastro y Obras');

        // 5. Verificar en GET /api/v1/bienes
        $resBienesList = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/bienes?search=GDU-TEST-001');

        $resBienesList->assertStatus(200)
            ->assertJsonPath('success', true);

        $bienes = $resBienesList->json('data.items') ?? $resBienesList->json('data');
        $this->assertNotEmpty($bienes);
        $this->assertEquals('Gerencia de Desarrollo Urbano y Territorial', $bienes[0]['oficina']['gerencia']);
        $this->assertEquals('Subgerencia de Catastro y Obras', $bienes[0]['oficina']['subgerencia']);

        // 6. Verificar en GET /api/v1/bienes/qr/{qr}
        $resShowQr = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/bienes/qr/GDU-TEST-001');

        $resShowQr->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.oficina.gerencia', 'Gerencia de Desarrollo Urbano y Territorial')
            ->assertJsonPath('data.oficina.subgerencia', 'Subgerencia de Catastro y Obras');
    }

    public function test_autogeneracion_atomica_codigo_qr_por_oficina_y_secuencia_independiente(): void
    {
        $admin = User::where('dni', '10000001')->first();
        $anio = now()->format('Y');

        // 1. Crear oficina OTI
        $oficinaOti = Oficina::create([
            'codigo' => 'OF-OTI-01',
            'nombre' => 'Oficina de Tecnologías de la Información',
            'sigla' => 'OTI',
            'gerencia' => 'Gerencia de Administración',
            'subgerencia' => 'Subgerencia de TI',
            'activo' => true,
        ]);

        // 2. Registrar primer bien en OTI sin enviar codigo_qr -> OTI-{AÑO}-0001
        $resBien1 = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/bienes', [
                'nombre' => 'Laptop Servidor OTI 1',
                'categoria' => 'Equipos de Cómputo',
                'marca' => 'Dell',
                'modelo' => 'PowerEdge',
                'oficina_id' => $oficinaOti->id,
            ]);

        $resBien1->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.codigo_qr', "OTI-{$anio}-0001")
            ->assertJsonPath('data.oficina.sigla', 'OTI')
            ->assertJsonPath('data.oficina.gerencia', 'Gerencia de Administración')
            ->assertJsonPath('data.oficina.subgerencia', 'Subgerencia de TI');

        // 3. Registrar segundo bien en OTI enviando codigo_qr vacío ("") -> OTI-{AÑO}-0002
        $resBien2 = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/bienes', [
                'codigo_qr' => '',
                'nombre' => 'Monitor Servidor OTI 2',
                'categoria' => 'Equipos de Cómputo',
                'marca' => 'Dell',
                'modelo' => 'UltraSharp',
                'oficina_id' => $oficinaOti->id,
            ]);

        $resBien2->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.codigo_qr', "OTI-{$anio}-0002");

        // 4. Crear oficina LOG
        $oficinaLog = Oficina::create([
            'codigo' => 'OF-LOG-01',
            'nombre' => 'Oficina de Logística',
            'sigla' => 'LOG',
            'gerencia' => 'Gerencia de Administración',
            'subgerencia' => 'Subgerencia de Abastecimiento',
            'activo' => true,
        ]);

        // 5. Registrar bien en LOG sin codigo_qr -> inicia secuencia independiente LOG-{AÑO}-0001
        $resBienLog = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/bienes', [
                'nombre' => 'Impresora Térmica Logística',
                'categoria' => 'Impresoras',
                'marca' => 'Xprinter',
                'modelo' => 'XP-420B',
                'oficina_id' => $oficinaLog->id,
            ]);

        $resBienLog->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.codigo_qr', "LOG-{$anio}-0001")
            ->assertJsonPath('data.oficina.sigla', 'LOG');

        // 6. Registrar bien con codigo_qr manual -> respeta código enviado
        $resBienManual = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/bienes', [
                'codigo_qr' => 'manual-custom-999',
                'nombre' => 'Proyector Multimedia',
                'categoria' => 'Audiovisual',
                'marca' => 'Epson',
                'modelo' => 'PowerLite',
                'oficina_id' => $oficinaLog->id,
            ]);

        $resBienManual->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.codigo_qr', 'MANUAL-CUSTOM-999');
    }

    public function test_unidades_organicas_seeder_idempotente_and_oficinas_catalog(): void
    {
        // 1. Ejecutar el seeder dos veces consecutivas (idempotencia)
        $this->seed(UnidadesOrganicasMarconaSeeder::class);
        $this->seed(UnidadesOrganicasMarconaSeeder::class);

        // 2. Verificar que existen las 42 siglas únicas sin duplicados
        $siglasEsperadas = [
            'ALC', 'GM', 'PPM', 'OII', 'OGACGD', 'OTDA', 'MDP', 'IMG', 'OGAJ', 'OGA',
            'RRHH', 'OACPSG', 'TES', 'CONT', 'OTI', 'OGPP', 'OPMGP', 'OPMI', 'GAT', 'SGRROC',
            'SGFTA', 'SGEC', 'GDE', 'SGLCT', 'SGAPAI', 'GDTI', 'SGOPU', 'SGOPR', 'SGPUC',
            'SGFIP', 'SGEP', 'GSMGA', 'SGRCC', 'SGLPAV', 'SGGA', 'SGSTSV', 'SGGRD', 'GDS',
            'SGSPS', 'SGCDPC', 'SEMSEEM', 'SEMAPAM',
        ];

        foreach ($siglasEsperadas as $sigla) {
            $count = Oficina::where('sigla', $sigla)->count();
            $this->assertEquals(1, $count, "La sigla {$sigla} debe existir exactamente una vez.");
        }

        // 3. OTI tiene gerencia y subgerencia correctas
        $oti = Oficina::where('sigla', 'OTI')->first();
        $this->assertNotNull($oti);
        $this->assertEquals('Oficina General de Administración', $oti->gerencia);
        $this->assertEquals('Oficina de Tecnología de la Información', $oti->subgerencia);

        // 4. Crear un bien en SGOPU sin codigo_qr genera SGOPU-{AÑO}-0001
        $admin = User::where('rol', 'ADMIN')->first();
        $sgopu = Oficina::where('sigla', 'SGOPU')->first();
        $this->assertNotNull($sgopu);

        $anio = date('Y');
        $resBien = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/bienes', [
                'nombre' => 'Estación Total Topográfica',
                'categoria' => 'Equipos de Medición',
                'marca' => 'Leica',
                'oficina_id' => $sgopu->id,
            ]);

        $resBien->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.codigo_qr', "SGOPU-{$anio}-0001")
            ->assertJsonPath('data.oficina.sigla', 'SGOPU');

        // 5. GET /api/v1/oficinas (sin page) devuelve todas las oficinas registradas (>= 42)
        $resOficinas = $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/oficinas');

        $resOficinas->assertStatus(200)
            ->assertJsonPath('success', true);

        $data = $resOficinas->json('data');
        $this->assertIsArray($data);
        $this->assertGreaterThanOrEqual(42, count($data));
    }

    public function test_store_bien_con_categoria_y_subcategoria_sin_codigo_patrimonial(): void
    {
        $user = User::where('dni', '10000001')->first();
        $oficina = Oficina::first();

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/bienes', [
                'nombre' => 'Monitor LG 24 pulgadas',
                'categoria' => '  HARDWARE DE CÓMPUTO ',
                'subcategoria' => ' MONITOR ',
                'oficina_id' => $oficina->id,
            ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.categoria', 'HARDWARE DE CÓMPUTO')
            ->assertJsonPath('data.subcategoria', 'MONITOR')
            ->assertJsonPath('data.codigo_patrimonial', null);

        $codigoQr = $response->json('data.codigo_qr');
        $this->assertNotEmpty($codigoQr);
        $this->assertStringNotContainsString(' ', $codigoQr);

        $this->assertDatabaseHas('bienes', [
            'codigo_qr' => $codigoQr,
            'categoria' => 'HARDWARE DE CÓMPUTO',
            'subcategoria' => 'MONITOR',
            'codigo_patrimonial' => null,
        ]);
    }

    public function test_store_bien_cpu_con_especificaciones_tecnicas(): void
    {
        $user = User::where('dni', '10000001')->first();
        $oficina = Oficina::first();

        $specs = [
            'procesador' => 'i7',
            'memoria_ram' => '16GB',
            'tipo_almacenamiento' => 'SSD',
            'capacidad_almacenamiento' => '500GB',
        ];

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/bienes', [
                'nombre' => 'CPU Workstation Oficina OTI',
                'categoria' => 'HARDWARE DE CÓMPUTO',
                'subcategoria' => 'CPU',
                'oficina_id' => $oficina->id,
                'especificaciones' => $specs,
            ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.categoria', 'HARDWARE DE CÓMPUTO')
            ->assertJsonPath('data.subcategoria', 'CPU')
            ->assertJsonPath('data.especificaciones.procesador', 'i7')
            ->assertJsonPath('data.especificaciones.memoria_ram', '16GB')
            ->assertJsonPath('data.especificaciones.tipo_almacenamiento', 'SSD')
            ->assertJsonPath('data.especificaciones.capacidad_almacenamiento', '500GB');

        $bienId = $response->json('data.id');
        $bienDb = Bien::find($bienId);
        $this->assertNotNull($bienDb);
        $this->assertEquals($specs, $bienDb->especificaciones);
    }

    public function test_store_bien_con_payload_vacio_autogenera_qr_y_responde_201(): void
    {
        $user = User::where('dni', '10000001')->first();
        $anio = date('Y');

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/bienes', []);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.nombre', null)
            ->assertJsonPath('data.descripcion', null)
            ->assertJsonPath('data.categoria', null)
            ->assertJsonPath('data.oficina_id', null)
            ->assertJsonPath('data.estado_conservacion', 'BUENO');

        $codigoQr = $response->json('data.codigo_qr');
        $this->assertNotEmpty($codigoQr);
        $this->assertStringStartsWith("MDM-{$anio}-", $codigoQr);

        $this->assertDatabaseHas('bienes', [
            'codigo_qr' => $codigoQr,
            'nombre' => null,
            'oficina_id' => null,
        ]);
    }

    public function test_store_laptop_con_almacenamiento_dual_hdd_y_ssd(): void
    {
        $user = User::where('dni', '10000001')->first();

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/bienes', [
                'categoria' => 'HARDWARE DE CÓMPUTO',
                'subcategoria' => 'LAPTOP',
                'especificaciones' => [
                    'procesador' => 'i7',
                    'tipos_almacenamiento' => ['HDD', 'SSD'],
                    'capacidad_hdd' => '1TB',
                    'capacidad_ssd' => '500GB',
                ],
            ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.subcategoria', 'LAPTOP')
            ->assertJsonPath('data.especificaciones.procesador', 'i7')
            ->assertJsonPath('data.especificaciones.tipos_almacenamiento', ['HDD', 'SSD'])
            ->assertJsonPath('data.especificaciones.capacidad_hdd', '1TB')
            ->assertJsonPath('data.especificaciones.capacidad_ssd', '500GB');

        $bienDb = Bien::find($response->json('data.id'));
        $this->assertNotNull($bienDb);
        $this->assertEquals([
            'procesador' => 'i7',
            'tipos_almacenamiento' => ['HDD', 'SSD'],
            'capacidad_hdd' => '1TB',
            'capacidad_ssd' => '500GB',
        ], $bienDb->especificaciones);
    }

    public function test_store_bien_con_descripcion_multilinea(): void
    {
        $user = User::where('dni', '10000001')->first();
        $texto = '24 pulgadas, Full HD, incluye cable HDMI';

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/bienes', [
                'nombre' => 'Monitor Dell UltraSharp',
                'descripcion' => $texto,
                'categoria' => 'HARDWARE DE CÓMPUTO',
                'subcategoria' => 'MONITOR',
            ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.descripcion', $texto);

        $this->assertDatabaseHas('bienes', [
            'id' => $response->json('data.id'),
            'descripcion' => $texto,
        ]);
    }

    public function test_inventariador_puede_actualizar_bien_cambiando_oficina_nombre_descripcion_y_trabajador(): void
    {
        $inventariador = User::where('rol', 'INVENTARIADOR')->first();
        if (! $inventariador) {
            $inventariador = User::create([
                'name' => 'Operador Inventariador Prueba',
                'dni' => '77665544',
                'email' => '77665544@marcona.gob.pe',
                'rol' => 'INVENTARIADOR',
                'activo' => true,
                'password' => 'password123',
            ]);
        }

        $oficinas = Oficina::orderBy('id')->take(2)->get();
        $this->assertGreaterThanOrEqual(2, $oficinas->count());
        [$oficinaOrigen, $oficinaDestino] = [$oficinas[0], $oficinas[1]];
        $this->assertNotEquals(
            strtoupper((string) $oficinaOrigen->sigla),
            strtoupper((string) $oficinaDestino->sigla)
        );

        $trabajadores = Trabajador::where('activo', true)->orderBy('id')->take(2)->get();
        $this->assertGreaterThanOrEqual(2, $trabajadores->count());
        [$trabOrigen, $trabDestino] = [$trabajadores[0], $trabajadores[1]];

        $qrAnterior = strtoupper((string) $oficinaOrigen->sigla) . '-' . date('Y') . '-8801';
        $bien = Bien::create([
            'codigo_qr' => $qrAnterior,
            'nombre' => 'Laptop Anterior',
            'descripcion' => 'Descripción inicial',
            'categoria' => 'HARDWARE DE CÓMPUTO',
            'subcategoria' => 'LAPTOP',
            'estado_conservacion' => 'BUENO',
            'estado_registro' => 'ACTIVO',
            'oficina_id' => $oficinaOrigen->id,
            'trabajador_id' => $trabOrigen->id,
            'requiere_reimpresion' => false,
        ]);

        $response = $this->actingAs($inventariador, 'sanctum')
            ->putJson("/api/v1/bienes/{$bien->id}", [
                'oficina_id' => $oficinaDestino->id,
                'trabajador_id' => $trabDestino->id,
                'nombre' => 'Laptop Reasignada de Área',
                'descripcion' => 'Trasladada a nueva gerencia con cargador original',
            ]);

        $siglaDestino = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string) $oficinaDestino->sigla));
        $nuevoQr = $response->json('data.codigo_qr');

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.oficina_id', $oficinaDestino->id)
            ->assertJsonPath('data.oficina.id', $oficinaDestino->id)
            ->assertJsonPath('data.oficina.nombre', $oficinaDestino->nombre)
            ->assertJsonPath('data.oficina.sigla', $oficinaDestino->sigla)
            ->assertJsonPath('data.trabajador_id', $trabDestino->id)
            ->assertJsonPath('data.trabajador.id', $trabDestino->id)
            ->assertJsonPath('data.nombre', 'Laptop Reasignada de Área')
            ->assertJsonPath('data.descripcion', 'Trasladada a nueva gerencia con cargador original')
            ->assertJsonPath('data.requiere_reimpresion', true)
            ->assertJsonPath('meta.qr_regenerated', true)
            ->assertJsonPath('meta.previous_codigo_qr', $qrAnterior)
            ->assertJsonPath('meta.requiere_reimpresion', true);

        $this->assertNotEquals($qrAnterior, $nuevoQr);
        $this->assertStringStartsWith("{$siglaDestino}-" . date('Y') . '-', $nuevoQr);

        $this->assertDatabaseHas('bienes', [
            'id' => $bien->id,
            'codigo_qr' => $nuevoQr,
            'oficina_id' => $oficinaDestino->id,
            'trabajador_id' => $trabDestino->id,
            'nombre' => 'Laptop Reasignada de Área',
            'descripcion' => 'Trasladada a nueva gerencia con cargador original',
            'requiere_reimpresion' => true,
        ]);

        $this->assertDatabaseHas('historial_movimientos', [
            'bien_id' => $bien->id,
            'tipo_accion' => 'TRASLADO',
        ]);
    }

    public function test_update_bien_solo_descripcion_y_marca_mantiene_codigo_qr_intacto(): void
    {
        $inventariador = User::where('rol', 'INVENTARIADOR')->first() ?? User::where('dni', '10000001')->first();
        $oficina = Oficina::orderBy('id')->first();
        $qrOriginal = strtoupper((string) $oficina->sigla) . '-' . date('Y') . '-8809';

        $bien = Bien::create([
            'codigo_qr' => $qrOriginal,
            'nombre' => 'Monitor LED 24',
            'descripcion' => 'Descripción previa',
            'categoria' => 'HARDWARE DE CÓMPUTO',
            'subcategoria' => 'MONITOR',
            'marca' => 'LG',
            'modelo' => '24MK430',
            'estado_conservacion' => 'BUENO',
            'estado_registro' => 'ACTIVO',
            'oficina_id' => $oficina->id,
            'requiere_reimpresion' => false,
        ]);

        $response = $this->actingAs($inventariador, 'sanctum')
            ->putJson("/api/v1/bienes/{$bien->id}", [
                'descripcion' => 'Pantalla 24 pulgadas IPS con cable HDMI incluido',
                'marca' => 'DELL',
            ]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.codigo_qr', $qrOriginal)
            ->assertJsonPath('data.nombre', 'Monitor LED 24')
            ->assertJsonPath('data.descripcion', 'Pantalla 24 pulgadas IPS con cable HDMI incluido')
            ->assertJsonPath('data.marca', 'DELL')
            ->assertJsonPath('data.modelo', '24MK430')
            ->assertJsonPath('data.oficina_id', $oficina->id)
            ->assertJsonPath('data.requiere_reimpresion', false)
            ->assertJsonPath('meta.qr_regenerated', false)
            ->assertJsonPath('meta.previous_codigo_qr', null)
            ->assertJsonPath('meta.requiere_reimpresion', false);

        $this->assertDatabaseHas('bienes', [
            'id' => $bien->id,
            'codigo_qr' => $qrOriginal,
            'marca' => 'DELL',
            'requiere_reimpresion' => false,
        ]);
    }

    public function test_filtro_pendientes_reimpresion_y_endpoint_marcar_impreso(): void
    {
        $inventariador = User::where('rol', 'INVENTARIADOR')->first();
        if (! $inventariador) {
            $inventariador = User::create([
                'name' => 'Operador Impresión',
                'dni' => '77112233',
                'email' => '77112233@marcona.gob.pe',
                'rol' => 'INVENTARIADOR',
                'activo' => true,
                'password' => 'password123',
            ]);
        }

        $oficina = Oficina::orderBy('id')->first();

        $bienPendiente = Bien::create([
            'codigo_qr' => 'TST-2026-8810',
            'nombre' => 'Bien Pendiente Etiqueta',
            'categoria' => 'HARDWARE DE CÓMPUTO',
            'subcategoria' => 'CPU',
            'estado_conservacion' => 'BUENO',
            'estado_registro' => 'ACTIVO',
            'oficina_id' => $oficina->id,
            'requiere_reimpresion' => true,
        ]);

        $bienNormal = Bien::create([
            'codigo_qr' => 'TST-2026-8811',
            'nombre' => 'Bien Ya Impreso',
            'categoria' => 'HARDWARE DE CÓMPUTO',
            'subcategoria' => 'MONITOR',
            'estado_conservacion' => 'BUENO',
            'estado_registro' => 'ACTIVO',
            'oficina_id' => $oficina->id,
            'requiere_reimpresion' => false,
        ]);

        $listRes = $this->actingAs($inventariador, 'sanctum')
            ->getJson('/api/v1/bienes?requiere_reimpresion=1&per_page=50');

        $listRes->assertStatus(200)
            ->assertJsonPath('success', true);

        $ids = collect($listRes->json('data.items'))->pluck('id')->all();
        $this->assertContains($bienPendiente->id, $ids);
        $this->assertNotContains($bienNormal->id, $ids);
        $this->assertGreaterThanOrEqual(1, $listRes->json('data.pendientes_reimpresion_count'));

        // Marcar como impreso limpia requiere_reimpresion a false
        $markRes = $this->actingAs($inventariador, 'sanctum')
            ->postJson("/api/v1/bienes/{$bienPendiente->id}/marcar-impreso");

        $markRes->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.id', $bienPendiente->id)
            ->assertJsonPath('data.requiere_reimpresion', false);

        $this->assertDatabaseHas('bienes', [
            'id' => $bienPendiente->id,
            'requiere_reimpresion' => false,
        ]);

        // Ya no debe aparecer en el filtro ?requiere_reimpresion=1
        $afterRes = $this->actingAs($inventariador, 'sanctum')
            ->getJson('/api/v1/bienes?requiere_reimpresion=1&per_page=50');

        $afterIds = collect($afterRes->json('data.items'))->pluck('id')->all();
        $this->assertNotContains($bienPendiente->id, $afterIds);
    }

    public function test_update_bien_conservando_codigo_patrimonial_y_numero_serie_no_falla_por_unique(): void
    {
        $user = User::where('dni', '10000001')->first();
        $oficinas = Oficina::orderBy('id')->take(2)->get();
        [$oficinaOrigen, $oficinaDestino] = [$oficinas[0], $oficinas[1]];

        $bien = Bien::create([
            'codigo_qr' => 'TST-2026-8802',
            'codigo_patrimonial' => '740899500123',
            'numero_serie' => 'SN-UNIQUE-99001',
            'nombre' => 'Impresora Multifuncional',
            'categoria' => 'IMPRESIÓN Y ESCÁNER',
            'subcategoria' => 'IMPRESORA',
            'estado_conservacion' => 'BUENO',
            'estado_registro' => 'ACTIVO',
            'oficina_id' => $oficinaOrigen->id,
        ]);

        $response = $this->actingAs($user, 'sanctum')
            ->putJson("/api/v1/bienes/{$bien->id}", [
                'codigo_patrimonial' => '740899500123',
                'numero_serie' => 'SN-UNIQUE-99001',
                'oficina_id' => $oficinaDestino->id,
                'observaciones' => 'Actualización conservando serie y código patrimonial',
            ]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.codigo_patrimonial', '740899500123')
            ->assertJsonPath('data.numero_serie', 'SN-UNIQUE-99001')
            ->assertJsonPath('data.oficina_id', $oficinaDestino->id)
            ->assertJsonPath('data.oficina.id', $oficinaDestino->id);

        $this->assertDatabaseHas('bienes', [
            'id' => $bien->id,
            'codigo_patrimonial' => '740899500123',
            'numero_serie' => 'SN-UNIQUE-99001',
            'oficina_id' => $oficinaDestino->id,
        ]);
    }

    public function test_update_trabajador_cambia_oficina_id_y_retorna_relacion_actualizada(): void
    {
        $admin = User::where('dni', '10000001')->first();
        $oficinas = Oficina::orderBy('id')->take(2)->get();
        [$oficinaOrigen, $oficinaDestino] = [$oficinas[0], $oficinas[1]];

        $trabajador = Trabajador::create([
            'dni' => '88776655',
            'nombre_completo' => 'Carlos Mendoza Prueba',
            'cargo' => 'Analista de Patrimonio',
            'oficina_id' => $oficinaOrigen->id,
            'activo' => true,
        ]);

        $response = $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/trabajadores/{$trabajador->id}", [
                'dni' => '88776655',
                'nombre_completo' => 'Carlos Mendoza Prueba',
                'cargo' => 'Coordinador de Área',
                'oficina_id' => $oficinaDestino->id,
            ]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.oficina_id', $oficinaDestino->id)
            ->assertJsonPath('data.oficina.id', $oficinaDestino->id)
            ->assertJsonPath('data.oficina.nombre', $oficinaDestino->nombre)
            ->assertJsonPath('data.cargo', 'Coordinador de Área');

        $this->assertDatabaseHas('trabajadores', [
            'id' => $trabajador->id,
            'oficina_id' => $oficinaDestino->id,
            'cargo' => 'Coordinador de Área',
        ]);
    }

    public function test_crud_completo_store_update_destroy_en_oficinas_trabajadores_y_bienes(): void
    {
        $admin = User::where('dni', '10000001')->first();

        // 1. CRUD Oficinas: store -> update (mismo código en minúscula normalizado) -> destroy
        $ofStore = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/oficinas', [
                'nombre' => 'Oficina Temporal de Auditoría CRUD',
                'sigla' => 'OAC',
                'codigo' => 'OF-OAC-99',
                'gerencia' => 'GERENCIA MUNICIPAL',
                'subgerencia' => 'SUBGERENCIA DE AUDITORÍA CRUD',
            ]);

        $ofStore->assertStatus(201)->assertJsonPath('success', true);
        $oficinaId = $ofStore->json('data.id');

        $ofUpdate = $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/oficinas/{$oficinaId}", [
                'codigo' => 'of-oac-99',
                'nombre' => 'Oficina Temporal de Auditoría Actualizada',
                'sigla' => 'oac',
                'gerencia' => 'GERENCIA MUNICIPAL',
                'subgerencia' => 'SUBGERENCIA DE CONTROL CRUD',
            ]);

        $ofUpdate->assertStatus(200)
            ->assertJsonPath('data.codigo', 'OF-OAC-99')
            ->assertJsonPath('data.sigla', 'OAC')
            ->assertJsonPath('data.nombre', 'Oficina Temporal de Auditoría Actualizada');

        // 2. CRUD Trabajadores: store -> update -> destroy
        $trabStore = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/trabajadores', [
                'dni' => '99887766',
                'nombre_completo' => 'Lucía Torres CRUD',
                'cargo' => 'Asistente Administrativo',
                'oficina_id' => $oficinaId,
            ]);

        $trabStore->assertStatus(201)->assertJsonPath('success', true);
        $trabajadorId = $trabStore->json('data.id');

        $trabUpdate = $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/trabajadores/{$trabajadorId}", [
                'dni' => '99887766',
                'nombre_completo' => 'Lucía Torres Actualizada',
                'cargo' => 'Especialista Administrativo',
                'oficina_id' => $oficinaId,
            ]);

        $trabUpdate->assertStatus(200)
            ->assertJsonPath('data.nombre_completo', 'Lucía Torres Actualizada');

        // 3. CRUD Bienes: store -> update -> destroy
        $bienStore = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/bienes', [
                'nombre' => 'Escritorio CRUD Temporal',
                'categoria' => 'MOBILIARIO DE OFICINA',
                'subcategoria' => 'ESCRITORIO',
                'oficina_id' => $oficinaId,
                'trabajador_id' => $trabajadorId,
            ]);

        $bienStore->assertStatus(201)->assertJsonPath('success', true);
        $bienId = $bienStore->json('data.id');

        $bienUpdate = $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/bienes/{$bienId}", [
                'nombre' => 'Escritorio CRUD Editado',
                'trabajador_id' => null,
            ]);

        $bienUpdate->assertStatus(200)
            ->assertJsonPath('data.nombre', 'Escritorio CRUD Editado')
            ->assertJsonPath('data.trabajador_id', null);

        // Oficina con bienes no debe poder eliminarse (422)
        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/v1/oficinas/{$oficinaId}")
            ->assertStatus(422);

        // Eliminar bien -> trabajador -> oficina en orden limpio
        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/v1/bienes/{$bienId}")
            ->assertStatus(200)
            ->assertJsonPath('success', true);
        $this->assertDatabaseMissing('bienes', ['id' => $bienId]);

        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/v1/trabajadores/{$trabajadorId}")
            ->assertStatus(200)
            ->assertJsonPath('success', true);
        $this->assertDatabaseMissing('trabajadores', ['id' => $trabajadorId]);

        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/v1/oficinas/{$oficinaId}")
            ->assertStatus(200)
            ->assertJsonPath('success', true);
        $this->assertDatabaseMissing('oficinas', ['id' => $oficinaId]);
    }

    public function test_crear_bien_asigna_registrado_por_del_usuario_autenticado_y_no_permite_spoofing(): void
    {
        $usuarioA = User::create([
            'name' => 'Ana Registradora',
            'dni' => '66112233',
            'email' => 'ana.reg@marcona.gob.pe',
            'rol' => 'INVENTARIADOR',
            'activo' => true,
            'password' => 'password123',
        ]);

        $usuarioB = User::create([
            'name' => 'Bruno Editor',
            'dni' => '66445566',
            'email' => 'bruno.ed@marcona.gob.pe',
            'rol' => 'INVENTARIADOR',
            'activo' => true,
            'password' => 'password123',
        ]);

        $oficina = Oficina::orderBy('id')->first();

        $response = $this->actingAs($usuarioA, 'sanctum')
            ->postJson('/api/v1/bienes', [
                'nombre' => 'Proyector Epson Auditoría',
                'categoria' => 'HARDWARE DE CÓMPUTO',
                'oficina_id' => $oficina->id,
                'registrado_por_id' => $usuarioB->id,
                'actualizado_por_id' => $usuarioB->id,
            ]);

        $response->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.registrado_por_id', $usuarioA->id)
            ->assertJsonPath('data.registrado_por.id', $usuarioA->id)
            ->assertJsonPath('data.registrado_por.nombre', 'Ana Registradora')
            ->assertJsonPath('data.actualizado_por_id', null)
            ->assertJsonPath('data.actualizado_por', null);

        $this->assertDatabaseHas('bienes', [
            'id' => $response->json('data.id'),
            'registrado_por_id' => $usuarioA->id,
            'actualizado_por_id' => null,
        ]);
    }

    public function test_editar_bien_asigna_actualizado_por_y_conserva_registrado_por_original(): void
    {
        $usuarioA = User::create([
            'name' => 'Carla Creadora',
            'dni' => '67112233',
            'email' => 'carla.crea@marcona.gob.pe',
            'rol' => 'INVENTARIADOR',
            'activo' => true,
            'password' => 'password123',
        ]);

        $usuarioB = User::create([
            'name' => 'Diego Modificador',
            'dni' => '67445566',
            'email' => 'diego.mod@marcona.gob.pe',
            'rol' => 'INVENTARIADOR',
            'activo' => true,
            'password' => 'password123',
        ]);

        $oficina = Oficina::orderBy('id')->first();

        $createRes = $this->actingAs($usuarioA, 'sanctum')
            ->postJson('/api/v1/bienes', [
                'nombre' => 'Switch Cisco 24 Puertos',
                'oficina_id' => $oficina->id,
            ]);
        $createRes->assertStatus(201);
        $bienId = $createRes->json('data.id');

        $updateRes = $this->actingAs($usuarioB, 'sanctum')
            ->putJson("/api/v1/bienes/{$bienId}", [
                'descripcion' => 'Ubicado en rack principal',
                'registrado_por_id' => $usuarioB->id,
            ]);

        $updateRes->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.registrado_por_id', $usuarioA->id)
            ->assertJsonPath('data.registrado_por.id', $usuarioA->id)
            ->assertJsonPath('data.registrado_por.nombre', 'Carla Creadora')
            ->assertJsonPath('data.actualizado_por_id', $usuarioB->id)
            ->assertJsonPath('data.actualizado_por.id', $usuarioB->id)
            ->assertJsonPath('data.actualizado_por.nombre', 'Diego Modificador');

        $this->assertDatabaseHas('bienes', [
            'id' => $bienId,
            'registrado_por_id' => $usuarioA->id,
            'actualizado_por_id' => $usuarioB->id,
        ]);
    }

    public function test_filtrar_bienes_por_registrado_por_id_y_listar_registradores_con_conteo_exacto(): void
    {
        $usuarioA = User::create([
            'name' => 'Elena Campo',
            'dni' => '68112233',
            'email' => 'elena.campo@marcona.gob.pe',
            'rol' => 'INVENTARIADOR',
            'activo' => true,
            'password' => 'password123',
        ]);

        $usuarioB = User::create([
            'name' => 'Fernando Campo',
            'dni' => '68445566',
            'email' => 'fernando.campo@marcona.gob.pe',
            'rol' => 'ADMIN',
            'activo' => true,
            'password' => 'password123',
        ]);

        $oficina = Oficina::orderBy('id')->first();

        $b1 = $this->actingAs($usuarioA, 'sanctum')
            ->postJson('/api/v1/bienes', ['nombre' => 'Bien Elena 1', 'oficina_id' => $oficina->id])
            ->assertStatus(201)
            ->json('data.id');

        $b2 = $this->actingAs($usuarioA, 'sanctum')
            ->postJson('/api/v1/bienes', ['nombre' => 'Bien Elena 2', 'oficina_id' => $oficina->id])
            ->assertStatus(201)
            ->json('data.id');

        $b3 = $this->actingAs($usuarioB, 'sanctum')
            ->postJson('/api/v1/bienes', ['nombre' => 'Bien Fernando 1', 'oficina_id' => $oficina->id])
            ->assertStatus(201)
            ->json('data.id');

        // Filtrar por registrado_por_id = usuarioA
        $filterRes = $this->actingAs($usuarioA, 'sanctum')
            ->getJson("/api/v1/bienes?registrado_por_id={$usuarioA->id}&per_page=50");

        $filterRes->assertStatus(200)->assertJsonPath('success', true);
        $ids = collect($filterRes->json('data.items'))->pluck('id')->all();
        $this->assertEqualsCanonicalizing([$b1, $b2], $ids);
        $this->assertNotContains($b3, $ids);

        // Listar registradores accesible incluso para INVENTARIADOR con conteo exacto
        $regRes = $this->actingAs($usuarioA, 'sanctum')
            ->getJson('/api/v1/bienes/registradores');

        $regRes->assertStatus(200)
            ->assertJsonPath('success', true);

        $this->assertStringContainsString('no-store', (string) $regRes->headers->get('Cache-Control'));

        $lista = collect($regRes->json('data'))->keyBy('id');
        $this->assertEquals(2, $lista->get($usuarioA->id)['total_bienes']);
        $this->assertEquals('Elena Campo', $lista->get($usuarioA->id)['nombre']);
        $this->assertEquals(1, $lista->get($usuarioB->id)['total_bienes']);
        $this->assertEquals('Fernando Campo', $lista->get($usuarioB->id)['nombre']);
    }
}



