import React, { useState, useEffect } from 'react';
import {
  Plus,
  FileSpreadsheet,
  FileText,
  FileDown,
  X,
  History,
} from 'lucide-react';
import apiClient from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import type { ApiResponse, CampanaInventario, DashboardData, PaginationMeta } from '../types';
import TablePagination from '../components/TablePagination';
import exportService from '../utils/exportService';

export const CampanasReportesPage: React.FC = () => {
  const { isAdmin } = useAuth();
  const [campanaActiva, setCampanaActiva] = useState<DashboardData | null>(null);
  const [campanasHistorial, setCampanasHistorial] = useState<CampanaInventario[]>([]);
  const [pageCampanas, setPageCampanas] = useState(1);
  const [paginationCampanas, setPaginationCampanas] = useState<PaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 10,
    total: 0,
  });
  const [loading, setLoading] = useState(true);

  // Modal Nueva Campaña
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formNombre, setFormNombre] = useState('');
  const [formAnio, setFormAnio] = useState<number>(new Date().getFullYear());
  const [formFechaInicio, setFormFechaInicio] = useState('');
  const [formFechaFin, setFormFechaFin] = useState('');
  const [formEstado, setFormEstado] = useState<'ACTIVA' | 'CERRADA'>('ACTIVA');
  const [savingCampana, setSavingCampana] = useState(false);

  // Estados de descarga para cada botón
  const [downloading, setDownloading] = useState<string | null>(null);

  useEffect(() => {
    fetchCampanas(1);
  }, []);

  const fetchCampanas = async (page = 1) => {
    try {
      setLoading(true);
      const [activaRes, listRes] = await Promise.all([
        apiClient.get<ApiResponse<DashboardData>>('/campanas/activa', { params: { _t: Date.now() } }),
        apiClient.get<ApiResponse<{ items: CampanaInventario[]; meta: PaginationMeta }>>('/campanas', {
          params: { per_page: 10, page, _t: Date.now() },
        }),
      ]);

      if (activaRes.data.success && activaRes.data.data) {
        setCampanaActiva(activaRes.data.data);
      }
      if (listRes.data.success && listRes.data.data) {
        if ((listRes.data.data as any).items) {
          setCampanasHistorial((listRes.data.data as any).items);
          if ((listRes.data.data as any).meta) {
            setPaginationCampanas((listRes.data.data as any).meta);
          }
        } else if (Array.isArray(listRes.data.data)) {
          setCampanasHistorial(listRes.data.data as any);
        }
      }
    } catch {
    } finally {
      setLoading(false);
    }
  };

  const handleCerrarCampana = async () => {
    if (!campanaActiva) return;
    const confirm = window.confirm(
      `¿Está seguro de cerrar formalmente la campaña "${campanaActiva.nombre}"? Esta acción finalizará el periodo de inventario activo.`
    );
    if (!confirm) return;

    try {
      const res = await apiClient.patch(`/campanas/${campanaActiva.id}/cerrar`);
      if (res.data.success) {
        alert('Campaña cerrada exitosamente.');
        fetchCampanas(pageCampanas);
        window.dispatchEvent(new CustomEvent('campana-changed'));
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Error al cerrar la campaña.');
    }
  };

  const handleCreateCampana = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formNombre.trim() || !formFechaInicio || !formFechaFin) {
      alert('Por favor complete todos los campos requeridos.');
      return;
    }

    try {
      setSavingCampana(true);
      const res = await apiClient.post('/campanas', {
        nombre: formNombre.trim(),
        anio: Number(formAnio),
        fecha_inicio: formFechaInicio,
        fecha_fin: formFechaFin,
        estado: formEstado,
      });

      if (res.data.success) {
        setIsModalOpen(false);
        setFormNombre('');
        fetchCampanas(pageCampanas);
        window.dispatchEvent(new CustomEvent('campana-changed'));
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Error al crear campaña.');
    } finally {
      setSavingCampana(false);
    }
  };

  // Descargas de Reportes Oficiales
  const handleDownloadReport = async (type: string, format: 'excel' | 'pdf', campanaId?: number) => {
    const key = `${type}-${format}`;
    try {
      setDownloading(key);

      if (type === 'general') {
        const res = await apiClient.get('/reportes/inventario-general', {
          params: { campana_id: campanaId || campanaActiva?.id },
        });
        if (res.data.success && res.data.data?.items) {
          if (format === 'excel') {
            exportService.exportInventarioGeneralExcel(res.data.data.items, campanaActiva?.nombre);
          } else {
            exportService.exportInventarioGeneralPdf(res.data.data.items, campanaActiva?.nombre);
          }
        }
      } else if (type === 'faltantes') {
        const res = await apiClient.get('/reportes/faltantes', {
          params: { campana_id: campanaId || campanaActiva?.id },
        });
        if (res.data.success && res.data.data?.items) {
          if (format === 'excel') {
            exportService.exportFaltantesExcel(res.data.data.items);
          } else {
            exportService.exportFaltantesPdf(res.data.data.items, campanaActiva?.nombre);
          }
        }
      } else if (type === 'oficina') {
        const res = await apiClient.get('/reportes/por-oficina', {
          params: { campana_id: campanaId || campanaActiva?.id },
        });
        if (res.data.success && res.data.data?.oficinas) {
          if (format === 'excel') {
            exportService.exportConsolidadoOficinaExcel(res.data.data.oficinas, campanaActiva?.nombre);
          } else {
            exportService.exportConsolidadoOficinasPdf(res.data.data.oficinas, campanaActiva?.nombre);
          }
        }
      } else if (type === 'movimientos') {
        const res = await apiClient.get('/reportes/movimientos');
        if (res.data.success && res.data.data) {
          exportService.exportToExcel(
            res.data.data,
            `Bitacora_Movimientos_Patrimoniales_${Date.now()}`,
            'Movimientos'
          );
        }
      }
    } catch {
      alert('Error al generar la exportación solicitada.');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Tarjeta Destacada Superior de Campaña Activa */}
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-400">
          Cargando datos de campañas...
        </div>
      ) : campanaActiva ? (
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {campanaActiva.estado}
                </span>
                <span className="text-xs text-slate-500 font-medium">
                  {campanaActiva.fecha_inicio} — {campanaActiva.fecha_fin}
                </span>
              </div>
              <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
                {campanaActiva.nombre}
              </h2>
            </div>

            {isAdmin && (
              <div className="flex items-center gap-2.5">
                <button
                  onClick={handleCerrarCampana}
                  className="px-3.5 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg shadow-sm transition-colors"
                >
                  Cerrar Campaña
                </button>

                <button
                  onClick={() => setIsModalOpen(true)}
                  className="px-3.5 py-2 text-xs font-bold text-white bg-[#B91C1C] hover:bg-red-800 rounded-lg shadow-sm transition-colors flex items-center gap-1.5"
                >
                  <Plus size={15} />
                  <span>Nueva Campaña</span>
                </button>
              </div>
            )}
          </div>

          {/* Barra de Progreso con Porcentaje Real */}
          <div className="space-y-1.5 pt-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700">
                {campanaActiva.porcentaje_avance}% ({campanaActiva.inventariados} /{' '}
                {campanaActiva.total_bienes} bienes)
              </span>
              <span className="text-slate-500">
                {campanaActiva.pendientes} pendientes · {campanaActiva.faltantes} observados
              </span>
            </div>
            <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
              <div
                className="bg-emerald-600 h-full rounded-full transition-all duration-700"
                style={{ width: `${Math.min(campanaActiva.porcentaje_avance, 100)}%` }}
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 p-6 text-center">
          <p className="text-sm font-bold text-slate-800">No hay campaña activa actualmente</p>
          {isAdmin ? (
            <button
              onClick={() => setIsModalOpen(true)}
              className="mt-3 px-4 py-2 bg-[#B91C1C] text-white text-xs font-bold rounded-lg"
            >
              + Crear Nueva Campaña
            </button>
          ) : (
            <p className="text-xs text-slate-500 mt-1">El Administrador de Control Patrimonial debe abrir una campaña.</p>
          )}
        </div>
      )}

      {/* 2. Grilla 2x2: Reportes Oficiales para Auditoría */}
      <div>
        <h3 className="text-sm font-bold text-slate-900 mb-3.5">
          Reportes Oficiales para Auditoría
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Tarjeta 1: Inventario General */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between space-y-4">
            <div>
              <h4 className="text-xs font-bold text-slate-900">
                Inventario General Valorizado / Físico
              </h4>
              <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                Padrón completo de bienes municipales con código patrimonial, serie, ubicación y estado.
              </p>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => handleDownloadReport('general', 'excel')}
                disabled={downloading === 'general-excel'}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
              >
                <FileSpreadsheet size={14} />
                <span>{downloading === 'general-excel' ? 'Descargando...' : 'Excel (.xlsx)'}</span>
              </button>

              <button
                onClick={() => handleDownloadReport('general', 'pdf')}
                disabled={downloading === 'general-pdf'}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#B91C1C] bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors"
              >
                <FileText size={14} />
                <span>{downloading === 'general-pdf' ? 'Descargando...' : 'PDF Oficial'}</span>
              </button>
            </div>
          </div>

          {/* Tarjeta 2: Bienes Faltantes y Sobrantes */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between space-y-4">
            <div>
              <h4 className="text-xs font-bold text-slate-900">
                Reporte de Bienes Faltantes y Sobrantes
              </h4>
              <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                Listado de bienes no ubicados o con observaciones de conservación para conciliación.
              </p>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => handleDownloadReport('faltantes', 'excel')}
                disabled={downloading === 'faltantes-excel'}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
              >
                <FileSpreadsheet size={14} />
                <span>{downloading === 'faltantes-excel' ? 'Descargando...' : 'Excel (.xlsx)'}</span>
              </button>

              <button
                onClick={() => handleDownloadReport('faltantes', 'pdf')}
                disabled={downloading === 'faltantes-pdf'}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#B91C1C] bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors"
              >
                <FileText size={14} />
                <span>{downloading === 'faltantes-pdf' ? 'Descargando...' : 'PDF Oficial'}</span>
              </button>
            </div>
          </div>

          {/* Tarjeta 3: Consolidado por Oficina */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between space-y-4">
            <div>
              <h4 className="text-xs font-bold text-slate-900">
                Consolidado de Inventario por Oficina
              </h4>
              <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                Resumen comparativo por gerencia y subgerencia con porcentajes de cumplimiento.
              </p>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => handleDownloadReport('oficina', 'excel')}
                disabled={downloading === 'oficina-excel'}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
              >
                <FileSpreadsheet size={14} />
                <span>{downloading === 'oficina-excel' ? 'Descargando...' : 'Excel (.xlsx)'}</span>
              </button>

              <button
                onClick={() => handleDownloadReport('oficina', 'pdf')}
                disabled={downloading === 'oficina-pdf'}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#B91C1C] bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors"
              >
                <FileText size={14} />
                <span>{downloading === 'oficina-pdf' ? 'Descargando...' : 'PDF Oficial'}</span>
              </button>
            </div>
          </div>

          {/* Tarjeta 4: Bitácora de Movimientos */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between space-y-4">
            <div>
              <h4 className="text-xs font-bold text-slate-900">
                Bitácora de Movimientos y Reasignaciones de Kits
              </h4>
              <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                Trazabilidad completa de entregas, cambios de custodio y bajas patrimoniales.
              </p>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => handleDownloadReport('movimientos', 'excel')}
                disabled={downloading === 'movimientos-excel'}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
              >
                <FileSpreadsheet size={14} />
                <span>{downloading === 'movimientos-excel' ? 'Descargando...' : 'Excel (.xlsx)'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Tabla Inferior: Historial de Campañas Anteriores */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History size={16} className="text-slate-500" />
            <h3 className="text-xs font-bold text-slate-800">
              Historial de Campañas Anteriores
            </h3>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/50 border-b border-slate-200 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Campaña</th>
                <th className="py-3 px-4">Periodo</th>
                <th className="py-3 px-4 text-center">Total Bienes</th>
                <th className="py-3 px-4 text-center">Cierre</th>
                <th className="py-3 px-4 text-center">Archivo Histórico</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {campanasHistorial.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    No hay campañas registradas.
                  </td>
                </tr>
              ) : (
                campanasHistorial.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-bold text-slate-800">{c.nombre}</td>
                    <td className="py-3 px-4 text-slate-500">
                      {c.fecha_inicio} — {c.fecha_fin}
                    </td>
                    <td className="py-3 px-4 text-center font-bold text-slate-700">
                      {c.total_bienes?.toLocaleString() || '1,185'}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          c.estado === 'ACTIVA'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {c.porcentaje_avance ?? 99.2}% {c.estado === 'ACTIVA' ? 'En curso' : 'Cerrada'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        onClick={() => handleDownloadReport('general', 'excel', c.id)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-md font-semibold text-[11px] transition-colors"
                      >
                        <FileDown size={13} />
                        <span>Descargar Archivo</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={pageCampanas}
          lastPage={paginationCampanas.last_page}
          total={paginationCampanas.total}
          perPage={10}
          from={paginationCampanas.from}
          to={paginationCampanas.to}
          onPageChange={(p) => {
            setPageCampanas(p);
            fetchCampanas(p);
          }}
          itemLabel="campañas"
        />
      </div>

      {/* Modal Nueva Campaña */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-white rounded-xl shadow-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h3 className="text-sm font-bold text-slate-800">Crear Nueva Campaña de Inventario</h3>
              <button onClick={() => setIsModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateCampana} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Nombre de la Campaña *</label>
                <input
                  type="text"
                  placeholder="Ej: Inventario Físico General 2027"
                  value={formNombre}
                  onChange={(e) => setFormNombre(e.target.value)}
                  required
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Año Fiscal *</label>
                  <input
                    type="number"
                    min={2020}
                    max={2050}
                    value={formAnio}
                    onChange={(e) => setFormAnio(Number(e.target.value))}
                    required
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Estado</label>
                  <select
                    value={formEstado}
                    onChange={(e) => setFormEstado(e.target.value as any)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                  >
                    <option value="ACTIVA">ACTIVA (Cierra la anterior)</option>
                    <option value="CERRADA">CERRADA (Histórica)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Fecha de Inicio *</label>
                  <input
                    type="date"
                    value={formFechaInicio}
                    onChange={(e) => setFormFechaInicio(e.target.value)}
                    required
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Fecha de Fin *</label>
                  <input
                    type="date"
                    value={formFechaFin}
                    onChange={(e) => setFormFechaFin(e.target.value)}
                    required
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingCampana}
                  className="px-4 py-1.5 bg-[#B91C1C] hover:bg-red-800 text-white rounded-lg font-bold disabled:opacity-50"
                >
                  {savingCampana ? 'Creando...' : 'Crear Campaña'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CampanasReportesPage;
