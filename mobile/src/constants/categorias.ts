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
