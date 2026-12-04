export interface ApiResponse<T = any> {
  success: boolean;
  message: string;
  data: T;
  meta?: {
    qr_regenerated?: boolean;
    previous_codigo_qr?: string | null;
    requiere_reimpresion?: boolean;
    [key: string]: any;
  };
  errors?: Record<string, string[]>;
}

export type UserRole = 'ADMIN' | 'INVENTARIADOR' | 'CONSULTA';

export interface User {
  id: number;
  name: string;
  email: string;
  dni: string;
  rol: UserRole;
  activo: boolean;
}

export interface UsuarioSistema {
  id: number;
  name: string;
  dni: string;
  email: string;
  rol: 'ADMIN' | 'INVENTARIADOR';
  activo: boolean;
  created_at?: string;
}

export interface Oficina {
  id: number;
  codigo: string;
  nombre: string;
  sigla: string;
  gerencia?: string | null;
  subgerencia?: string | null;
  activo: boolean;
  bienes_count?: number;
  trabajadores_count?: number;
}

export interface Trabajador {
  id: number;
  dni: string;
  nombre_completo: string;
  cargo: string;
  oficina_id?: number;
  oficina?: Oficina;
  activo?: boolean;
  motivo_baja?: string | null;
  fecha_baja?: string | null;
  bienes_count?: number;
  inventariados_count?: number;
}

export type TipoGestionBien = 'ACTIVO_UNICO' | 'CONSUMIBLE';
export type EstadoConservacion = 'BUENO' | 'REGULAR' | 'MALO' | 'EN_REPARACION' | 'BAJA';
export type EstadoInventario = 'INVENTARIADO' | 'PENDIENTE' | 'FALTANTE';

export interface BienEspecificaciones {
  procesador?: string | null;
  memoria_ram?: string | null;
  tipos_almacenamiento?: ('HDD' | 'SSD')[] | null;
  capacidad_hdd?: string | null;
  capacidad_ssd?: string | null;
  // Compatibilidad retroactiva con registros anteriores
  tipo_almacenamiento?: string | null;
  capacidad_almacenamiento?: string | null;
}

export interface BienAuditoriaUsuario {
  id: number;
  nombre: string;
  email?: string | null;
  rol?: string | null;
}

export interface RegistradorResumen extends BienAuditoriaUsuario {
  total_bienes: number;
}

export interface Bien {
  id: number;
  codigo_qr: string;
  codigo_patrimonial?: string | null;
  tipo_gestion?: TipoGestionBien | null;
  nombre?: string | null;
  descripcion?: string | null;
  categoria?: string | null;
  subcategoria?: string | null;
  especificaciones?: BienEspecificaciones | null;
  marca?: string | null;
  modelo?: string | null;
  numero_serie?: string | null;
  estado_conservacion: EstadoConservacion;
  estado_registro?: 'ACTIVO' | 'BAJA';
  motivo_baja?: string | null;
  fecha_baja?: string | null;
  oficina_id?: number | null;
  oficina?: Oficina | null;
  trabajador_id?: number | null;
  trabajador?: Trabajador | null;
  foto_url?: string | null;
  observaciones?: string | null;
  requiere_reimpresion?: boolean;
  registrado_por_id?: number | null;
  registrado_por?: BienAuditoriaUsuario | null;
  actualizado_por_id?: number | null;
  actualizado_por?: BienAuditoriaUsuario | null;
  estado_inventario_actual?: EstadoInventario;
  ultima_verificacion?: {
    id?: number;
    fecha?: string;
    estado?: string;
    usuario?: string;
    observacion?: string | null;
  } | null;
  otros_bienes_vinculados?: Array<{
    id: number;
    codigo_qr: string;
    nombre?: string | null;
    foto_url?: string | null;
    estado_inventario_actual: EstadoInventario;
  }>;
  created_at?: string;
  updated_at?: string;
}

export interface CampanaInventario {
  id: number;
  nombre: string;
  anio: number;
  fecha_inicio: string;
  fecha_fin: string;
  estado: 'ACTIVA' | 'CERRADA';
  total_bienes?: number;
  inventariados?: number;
  porcentaje_avance?: number;
  created_at?: string;
}

export interface AvanceOficinaItem {
  oficina_id: number;
  nombre: string;
  sigla: string;
  total_bienes: number;
  inventariados: number;
  porcentaje: number;
}

export interface EscaneoReciente {
  id: number;
  bien_id: number;
  codigo_qr?: string;
  nombre?: string;
  categoria?: string;
  foto_url?: string | null;
  oficina?: string;
  estado_verificado: string;
  fecha_verificacion?: string;
}

export interface DashboardData {
  id: number;
  nombre: string;
  anio: number;
  fecha_inicio: string;
  fecha_fin: string;
  estado: 'ACTIVA' | 'CERRADA';
  total_bienes: number;
  inventariados: number;
  pendientes: number;
  faltantes: number;
  porcentaje_avance: number;
  avance_por_oficina: AvanceOficinaItem[];
  escaneos_recientes: EscaneoReciente[];
}

export interface HistorialMovimientoItem {
  id: number;
  bien_id: number;
  codigo_qr?: string;
  bien_nombre?: string;
  tipo_accion: string;
  detalle?: string;
  custodio_anterior?: string;
  custodio_nuevo?: string;
  operador?: string;
  fecha?: string;
}

export interface ReporteInventarioItem {
  id: number;
  codigo_qr: string;
  codigo_patrimonial?: string | null;
  nombre: string;
  categoria: string;
  marca: string;
  modelo: string;
  numero_serie?: string | null;
  estado_conservacion: EstadoConservacion;
  oficina?: { id: number; codigo: string; nombre: string; sigla: string } | null;
  trabajador?: { id: number; dni: string; nombre_completo: string; cargo: string } | null;
  estado_inventario: string;
  ultima_verificacion?: {
    fecha?: string;
    estado?: string;
    usuario?: string;
    observacion?: string | null;
  } | null;
}

export interface ReporteFaltanteItem {
  id: number;
  codigo_qr: string;
  codigo_patrimonial?: string | null;
  nombre: string;
  categoria: string;
  marca: string;
  modelo: string;
  numero_serie?: string | null;
  estado_conservacion: EstadoConservacion;
  estado_inventario: string;
  motivo_alerta: string;
  oficina: string;
  responsable: string;
  observacion_verificacion?: string | null;
}

export interface ReportePorOficinaItem {
  oficina_id: number;
  codigo: string;
  nombre: string;
  sigla: string;
  total_bienes: number;
  inventariados: number;
  pendientes: number;
  faltantes: number;
  porcentaje: number;
}

export interface ActaTrabajadorData {
  fecha_emision: string;
  institucion: string;
  subgerencia: string;
  campana?: { id: number; nombre: string; anio: number } | null;
  trabajador: {
    id: number;
    dni: string;
    nombre_completo: string;
    cargo: string;
    oficina?: string;
    oficina_sigla?: string;
  };
  total_bienes: number;
  bienes: Array<{
    id: number;
    codigo_qr: string;
    codigo_patrimonial?: string | null;
    nombre: string;
    categoria: string;
    marca: string;
    modelo: string;
    numero_serie?: string | null;
    estado_conservacion: EstadoConservacion;
    estado_inventario: string;
    observaciones?: string | null;
  }>;
}

export interface PaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
  from?: number;
  to?: number;
}

export interface LoteQrItem {
  id: number;
  prefijo: string;
  numero_inicio: number;
  numero_fin: number;
  rango: string;
  cantidad: number;
  formato: string;
  fecha: string;
  usuario: string;
  codigos: string[];
}

export interface SiguienteQrData {
  prefijo: string;
  siguiente_numero: number;
  siguiente_codigo: string;
  lotes_recientes: LoteQrItem[];
}
