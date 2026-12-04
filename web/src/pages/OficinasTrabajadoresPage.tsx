import React, { useState, useEffect, useRef, useMemo } from 'react';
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
  ArchiveX,
  CheckCircle2,
  Lock,
} from 'lucide-react';
import apiClient from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import type { ApiResponse, Oficina, Trabajador, Bien, ActaTrabajadorData, PaginationMeta } from '../types';
import TablePagination from '../components/TablePagination';
import exportService from '../utils/exportService';

export const OficinasTrabajadoresPage: React.FC = () => {
  const { isAdmin } = useAuth();
  // Tabs: 'trabajadores' | 'oficinas'
  const [activeTab, setActiveTab] = useState<'trabajadores' | 'oficinas'>('trabajadores');

  // Catálogo completo de oficinas para selects de modales, filtros y autogeneración
  const [oficinasCatalog, setOficinasCatalog] = useState<Oficina[]>([]);

  // Datos paginados de Trabajadores
  const [trabajadores, setTrabajadores] = useState<Trabajador[]>([]);
  const [pageTrabajadores, setPageTrabajadores] = useState(1);
  const [paginationTrabajadores, setPaginationTrabajadores] = useState<PaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 10,
    total: 0,
  });
  const [loading, setLoading] = useState(true);

  // Filtros Trabajadores
  const [filterEstadoTrabajador, setFilterEstadoTrabajador] = useState<'ACTIVOS' | 'BAJAS' | 'TODOS'>('ACTIVOS');
  const [searchTrabajador, setSearchTrabajador] = useState('');
  const [filterOficina, setFilterOficina] = useState<string>('TODOS');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Modales de Baja de Trabajador
  const [bajaTrabajadorModal, setBajaTrabajadorModal] = useState<Trabajador | null>(null);
  const [motivoBajaTrabajador, setMotivoBajaTrabajador] = useState('');
  const [bajaTrabajadorLoading, setBajaTrabajadorLoading] = useState(false);
  const [bajaTrabajadorError, setBajaTrabajadorError] = useState<string | null>(null);
  const [bajaTrabajadorSuccess, setBajaTrabajadorSuccess] = useState<string | null>(null);

  // Datos paginados de Oficinas
  const [oficinas, setOficinas] = useState<Oficina[]>([]);
  const [pageOficinas, setPageOficinas] = useState(1);
  const [searchOficina, setSearchOficina] = useState('');
  const [paginationOficinas, setPaginationOficinas] = useState<PaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 10,
    total: 0,
  });
  const [loadingOficinas, setLoadingOficinas] = useState(false);
  const debounceOficinaRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
  const [formTrabGerencia, setFormTrabGerencia] = useState('');
  const [formTrabOficinaId, setFormTrabOficinaId] = useState<number | ''>('');
  const [trabSubmitting, setTrabSubmitting] = useState(false);
  const [trabFormError, setTrabFormError] = useState<string | null>(null);

  const [formOfCodigo, setFormOfCodigo] = useState('');
  const [formOfNombre, setFormOfNombre] = useState('');
  const [formOfSigla, setFormOfSigla] = useState('');
  const [formOfGerencia, setFormOfGerencia] = useState('');
  const [formOfSubgerencia, setFormOfSubgerencia] = useState('');
  const [siglaManual, setSiglaManual] = useState(false);
  const [codigoManual, setCodigoManual] = useState(false);
  const [ofSubmitting, setOfSubmitting] = useState(false);
  const [ofFormError, setOfFormError] = useState<string | null>(null);

  const extractApiError = (err: any, fallback: string): string => {
    const data = err?.response?.data;
    if (data?.errors && typeof data.errors === 'object') {
      const details = Object.values(data.errors)
        .flat()
        .filter((m): m is string => typeof m === 'string' && m.trim().length > 0);
      if (details.length > 0) {
        return details.join(' · ');
      }
    }
    return data?.message || fallback;
  };

  // Agrupar oficinas por Gerencia / Órgano Principal para cascada de Trabajador
  const allOficinasForSelect = oficinasCatalog.length > 0 ? oficinasCatalog : oficinas;

  const trabGerenciasMap = useMemo(() => {
    const map = new Map<string, Oficina[]>();
    allOficinasForSelect.forEach((of) => {
      const gKey = (of.gerencia || of.nombre).trim();
      if (!map.has(gKey)) {
        map.set(gKey, []);
      }
      map.get(gKey)!.push(of);
    });
    return map;
  }, [allOficinasForSelect]);

  const listaTrabGerencias = useMemo(() => {
    return Array.from(trabGerenciasMap.keys());
  }, [trabGerenciasMap]);

  const trabSubunidades = useMemo(() => {
    if (!formTrabGerencia) return [];
    const list = trabGerenciasMap.get(formTrabGerencia) || [];
    return [...list].sort((a, b) => {
      const aIsMain = !a.subgerencia || a.subgerencia.trim() === '' || a.nombre === a.gerencia;
      const bIsMain = !b.subgerencia || b.subgerencia.trim() === '' || b.nombre === b.gerencia;
      if (aIsMain && !bIsMain) return -1;
      if (!aIsMain && bIsMain) return 1;
      return a.nombre.localeCompare(b.nombre);
    });
  }, [formTrabGerencia, trabGerenciasMap]);

  const handleTrabGerenciaChange = (nuevaGerencia: string) => {
    setFormTrabGerencia(nuevaGerencia);
    if (!nuevaGerencia) {
      setFormTrabOficinaId('');
      return;
    }
    const subs = trabGerenciasMap.get(nuevaGerencia) || [];
    if (subs.length === 1) {
      setFormTrabOficinaId(subs[0].id);
    } else if (subs.length > 1) {
      const exists = subs.find((o) => Number(o.id) === Number(formTrabOficinaId));
      if (exists) {
        setFormTrabOficinaId(exists.id);
      } else {
        const main =
          subs.find((o) => !o.subgerencia || o.subgerencia.trim() === '' || o.nombre === o.gerencia) ||
          subs[0];
        setFormTrabOficinaId(main.id);
      }
    } else {
      setFormTrabOficinaId('');
    }
  };

  // Helper para generar Sigla institucional automática
  const generarSiglaOficina = (nombre: string): string => {
    if (!nombre.trim()) return '';
    const limpio = nombre
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase();

    const todasPalabras = limpio.match(/[A-Z0-9]+/g) || [];
    if (todasPalabras.length === 0) return '';

    const conectores = new Set([
      'DE', 'DEL', 'LA', 'LAS', 'LOS', 'EL', 'Y', 'E', 'EN', 'PARA', 'POR', 'CON', 'A', 'AL'
    ]);

    const prefijosGenericos = new Set([
      'GERENCIA', 'SUBGERENCIA', 'OFICINA', 'AREA', 'UNIDAD', 'DEPARTAMENTO',
      'DIRECCION', 'DESPACHO', 'DIVISION', 'JEFATURA'
    ]);

    let palabrasSinConectores = todasPalabras.filter((w) => !conectores.has(w));
    if (palabrasSinConectores.length === 0) {
      palabrasSinConectores = todasPalabras;
    }

    const palabrasUtiles = palabrasSinConectores.filter((w) => !prefijosGenericos.has(w));
    const palabrasFinales = palabrasUtiles.length > 0 ? palabrasUtiles : palabrasSinConectores;

    if (palabrasFinales.length === 1) {
      return palabrasFinales[0].slice(0, 3);
    }
    return palabrasFinales.slice(0, 4).map((w) => w[0]).join('');
  };

  // Helper para calcular el siguiente correlativo libre
  const calcularSiguienteCodigo = (sigla: string, oficinasList: Oficina[], ignorarId?: number): string => {
    const s = sigla.trim().toUpperCase();
    if (!s) return '';

    const regex = new RegExp(`^OF-${s}-(\\d+)$`, 'i');
    const usados = new Set<number>();

    for (const of of oficinasList) {
      if (ignorarId && of.id === ignorarId) continue;
      if (of.codigo) {
        const match = of.codigo.match(regex);
        if (match) {
          usados.add(parseInt(match[1], 10));
        }
      }
    }

    let correlativo = 1;
    while (usados.has(correlativo)) {
      correlativo++;
    }

    return `OF-${s}-${String(correlativo).padStart(2, '0')}`;
  };

  const handleNombreOficinaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setFormOfNombre(val);

    if (!editingOficina) {
      let currentSigla = formOfSigla;
      if (!siglaManual) {
        currentSigla = generarSiglaOficina(val);
        setFormOfSigla(currentSigla);
      }

      if (!codigoManual) {
        const nuevoCodigo = calcularSiguienteCodigo(currentSigla, oficinasCatalog.length > 0 ? oficinasCatalog : oficinas);
        setFormOfCodigo(nuevoCodigo);
      }
    }
  };

  const handleSiglaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.toUpperCase();
    setFormOfSigla(val);
    setSiglaManual(true);

    if (!codigoManual) {
      const nuevoCodigo = calcularSiguienteCodigo(val, oficinasCatalog.length > 0 ? oficinasCatalog : oficinas, editingOficina?.id);
      setFormOfCodigo(nuevoCodigo);
    }
  };

  const handleCodigoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormOfCodigo(e.target.value.toUpperCase());
    setCodigoManual(true);
  };

  // Cargar datos
  useEffect(() => {
    fetchOficinasCatalog();
    fetchOficinas(1);
    fetchTrabajadores(1);
  }, []);

  const fetchOficinasCatalog = async () => {
    try {
      const res = await apiClient.get<ApiResponse<Oficina[]>>('/oficinas', {
        params: { _t: Date.now() },
      });
      if (res.data.success && Array.isArray(res.data.data)) {
        setOficinasCatalog(res.data.data);
      }
    } catch {}
  };

  const fetchOficinas = async (page = 1, search?: string) => {
    try {
      setLoadingOficinas(true);
      const params: Record<string, any> = {
        page,
        per_page: 10,
        _t: Date.now(),
      };
      const s = search !== undefined ? search : searchOficina;
      if (s.trim()) params.search = s.trim();

      const res = await apiClient.get<ApiResponse<{ items: Oficina[]; meta: PaginationMeta }>>('/oficinas', { params });
      if (res.data.success && res.data.data) {
        if (res.data.data.items) {
          setOficinas(res.data.data.items);
          if (res.data.data.meta) {
            setPaginationOficinas(res.data.data.meta);
          }
        } else if (Array.isArray(res.data.data)) {
          setOficinas(res.data.data);
        }
      }
    } catch {
    } finally {
      setLoadingOficinas(false);
    }
  };

  const fetchTrabajadores = async (page = 1, search?: string, ofId?: string, estado?: string) => {
    try {
      setLoading(true);
      const params: Record<string, any> = {
        page,
        per_page: 10,
        estado: estado !== undefined ? estado : filterEstadoTrabajador,
        _t: Date.now(),
      };
      const s = search !== undefined ? search : searchTrabajador;
      const o = ofId !== undefined ? ofId : filterOficina;

      if (s.trim()) params.search = s.trim();
      if (o !== 'TODOS') params.oficina_id = o;

      const res = await apiClient.get<ApiResponse<{ items: Trabajador[]; meta: PaginationMeta }>>('/trabajadores', { params });
      if (res.data.success && res.data.data) {
        if (res.data.data.items) {
          setTrabajadores(res.data.data.items);
          if (res.data.data.meta) {
            setPaginationTrabajadores(res.data.data.meta);
          }
        } else if (Array.isArray(res.data.data)) {
          setTrabajadores(res.data.data);
        }
      }
    } catch {
    } finally {
      setLoading(false);
    }
  };

  const handleOpenBajaTrabajadorModal = (t: Trabajador) => {
    setBajaTrabajadorModal(t);
    setMotivoBajaTrabajador('');
    setBajaTrabajadorError(null);
  };

  const handleConfirmBajaTrabajador = async () => {
    if (!bajaTrabajadorModal) return;
    if (motivoBajaTrabajador.trim().length < 5) {
      setBajaTrabajadorError('El motivo de retiro debe tener al menos 5 caracteres.');
      return;
    }

    try {
      setBajaTrabajadorLoading(true);
      setBajaTrabajadorError(null);
      const res = await apiClient.patch<ApiResponse<Trabajador>>(`/trabajadores/${bajaTrabajadorModal.id}/baja`, {
        motivo_baja: motivoBajaTrabajador.trim(),
      });

      if (res.data.success) {
        setBajaTrabajadorSuccess(`El trabajador ${bajaTrabajadorModal.nombre_completo} fue cesado / dado de baja exitosamente.`);
        setBajaTrabajadorModal(null);
        fetchTrabajadores(pageTrabajadores);
        fetchOficinas(pageOficinas);
        setTimeout(() => setBajaTrabajadorSuccess(null), 4000);
      } else {
        setBajaTrabajadorError(res.data.message || 'Error al procesar la baja del trabajador.');
      }
    } catch (err: any) {
      setBajaTrabajadorError(err.response?.data?.message || 'Error al procesar la baja del trabajador.');
    } finally {
      setBajaTrabajadorLoading(false);
    }
  };

  const handleSearchChange = (val: string) => {
    setSearchTrabajador(val);
    setPageTrabajadores(1);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      fetchTrabajadores(1, val, filterOficina);
    }, 300);
  };

  const handleOficinaFilterChange = (val: string) => {
    setFilterOficina(val);
    setPageTrabajadores(1);
    fetchTrabajadores(1, searchTrabajador, val);
  };

  const handleSearchOficinaChange = (val: string) => {
    setSearchOficina(val);
    setPageOficinas(1);
    if (debounceOficinaRef.current) clearTimeout(debounceOficinaRef.current);
    debounceOficinaRef.current = setTimeout(() => {
      fetchOficinas(1, val);
    }, 300);
  };

  // Abrir Drawer y cargar kit del trabajador
  const handleOpenDrawer = async (t: Trabajador) => {
    setSelectedTrabajador(t);
    try {
      setLoadingKit(true);
      const res = await apiClient.get<ApiResponse<{ bienes: Bien[] } | Bien[]>>(`/kits/trabajador/${t.id}`, {
        params: { _t: Date.now() },
      });
      if (res.data.success && res.data.data) {
        const rawData: any = res.data.data;
        const bienesArray = Array.isArray(rawData)
          ? rawData
          : Array.isArray(rawData.bienes)
          ? rawData.bienes
          : [];
        setTrabajadorBienes(bienesArray);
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
    setTrabFormError(null);
    if (!formTrabDni.trim() || !formTrabNombre.trim() || !formTrabCargo.trim() || !formTrabOficinaId) {
      setTrabFormError('Por favor complete todos los campos obligatorios, incluyendo la oficina asignada.');
      return;
    }

    try {
      setTrabSubmitting(true);
      const payload = {
        dni: formTrabDni.trim(),
        nombre_completo: formTrabNombre.trim(),
        cargo: formTrabCargo.trim(),
        oficina_id: Number(formTrabOficinaId),
      };

      const res = editingTrabajador
        ? await apiClient.put<ApiResponse<Trabajador>>(`/trabajadores/${editingTrabajador.id}`, payload)
        : await apiClient.post<ApiResponse<Trabajador>>('/trabajadores', payload);

      if (!res.data.success) {
        setTrabFormError(res.data.message || 'No se pudo guardar el trabajador.');
        return;
      }

      const savedTrabajador = res.data.data;
      if (selectedTrabajador && savedTrabajador && selectedTrabajador.id === savedTrabajador.id) {
        setSelectedTrabajador(savedTrabajador);
      }

      setBajaTrabajadorSuccess(
        editingTrabajador
          ? `Trabajador ${savedTrabajador?.nombre_completo || payload.nombre_completo} actualizado exitosamente.`
          : `Trabajador ${savedTrabajador?.nombre_completo || payload.nombre_completo} registrado exitosamente.`
      );
      setTimeout(() => setBajaTrabajadorSuccess(null), 4000);

      setIsModalTrabajadorOpen(false);
      setEditingTrabajador(null);
      fetchTrabajadores(pageTrabajadores);
      fetchOficinas(pageOficinas);
      fetchOficinasCatalog();
    } catch (err: any) {
      setTrabFormError(extractApiError(err, 'Error al guardar trabajador.'));
    } finally {
      setTrabSubmitting(false);
    }
  };

  // Submit Oficina (Crear o Editar)
  const handleSubmitOficina = async (e: React.FormEvent) => {
    e.preventDefault();
    setOfFormError(null);
    if (!formOfCodigo.trim() || !formOfNombre.trim() || !formOfSigla.trim()) {
      setOfFormError('Por favor complete todos los campos obligatorios de la oficina.');
      return;
    }

    try {
      setOfSubmitting(true);
      const payload = {
        codigo: formOfCodigo.trim().toUpperCase(),
        nombre: formOfNombre.trim(),
        sigla: formOfSigla.trim().toUpperCase(),
        gerencia: formOfGerencia.trim() || null,
        subgerencia: formOfSubgerencia.trim() || null,
      };

      const res = editingOficina
        ? await apiClient.put<ApiResponse<Oficina>>(`/oficinas/${editingOficina.id}`, payload)
        : await apiClient.post<ApiResponse<Oficina>>('/oficinas', payload);

      if (!res.data.success) {
        setOfFormError(res.data.message || 'No se pudo guardar la oficina.');
        return;
      }

      setIsModalOficinaOpen(false);
      setEditingOficina(null);
      fetchOficinas(pageOficinas);
      fetchOficinasCatalog();
    } catch (err: any) {
      setOfFormError(extractApiError(err, 'Error al guardar oficina.'));
    } finally {
      setOfSubmitting(false);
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
            <span>Trabajadores / Custodios ({paginationTrabajadores.total || trabajadores.length})</span>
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
            <span>Oficinas y Gerencias ({paginationOficinas.total || oficinas.length})</span>
          </button>
        </div>

        {/* Botón Rojo Contextual (solo Administrador) */}
        {isAdmin && (
          <div>
            {activeTab === 'trabajadores' ? (
              <button
                onClick={() => {
                  const firstOf = allOficinasForSelect[0];
                  setEditingTrabajador(null);
                  setFormTrabDni('');
                  setFormTrabNombre('');
                  setFormTrabCargo('');
                  setFormTrabGerencia(firstOf ? (firstOf.gerencia || firstOf.nombre).trim() : '');
                  setFormTrabOficinaId(firstOf?.id || '');
                  setTrabFormError(null);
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
                  setFormOfNombre('');
                  setFormOfSigla('');
                  setFormOfCodigo('');
                  setFormOfGerencia('');
                  setFormOfSubgerencia('');
                  setSiglaManual(false);
                  setCodigoManual(false);
                  setOfFormError(null);
                  setIsModalOficinaOpen(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-[#B91C1C] hover:bg-red-800 text-white text-xs font-bold rounded-lg shadow-sm transition-colors"
              >
                <Plus size={15} />
                <span>Nueva Oficina</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* 2. TAB TRABAJADORES */}
      {activeTab === 'trabajadores' && (
        <div className="space-y-4">
          {/* Barra de Filtros y Segmented Control */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            {/* Segmented Filter: Activos | Cesados / Baja | Todos */}
            <div className="inline-flex p-1 bg-slate-200/80 rounded-xl border border-slate-300/70 shadow-inner shrink-0 w-fit">
              <button
                type="button"
                onClick={() => {
                  setFilterEstadoTrabajador('ACTIVOS');
                  setPageTrabajadores(1);
                  fetchTrabajadores(1, searchTrabajador, filterOficina, 'ACTIVOS');
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  filterEstadoTrabajador === 'ACTIVOS'
                    ? 'bg-white text-slate-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Activos
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilterEstadoTrabajador('BAJAS');
                  setPageTrabajadores(1);
                  fetchTrabajadores(1, searchTrabajador, filterOficina, 'BAJAS');
                }}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  filterEstadoTrabajador === 'BAJAS'
                    ? 'bg-red-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-red-700'
                }`}
              >
                <ArchiveX size={13} />
                <span>Cesados / Baja</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilterEstadoTrabajador('TODOS');
                  setPageTrabajadores(1);
                  fetchTrabajadores(1, searchTrabajador, filterOficina, 'TODOS');
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  filterEstadoTrabajador === 'TODOS'
                    ? 'bg-white text-slate-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Todos
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3 flex-1 justify-end">
              <div className="relative flex-1 w-full max-w-xs">
                <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar por nombre, cargo o DNI..."
                  value={searchTrabajador}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-red-500"
                />
              </div>

              <div className="w-full sm:w-56">
                <select
                  value={filterOficina}
                  onChange={(e) => handleOficinaFilterChange(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-500"
                >
                  <option value="TODOS">Todas las oficinas</option>
                  {(oficinasCatalog.length > 0 ? oficinasCatalog : oficinas).map((of) => (
                    <option key={of.id} value={of.id}>
                      {of.sigla} - {of.nombre}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {bajaTrabajadorSuccess && (
            <div className="flex items-center gap-2 px-4 py-2 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold animate-fade-in shadow-sm">
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
              <span>{bajaTrabajadorSuccess}</span>
            </div>
          )}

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
                      const isCesado = t.activo === false;

                      return (
                        <tr
                          key={t.id}
                          className={`hover:bg-slate-50/80 transition-colors ${
                            isCesado ? 'bg-red-50/20' : ''
                          }`}
                        >
                          {/* Trabajador con Avatar */}
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <div className={`w-9 h-9 rounded-full ${
                                isCesado ? 'bg-slate-500' : 'bg-[#1E3A8A]'
                              } text-white flex items-center justify-center font-bold text-xs tracking-wider shrink-0 shadow-sm`}>
                                {getInitials(t.nombre_completo)}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <p className="font-bold text-slate-900">{t.nombre_completo}</p>
                                  {isCesado && (
                                    <span className="shrink-0 inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-black bg-red-100 text-red-700 border border-red-300">
                                      CESADO / BAJA
                                    </span>
                                  )}
                                </div>
                                <p className="font-mono text-[11px] text-slate-500">
                                  DNI: {t.dni}
                                </p>
                                {isCesado && (
                                  <p className="text-[10px] text-red-600 mt-0.5 truncate max-w-xs" title={t.motivo_baja || ''}>
                                    <span className="font-semibold">Baja:</span> {t.fecha_baja ? new Date(t.fecha_baja).toLocaleDateString('es-PE') : 'S/F'} · {t.motivo_baja || 'Sin motivo'}
                                  </p>
                                )}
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
                              {totalBienes} bienes activos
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

                              {/* Botón Rápido PDF (solo activos con bienes) */}
                              {!isCesado && (
                                <button
                                  onClick={() => handleDescargarActa(t)}
                                  title="Descargar Acta de Cargo (PDF)"
                                  className="p-1.5 bg-red-50 hover:bg-red-100 text-[#B91C1C] rounded-md transition-colors"
                                >
                                  <FileDown size={14} />
                                </button>
                              )}

                              {/* Botón Editar (solo Administrador) */}
                              {isAdmin && (
                                <button
                                  onClick={() => {
                                    const resolvedOfId = t.oficina_id ?? t.oficina?.id ?? '';
                                    const matchedOf =
                                      (resolvedOfId
                                        ? allOficinasForSelect.find((o) => Number(o.id) === Number(resolvedOfId))
                                        : undefined) || t.oficina;
                                    setEditingTrabajador(t);
                                    setFormTrabDni(t.dni);
                                    setFormTrabNombre(t.nombre_completo);
                                    setFormTrabCargo(t.cargo);
                                    setFormTrabGerencia(
                                      matchedOf ? (matchedOf.gerencia || matchedOf.nombre).trim() : ''
                                    );
                                    setFormTrabOficinaId(resolvedOfId ? Number(resolvedOfId) : '');
                                    setTrabFormError(null);
                                    setIsModalTrabajadorOpen(true);
                                  }}
                                  title="Editar trabajador"
                                  className="p-1.5 hover:bg-slate-100 text-slate-500 hover:text-slate-800 rounded-md transition-colors"
                                >
                                  <Edit2 size={13} />
                                </button>
                              )}

                              {/* Botón Dar de Baja / Cese (solo Administrador, si está activo) */}
                              {isAdmin && !isCesado && (
                                <button
                                  onClick={() => handleOpenBajaTrabajadorModal(t)}
                                  title="Dar de baja / cesar trabajador"
                                  className="p-1.5 hover:bg-red-50 text-slate-400 hover:text-red-600 rounded-md transition-colors"
                                >
                                  <ArchiveX size={14} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              currentPage={paginationTrabajadores.current_page}
              lastPage={paginationTrabajadores.last_page}
              total={paginationTrabajadores.total}
              perPage={10}
              from={paginationTrabajadores.from}
              to={paginationTrabajadores.to}
              onPageChange={(p) => {
                setPageTrabajadores(p);
                fetchTrabajadores(p);
              }}
              itemLabel="trabajadores"
            />
          </div>
        </div>
      )}

      {/* 3. TAB OFICINAS */}
      {activeTab === 'oficinas' && (
        <div className="space-y-4">
          {/* Barra de Filtros Oficinas */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row items-center gap-3">
            <div className="relative flex-1 w-full">
              <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar por código, nombre o sigla de oficina..."
                value={searchOficina}
                onChange={(e) => handleSearchOficinaChange(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-red-500"
              />
            </div>
          </div>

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
                    {isAdmin && <th className="py-3 px-4 text-center">Acciones</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingOficinas ? (
                    <tr>
                      <td colSpan={isAdmin ? 7 : 6} className="py-12 text-center text-slate-400">
                        Cargando oficinas...
                      </td>
                    </tr>
                  ) : oficinas.length === 0 ? (
                    <tr>
                      <td colSpan={isAdmin ? 7 : 6} className="py-12 text-center text-slate-400">
                        No se encontraron oficinas registradas.
                      </td>
                    </tr>
                  ) : (
                    oficinas.map((of) => (
                      <tr key={of.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-slate-800">{of.codigo}</td>
                        <td className="py-3 px-4 font-bold text-blue-700 bg-blue-50/50 w-fit rounded">
                          {of.sigla}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-800">
                          <div>{of.nombre}</div>
                          {(of.gerencia || of.subgerencia) && (
                            <div className="text-[11px] text-slate-400 font-normal mt-0.5 flex flex-wrap items-center gap-1">
                              {of.gerencia && <span className="text-slate-600 font-medium">{of.gerencia}</span>}
                              {of.gerencia && of.subgerencia && <span className="text-slate-300">·</span>}
                              {of.subgerencia && <span className="text-slate-500">{of.subgerencia}</span>}
                            </div>
                          )}
                        </td>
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
                        {isAdmin && (
                          <td className="py-3 px-4 text-center">
                            <button
                              onClick={() => {
                                setEditingOficina(of);
                                setFormOfNombre(of.nombre);
                                setFormOfSigla(of.sigla);
                                setFormOfCodigo(of.codigo);
                                setFormOfGerencia(of.gerencia || '');
                                setFormOfSubgerencia(of.subgerencia || '');
                                setSiglaManual(true);
                                setCodigoManual(true);
                                setOfFormError(null);
                                setIsModalOficinaOpen(true);
                              }}
                              className="p-1.5 hover:bg-slate-100 text-slate-500 hover:text-slate-800 rounded-md transition-colors"
                            >
                              <Edit2 size={14} />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <TablePagination
              currentPage={paginationOficinas.current_page}
              lastPage={paginationOficinas.last_page}
              total={paginationOficinas.total}
              perPage={10}
              from={paginationOficinas.from}
              to={paginationOficinas.to}
              onPageChange={(p) => {
                setPageOficinas(p);
                fetchOficinas(p);
              }}
              itemLabel="oficinas"
            />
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
              {trabFormError && (
                <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs font-medium">
                  {trabFormError}
                </div>
              )}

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
                <label className="block text-slate-600 font-semibold mb-1">
                  Gerencia / Órgano Principal *
                </label>
                <select
                  value={formTrabGerencia}
                  onChange={(e) => handleTrabGerenciaChange(e.target.value)}
                  required
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                >
                  <option value="">Seleccione gerencia...</option>
                  {listaTrabGerencias.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">
                  Subgerencia / Oficina Asignada *
                </label>
                {trabSubunidades.length === 1 ? (
                  <div className="px-3 py-1.5 border border-emerald-200 rounded-lg bg-emerald-50 text-emerald-800 text-xs flex flex-col justify-center min-h-[34px]">
                    <span className="font-semibold truncate">
                      {trabSubunidades[0].nombre} ({trabSubunidades[0].sigla})
                    </span>
                    <span className="text-[10px] text-emerald-600">
                      Despacho único · Sigla: {trabSubunidades[0].sigla}
                    </span>
                  </div>
                ) : (
                  <select
                    value={formTrabOficinaId}
                    onChange={(e) =>
                      setFormTrabOficinaId(e.target.value ? Number(e.target.value) : '')
                    }
                    required
                    disabled={trabSubunidades.length === 0}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    <option value="">Seleccione oficina...</option>
                    {trabSubunidades.map((sub) => {
                      const isMain =
                        !sub.subgerencia || sub.subgerencia.trim() === '' || sub.nombre === sub.gerencia;
                      const label = isMain
                        ? `Despacho Principal (${sub.gerencia || sub.nombre}) [${sub.sigla}]`
                        : `${sub.subgerencia || sub.nombre} [${sub.sigla}]`;
                      return (
                        <option key={sub.id} value={sub.id}>
                          {label}
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={trabSubmitting}
                  onClick={() => setIsModalTrabajadorOpen(false)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={trabSubmitting}
                  className="px-4 py-1.5 bg-[#B91C1C] hover:bg-red-800 text-white rounded-lg font-bold disabled:opacity-50"
                >
                  {trabSubmitting
                    ? 'Guardando...'
                    : editingTrabajador
                    ? 'Guardar Cambios'
                    : 'Registrar'}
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
              {ofFormError && (
                <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs font-medium">
                  {ofFormError}
                </div>
              )}

              {/* PRIMER CAMPO: Nombre de la Gerencia / Oficina */}
              <div>
                <label className="block text-slate-600 font-semibold mb-1">
                  Nombre de la Gerencia / Oficina *
                </label>
                <input
                  type="text"
                  autoFocus
                  placeholder="Ej. Oficina de Agua o Subgerencia de Tesorería"
                  value={formOfNombre}
                  onChange={handleNombreOficinaChange}
                  required
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                />
              </div>

              {/* Campos opcionales: Gerencia y Subgerencia */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">
                    Gerencia <span className="text-[10px] text-slate-400 font-normal">(Opcional)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. GERENCIA DE TECNOLOGÍAS DE LA INFORMACIÓN"
                    value={formOfGerencia}
                    onChange={(e) => setFormOfGerencia(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white uppercase text-[11px]"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1">
                    Subgerencia <span className="text-[10px] text-slate-400 font-normal">(Opcional)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. SUBGERENCIA DE SISTEMAS"
                    value={formOfSubgerencia}
                    onChange={(e) => setFormOfSubgerencia(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white uppercase text-[11px]"
                  />
                </div>
              </div>

              {/* Debajo en 2 columnas: Sigla y Código */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-slate-600 font-semibold">Sigla *</label>
                    <span className="text-[10px] text-slate-400 font-normal">Automática · Editable</span>
                  </div>
                  <input
                    type="text"
                    placeholder="Ej: AGU"
                    value={formOfSigla}
                    onChange={handleSiglaChange}
                    required
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white uppercase font-bold"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-slate-600 font-semibold">Código *</label>
                    <span className="text-[10px] text-slate-400 font-normal">Automático · Editable</span>
                  </div>
                  <input
                    type="text"
                    placeholder="Ej: OF-AGU-01"
                    value={formOfCodigo}
                    onChange={handleCodigoChange}
                    required
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white font-mono uppercase"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={ofSubmitting}
                  onClick={() => setIsModalOficinaOpen(false)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={ofSubmitting}
                  className="px-4 py-1.5 bg-[#B91C1C] hover:bg-red-800 text-white rounded-lg font-bold disabled:opacity-50"
                >
                  {ofSubmitting
                    ? 'Guardando...'
                    : editingOficina
                    ? 'Guardar Cambios'
                    : 'Crear Oficina'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Baja / Cese de Trabajador con CANDADO PATRIMONIAL */}
      {bajaTrabajadorModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-white rounded-xl shadow-2xl border border-red-200 p-6 my-8 animate-scale-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-red-100 text-red-700 flex items-center justify-center">
                  <ArchiveX size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Baja / Cese Laboral de Trabajador
                  </h3>
                  <p className="text-[11px] text-slate-500 font-mono">
                    {bajaTrabajadorModal.nombre_completo} · DNI {bajaTrabajadorModal.dni}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setBajaTrabajadorModal(null)}
                disabled={bajaTrabajadorLoading}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            {/* CANDADO PATRIMONIAL SI BIENES_COUNT > 0 */}
            {(bajaTrabajadorModal.bienes_count || 0) > 0 ? (
              <div className="space-y-4">
                <div className="bg-red-50 border-2 border-red-300 rounded-xl p-4 text-red-900 space-y-2">
                  <div className="flex items-center gap-2 text-red-700 font-bold text-xs uppercase tracking-wider">
                    <Lock size={16} />
                    <span>Bloqueo de Seguridad: Candado Patrimonial Activo</span>
                  </div>
                  <p className="text-xs font-semibold text-red-800">
                    No se puede dar de baja al trabajador porque tiene{' '}
                    <span className="font-black text-red-900 underline text-sm">
                      {bajaTrabajadorModal.bienes_count} bien(es) patrimonial(es) activo(s)
                    </span>{' '}
                    a su cargo. Reasigne o dé de baja esos bienes primero.
                  </p>
                  <p className="text-[11px] text-red-700 leading-relaxed">
                    Por normativa de auditoría y control de inventario, todos los equipos en custodia deben ser reasignados a otro custodio o dados de baja patrimonial individual antes de registrar el cese laboral.
                  </p>
                </div>

                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-800">Kit de Bienes del Trabajador</p>
                    <p className="text-[11px] text-slate-500">
                      Revise los bienes asignados para iniciar su reasignación o retiro
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const t = bajaTrabajadorModal;
                      setBajaTrabajadorModal(null);
                      handleOpenDrawer(t);
                    }}
                    className="px-3.5 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
                  >
                    <Layers size={14} />
                    <span>Ver Kit para reasignar</span>
                  </button>
                </div>

                <div className="pt-3 border-t border-slate-200 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setBajaTrabajadorModal(null)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
                  >
                    Entendido, cerrar
                  </button>
                </div>
              </div>
            ) : (
              /* FORMULARIO DE BAJA SI BIENES_COUNT === 0 */
              <div className="space-y-4">
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-emerald-900 text-xs flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                  <p className="text-[11px] text-emerald-800">
                    El trabajador tiene <strong>0 bienes patrimoniales a su cargo</strong>. Puede proceder con el registro formal de cese.
                  </p>
                </div>

                {/* Chips de Motivos Frecuentes */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    Motivos de Cese (selección rápida):
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'Renuncia voluntaria',
                      'Término de contrato',
                      'Rotación / Traslado',
                      'Cese definitivo',
                    ].map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setMotivoBajaTrabajador(chip)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                          motivoBajaTrabajador === chip
                            ? 'bg-red-600 text-white border-red-600 shadow-sm'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Textarea Obligatorio */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Motivo de retiro / cese <span className="text-red-600">*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={motivoBajaTrabajador}
                    onChange={(e) => setMotivoBajaTrabajador(e.target.value)}
                    placeholder="Especifique el motivo documentado del cese o baja (mínimo 5 caracteres)..."
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600 transition-all"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                    <span>Mínimo 5 caracteres</span>
                    <span>{motivoBajaTrabajador.trim().length} / 500</span>
                  </div>
                </div>

                {bajaTrabajadorError && (
                  <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs font-medium">
                    {bajaTrabajadorError}
                  </div>
                )}

                <div className="pt-3 border-t border-slate-200 flex justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setBajaTrabajadorModal(null)}
                    disabled={bajaTrabajadorLoading}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmBajaTrabajador}
                    disabled={bajaTrabajadorLoading || motivoBajaTrabajador.trim().length < 5}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-sm transition-colors flex items-center gap-1.5"
                  >
                    {bajaTrabajadorLoading ? (
                      <span>Procesando...</span>
                    ) : (
                      <>
                        <ArchiveX size={15} />
                        <span>Confirmar Baja de Trabajador</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default OficinasTrabajadoresPage;
