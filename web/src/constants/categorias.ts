import type { BienEspecificaciones } from '../types';

/**
 * Catálogo oficial de Categorías → Subcategorías de bienes patrimoniales
 * (8 categorías · 38 subcategorías).
 */
export const CATEGORIAS_BIENES: Record<string, string[]> = {
  'HARDWARE DE CÓMPUTO': ['CPU', 'MONITOR', 'LAPTOP', 'ALL-IN-ONE', 'TABLET', 'PANTALLA INTERACTIVA'],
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

export function isComputoSpecSelection(
  categoria?: string | null,
  subcategoria?: string | null
): boolean {
  const cat = normalizeLabel(categoria);
  const sub = normalizeLabel(subcategoria);
  return (
    cat === 'HARDWARE DE COMPUTO' &&
    (sub === 'CPU' || sub === 'LAPTOP' || sub === 'ALL-IN-ONE')
  );
}

export const isCpuSelection = isComputoSpecSelection;

export interface ExtractedAlmacenamientoSpecs {
  hasHdd: boolean;
  capacidadHdd: string;
  hasSsd: boolean;
  capacidadSsd: string;
}

export function extractAlmacenamientoSpecs(
  specs?: BienEspecificaciones | null
): ExtractedAlmacenamientoSpecs {
  if (!specs) {
    return { hasHdd: false, capacidadHdd: '', hasSsd: false, capacidadSsd: '' };
  }

  const tiposArr = Array.isArray(specs.tipos_almacenamiento)
    ? specs.tipos_almacenamiento.map((t) => (t || '').trim().toUpperCase())
    : [];

  let capacidadHdd = (specs.capacidad_hdd || '').trim();
  let capacidadSsd = (specs.capacidad_ssd || '').trim();
  let hasHdd = tiposArr.includes('HDD') || Boolean(capacidadHdd);
  let hasSsd = tiposArr.includes('SSD') || Boolean(capacidadSsd);

  // Compatibilidad retroactiva con registros anteriores (tipo_almacenamiento + capacidad_almacenamiento)
  const legacyTipo = (specs.tipo_almacenamiento || '').trim().toUpperCase();
  const legacyCap = (specs.capacidad_almacenamiento || '').trim();
  if (legacyTipo === 'HDD') {
    hasHdd = true;
    if (!capacidadHdd && legacyCap) capacidadHdd = legacyCap;
  } else if (legacyTipo === 'SSD') {
    hasSsd = true;
    if (!capacidadSsd && legacyCap) capacidadSsd = legacyCap;
  }

  return { hasHdd, capacidadHdd, hasSsd, capacidadSsd };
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

  const { hasHdd, capacidadHdd, hasSsd, capacidadSsd } = extractAlmacenamientoSpecs(specs);
  const storageParts: string[] = [];
  if (hasSsd) {
    storageParts.push(capacidadSsd ? `SSD ${capacidadSsd}` : 'SSD');
  }
  if (hasHdd) {
    storageParts.push(capacidadHdd ? `HDD ${capacidadHdd}` : 'HDD');
  }
  if (storageParts.length > 0) {
    parts.push(storageParts.join(' + '));
  } else {
    // Respaldo si solo existiera capacidad_almacenamiento heredada sin tipo
    const legacyCap = (specs.capacidad_almacenamiento || '').trim();
    if (legacyCap) parts.push(legacyCap);
  }

  return parts.length > 0 ? parts.join(' · ') : null;
}

export function getBienDisplayName(
  bien?: {
    nombre?: string | null;
    subcategoria?: string | null;
    categoria?: string | null;
  } | null,
  fallback = 'Bien patrimonial'
): string {
  const nombre = (bien?.nombre || '').trim();
  if (nombre) return nombre;
  const sub = (bien?.subcategoria || '').trim();
  if (sub) return sub;
  const cat = (bien?.categoria || '').trim();
  if (cat) return cat;
  return fallback;
}

export function getEtiquetaComponenteLabel(
  bien?: {
    subcategoria?: string | null;
    nombre?: string | null;
    categoria?: string | null;
  } | null
): string {
  const sub = (bien?.subcategoria || '').trim();
  if (sub) return sub.toUpperCase();
  const nombre = (bien?.nombre || '').trim();
  if (nombre) return nombre.toUpperCase();
  const cat = (bien?.categoria || '').trim();
  if (cat) return cat.toUpperCase();
  return 'BIEN PATRIMONIAL';
}
