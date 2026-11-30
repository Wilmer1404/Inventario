<?php

namespace Database\Seeders;

use App\Models\Oficina;
use Illuminate\Database\Seeder;

class UnidadesOrganicasMarconaSeeder extends Seeder
{
    /**
     * Run the database seeds.
     * Idempotente: puede ejecutarse múltiples veces sin duplicar registros ni alterar relaciones de bienes.
     */
    public function run(): void
    {
        $unidades = [
            [
                'sigla' => 'ALC',
                'nombre' => 'Alcaldía',
                'gerencia' => 'Alcaldía',
                'subgerencia' => null,
            ],
            [
                'sigla' => 'GM',
                'nombre' => 'Gerencia Municipal',
                'gerencia' => 'Gerencia Municipal',
                'subgerencia' => null,
            ],
            [
                'sigla' => 'PPM',
                'nombre' => 'Procuraduría Pública',
                'gerencia' => 'Procuraduría Pública',
                'subgerencia' => null,
            ],
            [
                'sigla' => 'OII',
                'nombre' => 'Oficina de Integridad Institucional',
                'gerencia' => 'Oficina de Integridad Institucional',
                'subgerencia' => null,
            ],
            [
                'sigla' => 'OGACGD',
                'nombre' => 'Oficina General de Atención al Ciudadano y Gestión Documentaria',
                'gerencia' => 'Oficina General de Atención al Ciudadano y Gestión Documentaria',
                'subgerencia' => null,
            ],
            [
                'sigla' => 'OTDA',
                'nombre' => 'Oficina de Trámite Documentario y Archivo',
                'gerencia' => 'Oficina General de Atención al Ciudadano y Gestión Documentaria',
                'subgerencia' => 'Oficina de Trámite Documentario y Archivo',
            ],
            [
                'sigla' => 'MDP',
                'nombre' => 'Mesa de Partes',
                'gerencia' => 'Oficina General de Atención al Ciudadano y Gestión Documentaria',
                'subgerencia' => 'Mesa de Partes',
            ],
            [
                'sigla' => 'IMG',
                'nombre' => 'Imagen Institucional',
                'gerencia' => 'Oficina General de Atención al Ciudadano y Gestión Documentaria',
                'subgerencia' => 'Imagen Institucional',
            ],
            [
                'sigla' => 'OGAJ',
                'nombre' => 'Oficina General de Asesoría Jurídica',
                'gerencia' => 'Oficina General de Asesoría Jurídica',
                'subgerencia' => null,
            ],
            [
                'sigla' => 'OGA',
                'nombre' => 'Oficina General de Administración',
                'gerencia' => 'Oficina General de Administración',
                'subgerencia' => null,
            ],
            [
                'sigla' => 'RRHH',
                'nombre' => 'Oficina de Recursos Humanos',
                'gerencia' => 'Oficina General de Administración',
                'subgerencia' => 'Oficina de Recursos Humanos',
            ],
            [
                'sigla' => 'OACPSG',
                'nombre' => 'Oficina de Abastecimiento, Control Patrimonial y Servicios Generales',
                'gerencia' => 'Oficina General de Administración',
                'subgerencia' => 'Oficina de Abastecimiento, Control Patrimonial y Servicios Generales',
            ],
            [
                'sigla' => 'TES',
                'nombre' => 'Oficina de Tesorería',
                'gerencia' => 'Oficina General de Administración',
                'subgerencia' => 'Oficina de Tesorería',
            ],
            [
                'sigla' => 'CONT',
                'nombre' => 'Oficina de Contabilidad',
                'gerencia' => 'Oficina General de Administración',
                'subgerencia' => 'Oficina de Contabilidad',
            ],
            [
                'sigla' => 'OTI',
                'nombre' => 'Oficina de Tecnología de la Información',
                'gerencia' => 'Oficina General de Administración',
                'subgerencia' => 'Oficina de Tecnología de la Información',
            ],
            [
                'sigla' => 'OGPP',
                'nombre' => 'Oficina General de Planeamiento y Presupuesto',
                'gerencia' => 'Oficina General de Planeamiento y Presupuesto',
                'subgerencia' => null,
            ],
            [
                'sigla' => 'OPMGP',
                'nombre' => 'Oficina de Presupuesto y Modernización de la Gestión Pública',
                'gerencia' => 'Oficina General de Planeamiento y Presupuesto',
                'subgerencia' => 'Oficina de Presupuesto y Modernización de la Gestión Pública',
            ],
            [
                'sigla' => 'OPMI',
                'nombre' => 'Oficina de Programación Multianual de Inversiones',
                'gerencia' => 'Oficina General de Planeamiento y Presupuesto',
                'subgerencia' => 'Oficina de Programación Multianual de Inversiones',
            ],
            [
                'sigla' => 'GAT',
                'nombre' => 'Gerencia de Administración Tributaria',
                'gerencia' => 'Gerencia de Administración Tributaria',
                'subgerencia' => null,
            ],
            [
                'sigla' => 'SGRROC',
                'nombre' => 'Subgerencia de Registro, Recaudación y Orientación al Contribuyente',
                'gerencia' => 'Gerencia de Administración Tributaria',
                'subgerencia' => 'Subgerencia de Registro, Recaudación y Orientación al Contribuyente',
            ],
            [
                'sigla' => 'SGFTA',
                'nombre' => 'Subgerencia de Fiscalización Tributaria y Administrativa',
                'gerencia' => 'Gerencia de Administración Tributaria',
                'subgerencia' => 'Subgerencia de Fiscalización Tributaria y Administrativa',
            ],
            [
                'sigla' => 'SGEC',
                'nombre' => 'Subgerencia de Ejecución Coactiva',
                'gerencia' => 'Gerencia de Administración Tributaria',
                'subgerencia' => 'Subgerencia de Ejecución Coactiva',
            ],
            [
                'sigla' => 'GDE',
                'nombre' => 'Gerencia de Desarrollo Económico',
                'gerencia' => 'Gerencia de Desarrollo Económico',
                'subgerencia' => null,
            ],
            [
                'sigla' => 'SGLCT',
                'nombre' => 'Subgerencia de Licencias, Comercialización y Turismo / Of. de Camal y Mercados',
                'gerencia' => 'Gerencia de Desarrollo Económico',
                'subgerencia' => 'Subgerencia de Licencias, Comercialización y Turismo / Of. de Camal y Mercados',
            ],
            [
                'sigla' => 'SGAPAI',
                'nombre' => 'Subgerencia de Apoyo a la Pesca Artesanal e Inversiones',
                'gerencia' => 'Gerencia de Desarrollo Económico',
                'subgerencia' => 'Subgerencia de Apoyo a la Pesca Artesanal e Inversiones',
            ],
            [
                'sigla' => 'GDTI',
                'nombre' => 'Gerencia de Desarrollo Territorial e Infraestructura',
                'gerencia' => 'Gerencia de Desarrollo Territorial e Infraestructura',
                'subgerencia' => null,
            ],
            [
                'sigla' => 'SGOPU',
                'nombre' => 'Subgerencia de Obras Públicas',
                'gerencia' => 'Gerencia de Desarrollo Territorial e Infraestructura',
                'subgerencia' => 'Subgerencia de Obras Públicas',
            ],
            [
                'sigla' => 'SGOPR',
                'nombre' => 'Subgerencia de Obras Privadas',
                'gerencia' => 'Gerencia de Desarrollo Territorial e Infraestructura',
                'subgerencia' => 'Subgerencia de Obras Privadas',
            ],
            [
                'sigla' => 'SGPUC',
                'nombre' => 'Subgerencia de Planeamiento Urbano y Catastro',
                'gerencia' => 'Gerencia de Desarrollo Territorial e Infraestructura',
                'subgerencia' => 'Subgerencia de Planeamiento Urbano y Catastro',
            ],
            [
                'sigla' => 'SGFIP',
                'nombre' => 'Subgerencia de Fomento a la Inversión Privada',
                'gerencia' => 'Gerencia de Desarrollo Territorial e Infraestructura',
                'subgerencia' => 'Subgerencia de Fomento a la Inversión Privada',
            ],
            [
                'sigla' => 'SGEP',
                'nombre' => 'Subgerencia de Estudios y Proyectos',
                'gerencia' => 'Gerencia de Desarrollo Territorial e Infraestructura',
                'subgerencia' => 'Subgerencia de Estudios y Proyectos',
            ],
            [
                'sigla' => 'GSMGA',
                'nombre' => 'Gerencia de Servicios Municipales y Gestión Ambiental',
                'gerencia' => 'Gerencia de Servicios Municipales y Gestión Ambiental',
                'subgerencia' => null,
            ],
            [
                'sigla' => 'SGRCC',
                'nombre' => 'Subgerencia de Registro Civil - Cementerio',
                'gerencia' => 'Gerencia de Servicios Municipales y Gestión Ambiental',
                'subgerencia' => 'Subgerencia de Registro Civil - Cementerio',
            ],
            [
                'sigla' => 'SGLPAV',
                'nombre' => 'Subgerencia de Limpieza Pública, Áreas Verdes',
                'gerencia' => 'Gerencia de Servicios Municipales y Gestión Ambiental',
                'subgerencia' => 'Subgerencia de Limpieza Pública, Áreas Verdes',
            ],
            [
                'sigla' => 'SGGA',
                'nombre' => 'Subgerencia de Gestión Ambiental',
                'gerencia' => 'Gerencia de Servicios Municipales y Gestión Ambiental',
                'subgerencia' => 'Subgerencia de Gestión Ambiental',
            ],
            [
                'sigla' => 'SGSTSV',
                'nombre' => 'Subgerencia de Serenazgo, Tránsito y Seguridad Vial',
                'gerencia' => 'Gerencia de Servicios Municipales y Gestión Ambiental',
                'subgerencia' => 'Subgerencia de Serenazgo, Tránsito y Seguridad Vial',
            ],
            [
                'sigla' => 'SGGRD',
                'nombre' => 'Subgerencia de Gestión de Riesgo y Desastres',
                'gerencia' => 'Gerencia de Servicios Municipales y Gestión Ambiental',
                'subgerencia' => 'Subgerencia de Gestión de Riesgo y Desastres',
            ],
            [
                'sigla' => 'GDS',
                'nombre' => 'Gerencia de Desarrollo Social',
                'gerencia' => 'Gerencia de Desarrollo Social',
                'subgerencia' => null,
            ],
            [
                'sigla' => 'SGSPS',
                'nombre' => 'Subgerencia de Salud y Programas Sociales',
                'gerencia' => 'Gerencia de Desarrollo Social',
                'subgerencia' => 'Subgerencia de Salud y Programas Sociales',
            ],
            [
                'sigla' => 'SGCDPC',
                'nombre' => 'Subgerencia de Cultura, Deporte y Participación Ciudadana / Polideportivos',
                'gerencia' => 'Gerencia de Desarrollo Social',
                'subgerencia' => 'Subgerencia de Cultura, Deporte y Participación Ciudadana / Polideportivos',
            ],
            [
                'sigla' => 'SEMSEEM',
                'nombre' => 'SEMSEEM',
                'gerencia' => 'SEMSEEM',
                'subgerencia' => null,
            ],
            [
                'sigla' => 'SEMAPAM',
                'nombre' => 'SEMAPAM',
                'gerencia' => 'SEMAPAM',
                'subgerencia' => null,
            ],
        ];

        foreach ($unidades as $item) {
            $oficina = Oficina::where('sigla', $item['sigla'])->first();

            if (!$oficina) {
                // Verificar si existe por coincidencia de código inicial tipo OF-SIGLA-01
                $oficina = Oficina::where('codigo', "OF-{$item['sigla']}-01")->first();
            }

            if ($oficina) {
                $oficina->update([
                    'nombre' => $item['nombre'],
                    'sigla' => $item['sigla'],
                    'gerencia' => $item['gerencia'],
                    'subgerencia' => $item['subgerencia'],
                    'activo' => true,
                ]);
            } else {
                // Generar código correlativo único respetando índice unique
                $correlativo = 1;
                $codigo = sprintf('OF-%s-%02d', $item['sigla'], $correlativo);
                while (Oficina::where('codigo', $codigo)->exists()) {
                    $correlativo++;
                    $codigo = sprintf('OF-%s-%02d', $item['sigla'], $correlativo);
                }

                Oficina::create([
                    'codigo' => $codigo,
                    'nombre' => $item['nombre'],
                    'sigla' => $item['sigla'],
                    'gerencia' => $item['gerencia'],
                    'subgerencia' => $item['subgerencia'],
                    'activo' => true,
                ]);
            }
        }
    }
}
