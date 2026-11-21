import React, { useState, useEffect, useRef } from 'react';
import {
  Users,
  Building,
  Plus,
  Search,
  FileDown,
  X,
  Edit2,
  Package,
  Layers,
} from 'lucide-react';
import apiClient from '../services/apiClient';
import type { ApiResponse, Oficina, Trabajador, Bien, ActaTrabajadorData } from '../types';
import exportService from '../utils/exportService';

export const OficinasTrabajadoresPage: React.FC = () => {
  // Tabs: 'trabajadores' | 'oficinas'
  const [activeTab, setActiveTab] = useState<'trabajadores' | 'oficinas'>('trabajadores');

  // Datos
  const [trabajadores, setTrabajadores] = useState<Trabajador[]>([]);
  const [oficinas, setOficinas] = useState<Oficina[]>([]);
  const [loading, setLoading] = useState(true);

  // Filtros Trabajadores
  const [searchTrabajador, setSearchTrabajador] = useState('');
  const [filterOficina, setFilterOficina] = useState<string>('TODOS');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Drawer Lateral Derecho (Detalle del trabajador y su kit)
  const [selectedTrabajador, setSelectedTrabajador] = useState<Trabajador | null>(null);
  const [trabajadorBienes, setTrabajadorBienes] = useState<Bien[]>([]);
  const [loadingKit, setLoadingKit] = useState(false);
  const [generatingActa, setGeneratingActa] = useState(false);

  // Modales
  const [isModalTrabajadorOpen, setIsModalTrabajadorOpen] = useState(false);
  const [editingTrabajador, setEditingTrabajador] = useState<Trabajador | null>(null);

  const [isModalOficinaOpen, setIsModalOficinaOpen] = useState(false);
  const [editingOficina, setEditingOficina] = useState<Oficina | null>(null);

  // Formularios
  const [formTrabDni, setFormTrabDni] = useState('');
  const [formTrabNombre, setFormTrabNombre] = useState('');
  const [formTrabCargo, setFormTrabCargo] = useState('');
  const [formTrabOficinaId, setFormTrabOficinaId] = useState<number | ''>('');

  const [formOfCodigo, setFormOfCodigo] = useState('');
  const [formOfNombre, setFormOfNombre] = useState('');
  const [formOfSigla, setFormOfSigla] = useState('');

  // Cargar datos
  useEffect(() => {
    fetchOficinas();
    fetchTrabajadores();
  }, []);

  const fetchOficinas = async () => {
    try {
      const res = await apiClient.get<ApiResponse<Oficina[]>>('/oficinas');
      if (res.data.success) {
        setOficinas(res.data.data);
      }
    } catch {}
  };

  const fetchTrabajadores = async (search?: string, ofId?: string) => {
    try {
      setLoading(true);
      const params: Record<string, any> = {};
      const s = search !== undefined ? search : searchTrabajador;
      const o = ofId !== undefined ? ofId : filterOficina;

      if (s.trim()) params.search = s.trim();
      if (o !== 'TODOS') params.oficina_id = o;

      const res = await apiClient.get<ApiResponse<Trabajador[]>>('/trabajadores', { params });
      if (res.data.success) {
        setTrabajadores(res.data.data);
      }
    } catch {
    } finally {
      setLoading(false);
    }
  };

  const handleSearchChange = (val: string) => {
    setSearchTrabajador(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      fetchTrabajadores(val, filterOficina);
    }, 300);
  };

  const handleOficinaFilterChange = (val: string) => {
    setFilterOficina(val);
    fetchTrabajadores(searchTrabajador, val);
  };

  // Abrir Drawer y cargar kit del trabajador
  const handleOpenDrawer = async (t: Trabajador) => {
    setSelectedTrabajador(t);
    try {
      setLoadingKit(true);
      const res = await apiClient.get<ApiResponse<{ bienes: Bien[] }>>(`/kits/trabajador/${t.id}`);
      if (res.data.success && res.data.data) {
        setTrabajadorBienes(res.data.data.bienes || []);
      }
    } catch {
      setTrabajadorBienes([]);
    } finally {
      setLoadingKit(false);
    }
  };

  // Descargar Acta de Cargo Patrimonial (PDF)
  const handleDescargarActa = async (t: Trabajador) => {
    try {
      setGeneratingActa(true);
      const res = await apiClient.get<ApiResponse<ActaTrabajadorData>>(`/reportes/acta-trabajador/${t.id}`);
      if (res.data.success && res.data.data) {
        exportService.exportActaCargoPdf(res.data.data);
      }
    } catch {
      alert('Error al generar el acta de cargo patrimonial.');
    } finally {
      setGeneratingActa(false);
    }
  };

  // Iniciales
  const getInitials = (name?: string) => {
    if (!name) return 'TR';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return name.slice(0, 2).toUpperCase();
  };

  // Submit Trabajador (Crear o Editar)
  const handleSubmitTrabajador = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTrabDni.trim() || !formTrabNombre.trim() || !formTrabCargo.trim() || !formTrabOficinaId) {
      alert('Por favor complete todos los campos.');
      return;
    }

    try {
      if (editingTrabajador) {
        await apiClient.put(`/trabajadores/${editingTrabajador.id}`, {
          dni: formTrabDni.trim(),
          nombre_completo: formTrabNombre.trim(),
          cargo: formTrabCargo.trim(),
          oficina_id: Number(formTrabOficinaId),
        });
      } else {
        await apiClient.post('/trabajadores', {
          dni: formTrabDni.trim(),
          nombre_completo: formTrabNombre.trim(),
          cargo: formTrabCargo.trim(),
          oficina_id: Number(formTrabOficinaId),
        });
      }

      setIsModalTrabajadorOpen(false);
      setEditingTrabajador(null);
      fetchTrabajadores();
      fetchOficinas();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Error al guardar trabajador.');
    }
  };

  // Submit Oficina (Crear o Editar)
  const handleSubmitOficina = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formOfCodigo.trim() || !formOfNombre.trim() || !formOfSigla.trim()) {
      alert('Por favor complete todos los campos de la oficina.');
      return;
    }

    try {
      if (editingOficina) {
        await apiClient.put(`/oficinas/${editingOficina.id}`, {
          codigo: formOfCodigo.trim(),
          nombre: formOfNombre.trim(),
          sigla: formOfSigla.trim(),
        });
      } else {
        await apiClient.post('/oficinas', {
          codigo: formOfCodigo.trim(),
          nombre: formOfNombre.trim(),
          sigla: formOfSigla.trim(),
        });
      }

      setIsModalOficinaOpen(false);
      setEditingOficina(null);
      fetchOficinas();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Error al guardar oficina.');
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Cabecera con Tabs y Botón Contextual */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Tabs Superiores */}
        <div className="flex rounded-lg bg-slate-200/80 p-1 w-fit">
          <button
            onClick={() => setActiveTab('trabajadores')}
            className={`flex items-center gap-2 px-4 py-1.5 text-xs font-bold rounded-md transition-all ${
              activeTab === 'trabajadores'
                ? 'bg-white text-slate-800 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users size={15} />
            <span>Trabajadores / Custodios ({trabajadores.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('oficinas')}
            className={`flex items-center gap-2 px-4 py-1.5 text-xs font-bold rounded-md transition-all ${
              activeTab === 'oficinas'
                ? 'bg-white text-slate-800 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building size={15} />
            <span>Oficinas y Gerencias ({oficinas.length})</span>
          </button>
        </div>

        {/* Botón Rojo Contextual */}
        <div>
          {activeTab === 'trabajadores' ? (
            <button
              onClick={() => {
                setEditingTrabajador(null);
                setFormTrabDni('');
                setFormTrabNombre('');
                setFormTrabCargo('');
                setFormTrabOficinaId(oficinas[0]?.id || '');
                setIsModalTrabajadorOpen(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-[#B91C1C] hover:bg-red-800 text-white text-xs font-bold rounded-lg shadow-sm transition-colors"
            >
              <Plus size={15} />
              <span>Registrar Trabajador</span>
            </button>
          ) : (
            <button
              onClick={() => {
                setEditingOficina(null);
                setFormOfCodigo('');
                setFormOfNombre('');
                setFormOfSigla('');
                setIsModalOficinaOpen(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-[#B91C1C] hover:bg-red-800 text-white text-xs font-bold rounded-lg shadow-sm transition-colors"
            >
              <Plus size={15} />
              <span>Nueva Oficina</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. TAB TRABAJADORES */}
      {activeTab === 'trabajadores' && (
        <div className="space-y-4">
          {/* Barra de Filtros */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row items-center gap-3">
            <div className="relative flex-1 w-full">
              <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar por nombre, cargo o DNI..."
                value={searchTrabajador}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-red-500"
              />
            </div>

            <div className="w-full sm:w-64">
              <select
                value={filterOficina}
                onChange={(e) => handleOficinaFilterChange(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-500"
              >
                <option value="TODOS">Todas las oficinas</option>
                {oficinas.map((of) => (
                  <option key={of.id} value={of.id}>
                    {of.sigla} - {of.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Tabla de Trabajadores */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-4">Trabajador Custodio</th>
                    <th className="py-3 px-4">Cargo & Gerencia</th>
                    <th className="py-3 px-4 text-center">Bienes Vinculados</th>
                    <th className="py-3 px-4 text-center">Avance Inventario</th>
                    <th className="py-3 px-4 text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-400">
                        Cargando trabajadores...
                      </td>
                    </tr>
                  ) : trabajadores.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-400">
                        No se encontraron trabajadores registrados.
                      </td>
                    </tr>
                  ) : (
                    trabajadores.map((t) => {
                      const totalBienes = t.bienes_count || 0;
                      const inventariados = t.inventariados_count || 0;
                      const pct = totalBienes > 0 ? Math.round((inventariados / totalBienes) * 100) : 0;

                      return (
                        <tr key={t.id} className="hover:bg-slate-50/80 transition-colors">
                          {/* Trabajador con Avatar */}
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-full bg-[#1E3A8A] text-white flex items-center justify-center font-bold text-xs tracking-wider shrink-0 shadow-sm">
                                {getInitials(t.nombre_completo)}
                              </div>
                              <div>
                                <p className="font-bold text-slate-900">{t.nombre_completo}</p>
                                <p className="font-mono text-[11px] text-slate-500">
                                  DNI: {t.dni}
                                </p>
                              </div>
                            </div>
                          </td>

                          {/* Cargo & Oficina */}
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-800">{t.cargo}</p>
                            <p className="text-[11px] text-slate-500">
                              {t.oficina?.sigla} · {t.oficina?.nombre}
                            </p>
                          </td>

                          {/* Chip Bienes Vinculados */}
                          <td className="py-3 px-4 text-center">
                            <span className="inline-block px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-[11px] border border-blue-200">
                              {totalBienes} bienes vinculados
                            </span>
                          </td>

                          {/* Mini Barra de Progreso */}
                          <td className="py-3 px-4 text-center">
                            <div className="w-32 mx-auto space-y-1">
                              <div className="flex justify-between text-[10px] font-semibold text-slate-600">
                                <span>{inventariados}/{totalBienes}</span>
                                <span className="font-bold text-slate-800">{pct}%</span>
                              </div>
                              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    pct >= 80 ? 'bg-emerald-600' : pct >= 50 ? 'bg-blue-700' : 'bg-amber-500'
                                  }`}
                                  style={{ width: `${Math.min(pct, 100)}%` }}
                                />
                              </div>
                            </div>
                          </td>

                          {/* Botones Acciones */}
                          <td className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              {/* Botón Ver Kit */}
                              <button
                                onClick={() => handleOpenDrawer(t)}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md text-[11px] font-bold flex items-center gap-1 transition-colors"
                              >
                                <Layers size={13} />
                                <span>Ver Kit</span>
                              </button>

                              {/* Botón Rápido PDF */}
                              <button
                                onClick={() => handleDescargarActa(t)}
                                title="Descargar Acta de Cargo (PDF)"
                                className="p-1.5 bg-red-50 hover:bg-red-100 text-[#B91C1C] rounded-md transition-colors"
                              >
                                <FileDown size={14} />
                              </button>

                              {/* Botón Editar */}
                              <button
                                onClick={() => {
                                  setEditingTrabajador(t);
                                  setFormTrabDni(t.dni);
                                  setFormTrabNombre(t.nombre_completo);
                                  setFormTrabCargo(t.cargo);
                                  setFormTrabOficinaId(t.oficina_id || '');
                                  setIsModalTrabajadorOpen(true);
                                }}
                                title="Editar trabajador"
                                className="p-1.5 hover:bg-slate-100 text-slate-500 hover:text-slate-800 rounded-md transition-colors"
                              >
                                <Edit2 size={13} />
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
          </div>
        </div>
      )}

      {/* 3. TAB OFICINAS */}
      {activeTab === 'oficinas' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Código</th>
                  <th className="py-3 px-4">Sigla</th>
                  <th className="py-3 px-4">Gerencia / Subgerencia / Oficina</th>
                  <th className="py-3 px-4 text-center">Bienes Asignados</th>
                  <th className="py-3 px-4 text-center">Trabajadores</th>
                  <th className="py-3 px-4 text-center">Estado</th>
                  <th className="py-3 px-4 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {oficinas.map((of) => (
                  <tr key={of.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-slate-800">{of.codigo}</td>
                    <td className="py-3 px-4 font-bold text-blue-700 bg-blue-50/50 w-fit rounded">
                      {of.sigla}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-800">{of.nombre}</td>
                    <td className="py-3 px-4 text-center font-bold text-slate-700">
                      {of.bienes_count ?? 0}
                    </td>
                    <td className="py-3 px-4 text-center font-bold text-slate-700">
                      {of.trabajadores_count ?? 0}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {of.activo ? 'ACTIVO' : 'INACTIVO'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        onClick={() => {
                          setEditingOficina(of);
                          setFormOfCodigo(of.codigo);
                          setFormOfNombre(of.nombre);
                          setFormOfSigla(of.sigla);
                          setIsModalOficinaOpen(true);
                        }}
                        className="p-1.5 hover:bg-slate-100 text-slate-500 hover:text-slate-800 rounded-md transition-colors"
                      >
                        <Edit2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. Panel Lateral Derecho (Drawer) con Detalle de Kit y Acta */}
      {selectedTrabajador && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col justify-between overflow-hidden animate-slide-left">
            {/* Cabecera del Drawer */}
            <div>
              <div className="flex items-center justify-between p-5 border-b border-slate-200 bg-slate-50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#1E3A8A] text-white flex items-center justify-center font-bold text-xs tracking-wider shadow-sm">
                    {getInitials(selectedTrabajador.nombre_completo)}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 truncate max-w-[220px]">
                      {selectedTrabajador.nombre_completo}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      DNI: {selectedTrabajador.dni} · {selectedTrabajador.cargo}
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setSelectedTrabajador(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200 transition-colors"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Contenido con Scroll: Lista de Bienes del Kit */}
              <div className="p-5 space-y-4 max-h-[calc(100vh-210px)] overflow-y-auto">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800">
                    Bienes Asignados en Custodia ({trabajadorBienes.length})
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {selectedTrabajador.oficina?.sigla}
                  </span>
                </div>

                {loadingKit ? (
                  <p className="py-8 text-center text-xs text-slate-400">Cargando kit patrimonial...</p>
                ) : trabajadorBienes.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-slate-200">
                    <Package size={24} className="mx-auto text-slate-300 mb-1" />
                    <p>Este trabajador no tiene bienes vinculados actualmente.</p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {trabajadorBienes.map((b) => (
                      <div
                        key={b.id}
                        className="p-3 bg-slate-50 hover:bg-white border border-slate-200 rounded-xl flex items-center justify-between gap-3 text-xs transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 mb-0.5">
                            <span className="font-mono text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                              {b.codigo_qr}
                            </span>
                            <span className="text-[10px] text-slate-400">{b.categoria}</span>
                          </div>
                          <p className="font-bold text-slate-800 truncate">{b.nombre}</p>
                          <p className="text-[11px] text-slate-500">
                            {b.marca} {b.modelo} · Serie: {b.numero_serie || 'S/N'}
                          </p>
                        </div>

                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                            b.estado_inventario_actual === 'INVENTARIADO'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {b.estado_inventario_actual || 'PENDIENTE'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Pie del Drawer: Botón Rojo de Acta de Cargo Patrimonial */}
            <div className="p-4 border-t border-slate-200 bg-slate-50">
              <button
                onClick={() => handleDescargarActa(selectedTrabajador)}
                disabled={generatingActa || trabajadorBienes.length === 0}
                className="w-full py-3 px-4 bg-[#B91C1C] hover:bg-red-800 text-white rounded-xl text-xs font-bold shadow-md shadow-red-700/20 flex items-center justify-center gap-2 transition-all disabled:opacity-50"
              >
                <FileDown size={16} />
                <span>
                  {generatingActa
                    ? 'Generando Acta Oficial...'
                    : 'Descargar Acta de Cargo Patrimonial (PDF)'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Registrar/Editar Trabajador */}
      {isModalTrabajadorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-white rounded-xl shadow-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h3 className="text-sm font-bold text-slate-800">
                {editingTrabajador ? 'Editar Trabajador' : 'Registrar Nuevo Trabajador'}
              </h3>
              <button
                onClick={() => setIsModalTrabajadorOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitTrabajador} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">DNI (8 dígitos) *</label>
                <input
                  type="text"
                  maxLength={8}
                  placeholder="Ej: 10000001"
                  value={formTrabDni}
                  onChange={(e) => setFormTrabDni(e.target.value.replace(/\D/g, ''))}
                  required
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Nombre Completo *</label>
                <input
                  type="text"
                  placeholder="Ej: Juan Pérez Quispe"
                  value={formTrabNombre}
                  onChange={(e) => setFormTrabNombre(e.target.value)}
                  required
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Cargo *</label>
                <input
                  type="text"
                  placeholder="Ej: Especialista en Tesorería"
                  value={formTrabCargo}
                  onChange={(e) => setFormTrabCargo(e.target.value)}
                  required
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Oficina Asignada *</label>
                <select
                  value={formTrabOficinaId}
                  onChange={(e) => setFormTrabOficinaId(Number(e.target.value))}
                  required
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                >
                  <option value="">Seleccione oficina...</option>
                  {oficinas.map((of) => (
                    <option key={of.id} value={of.id}>
                      {of.sigla} - {of.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalTrabajadorOpen(false)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#B91C1C] hover:bg-red-800 text-white rounded-lg font-bold"
                >
                  {editingTrabajador ? 'Guardar Cambios' : 'Registrar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Registrar/Editar Oficina */}
      {isModalOficinaOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-white rounded-xl shadow-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h3 className="text-sm font-bold text-slate-800">
                {editingOficina ? 'Editar Oficina' : 'Nueva Oficina'}
              </h3>
              <button
                onClick={() => setIsModalOficinaOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitOficina} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Código de Oficina *</label>
                <input
                  type="text"
                  placeholder="Ej: OF-TES-01"
                  value={formOfCodigo}
                  onChange={(e) => setFormOfCodigo(e.target.value.toUpperCase())}
                  required
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Nombre de la Oficina *</label>
                <input
                  type="text"
                  placeholder="Ej: Subgerencia de Tesorería"
                  value={formOfNombre}
                  onChange={(e) => setFormOfNombre(e.target.value)}
                  required
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Sigla *</label>
                <input
                  type="text"
                  placeholder="Ej: TES"
                  value={formOfSigla}
                  onChange={(e) => setFormOfSigla(e.target.value.toUpperCase())}
                  required
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white uppercase font-bold"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOficinaOpen(false)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#B91C1C] hover:bg-red-800 text-white rounded-lg font-bold"
                >
                  {editingOficina ? 'Guardar Cambios' : 'Crear Oficina'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OficinasTrabajadoresPage;
