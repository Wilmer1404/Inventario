import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Search,
  FileSpreadsheet,
  FileText,
  Printer,
  Eye,
  Edit2,
  PackageOpen,
  QrCode,
  Laptop,
  Monitor,
  Package,
  X,
} from 'lucide-react';
import apiClient from '../services/apiClient';
import type { ApiResponse, Bien, Oficina, PaginationMeta, EstadoConservacion } from '../types';
import exportService from '../utils/exportService';

export const BienesPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  // Filtros
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedOficina, setSelectedOficina] = useState<string>('TODOS');
  const [selectedEstado, setSelectedEstado] = useState<string>('TODOS');
  const [selectedConservacion, setSelectedConservacion] = useState<string>('TODOS');
  const [selectedCategoria, setSelectedCategoria] = useState<string>('TODOS');
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Datos
  const [bienes, setBienes] = useState<Bien[]>([]);
  const [oficinas, setOficinas] = useState<Oficina[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 25,
    total: 0,
  });
  const [loading, setLoading] = useState(true);

  // Selección múltiple
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  // Modales
  const [detailModalBien, setDetailModalBien] = useState<Bien | null>(null);
  const [editModalBien, setEditModalBien] = useState<Bien | null>(null);

  // Debounce para búsqueda
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Capturar parámetro ?search= si viene desde el buscador global (Ctrl+K)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const s = params.get('search');
    if (s) {
      setSearchInput(s);
      setDebouncedSearch(s);
    }
  }, [location.search]);

  // Cargar catálogo de oficinas
  useEffect(() => {
    apiClient
      .get<ApiResponse<Oficina[]>>('/oficinas')
      .then((res) => {
        if (res.data.success) {
          setOficinas(res.data.data);
        }
      })
      .catch(() => {});
  }, []);

  // Manejador de cambio en el buscador con debounce 300ms
  const handleSearchChange = (val: string) => {
    setSearchInput(val);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      setDebouncedSearch(val);
      setCurrentPage(1);
    }, 300);
  };

  // Cargar bienes
  useEffect(() => {
    fetchBienes();
  }, [debouncedSearch, selectedOficina, selectedEstado, selectedConservacion, selectedCategoria, currentPage]);

  const fetchBienes = async () => {
    try {
      setLoading(true);
      const params: Record<string, any> = {
        page: currentPage,
        per_page: 25,
      };

      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (selectedOficina !== 'TODOS') params.oficina_id = selectedOficina;
      if (selectedEstado !== 'TODOS') params.estado_inventario = selectedEstado;
      if (selectedConservacion !== 'TODOS') params.estado_conservacion = selectedConservacion;
      if (selectedCategoria !== 'TODOS') params.categoria = selectedCategoria;

      const res = await apiClient.get<ApiResponse<{ items: Bien[]; pagination: PaginationMeta }>>('/bienes', {
        params,
      });

      if (res.data.success && res.data.data) {
        setBienes(res.data.data.items);
        if (res.data.data.pagination) {
          setPagination(res.data.data.pagination);
        }
      }
    } catch {
      // Manejo silencioso
    } finally {
      setLoading(false);
    }
  };

  // Checkbox global
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(bienes.map((b) => b.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleToggleRow = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  // Exportar Excel y PDF con los filtros actuales
  const handleExportExcel = async () => {
    try {
      const res = await apiClient.get('/reportes/inventario-general', {
        params: {
          oficina_id: selectedOficina !== 'TODOS' ? selectedOficina : undefined,
          estado_inventario: selectedEstado !== 'TODOS' ? selectedEstado : undefined,
          estado_conservacion: selectedConservacion !== 'TODOS' ? selectedConservacion : undefined,
        },
      });
      if (res.data.success && res.data.data?.items) {
        exportService.exportInventarioGeneralExcel(res.data.data.items);
      }
    } catch {
      alert('Error al exportar inventario.');
    }
  };

  const handleExportPdf = async () => {
    try {
      const res = await apiClient.get('/reportes/inventario-general', {
        params: {
          oficina_id: selectedOficina !== 'TODOS' ? selectedOficina : undefined,
          estado_inventario: selectedEstado !== 'TODOS' ? selectedEstado : undefined,
          estado_conservacion: selectedConservacion !== 'TODOS' ? selectedConservacion : undefined,
        },
      });
      if (res.data.success && res.data.data?.items) {
        exportService.exportInventarioGeneralPdf(res.data.data.items);
      }
    } catch {
      alert('Error al generar PDF de inventario.');
    }
  };

  // Imprimir sticker individual
  const handlePrintIndividualSticker = (bien: Bien) => {
    exportService.exportLoteStickersQrPdf({
      codes: [{ codigo: bien.codigo_qr, nombre: bien.nombre, oficina: bien.oficina?.sigla }],
      format: 'termica',
      includeEscudo: true,
      includeTexto: true,
      includeCodigo: true,
    });
  };

  // Pasar seleccionados al generador QR
  const handlePrintSelected = () => {
    const selectedBienes = bienes.filter((b) => selectedIds.includes(b.id));
    navigate('/generador-qr', {
      state: {
        initialBienes: selectedBienes.map((b) => ({
          codigo: b.codigo_qr,
          nombre: b.nombre,
          oficina: b.oficina?.sigla,
        })),
      },
    });
  };

  // Ícono de categoría
  const renderCategoryIcon = (cat: string) => {
    const lower = (cat || '').toLowerCase();
    if (lower.includes('laptop') || lower.includes('cómputo') || lower.includes('computo')) {
      return <Laptop size={16} className="text-blue-600" />;
    }
    if (lower.includes('pantalla') || lower.includes('monitor')) {
      return <Monitor size={16} className="text-blue-600" />;
    }
    if (lower.includes('impresora') || lower.includes('print')) {
      return <Printer size={16} className="text-blue-600" />;
    }
    return <Package size={16} className="text-blue-600" />;
  };

  return (
    <div className="space-y-4">
      {/* 1. Barra de Herramientas y Filtros */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        {/* Fila 1: Buscador y Botones de Exportación */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-3 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por QR, código patrimonial, serie, marca o responsable..."
              value={searchInput}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="w-full pl-10 pr-4 py-2 text-xs bg-slate-50 hover:bg-slate-100/60 focus:bg-white border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600 transition-all"
            />
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={handleExportExcel}
              className="flex items-center gap-2 px-3.5 py-2 bg-white border border-emerald-600 text-emerald-700 hover:bg-emerald-50 text-xs font-bold rounded-lg shadow-sm transition-colors"
            >
              <FileSpreadsheet size={15} />
              <span>Exportar Excel (.xlsx)</span>
            </button>

            <button
              onClick={handleExportPdf}
              className="flex items-center gap-2 px-3.5 py-2 bg-white border border-red-600 text-[#B91C1C] hover:bg-red-50 text-xs font-bold rounded-lg shadow-sm transition-colors"
            >
              <FileText size={15} />
              <span>Reporte PDF</span>
            </button>
          </div>
        </div>

        {/* Fila 2: Cuatro Selects Reales */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Oficina
            </label>
            <select
              value={selectedOficina}
              onChange={(e) => {
                setSelectedOficina(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-500"
            >
              <option value="TODOS">Todas las oficinas</option>
              {oficinas.map((of) => (
                <option key={of.id} value={of.id}>
                  {of.sigla} - {of.nombre}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Estado Inventario
            </label>
            <select
              value={selectedEstado}
              onChange={(e) => {
                setSelectedEstado(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-500"
            >
              <option value="TODOS">Todos los estados</option>
              <option value="INVENTARIADO">Inventariado</option>
              <option value="PENDIENTE">Pendiente</option>
              <option value="FALTANTE">Faltante / Observado</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Conservación
            </label>
            <select
              value={selectedConservacion}
              onChange={(e) => {
                setSelectedConservacion(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-500"
            >
              <option value="TODOS">Todas las condiciones</option>
              <option value="BUENO">Bueno</option>
              <option value="REGULAR">Regular</option>
              <option value="MALO">Malo</option>
              <option value="EN_REPARACION">En Reparación</option>
              <option value="BAJA">Baja</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Categoría
            </label>
            <select
              value={selectedCategoria}
              onChange={(e) => {
                setSelectedCategoria(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-500"
            >
              <option value="TODOS">Todas las categorías</option>
              <option value="Equipos de Cómputo">Equipos de Cómputo</option>
              <option value="Mobiliario">Mobiliario</option>
              <option value="Vehículos y Maquinaria">Vehículos y Maquinaria</option>
              <option value="Comunicaciones">Comunicaciones</option>
              <option value="Audio y Video">Audio y Video</option>
            </select>
          </div>
        </div>
      </div>

      {/* 2. Barra Contextual de Selección Múltiple */}
      {selectedIds.length > 0 && (
        <div className="flex items-center justify-between px-4 py-2.5 bg-blue-50 border border-blue-200 text-blue-900 rounded-xl shadow-sm animate-fade-in">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-blue-600" />
            <span>{selectedIds.length} bienes seleccionados</span>
          </div>
          <button
            onClick={handlePrintSelected}
            className="flex items-center gap-1.5 px-3 py-1 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold shadow-sm transition-colors"
          >
            <Printer size={14} />
            <span>Imprimir {selectedIds.length} etiquetas QR seleccionadas</span>
          </button>
        </div>
      )}

      {/* 3. Tabla de Bienes */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                <th className="py-3.5 px-4 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={bienes.length > 0 && selectedIds.length === bienes.length}
                    onChange={handleSelectAll}
                    className="w-4 h-4 rounded text-red-600 border-slate-300 accent-red-600 cursor-pointer"
                  />
                </th>
                <th className="py-3.5 px-4">Bien</th>
                <th className="py-3.5 px-4">Código QR</th>
                <th className="py-3.5 px-4">N.º de Serie</th>
                <th className="py-3.5 px-4">Oficina / Responsable</th>
                <th className="py-3.5 px-4 text-center">Conservación</th>
                <th className="py-3.5 px-4 text-center">Estado</th>
                <th className="py-3.5 px-4 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    Cargando bienes patrimoniales...
                  </td>
                </tr>
              ) : bienes.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center">
                    <PackageOpen size={36} className="mx-auto text-slate-300 mb-2" />
                    <p className="text-slate-500 font-semibold text-xs">No se encontraron bienes</p>
                    <p className="text-slate-400 text-[11px]">Intenta ajustar los filtros de búsqueda.</p>
                  </td>
                </tr>
              ) : (
                bienes.map((bien) => {
                  const isChecked = selectedIds.includes(bien.id);
                  const isInventariado = bien.estado_inventario_actual === 'INVENTARIADO';
                  const isFaltante = bien.estado_inventario_actual === 'FALTANTE';

                  return (
                    <tr
                      key={bien.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        isChecked ? 'bg-red-50/30' : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="py-3 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleRow(bien.id)}
                          className="w-4 h-4 rounded text-red-600 border-slate-300 accent-red-600 cursor-pointer"
                        />
                      </td>

                      {/* Bien: Miniatura + Nombre + Marca / Categoría */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                            {bien.foto_url ? (
                              <img src={bien.foto_url} alt="" className="w-full h-full object-cover" />
                            ) : (
                              renderCategoryIcon(bien.categoria)
                            )}
                          </div>
                          <div className="min-w-0 max-w-xs">
                            <p className="font-bold text-slate-800 truncate" title={bien.nombre}>
                              {bien.nombre}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {bien.marca} · {bien.categoria}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Código QR Chip Azul */}
                      <td className="py-3 px-4">
                        <span className="font-mono font-bold text-blue-700 bg-blue-50 border border-blue-200/60 px-2 py-0.5 rounded text-[11px]">
                          {bien.codigo_qr}
                        </span>
                      </td>

                      {/* N.º de Serie */}
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                        {bien.numero_serie || '—'}
                      </td>

                      {/* Oficina / Responsable */}
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-800">
                          {bien.oficina?.sigla || bien.oficina?.nombre || 'Sin oficina'}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate max-w-xs">
                          {bien.trabajador?.nombre_completo || 'Sin responsable asignado'}
                        </p>
                      </td>

                      {/* Conservación Badge */}
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            bien.estado_conservacion === 'BUENO'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : bien.estado_conservacion === 'REGULAR'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-red-50 text-red-700 border border-red-200'
                          }`}
                        >
                          {bien.estado_conservacion}
                        </span>
                      </td>

                      {/* Estado de Inventario Badge */}
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            isInventariado
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : isFaltante
                              ? 'bg-red-50 text-red-700 border border-red-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isInventariado
                                ? 'bg-emerald-500'
                                : isFaltante
                                ? 'bg-red-500'
                                : 'bg-amber-500'
                            }`}
                          />
                          <span>{bien.estado_inventario_actual || 'PENDIENTE'}</span>
                        </span>
                      </td>

                      {/* Acciones */}
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5 text-slate-400">
                          {/* Ver Ficha Detalle */}
                          <button
                            onClick={() => setDetailModalBien(bien)}
                            title="Ver ficha completa"
                            className="p-1 hover:text-blue-700 hover:bg-blue-50 rounded transition-colors"
                          >
                            <Eye size={15} />
                          </button>

                          {/* Imprimir Sticker QR */}
                          <button
                            onClick={() => handlePrintIndividualSticker(bien)}
                            title="Imprimir sticker QR"
                            className="p-1 hover:text-slate-800 hover:bg-slate-100 rounded transition-colors"
                          >
                            <Printer size={15} />
                          </button>

                          {/* Editar */}
                          <button
                            onClick={() => setEditModalBien(bien)}
                            title="Editar bien"
                            className="p-1 hover:text-emerald-700 hover:bg-emerald-50 rounded transition-colors"
                          >
                            <Edit2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* 4. Paginación Inferior */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-6 py-3.5 border-t border-slate-200 bg-slate-50 text-xs text-slate-600">
          <span>
            Mostrando {bienes.length > 0 ? (currentPage - 1) * 25 + 1 : 0} -{' '}
            {Math.min(currentPage * 25, pagination.total)} de {pagination.total} bienes
          </span>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors"
            >
              Anterior
            </button>

            {/* Páginas */}
            {Array.from({ length: Math.min(5, pagination.last_page) }, (_, i) => {
              const p = i + 1;
              const isActive = p === currentPage;
              return (
                <button
                  key={p}
                  onClick={() => setCurrentPage(p)}
                  className={`w-7 h-7 rounded-lg text-xs font-bold transition-colors ${
                    isActive
                      ? 'bg-[#1E3A8A] text-white shadow-sm'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {p}
                </button>
              );
            })}

            <button
              onClick={() => setCurrentPage((p) => Math.min(pagination.last_page, p + 1))}
              disabled={currentPage >= pagination.last_page}
              className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-100 disabled:opacity-40 transition-colors"
            >
              Siguiente
            </button>
          </div>
        </div>
      </div>

      {/* Modal Ficha Detalle del Bien */}
      {detailModalBien && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-xl bg-white rounded-xl shadow-2xl border border-slate-200 p-6 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <div className="flex items-center gap-2">
                <QrCode size={18} className="text-blue-700" />
                <h3 className="text-sm font-bold text-slate-800">
                  Ficha Técnica: {detailModalBien.codigo_qr}
                </h3>
              </div>
              <button
                onClick={() => setDetailModalBien(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <p className="text-[11px] text-slate-400 font-bold uppercase">Descripción</p>
                <p className="text-sm font-bold text-slate-900 mt-0.5">{detailModalBien.nombre}</p>
              </div>

              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-100">
                <div>
                  <span className="text-slate-400">Marca / Modelo:</span>
                  <p className="font-semibold text-slate-800">
                    {detailModalBien.marca} {detailModalBien.modelo}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">N.º Serie:</span>
                  <p className="font-mono font-semibold text-slate-800">
                    {detailModalBien.numero_serie || 'Sin Serie'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">Oficina Asignada:</span>
                  <p className="font-semibold text-slate-800">
                    {detailModalBien.oficina?.nombre || 'Sin oficina'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">Custodio / Responsable:</span>
                  <p className="font-semibold text-slate-800">
                    {detailModalBien.trabajador?.nombre_completo || 'Sin custodio'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">Conservación:</span>
                  <p className="font-semibold text-slate-800">
                    {detailModalBien.estado_conservacion}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">Estado Inventario:</span>
                  <p className="font-semibold text-emerald-700">
                    {detailModalBien.estado_inventario_actual || 'PENDIENTE'}
                  </p>
                </div>
              </div>

              {detailModalBien.observaciones && (
                <div>
                  <p className="text-[11px] text-slate-400 font-bold uppercase">Observaciones</p>
                  <p className="text-slate-700 mt-1">{detailModalBien.observaciones}</p>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  onClick={() => handlePrintIndividualSticker(detailModalBien)}
                  className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
                >
                  <Printer size={14} />
                  <span>Imprimir Sticker</span>
                </button>
                <button
                  onClick={() => setDetailModalBien(null)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Editar Bien */}
      {editModalBien && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-white rounded-xl shadow-2xl border border-slate-200 p-6 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h3 className="text-sm font-bold text-slate-800">
                Editar Bien: {editModalBien.codigo_qr}
              </h3>
              <button
                onClick={() => setEditModalBien(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  const res = await apiClient.put(`/bienes/${editModalBien.id}`, {
                    nombre: editModalBien.nombre,
                    marca: editModalBien.marca,
                    modelo: editModalBien.modelo,
                    numero_serie: editModalBien.numero_serie,
                    estado_conservacion: editModalBien.estado_conservacion,
                    oficina_id: editModalBien.oficina_id,
                    observaciones: editModalBien.observaciones,
                  });
                  if (res.data.success) {
                    setEditModalBien(null);
                    fetchBienes();
                  }
                } catch {
                  alert('Error al actualizar bien.');
                }
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Nombre / Descripción</label>
                <input
                  type="text"
                  value={editModalBien.nombre}
                  onChange={(e) =>
                    setEditModalBien({ ...editModalBien, nombre: e.target.value })
                  }
                  required
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Marca</label>
                  <input
                    type="text"
                    value={editModalBien.marca}
                    onChange={(e) =>
                      setEditModalBien({ ...editModalBien, marca: e.target.value })
                    }
                    required
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Modelo</label>
                  <input
                    type="text"
                    value={editModalBien.modelo}
                    onChange={(e) =>
                      setEditModalBien({ ...editModalBien, modelo: e.target.value })
                    }
                    required
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Conservación</label>
                  <select
                    value={editModalBien.estado_conservacion}
                    onChange={(e) =>
                      setEditModalBien({
                        ...editModalBien,
                        estado_conservacion: e.target.value as EstadoConservacion,
                      })
                    }
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                  >
                    <option value="BUENO">BUENO</option>
                    <option value="REGULAR">REGULAR</option>
                    <option value="MALO">MALO</option>
                    <option value="EN_REPARACION">EN REPARACIÓN</option>
                    <option value="BAJA">BAJA</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Oficina</label>
                  <select
                    value={editModalBien.oficina_id || ''}
                    onChange={(e) =>
                      setEditModalBien({
                        ...editModalBien,
                        oficina_id: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                  >
                    {oficinas.map((of) => (
                      <option key={of.id} value={of.id}>
                        {of.sigla} - {of.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Observaciones</label>
                <textarea
                  rows={2}
                  value={editModalBien.observaciones || ''}
                  onChange={(e) =>
                    setEditModalBien({ ...editModalBien, observaciones: e.target.value })
                  }
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white resize-none"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditModalBien(null)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#B91C1C] hover:bg-red-800 text-white rounded-lg font-bold"
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default BienesPage;
