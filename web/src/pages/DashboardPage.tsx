import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Package,
  CheckCircle2,
  Clock,
  AlertTriangle,
  QrCode,
  FileSpreadsheet,
  FileText,
  ArrowRight,
} from 'lucide-react';
import apiClient from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import type { ApiResponse, DashboardData } from '../types';
import TablePagination from '../components/TablePagination';
import exportService from '../utils/exportService';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [exportingGeneral, setExportingGeneral] = useState(false);
  const [exportingFaltantes, setExportingFaltantes] = useState(false);
  const [pageAvance, setPageAvance] = useState(1);
  const [pageEscaneos, setPageEscaneos] = useState(1);

  useEffect(() => {
    fetchDashboardData();

    const handleCampanaChange = () => {
      fetchDashboardData();
    };

    window.addEventListener('campana-changed', handleCampanaChange);
    return () => window.removeEventListener('campana-changed', handleCampanaChange);
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const res = await apiClient.get<ApiResponse<DashboardData | null>>('/campanas/activa');
      if (res.data.success) {
        setData(res.data.data || null);
      } else {
        setData(null);
      }
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  const handleExportInventarioGeneral = async () => {
    try {
      setExportingGeneral(true);
      const res = await apiClient.get('/reportes/inventario-general');
      if (res.data.success && res.data.data?.items) {
        exportService.exportInventarioGeneralExcel(
          res.data.data.items,
          data?.nombre || 'Inventario_Fisico_2026'
        );
      }
    } catch {
      alert('Error al generar la exportación de inventario general.');
    } finally {
      setExportingGeneral(false);
    }
  };

  const handleExportFaltantes = async () => {
    try {
      setExportingFaltantes(true);
      const res = await apiClient.get('/reportes/faltantes');
      if (res.data.success && res.data.data?.items) {
        exportService.exportFaltantesPdf(
          res.data.data.items,
          data?.nombre || 'Inventario_Fisico_2026'
        );
      }
    } catch {
      alert('Error al generar el reporte de faltantes en PDF.');
    } finally {
      setExportingFaltantes(false);
    }
  };

  const formatRelativeTime = (isoString?: string) => {
    if (!isoString) return 'reciente';
    const diff = Math.floor((Date.now() - new Date(isoString).getTime()) / 60000);
    if (diff < 1) return 'hace un momento';
    if (diff < 60) return `hace ${diff} min`;
    const hours = Math.floor(diff / 60);
    if (hours < 24) return `hace ${hours} h`;
    return new Date(isoString).toLocaleDateString();
  };

  const total = data?.total_bienes || 0;
  const inventariados = data?.inventariados || 0;
  const pendientes = data?.pendientes || 0;
  const faltantes = data?.faltantes || 0;
  const porcentaje = data?.porcentaje_avance || 0;

  const pendientesPct = total > 0 ? ((pendientes / total) * 100).toFixed(1) : '0';
  const faltantesPct = total > 0 ? ((faltantes / total) * 100).toFixed(1) : '0';

  return (
    <div className="space-y-6">
      {/* Aviso destacado cuando NO hay campaña activa */}
      {!loading && !data && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <AlertTriangle size={18} />
            </div>
            <div>
              <h4 className="text-xs font-bold text-amber-900">
                No hay una campaña de inventario activa
              </h4>
              <p className="text-[11px] text-amber-700">
                {isAdmin
                  ? 'Inicie una nueva campaña institucional para comenzar la verificación física y medir el avance patrimonial.'
                  : 'El Administrador de Control Patrimonial debe abrir una campaña para registrar avances de inventario.'}
              </p>
            </div>
          </div>
          {isAdmin && (
            <button
              onClick={() => navigate('/campanas-reportes')}
              className="px-3.5 py-1.5 bg-[#B91C1C] hover:bg-red-800 text-white rounded-lg text-xs font-bold transition-colors shrink-0 flex items-center gap-1.5"
            >
              <span>Crear primera campaña</span>
              <ArrowRight size={13} />
            </button>
          )}
        </div>
      )}

      {/* 1. Fila Superior: 4 Tarjetas KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Total de Bienes */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Total de Bienes
            </span>
            <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
              <Package size={18} />
            </div>
          </div>
          <div className="mt-4">
            <span className="text-2xl font-extrabold text-slate-900 tracking-tight">
              {loading ? '...' : total.toLocaleString()}
            </span>
            <p className="text-[11px] text-slate-500 mt-1">
              Registrados en padrón {data?.anio || new Date().getFullYear()}
            </p>
          </div>
        </div>

        {/* KPI 2: Inventariados */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Inventariados
            </span>
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 size={18} />
            </div>
          </div>
          <div className="mt-4">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold text-slate-900 tracking-tight">
                {loading ? '...' : inventariados.toLocaleString()}
              </span>
              <span className="text-xs font-bold text-emerald-700">{porcentaje}%</span>
            </div>
            {/* Mini barra de progreso verde */}
            <div className="w-full bg-slate-100 h-1.5 rounded-full mt-2.5 overflow-hidden">
              <div
                className="bg-emerald-600 h-full rounded-full transition-all duration-500"
                style={{ width: `${Math.min(porcentaje, 100)}%` }}
              />
            </div>
          </div>
        </div>

        {/* KPI 3: Pendientes */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Pendientes
            </span>
            <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
              <Clock size={18} />
            </div>
          </div>
          <div className="mt-4">
            <span className="text-2xl font-extrabold text-slate-900 tracking-tight">
              {loading ? '...' : pendientes.toLocaleString()}
            </span>
            <p className="text-[11px] text-slate-500 mt-1">{pendientesPct}% por verificar en campo</p>
          </div>
        </div>

        {/* KPI 4: Faltantes / Observados */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Faltantes / Observados
            </span>
            <div className="w-9 h-9 rounded-lg bg-red-50 text-red-700 flex items-center justify-center">
              <AlertTriangle size={18} />
            </div>
          </div>
          <div className="mt-4">
            <span className="text-2xl font-extrabold text-slate-900 tracking-tight">
              {loading ? '...' : faltantes.toLocaleString()}
            </span>
            <p className="text-[11px] text-slate-500 mt-1">{faltantesPct}% requiere regularización</p>
          </div>
        </div>
      </div>

      {/* 2. Sección Central: Avance por Oficina (65%) / Actividad Reciente (35%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Columna Izquierda: Avance de Inventario por Oficina / Gerencia (65%) */}
        <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-bold text-slate-900">
                Avance de Inventario por Oficina / Gerencia
              </h3>
              <button
                onClick={() => navigate('/oficinas-trabajadores')}
                className="text-xs font-semibold text-blue-700 hover:text-blue-900 flex items-center gap-1 transition-colors"
              >
                <span>Ver detalle</span>
                <ArrowRight size={13} />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-6">
              Progreso consolidado de verificación física en la campaña activa 2026
            </p>

            {/* Lista de Barras de Progreso por Oficina */}
            <div className="space-y-4">
              {data?.avance_por_oficina && data.avance_por_oficina.length > 0 ? (
                <>
                  {data.avance_por_oficina
                    .slice((pageAvance - 1) * 10, pageAvance * 10)
                    .map((of) => {
                      const pct = of.porcentaje;
                      // Colores institucionales: verde >= 80%, azul 60-79%, ámbar < 60%
                      let barColor = 'bg-amber-600';
                      if (pct >= 80) barColor = 'bg-emerald-600';
                      else if (pct >= 60) barColor = 'bg-[#1E3A8A]';

                      return (
                        <div key={of.oficina_id} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-800">{of.nombre}</span>
                            <span className="font-medium text-slate-600">
                              {of.inventariados} / {of.total_bienes} · <strong className="text-slate-800">{pct}%</strong>
                            </span>
                          </div>
                          <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                              style={{ width: `${Math.min(pct, 100)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}

                  {data.avance_por_oficina.length > 10 && (
                    <div className="pt-2">
                      <TablePagination
                        currentPage={pageAvance}
                        lastPage={Math.max(1, Math.ceil(data.avance_por_oficina.length / 10))}
                        total={data.avance_por_oficina.length}
                        perPage={10}
                        from={(pageAvance - 1) * 10 + 1}
                        to={Math.min(pageAvance * 10, data.avance_por_oficina.length)}
                        onPageChange={(p) => setPageAvance(p)}
                        itemLabel="oficinas"
                      />
                    </div>
                  )}
                </>
              ) : (
                <div className="py-8 text-center text-xs text-slate-400">
                  {loading ? 'Cargando consolidado de oficinas...' : 'Sin avance registrado (sin campaña activa).'}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Columna Derecha: Actividad Reciente (35%) */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-900">Actividad Reciente</h3>
              <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>En vivo</span>
              </div>
            </div>

            {/* Lista de últimos escaneos */}
            <div className="space-y-3.5">
              {data?.escaneos_recientes && data.escaneos_recientes.length > 0 ? (
                <>
                  {data.escaneos_recientes
                    .slice((pageEscaneos - 1) * 10, pageEscaneos * 10)
                    .map((sc) => (
                      <div key={sc.id} className="flex items-start justify-between gap-3 text-xs border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 mb-0.5">
                            <span className="font-mono text-[11px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                              {sc.codigo_qr}
                            </span>
                          </div>
                          <p className="font-semibold text-slate-800 truncate">{sc.nombre}</p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {sc.oficina || 'Oficina'}
                          </p>
                        </div>
                        <span className="text-[10px] text-slate-400 font-medium shrink-0 pt-0.5">
                          {formatRelativeTime(sc.fecha_verificacion)}
                        </span>
                      </div>
                    ))}

                  {data.escaneos_recientes.length > 10 && (
                    <div className="pt-2">
                      <TablePagination
                        currentPage={pageEscaneos}
                        lastPage={Math.max(1, Math.ceil(data.escaneos_recientes.length / 10))}
                        total={data.escaneos_recientes.length}
                        perPage={10}
                        from={(pageEscaneos - 1) * 10 + 1}
                        to={Math.min(pageEscaneos * 10, data.escaneos_recientes.length)}
                        onPageChange={(p) => setPageEscaneos(p)}
                        itemLabel="escaneos"
                      />
                    </div>
                  )}
                </>
              ) : (
                <div className="py-8 text-center text-xs text-slate-400">
                  {loading ? 'Cargando escaneos...' : 'Aún no hay escaneos registrados.'}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Tarjeta Inferior: Acciones Rápidas y Exportación */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <h3 className="text-sm font-bold text-slate-900 mb-4">Acciones Rápidas y Exportación</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Botón 1: Imprimir Lote de Etiquetas QR */}
          <button
            onClick={() => navigate('/generador-qr')}
            className="flex items-center justify-center gap-2.5 px-4 py-3 bg-[#B91C1C] hover:bg-red-800 text-white rounded-xl text-xs font-bold shadow-sm transition-all text-center"
          >
            <QrCode size={16} />
            <span>Imprimir Lote de Etiquetas QR (PDF)</span>
          </button>

          {/* Botón 2: Exportar Inventario General Excel */}
          <button
            onClick={handleExportInventarioGeneral}
            disabled={exportingGeneral}
            className="flex items-center justify-center gap-2.5 px-4 py-3 bg-white border border-emerald-600 text-emerald-700 hover:bg-emerald-50 rounded-xl text-xs font-bold transition-all text-center disabled:opacity-50"
          >
            <FileSpreadsheet size={16} className="text-emerald-700" />
            <span>{exportingGeneral ? 'Generando...' : 'Exportar Inventario General (Excel .xlsx)'}</span>
          </button>

          {/* Botón 3: Descargar Reporte de Faltantes PDF */}
          <button
            onClick={handleExportFaltantes}
            disabled={exportingFaltantes}
            className="flex items-center justify-center gap-2.5 px-4 py-3 bg-white border border-red-300 text-red-700 hover:bg-red-50 rounded-xl text-xs font-bold transition-all text-center disabled:opacity-50"
          >
            <FileText size={16} className="text-red-700" />
            <span>{exportingFaltantes ? 'Generando...' : 'Descargar Reporte de Faltantes (PDF)'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;
