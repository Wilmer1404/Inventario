import type { BienEspecificaciones } from '../types';

/**
 * Catálogo oficial de Categorías → Subcategorías de bienes patrimoniales
 * (8 categorías · 37 subcategorías).
 */
export const CATEGORIAS_BIENES: Record<string, string[]> = {
  'HARDWARE DE CÓMPUTO': ['CPU', 'MONITOR', 'LAPTOP', 'TABLET', 'PANTALLA INTERACTIVA'],
  'PERIFÉRICOS': [
    'MOUSE',
    'TECLADO',
    'IMPRESORA',
    'ESCÁNER',
    'FOTOCOPIADORA',
    'CÁMARA FOTOGRÁFICA',
    'PARLANTES',
    'MICRÓFONO',
    'CÁMARA WEB',
    'TELÉFONOS',
  ],
  'REDES': ['SWITCH', 'MIKROTIK', 'MÓDEM', 'ROUTER', 'OLT', 'ACCESS POINT'],
  'ENERGÍA': ['UPS', 'ESTABILIZADOR', 'SUPRESOR DE PICO', 'FUENTES DE PODER'],
  'SERVIDORES': ['SERVIDOR RACK'],
  'SEGURIDAD': ['LECTOR BIOMÉTRICO', 'DVR', 'NVR', 'CÁMARA DE SEGURIDAD'],
  'OTROS': ['OTROS'],
  'INSUMOS': [
    'TINTAS',
    'LIMPIA CABEZALES',
    'SOPLADOR DE AIRE',
    'PLACA MADRE',
    'ECRÁN',
    'CAJA DE MANTENIMIENTO',
  ],
};

export const CATEGORIAS_PRINCIPALES: string[] = Object.keys(CATEGORIAS_BIENES);

export function getSubcategorias(categoria: string | null | undefined): string[] {
  if (!categoria) return [];
  return CATEGORIAS_BIENES[categoria] ?? [];
}

export function formatCategoria(
  categoria: string | null | undefined,
  subcategoria?: string | null
): string {
  const cat = (categoria || '').trim();
  const sub = (subcategoria || '').trim();
  if (cat && sub) return `${cat} · ${sub}`;
  return cat || sub || 'Sin categoría';
}

export const CPU_PROCESADORES = ['i5', 'i7', 'i9'] as const;
export const CPU_MEMORIAS_RAM = ['6GB', '8GB', '12GB', '16GB', '32GB', '64GB'] as const;
export const CPU_TIPOS_ALMACENAMIENTO = ['HDD', 'SSD'] as const;
export const CPU_ALMACENAMIENTO_CATALOGO: Record<'HDD' | 'SSD', readonly string[]> = {
  HDD: ['500GB', '1TB', '2TB'],
  SSD: ['250GB', '500GB', '1TB'],
};

export function getCapacidadesAlmacenamiento(tipo?: string | null): readonly string[] {
  if (!tipo) return [];
  const key = tipo.trim().toUpperCase();
  if (key === 'HDD' || key === 'SSD') {
    return CPU_ALMACENAMIENTO_CATALOGO[key];
  }
  return [];
}

function normalizeLabel(value?: string | null): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();
}

export function isCpuSelection(
  categoria?: string | null,
  subcategoria?: string | null
): boolean {
  return (
    normalizeLabel(categoria) === 'HARDWARE DE COMPUTO' &&
    normalizeLabel(subcategoria) === 'CPU'
  );
}

export function formatEspecificacionesCpu(
  specs?: BienEspecificaciones | null
): string | null {
  if (!specs) return null;
  const parts: string[] = [];

  const proc = (specs.procesador || '').trim();
  if (proc) parts.push(proc);

  const ram = (specs.memoria_ram || '').trim();
  if (ram) {
    parts.push(/ram$/i.test(ram) ? ram : `${ram} RAM`);
  }

  const tipo = (specs.tipo_almacenamiento || '').trim();
  const cap = (specs.capacidad_almacenamiento || '').trim();
  if (tipo && cap) {
    parts.push(`${tipo} ${cap}`);
  } else if (tipo) {
    parts.push(tipo);
  } else if (cap) {
    parts.push(cap);
  }

  return parts.length > 0 ? parts.join(' · ') : null;
}
