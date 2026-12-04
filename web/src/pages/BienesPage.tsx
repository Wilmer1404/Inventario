import React, { useState, useEffect, useRef, useMemo } from 'react';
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
  ArchiveX,
  AlertTriangle,
  CheckCircle2,
  Camera,
  ZoomIn,
  Cpu,
  UserCheck,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import apiClient, { getBienesRegistradores } from '../services/apiClient';
import type {
  ApiResponse,
  Bien,
  Oficina,
  Trabajador,
  RegistradorResumen,
  PaginationMeta,
  EstadoConservacion,
} from '../types';
import TablePagination from '../components/TablePagination';
import exportService from '../utils/exportService';
import { compressImageFile } from '../utils/imageCompressor';
import { EtiquetaTermicaModal } from '../components/EtiquetaTermicaModal';
import {
  CATEGORIAS_PRINCIPALES,
  getSubcategorias,
  formatCategoria,
  CPU_PROCESADORES,
  CPU_MEMORIAS_RAM,
  CPU_ALMACENAMIENTO_CATALOGO,
  isComputoSpecSelection,
  extractAlmacenamientoSpecs,
  formatEspecificacionesCpu,
  getBienDisplayName,
  getEtiquetaComponenteLabel,
} from '../constants/categorias';

export const BienesPage: React.FC = () => {
  const { isAdmin } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  // Filtros
  const [selectedEstadoRegistro, setSelectedEstadoRegistro] = useState<'ACTIVO' | 'BAJA' | 'TODOS'>('ACTIVO');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedOficina, setSelectedOficina] = useState<string>('TODOS');
  const [selectedEstado, setSelectedEstado] = useState<string>('TODOS');
  const [selectedConservacion, setSelectedConservacion] = useState<string>('TODOS');
  const [selectedCategoria, setSelectedCategoria] = useState<string>('TODOS');
  const [selectedRegistrador, setSelectedRegistrador] = useState<string>('TODOS');
  const [onlyPendingReprint, setOnlyPendingReprint] = useState<boolean>(false);
  const [pendientesReimpresionCount, setPendientesReimpresionCount] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Datos
  const [bienes, setBienes] = useState<Bien[]>([]);
  const [oficinas, setOficinas] = useState<Oficina[]>([]);
  const [trabajadores, setTrabajadores] = useState<Trabajador[]>([]);
  const [registradores, setRegistradores] = useState<RegistradorResumen[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 10,
    total: 0,
  });
  const [loading, setLoading] = useState(true);

  // Selección múltiple
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  // Modales
  const [detailModalBien, setDetailModalBien] = useState<Bien | null>(null);
  const [editModalBien, setEditModalBien] = useState<Bien | null>(null);
  const [editGerencia, setEditGerencia] = useState<string>('');
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [postEditPrompt, setPostEditPrompt] = useState<{
    bien: Bien;
    qrRegenerated: boolean;
    previousCodigoQr: string | null;
    requiereReimpresion: boolean;
  } | null>(null);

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

  // Agrupar oficinas por Gerencia / Órgano Principal
  const gerenciasMap = useMemo(() => {
    const map = new Map<string, Oficina[]>();
    oficinas.forEach((of) => {
      const gKey = (of.gerencia || of.nombre).trim();
      if (!map.has(gKey)) {
        map.set(gKey, []);
      }
      map.get(gKey)!.push(of);
    });
    return map;
  }, [oficinas]);

  const listaGerencias = useMemo(() => {
    return Array.from(gerenciasMap.keys());
  }, [gerenciasMap]);

  const editSubunidades = useMemo(() => {
    if (!editGerencia) return [];
    const list = gerenciasMap.get(editGerencia) || [];
    return [...list].sort((a, b) => {
      const aIsMain = !a.subgerencia || a.subgerencia.trim() === '' || a.nombre === a.gerencia;
      const bIsMain = !b.subgerencia || b.subgerencia.trim() === '' || b.nombre === b.gerencia;
      if (aIsMain && !bIsMain) return -1;
      if (!aIsMain && bIsMain) return 1;
      return a.nombre.localeCompare(b.nombre);
    });
  }, [editGerencia, gerenciasMap]);

  const handleEditGerenciaChange = (nuevaGerencia: string) => {
    setEditGerencia(nuevaGerencia);
    if (!nuevaGerencia) {
      setEditModalBien((prev) => (prev ? { ...prev, oficina_id: null } : prev));
      return;
    }
    const subs = gerenciasMap.get(nuevaGerencia) || [];
    if (subs.length === 1) {
      setEditModalBien((prev) => (prev ? { ...prev, oficina_id: subs[0].id } : prev));
    } else if (subs.length > 1) {
      setEditModalBien((prev) => {
        if (!prev) return prev;
        const exists = subs.find((o) => Number(o.id) === Number(prev.oficina_id));
        if (exists) {
          return { ...prev, oficina_id: exists.id };
        }
        const main =
          subs.find((o) => !o.subgerencia || o.subgerencia.trim() === '' || o.nombre === o.gerencia) ||
          subs[0];
        return { ...prev, oficina_id: main.id };
      });
    } else {
      setEditModalBien((prev) => (prev ? { ...prev, oficina_id: null } : prev));
    }
  };
  const [bajaModalBien, setBajaModalBien] = useState<Bien | null>(null);
  const [motivoBajaInput, setMotivoBajaInput] = useState('');
  const [bajaLoading, setBajaLoading] = useState(false);
  const [bajaError, setBajaError] = useState<string | null>(null);
  const [bajaSuccessMsg, setBajaSuccessMsg] = useState<string | null>(null);

  // Modal de Etiqueta Térmica 50x30 mm
  const [thermalModalBien, setThermalModalBien] = useState<Bien | null>(null);

  // Estados de fotografías
  const [enlargedPhotoUrl, setEnlargedPhotoUrl] = useState<string | null>(null);
  const [editPhotoFile, setEditPhotoFile] = useState<File | null>(null);
  const [editPhotoPreview, setEditPhotoPreview] = useState<string | null>(null);
  const [editPhotoStats, setEditPhotoStats] = useState<string | null>(null);
  const [compressingEditPhoto, setCompressingEditPhoto] = useState(false);
  const [uploadingDetailPhoto, setUploadingDetailPhoto] = useState(false);
  const editFileInputRef = useRef<HTMLInputElement | null>(null);
  const detailFileInputRef = useRef<HTMLInputElement | null>(null);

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

  // Cargar catálogos de oficinas, trabajadores y registradores (frescos sin caché)
  const fetchRegistradores = async () => {
    try {
      const list = await getBienesRegistradores();
      setRegistradores(list);
    } catch {
      // Manejo silencioso
    }
  };

  const fetchCatalogos = async () => {
    try {
      const [ofRes, trabRes, regList] = await Promise.all([
        apiClient.get<ApiResponse<Oficina[]>>('/oficinas', { params: { _t: Date.now() } }),
        apiClient.get<ApiResponse<Trabajador[]>>('/trabajadores', { params: { _t: Date.now() } }),
        getBienesRegistradores().catch(() => []),
      ]);
      if (ofRes.data.success && Array.isArray(ofRes.data.data)) {
        setOficinas(ofRes.data.data);
      }
      if (trabRes.data.success && Array.isArray(trabRes.data.data)) {
        setTrabajadores(trabRes.data.data);
      }
      setRegistradores(regList);
    } catch {
      // Manejo silencioso
    }
  };

  useEffect(() => {
    fetchCatalogos();
  }, []);

  // Ref para evitar cierres obsoletos (stale closures) en eventos globales
  const fetchBienesRef = useRef<() => void>(() => {});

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
  }, [
    debouncedSearch,
    selectedEstadoRegistro,
    selectedOficina,
    selectedEstado,
    selectedConservacion,
    selectedCategoria,
    selectedRegistrador,
    onlyPendingReprint,
    currentPage,
  ]);

  // Escuchar refresco reactivo desde el modal global de nuevo bien
  useEffect(() => {
    const handleRefresh = () => {
      fetchBienesRef.current();
      fetchRegistradores();
    };
    window.addEventListener('bienes:refresh', handleRefresh);
    return () => window.removeEventListener('bienes:refresh', handleRefresh);
  }, []);

  const fetchBienes = async () => {
    try {
      setLoading(true);
      const params: Record<string, any> = {
        page: currentPage,
        per_page: 10,
        estado_registro: selectedEstadoRegistro,
        _t: Date.now(),
      };

      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (selectedOficina !== 'TODOS') params.oficina_id = selectedOficina;
      if (selectedEstado !== 'TODOS') params.estado_inventario = selectedEstado;
      if (selectedConservacion !== 'TODOS') params.estado_conservacion = selectedConservacion;
      if (selectedCategoria !== 'TODOS') params.categoria = selectedCategoria;
      if (selectedRegistrador !== 'TODOS') params.registrado_por_id = selectedRegistrador;
      if (onlyPendingReprint) params.requiere_reimpresion = 1;

      const res = await apiClient.get<
        ApiResponse<{
          items: Bien[];
          pagination: PaginationMeta;
          pendientes_reimpresion_count?: number;
        }>
      >('/bienes', {
        params,
      });

      if (res.data.success && res.data.data) {
        setBienes(res.data.data.items);
        if (res.data.data.pagination) {
          setPagination(res.data.data.pagination);
        }
        if (typeof res.data.data.pendientes_reimpresion_count === 'number') {
          setPendientesReimpresionCount(res.data.data.pendientes_reimpresion_count);
        }
      }
    } catch {
      // Manejo silencioso
    } finally {
      setLoading(false);
    }
  };
  fetchBienesRef.current = fetchBienes;

  const handleOpenBajaModal = (bien: Bien) => {
    setBajaModalBien(bien);
    setMotivoBajaInput('');
    setBajaError(null);
  };

  const handleConfirmBaja = async () => {
    if (!bajaModalBien) return;
    if (motivoBajaInput.trim().length < 5) {
      setBajaError('El motivo de retiro debe contener al menos 5 caracteres.');
      return;
    }

    try {
      setBajaLoading(true);
      setBajaError(null);
      const res = await apiClient.patch<ApiResponse<Bien>>(`/bienes/${bajaModalBien.id}/baja`, {
        motivo_baja: motivoBajaInput.trim(),
      });

      if (res.data.success) {
        setBajaSuccessMsg(`El bien ${bajaModalBien.codigo_qr} fue dado de baja exitosamente.`);
        setBajaModalBien(null);
        fetchBienes();
        fetchRegistradores();
        setTimeout(() => setBajaSuccessMsg(null), 4000);
      } else {
        setBajaError(res.data.message || 'Error al procesar la baja del bien.');
      }
    } catch (err: any) {
      setBajaError(err.response?.data?.message || 'Error al dar de baja el bien patrimonial.');
    } finally {
      setBajaLoading(false);
    }
  };

  const handleOpenEditModal = (bien: Bien) => {
    const resolvedOficinaId = bien.oficina_id ?? bien.oficina?.id ?? null;
    const resolvedTrabajadorId = bien.trabajador_id ?? bien.trabajador?.id ?? null;
    const normalizedBien: Bien = {
      ...bien,
      oficina_id: resolvedOficinaId !== null ? Number(resolvedOficinaId) : null,
      trabajador_id: resolvedTrabajadorId !== null ? Number(resolvedTrabajadorId) : null,
    };
    setEditModalBien(normalizedBien);
    const of =
      (resolvedOficinaId !== null
        ? oficinas.find((o) => Number(o.id) === Number(resolvedOficinaId))
        : undefined) || bien.oficina;
    setEditGerencia(of ? (of.gerencia || of.nombre).trim() : '');
    setEditError(null);
    setEditPhotoFile(null);
    setEditPhotoPreview(bien.foto_url || null);
    setEditPhotoStats(null);
    if (oficinas.length === 0 || trabajadores.length === 0) {
      fetchCatalogos();
    }
  };

  const handleEditPhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setCompressingEditPhoto(true);
      const res = await compressImageFile(file);
      setEditPhotoFile(res.file);
      setEditPhotoPreview(res.previewUrl);
      setEditPhotoStats(`Optimizada: ${res.sizeKB} KB (desde ${res.originalSizeKB} KB)`);
    } catch (err: any) {
      alert(err.message || 'Error al procesar la fotografía.');
    } finally {
      setCompressingEditPhoto(false);
      if (editFileInputRef.current) editFileInputRef.current.value = '';
    }
  };

  const handleRemoveEditPhoto = () => {
    setEditPhotoFile(null);
    setEditPhotoPreview(null);
    setEditPhotoStats(null);
    if (editFileInputRef.current) editFileInputRef.current.value = '';
  };

  const handleDetailPhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !detailModalBien) return;

    try {
      setUploadingDetailPhoto(true);
      const compressed = await compressImageFile(file);
      const formData = new FormData();
      formData.append('foto', compressed.file);
      const res = await apiClient.post<ApiResponse<{ foto_url: string; bien: Bien }>>(
        `/bienes/${detailModalBien.id}/foto`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      if (res.data.success) {
        const updatedBien = res.data.data.bien;
        setDetailModalBien(updatedBien);
        fetchBienes();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || err.message || 'Error al subir la fotografía.');
    } finally {
      setUploadingDetailPhoto(false);
      if (detailFileInputRef.current) detailFileInputRef.current.value = '';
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


  // Pasar seleccionados al generador QR
  const handlePrintSelected = () => {
    const selectedBienes = bienes.filter((b) => selectedIds.includes(b.id));
    navigate('/generador-qr', {
      state: {
        initialBienes: selectedBienes.map((b) => ({
          codigo: b.codigo_qr,
          nombre: getEtiquetaComponenteLabel(b),
          oficina: b.oficina?.sigla,
        })),
      },
    });
  };

  // Ícono de categoría
  const renderCategoryIcon = (cat?: string | null) => {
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

        {/* Fila 2: Cinco Selects Reales + Limpiar filtros */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-2 border-t border-slate-100">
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
              {listaGerencias.map((g) => {
                const subs = gerenciasMap.get(g) || [];
                return (
                  <optgroup key={g} label={g}>
                    {subs.map((of) => (
                      <option key={of.id} value={of.id}>
                        {of.sigla} - {of.nombre}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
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
              {CATEGORIAS_PRINCIPALES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Registrado por
            </label>
            <select
              value={selectedRegistrador}
              onChange={(e) => {
                setSelectedRegistrador(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-500"
            >
              <option value="TODOS">Todos los registradores</option>
              {registradores.map((reg) => (
                <option key={reg.id} value={reg.id}>
                  {reg.nombre} ({reg.total_bienes})
                </option>
              ))}
            </select>
          </div>
        </div>

        {(searchInput.trim() ||
          selectedOficina !== 'TODOS' ||
          selectedEstado !== 'TODOS' ||
          selectedConservacion !== 'TODOS' ||
          selectedCategoria !== 'TODOS' ||
          selectedRegistrador !== 'TODOS' ||
          onlyPendingReprint) && (
          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                setDebouncedSearch('');
                setSelectedOficina('TODOS');
                setSelectedEstado('TODOS');
                setSelectedConservacion('TODOS');
                setSelectedCategoria('TODOS');
                setSelectedRegistrador('TODOS');
                setOnlyPendingReprint(false);
                setCurrentPage(1);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
            >
              <RotateCcw size={12} />
              <span>Limpiar filtros</span>
            </button>
          </div>
        )}
      </div>

      {/* 2. Barra Contextual de Selección Múltiple (solo Administrador) */}
      {isAdmin && selectedIds.length > 0 && (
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

      {/* Tabs Selector de Estado de Registro (Activos | Dados de Baja | Todos) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex p-1 bg-slate-200/80 rounded-xl border border-slate-300/70 shadow-inner w-fit">
            <button
              type="button"
              onClick={() => {
                setSelectedEstadoRegistro('ACTIVO');
                setCurrentPage(1);
              }}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                selectedEstadoRegistro === 'ACTIVO'
                  ? 'bg-white text-slate-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Activos
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedEstadoRegistro('BAJA');
                setOnlyPendingReprint(false);
                setCurrentPage(1);
              }}
              className={`flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                selectedEstadoRegistro === 'BAJA'
                  ? 'bg-red-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-red-700'
              }`}
            >
              <ArchiveX size={13} />
              <span>Dados de Baja</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedEstadoRegistro('TODOS');
                setCurrentPage(1);
              }}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                selectedEstadoRegistro === 'TODOS'
                  ? 'bg-white text-slate-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Todos
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !onlyPendingReprint;
              setOnlyPendingReprint(next);
              if (next && selectedEstadoRegistro === 'BAJA') {
                setSelectedEstadoRegistro('ACTIVO');
              }
              setCurrentPage(1);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
              onlyPendingReprint
                ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
            }`}
          >
            <Printer size={14} />
            <span>Pendientes de reimprimir</span>
            {pendientesReimpresionCount > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                  onlyPendingReprint
                    ? 'bg-white text-amber-700'
                    : 'bg-amber-600 text-white'
                }`}
              >
                {pendientesReimpresionCount}
              </span>
            )}
          </button>
        </div>

        {bajaSuccessMsg && !postEditPrompt && (
          <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs font-semibold animate-fade-in">
            <CheckCircle2 size={15} className="text-emerald-600" />
            <span>{bajaSuccessMsg}</span>
          </div>
        )}
      </div>

      {/* Aviso post-edición: Imprimir etiqueta ahora o Imprimir luego */}
      {postEditPrompt && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl shadow-sm animate-fade-in">
          <div className="flex items-start gap-2.5 text-xs">
            <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-emerald-900">
                Cambios guardados en {postEditPrompt.bien.codigo_qr}
                {postEditPrompt.qrRegenerated && postEditPrompt.previousCodigoQr
                  ? ` (siglas actualizadas desde ${postEditPrompt.previousCodigoQr})`
                  : ''}
              </p>
              <p className="text-[11px] text-emerald-700 mt-0.5">
                {postEditPrompt.requiereReimpresion
                  ? 'La etiqueta quedó marcada en "Pendientes de reimprimir" para que puedas imprimirla ahora o después.'
                  : 'Puedes imprimir la etiqueta actualizada ahora o continuar trabajando.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const target = postEditPrompt.bien;
                setPostEditPrompt(null);
                setThermalModalBien(target);
              }}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#B91C1C] hover:bg-red-800 text-white rounded-lg text-xs font-bold shadow-sm transition-colors"
            >
              <Printer size={14} />
              <span>Imprimir etiqueta ahora</span>
            </button>
            <button
              type="button"
              onClick={() => setPostEditPrompt(null)}
              className="px-3 py-1.5 bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg text-xs font-bold transition-colors"
            >
              Imprimir luego
            </button>
          </div>
        </div>
      )}

      {/* 3. Tabla de Bienes */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                {isAdmin && (
                  <th className="py-3.5 px-4 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={bienes.length > 0 && selectedIds.length === bienes.length}
                      onChange={handleSelectAll}
                      className="w-4 h-4 rounded text-red-600 border-slate-300 accent-red-600 cursor-pointer"
                    />
                  </th>
                )}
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
                  <td colSpan={isAdmin ? 8 : 7} className="py-12 text-center text-slate-400">
                    Cargando bienes patrimoniales...
                  </td>
                </tr>
              ) : bienes.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 8 : 7} className="py-12 text-center">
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
                  const isBaja = bien.estado_registro === 'BAJA';

                  return (
                    <tr
                      key={bien.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        isBaja ? 'bg-red-50/20' : isChecked ? 'bg-red-50/30' : ''
                      }`}
                    >
                      {/* Checkbox (solo Administrador) */}
                      {isAdmin && (
                        <td className="py-3 px-4 text-center">
                          {isBaja ? (
                            <span className="text-slate-300 font-bold select-none text-xs">—</span>
                          ) : (
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => handleToggleRow(bien.id)}
                              className="w-4 h-4 rounded text-red-600 border-slate-300 accent-red-600 cursor-pointer"
                            />
                          )}
                        </td>
                      )}

                      {/* Bien: Miniatura + Nombre + Marca / Categoría */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                            {bien.foto_url ? (
                              <img src={bien.foto_url} alt="" className="w-full h-full object-cover" loading="lazy" />
                            ) : (
                              renderCategoryIcon(bien.categoria)
                            )}
                          </div>
                          <div className="min-w-0 max-w-xs">
                            <div className="flex items-center gap-2">
                              <p
                                className="font-bold text-slate-800 truncate"
                                title={getBienDisplayName(bien)}
                              >
                                {getBienDisplayName(bien)}
                              </p>
                              {isBaja && (
                                <span className="shrink-0 inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-black bg-red-100 text-red-700 border border-red-300">
                                  DE BAJA
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 truncate">
                              {[bien.marca, formatCategoria(bien.categoria, bien.subcategoria)]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                            {bien.descripcion && (
                              <p
                                className="text-[10.5px] text-slate-500 mt-0.5 truncate"
                                title={bien.descripcion}
                              >
                                {bien.descripcion}
                              </p>
                            )}
                            {(() => {
                              const cpuSummary = formatEspecificacionesCpu(bien.especificaciones);
                              if (!cpuSummary) return null;
                              return (
                                <p
                                  className="text-[10px] text-blue-700 font-semibold mt-0.5 truncate flex items-center gap-1"
                                  title={cpuSummary}
                                >
                                  <Cpu size={11} className="shrink-0" />
                                  <span className="truncate">{cpuSummary}</span>
                                </p>
                              );
                            })()}
                            {isBaja && (
                              <p className="text-[10px] text-red-600 mt-0.5 truncate" title={bien.motivo_baja || ''}>
                                <span className="font-semibold">Baja:</span> {bien.fecha_baja ? new Date(bien.fecha_baja).toLocaleDateString('es-PE') : 'S/F'} · {bien.motivo_baja || 'Sin motivo'}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Código QR Chip Azul + Badge Reimprimir */}
                      <td className="py-3 px-4">
                        <div className="flex flex-col items-start gap-1">
                          <span className={`font-mono font-bold px-2 py-0.5 rounded text-[11px] ${
                            isBaja
                              ? 'text-red-700 bg-red-50 border border-red-200/60'
                              : 'text-blue-700 bg-blue-50 border border-blue-200/60'
                          }`}>
                            {bien.codigo_qr}
                          </span>
                          {!isBaja && bien.requiere_reimpresion && (
                            <button
                              type="button"
                              onClick={() => setThermalModalBien(bien)}
                              title="Etiqueta modificada — clic para reimprimir"
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9.5px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300 hover:bg-amber-200 transition-colors"
                            >
                              <Printer size={10} />
                              <span>Reimprimir</span>
                            </button>
                          )}
                        </div>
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
                          {isBaja ? (
                            <span className="italic text-slate-400">Desvinculado (Baja)</span>
                          ) : (
                            bien.trabajador?.nombre_completo || 'Sin responsable asignado'
                          )}
                        </p>
                      </td>

                      {/* Conservación Badge */}
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            isBaja
                              ? 'bg-red-100 text-red-800 border border-red-300'
                              : bien.estado_conservacion === 'BUENO'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : bien.estado_conservacion === 'REGULAR'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-red-50 text-red-700 border border-red-200'
                          }`}
                        >
                          {isBaja ? 'BAJA' : bien.estado_conservacion}
                        </span>
                      </td>

                      {/* Estado de Inventario Badge */}
                      <td className="py-3 px-4 text-center">
                        {isBaja ? (
                          <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                            EXCLUIDO
                          </span>
                        ) : (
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
                        )}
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

                          {/* Imprimir Etiqueta Térmica 50x30 mm (oculto si está de baja) */}
                          {!isBaja && (
                            <button
                              onClick={() => setThermalModalBien(bien)}
                              title="Imprimir Etiqueta Térmica (50×30 mm)"
                              className={`p-1 rounded transition-colors ${
                                bien.requiere_reimpresion
                                  ? 'text-amber-600 hover:text-amber-800 hover:bg-amber-50'
                                  : 'hover:text-slate-900 hover:bg-slate-200/70'
                              }`}
                            >
                              <Printer size={15} />
                            </button>
                          )}

                          {/* Editar */}
                          <button
                            onClick={() => handleOpenEditModal(bien)}
                            title="Editar bien"
                            className="p-1 hover:text-emerald-700 hover:bg-emerald-50 rounded transition-colors"
                          >
                            <Edit2 size={15} />
                          </button>

                          {/* Dar de Baja Patrimonial (solo Administrador, oculto si ya está de baja) */}
                          {isAdmin && !isBaja && (
                            <button
                              onClick={() => handleOpenBajaModal(bien)}
                              title="Dar de baja patrimonial"
                              className="p-1 hover:text-red-700 hover:bg-red-50 rounded transition-colors text-slate-400 hover:text-red-600"
                            >
                              <ArchiveX size={15} />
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

        {/* 4. Paginación Inferior */}
        <TablePagination
          currentPage={pagination.current_page}
          lastPage={pagination.last_page}
          total={pagination.total}
          perPage={10}
          from={pagination.from}
          to={pagination.to}
          onPageChange={(p) => setCurrentPage(p)}
          itemLabel="bienes"
        />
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
              {/* Input oculto para subir/actualizar foto */}
              <input
                type="file"
                ref={detailFileInputRef}
                accept="image/*"
                onChange={handleDetailPhotoSelect}
                className="hidden"
              />

              {/* Fotografía del Bien */}
              {detailModalBien.foto_url ? (
                <div className="relative group rounded-xl overflow-hidden bg-slate-100 border border-slate-200 h-48 flex items-center justify-center">
                  <img
                    src={detailModalBien.foto_url}
                    alt={getBienDisplayName(detailModalBien)}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEnlargedPhotoUrl(detailModalBien.foto_url || null)}
                      className="px-3 py-1.5 bg-white/95 hover:bg-white text-slate-800 rounded-lg text-xs font-bold shadow flex items-center gap-1.5 transition-colors"
                    >
                      <ZoomIn size={14} />
                      <span>Ampliar Foto</span>
                    </button>
                    {detailModalBien.estado_registro !== 'BAJA' && (
                      <button
                        type="button"
                        onClick={() => detailFileInputRef.current?.click()}
                        disabled={uploadingDetailPhoto}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow flex items-center gap-1.5 transition-colors"
                      >
                        <Camera size={14} />
                        <span>{uploadingDetailPhoto ? 'Subiendo...' : 'Cambiar Foto'}</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl border border-dashed border-slate-200 bg-slate-50 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-400 shadow-sm">
                      <Camera size={18} />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-700">Sin fotografía registrada</p>
                      <p className="text-[10px] text-slate-400">Sube una fotografía optimizada para la ficha técnica</p>
                    </div>
                  </div>
                  {detailModalBien.estado_registro !== 'BAJA' && (
                    <button
                      type="button"
                      onClick={() => detailFileInputRef.current?.click()}
                      disabled={uploadingDetailPhoto}
                      className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-lg text-xs font-bold shadow-sm flex items-center gap-1.5 transition-colors"
                    >
                      <Camera size={14} />
                      <span>{uploadingDetailPhoto ? 'Optimizando...' : 'Subir Foto'}</span>
                    </button>
                  )}
                </div>
              )}

              {detailModalBien.estado_registro === 'BAJA' && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-900 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-red-800 text-xs">
                    <ArchiveX size={15} className="text-red-600" />
                    <span>BIEN PATRIMONIAL DADO DE BAJA</span>
                  </div>
                  <p className="text-[11px] text-red-700">
                    <strong>Fecha de retiro / baja:</strong>{' '}
                    {detailModalBien.fecha_baja
                      ? new Date(detailModalBien.fecha_baja).toLocaleString('es-PE')
                      : 'Sin fecha registrada'}
                  </p>
                  <p className="text-[11px] text-red-700">
                    <strong>Motivo de retiro:</strong>{' '}
                    {detailModalBien.motivo_baja || 'No especificado'}
                  </p>
                </div>
              )}

              <div>
                <p className="text-[11px] text-slate-400 font-bold uppercase">Nombre del Bien</p>
                <p className="text-sm font-bold text-slate-900 mt-0.5">
                  {getBienDisplayName(detailModalBien)}
                </p>
              </div>

              {detailModalBien.descripcion && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                  <p className="text-[11px] text-slate-400 font-bold uppercase">Descripción</p>
                  <p className="text-slate-700 mt-1 whitespace-pre-line">
                    {detailModalBien.descripcion}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-100">
                <div>
                  <span className="text-slate-400">Marca / Modelo:</span>
                  <p className="font-semibold text-slate-800">
                    {[detailModalBien.marca, detailModalBien.modelo].filter(Boolean).join(' ') || '—'}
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

              {(() => {
                const cpuSummary = formatEspecificacionesCpu(detailModalBien.especificaciones);
                if (!cpuSummary) return null;
                const specs = detailModalBien.especificaciones;
                const { hasHdd, capacidadHdd, hasSsd, capacidadSsd } =
                  extractAlmacenamientoSpecs(specs);
                const storageParts: string[] = [];
                if (hasSsd) storageParts.push(capacidadSsd ? `SSD ${capacidadSsd}` : 'SSD');
                if (hasHdd) storageParts.push(capacidadHdd ? `HDD ${capacidadHdd}` : 'HDD');
                const storageLabel = storageParts.join(' + ') || '—';

                return (
                  <div className="p-3 rounded-lg bg-blue-50/70 border border-blue-200 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <p className="text-[11px] text-blue-900 font-bold uppercase flex items-center gap-1.5">
                        <Cpu size={13} className="text-blue-700" />
                        <span>Especificaciones Técnicas (CPU / Laptop / All-in-One)</span>
                      </p>
                      <span className="text-[10px] font-semibold text-blue-700 bg-white px-2 py-0.5 rounded border border-blue-200">
                        {cpuSummary}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[11px]">
                      <div>
                        <span className="text-blue-600/80 block text-[10px]">Procesador</span>
                        <span className="font-bold text-slate-800">{specs?.procesador || '—'}</span>
                      </div>
                      <div>
                        <span className="text-blue-600/80 block text-[10px]">Memoria RAM</span>
                        <span className="font-bold text-slate-800">{specs?.memoria_ram || '—'}</span>
                      </div>
                      <div>
                        <span className="text-blue-600/80 block text-[10px]">Almacenamiento</span>
                        <span className="font-bold text-slate-800">{storageLabel}</span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {detailModalBien.observaciones && (
                <div>
                  <p className="text-[11px] text-slate-400 font-bold uppercase">Observaciones</p>
                  <p className="text-slate-700 mt-1">{detailModalBien.observaciones}</p>
                </div>
              )}

              {/* Tarjeta Auditoría de Registro (separada del Responsable del bien) */}
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <UserCheck size={13} className="text-slate-500" />
                  <span>Auditoría de Registro</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                  <div className="bg-white rounded-md p-2 border border-slate-200/80">
                    <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                      Registrado por
                    </span>
                    {detailModalBien.registrado_por ? (
                      <>
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <span className="font-bold text-slate-800">
                            {detailModalBien.registrado_por.nombre}
                          </span>
                          {detailModalBien.registrado_por.rol && (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                              {detailModalBien.registrado_por.rol}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-500 block mt-0.5">
                          {detailModalBien.created_at
                            ? new Date(detailModalBien.created_at).toLocaleString('es-PE', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : 'Sin fecha'}
                        </span>
                      </>
                    ) : (
                      <span className="text-slate-500 italic block mt-0.5">No registrado</span>
                    )}
                  </div>

                  <div className="bg-white rounded-md p-2 border border-slate-200/80">
                    <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                      Última modificación por
                    </span>
                    {detailModalBien.actualizado_por ? (
                      <>
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <span className="font-bold text-slate-800">
                            {detailModalBien.actualizado_por.nombre}
                          </span>
                          {detailModalBien.actualizado_por.rol && (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                              {detailModalBien.actualizado_por.rol}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-500 block mt-0.5">
                          {detailModalBien.updated_at
                            ? new Date(detailModalBien.updated_at).toLocaleString('es-PE', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : 'Sin fecha'}
                        </span>
                      </>
                    ) : (
                      <span className="text-slate-500 italic block mt-0.5">
                        Sin modificaciones registradas
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                {detailModalBien.estado_registro !== 'BAJA' && (
                  <button
                    onClick={() => setThermalModalBien(detailModalBien)}
                    className="px-3 py-1.5 bg-slate-900 hover:bg-black text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
                  >
                    <Printer size={14} />
                    <span>
                      {detailModalBien.requiere_reimpresion
                        ? 'Reimprimir Etiqueta (50×30 mm)'
                        : 'Imprimir Etiqueta (50×30 mm)'}
                    </span>
                  </button>
                )}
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
                const editIsComputo = isComputoSpecSelection(
                  editModalBien.categoria,
                  editModalBien.subcategoria
                );
                const editSpecs = editModalBien.especificaciones;
                const { hasHdd, capacidadHdd, hasSsd, capacidadSsd } =
                  extractAlmacenamientoSpecs(editSpecs);
                const tiposAlmacenamiento: ('HDD' | 'SSD')[] = [];
                if (hasHdd) tiposAlmacenamiento.push('HDD');
                if (hasSsd) tiposAlmacenamiento.push('SSD');

                const hasSpecsData =
                  editIsComputo &&
                  Boolean(
                    editSpecs?.procesador ||
                      editSpecs?.memoria_ram ||
                      tiposAlmacenamiento.length > 0 ||
                      capacidadHdd ||
                      capacidadSsd
                  );

                try {
                  setEditSubmitting(true);
                  setEditError(null);
                  const res = await apiClient.put<ApiResponse<Bien>>(`/bienes/${editModalBien.id}`, {
                    codigo_patrimonial: editModalBien.codigo_patrimonial?.trim() || null,
                    nombre: editModalBien.nombre?.trim() || null,
                    descripcion: editModalBien.descripcion?.trim() || null,
                    categoria: editModalBien.categoria?.trim() || null,
                    subcategoria: editModalBien.subcategoria || null,
                    especificaciones: hasSpecsData
                      ? {
                          procesador: editSpecs?.procesador || null,
                          memoria_ram: editSpecs?.memoria_ram || null,
                          tipos_almacenamiento:
                            tiposAlmacenamiento.length > 0 ? tiposAlmacenamiento : null,
                          capacidad_hdd: hasHdd ? capacidadHdd || null : null,
                          capacidad_ssd: hasSsd ? capacidadSsd || null : null,
                        }
                      : null,
                    marca: editModalBien.marca?.trim() || null,
                    modelo: editModalBien.modelo?.trim() || null,
                    numero_serie: editModalBien.numero_serie?.trim() || null,
                    estado_conservacion: editModalBien.estado_conservacion,
                    oficina_id: editModalBien.oficina_id ? Number(editModalBien.oficina_id) : null,
                    trabajador_id: editModalBien.trabajador_id
                      ? Number(editModalBien.trabajador_id)
                      : null,
                    observaciones: editModalBien.observaciones?.trim() || null,
                  });
                  if (res.data.success && res.data.data) {
                    let updatedBien: Bien = res.data.data;
                    if (editPhotoFile) {
                      try {
                        const formData = new FormData();
                        formData.append('foto', editPhotoFile);
                        const fotoRes = await apiClient.post<ApiResponse<{ foto_url: string; bien?: Bien }>>(
                          `/bienes/${editModalBien.id}/foto`,
                          formData,
                          { headers: { 'Content-Type': 'multipart/form-data' } }
                        );
                        if (fotoRes.data.success && fotoRes.data.data?.bien) {
                          updatedBien = fotoRes.data.data.bien;
                        }
                      } catch (photoErr: any) {
                        setEditError(
                          `El bien se actualizó, pero falló la subida de fotografía: ${extractApiError(photoErr, 'Error de red.')}`
                        );
                      }
                    }
                    setBienes((prev) =>
                      prev.map((item) => (item.id === updatedBien.id ? updatedBien : item))
                    );
                    if (detailModalBien && detailModalBien.id === updatedBien.id) {
                      setDetailModalBien(updatedBien);
                    }
                    setPostEditPrompt({
                      bien: updatedBien,
                      qrRegenerated: Boolean(res.data.meta?.qr_regenerated),
                      previousCodigoQr: res.data.meta?.previous_codigo_qr ?? null,
                      requiereReimpresion: Boolean(
                        res.data.meta?.requiere_reimpresion ?? updatedBien.requiere_reimpresion
                      ),
                    });
                    setEditModalBien(null);
                    setEditPhotoFile(null);
                    setEditPhotoPreview(null);
                    fetchBienes();
                    fetchRegistradores();
                  } else {
                    setEditError(res.data.message || 'No se pudo actualizar el bien.');
                  }
                } catch (err: any) {
                  setEditError(extractApiError(err, 'Error al actualizar el bien patrimonial.'));
                } finally {
                  setEditSubmitting(false);
                }
              }}
              className="space-y-3 text-xs"
            >
              {editError && (
                <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs font-medium">
                  {editError}
                </div>
              )}
              <div>
                <label className="block text-slate-600 font-semibold mb-1">
                  Nombre del Bien <span className="text-slate-400 font-normal">(Opcional)</span>
                </label>
                <input
                  type="text"
                  value={editModalBien.nombre || ''}
                  onChange={(e) =>
                    setEditModalBien({ ...editModalBien, nombre: e.target.value })
                  }
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">
                  Descripción <span className="text-slate-400 font-normal">(Opcional)</span>
                </label>
                <textarea
                  rows={2}
                  placeholder="Ej. Pantalla de 24 pulgadas, color negro, incluye cargador o cables..."
                  value={editModalBien.descripcion || ''}
                  onChange={(e) =>
                    setEditModalBien({ ...editModalBien, descripcion: e.target.value })
                  }
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">
                    Categoría Principal <span className="text-slate-400 font-normal">(Opcional)</span>
                  </label>
                  <select
                    value={editModalBien.categoria || ''}
                    onChange={(e) => {
                      const cat = e.target.value;
                      const subs = getSubcategorias(cat);
                      const nextSub = subs.length === 1 ? subs[0] : null;
                      setEditModalBien({
                        ...editModalBien,
                        categoria: cat || null,
                        subcategoria: nextSub,
                        especificaciones: isComputoSpecSelection(cat, nextSub)
                          ? editModalBien.especificaciones || {}
                          : null,
                      });
                    }}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                  >
                    <option value="">Sin especificar</option>
                    {editModalBien.categoria &&
                      !CATEGORIAS_PRINCIPALES.includes(editModalBien.categoria) && (
                        <option value={editModalBien.categoria}>
                          {editModalBien.categoria} (heredada)
                        </option>
                      )}
                    {CATEGORIAS_PRINCIPALES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">
                    Subcategoría <span className="text-slate-400 font-normal">(Opcional)</span>
                  </label>
                  {(() => {
                    const subs = getSubcategorias(editModalBien.categoria);
                    const current = editModalBien.subcategoria || '';
                    const legacy = current && !subs.includes(current);
                    return (
                      <select
                        value={current}
                        onChange={(e) => {
                          const nextSub = e.target.value || null;
                          setEditModalBien({
                            ...editModalBien,
                            subcategoria: nextSub,
                            especificaciones: isComputoSpecSelection(
                              editModalBien.categoria,
                              nextSub
                            )
                              ? editModalBien.especificaciones || {}
                              : null,
                          });
                        }}
                        disabled={subs.length === 0 && !legacy}
                        className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white disabled:bg-slate-100 disabled:text-slate-400"
                      >
                        <option value="">Sin especificar</option>
                        {legacy && <option value={current}>{current} (heredada)</option>}
                        {subs.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    );
                  })()}
                </div>
              </div>

              {/* Bloque condicional: Especificaciones Técnicas (CPU / Laptop / All-in-One) */}
              {isComputoSpecSelection(editModalBien.categoria, editModalBien.subcategoria) && (() => {
                const specs = editModalBien.especificaciones || {};
                const curProc = specs.procesador || '';
                const curRam = specs.memoria_ram || '';
                const { hasHdd, capacidadHdd, hasSsd, capacidadSsd } =
                  extractAlmacenamientoSpecs(specs);
                const legacyProc =
                  curProc && !(CPU_PROCESADORES as readonly string[]).includes(curProc);
                const legacyRam =
                  curRam && !(CPU_MEMORIAS_RAM as readonly string[]).includes(curRam);
                const legacyHddCap =
                  capacidadHdd &&
                  !CPU_ALMACENAMIENTO_CATALOGO.HDD.includes(capacidadHdd);
                const legacySsdCap =
                  capacidadSsd &&
                  !CPU_ALMACENAMIENTO_CATALOGO.SSD.includes(capacidadSsd);

                const updateEditSpecs = (next: {
                  procesador?: string | null;
                  memoria_ram?: string | null;
                  hasHdd?: boolean;
                  capacidadHdd?: string;
                  hasSsd?: boolean;
                  capacidadSsd?: string;
                }) => {
                  const nextHasHdd = next.hasHdd ?? hasHdd;
                  const nextHasSsd = next.hasSsd ?? hasSsd;
                  const nextCapHdd = nextHasHdd ? (next.capacidadHdd ?? capacidadHdd) : '';
                  const nextCapSsd = nextHasSsd ? (next.capacidadSsd ?? capacidadSsd) : '';
                  const nextTipos: ('HDD' | 'SSD')[] = [];
                  if (nextHasHdd) nextTipos.push('HDD');
                  if (nextHasSsd) nextTipos.push('SSD');

                  setEditModalBien({
                    ...editModalBien,
                    especificaciones: {
                      procesador:
                        next.procesador !== undefined ? next.procesador : curProc || null,
                      memoria_ram:
                        next.memoria_ram !== undefined ? next.memoria_ram : curRam || null,
                      tipos_almacenamiento: nextTipos.length > 0 ? nextTipos : null,
                      capacidad_hdd: nextCapHdd || null,
                      capacidad_ssd: nextCapSsd || null,
                    },
                  });
                };

                return (
                  <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-blue-950 font-bold text-xs">
                        <Cpu size={14} className="text-blue-700" />
                        <span>Especificaciones Técnicas (CPU / Laptop / All-in-One)</span>
                      </div>
                      <span className="text-[10px] text-blue-600 font-medium">Opcionales</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-slate-600 font-semibold mb-1">
                          Procesador
                        </label>
                        <select
                          value={curProc}
                          onChange={(e) =>
                            updateEditSpecs({ procesador: e.target.value || null })
                          }
                          className="w-full px-2.5 py-1.5 border border-blue-200 rounded-lg bg-white"
                        >
                          <option value="">Sin especificar</option>
                          {legacyProc && <option value={curProc}>{curProc} (heredado)</option>}
                          {CPU_PROCESADORES.map((p) => (
                            <option key={p} value={p}>
                              Intel Core {p}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-slate-600 font-semibold mb-1">
                          Memoria RAM
                        </label>
                        <select
                          value={curRam}
                          onChange={(e) =>
                            updateEditSpecs({ memoria_ram: e.target.value || null })
                          }
                          className="w-full px-2.5 py-1.5 border border-blue-200 rounded-lg bg-white"
                        >
                          <option value="">Sin especificar</option>
                          {legacyRam && <option value={curRam}>{curRam} (heredado)</option>}
                          {CPU_MEMORIAS_RAM.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Almacenamiento Dual (HDD / SSD) */}
                    <div className="pt-2 border-t border-blue-200/70 space-y-2">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <label className="text-slate-600 font-semibold">
                          Almacenamiento (uno o ambos)
                        </label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateEditSpecs({ hasHdd: !hasHdd })}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition-colors ${
                              hasHdd
                                ? 'bg-blue-700 text-white border-blue-700'
                                : 'bg-white text-slate-600 border-blue-200 hover:bg-blue-50'
                            }`}
                          >
                            {hasHdd ? '✓ HDD' : '+ HDD'}
                          </button>
                          <button
                            type="button"
                            onClick={() => updateEditSpecs({ hasSsd: !hasSsd })}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition-colors ${
                              hasSsd
                                ? 'bg-blue-700 text-white border-blue-700'
                                : 'bg-white text-slate-600 border-blue-200 hover:bg-blue-50'
                            }`}
                          >
                            {hasSsd ? '✓ SSD' : '+ SSD'}
                          </button>
                        </div>
                      </div>

                      {(hasHdd || hasSsd) && (
                        <div className="grid grid-cols-2 gap-2.5">
                          {hasHdd && (
                            <div>
                              <label className="block text-slate-600 font-semibold mb-1">
                                Capacidad HDD
                              </label>
                              <select
                                value={capacidadHdd}
                                onChange={(e) =>
                                  updateEditSpecs({ capacidadHdd: e.target.value })
                                }
                                className="w-full px-2.5 py-1.5 border border-blue-200 rounded-lg bg-white"
                              >
                                <option value="">Sin especificar</option>
                                {legacyHddCap && (
                                  <option value={capacidadHdd}>
                                    {capacidadHdd} (heredado)
                                  </option>
                                )}
                                {CPU_ALMACENAMIENTO_CATALOGO.HDD.map((cap) => (
                                  <option key={cap} value={cap}>
                                    {cap}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          {hasSsd && (
                            <div>
                              <label className="block text-slate-600 font-semibold mb-1">
                                Capacidad SSD
                              </label>
                              <select
                                value={capacidadSsd}
                                onChange={(e) =>
                                  updateEditSpecs({ capacidadSsd: e.target.value })
                                }
                                className="w-full px-2.5 py-1.5 border border-blue-200 rounded-lg bg-white"
                              >
                                <option value="">Sin especificar</option>
                                {legacySsdCap && (
                                  <option value={capacidadSsd}>
                                    {capacidadSsd} (heredado)
                                  </option>
                                )}
                                {CPU_ALMACENAMIENTO_CATALOGO.SSD.map((cap) => (
                                  <option key={cap} value={cap}>
                                    {cap}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">
                    Marca <span className="text-slate-400 font-normal">(Opcional)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: HP, Dell (Opcional)"
                    value={editModalBien.marca || ''}
                    onChange={(e) =>
                      setEditModalBien({ ...editModalBien, marca: e.target.value })
                    }
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">
                    Modelo <span className="text-slate-400 font-normal">(Opcional)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: ProBook 450 (Opcional)"
                    value={editModalBien.modelo || ''}
                    onChange={(e) =>
                      setEditModalBien({ ...editModalBien, modelo: e.target.value })
                    }
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">
                    N.º de Serie <span className="text-slate-400 font-normal">(Opcional)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: SN-987654 (Opcional)"
                    value={editModalBien.numero_serie || ''}
                    onChange={(e) =>
                      setEditModalBien({ ...editModalBien, numero_serie: e.target.value })
                    }
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">
                    Cód. Patrimonial <span className="text-slate-400 font-normal">(Opcional)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: 740899500001"
                    value={editModalBien.codigo_patrimonial || ''}
                    onChange={(e) =>
                      setEditModalBien({ ...editModalBien, codigo_patrimonial: e.target.value })
                    }
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white font-mono"
                  />
                </div>
              </div>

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
                </select>
              </div>

              {/* Selector en Cascada: Gerencia / Órgano Principal y Subgerencia / Oficina */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">
                    Gerencia / Órgano Principal
                  </label>
                  <select
                    value={editGerencia}
                    onChange={(e) => handleEditGerenciaChange(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white text-xs"
                  >
                    <option value="">Seleccione gerencia...</option>
                    {listaGerencias.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">
                    Subgerencia / Oficina
                  </label>
                  {editSubunidades.length === 1 ? (
                    <div className="px-3 py-1.5 border border-emerald-200 rounded-lg bg-emerald-50 text-emerald-800 text-xs flex flex-col justify-center min-h-[34px]">
                      <span className="font-semibold truncate">
                        {editSubunidades[0].nombre} ({editSubunidades[0].sigla})
                      </span>
                      <span className="text-[10px] text-emerald-600">
                        Despacho único · Sigla: {editSubunidades[0].sigla}
                      </span>
                    </div>
                  ) : (
                    <select
                      value={editModalBien.oficina_id || ''}
                      onChange={(e) =>
                        setEditModalBien({
                          ...editModalBien,
                          oficina_id: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      disabled={editSubunidades.length === 0}
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white text-xs disabled:bg-slate-100 disabled:text-slate-400"
                    >
                      <option value="">Sin especificar</option>
                      {editSubunidades.map((sub) => {
                        const isMain = !sub.subgerencia || sub.subgerencia.trim() === '' || sub.nombre === sub.gerencia;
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
              </div>

              {/* Responsable / Custodio */}
              <div>
                <label className="block text-slate-600 font-semibold mb-1">
                  Responsable / Custodio <span className="text-slate-400 font-normal">(Opcional)</span>
                </label>
                <select
                  value={editModalBien.trabajador_id || ''}
                  onChange={(e) =>
                    setEditModalBien({
                      ...editModalBien,
                      trabajador_id: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white text-xs"
                >
                  <option value="">Sin responsable asignado</option>
                  {trabajadores.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre_completo} · DNI {t.dni} ({t.oficina?.sigla || 'S/O'})
                    </option>
                  ))}
                </select>
              </div>

              {/* Fotografía del Bien */}
              <div>
                <label className="block text-slate-600 font-semibold mb-1">
                  Fotografía del Bien (Opcional)
                </label>
                <input
                  type="file"
                  ref={editFileInputRef}
                  accept="image/*"
                  onChange={handleEditPhotoSelect}
                  className="hidden"
                />
                {editPhotoPreview ? (
                  <div className="flex items-center gap-3 p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                    <img
                      src={editPhotoPreview}
                      alt="Vista previa"
                      className="w-16 h-16 rounded-lg object-cover border border-slate-200 shrink-0"
                      loading="lazy"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-slate-800 truncate">
                        {editPhotoFile ? editPhotoFile.name : 'Fotografía actual del bien'}
                      </p>
                      {editPhotoStats && (
                        <p className="text-[11px] text-emerald-600 font-medium flex items-center gap-1 mt-0.5">
                          <CheckCircle2 size={12} />
                          <span>{editPhotoStats}</span>
                        </p>
                      )}
                      <div className="flex items-center gap-2 mt-1.5">
                        <button
                          type="button"
                          onClick={() => editFileInputRef.current?.click()}
                          className="text-[11px] font-semibold text-blue-600 hover:text-blue-800"
                        >
                          {editPhotoFile ? 'Cambiar foto' : 'Subir nueva foto'}
                        </button>
                        {editPhotoFile && (
                          <>
                            <span className="text-slate-300">·</span>
                            <button
                              type="button"
                              onClick={handleRemoveEditPhoto}
                              className="text-[11px] font-semibold text-red-600 hover:text-red-800"
                            >
                              Cancelar cambio
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    onClick={() => editFileInputRef.current?.click()}
                    className="flex items-center justify-between p-3 bg-slate-50 hover:bg-slate-100/80 border border-dashed border-slate-300 hover:border-slate-400 rounded-lg cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-500 shadow-sm">
                        <Camera size={16} />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-700">Subir fotografía del equipo</p>
                        <p className="text-[10px] text-slate-400">JPG, PNG o WEBP · Se optimiza automáticamente a ~100 KB</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={compressingEditPhoto}
                      className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded shadow-sm"
                    >
                      {compressingEditPhoto ? 'Optimizando...' : 'Seleccionar'}
                    </button>
                  </div>
                )}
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
                  disabled={editSubmitting}
                  onClick={() => setEditModalBien(null)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={editSubmitting}
                  className="px-4 py-1.5 bg-[#B91C1C] hover:bg-red-800 text-white rounded-lg font-bold disabled:opacity-50"
                >
                  {editSubmitting ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Fotografía Ampliada */}
      {enlargedPhotoUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setEnlargedPhotoUrl(null)}
        >
          <div className="relative max-w-3xl max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setEnlargedPhotoUrl(null)}
              className="absolute -top-10 right-0 p-1.5 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-colors"
            >
              <X size={20} />
            </button>
            <img
              src={enlargedPhotoUrl}
              alt="Fotografía del bien"
              className="max-w-full max-h-[85vh] rounded-xl object-contain shadow-2xl border border-white/10"
            />
          </div>
        </div>
      )}

      {/* Modal de Baja Patrimonial */}
      {bajaModalBien && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-white rounded-xl shadow-2xl border border-red-200 p-6 my-8 animate-scale-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-red-100 text-red-700 flex items-center justify-center">
                  <ArchiveX size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Baja Patrimonial Formal
                  </h3>
                  <p className="text-[11px] text-slate-500 font-mono">
                    {bajaModalBien.codigo_qr} · {getBienDisplayName(bajaModalBien)}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setBajaModalBien(null)}
                disabled={bajaLoading}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            {/* Aviso Patrimonial */}
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-red-900 text-xs mb-4 flex items-start gap-2.5">
              <AlertTriangle size={18} className="text-red-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-red-800">Aviso Institucional de Retiro</p>
                <p className="text-[11px] text-red-700 mt-0.5 leading-relaxed">
                  Al confirmar la baja, el bien será <strong>desvinculado automáticamente</strong> de su custodio o kit actual y <strong>excluido de futuras campañas de inventario físico y actas de cargo</strong>. Esta acción quedará auditada en la bitácora de movimientos.
                </p>
              </div>
            </div>

            {/* Chips de Motivos Frecuentes */}
            <div className="mb-4">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Motivos Frecuentes (selección rápida):
              </label>
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Obsolescencia tecnológica',
                  'Daño irreparable',
                  'Pérdida o sustracción',
                  'Transferencia / Donación',
                ].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setMotivoBajaInput(chip)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                      motivoBajaInput === chip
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
            <div className="mb-4">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                Motivo de retiro / baja <span className="text-red-600">*</span>
              </label>
              <textarea
                rows={3}
                required
                value={motivoBajaInput}
                onChange={(e) => setMotivoBajaInput(e.target.value)}
                placeholder="Especifique el motivo detallado de retiro o baja (mínimo 5 caracteres)..."
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600 transition-all"
              />
              <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                <span>Mínimo 5 caracteres</span>
                <span>{motivoBajaInput.trim().length} / 500</span>
              </div>
            </div>

            {bajaError && (
              <div className="mb-4 p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs font-medium">
                {bajaError}
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setBajaModalBien(null)}
                disabled={bajaLoading}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmBaja}
                disabled={bajaLoading || motivoBajaInput.trim().length < 5}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-sm transition-colors flex items-center gap-1.5"
              >
                {bajaLoading ? (
                  <span>Procesando...</span>
                ) : (
                  <>
                    <ArchiveX size={15} />
                    <span>Confirmar Baja Patrimonial</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Impresión de Etiqueta Térmica 50 × 30 mm */}
      <EtiquetaTermicaModal
        isOpen={Boolean(thermalModalBien)}
        bien={thermalModalBien}
        onClose={() => setThermalModalBien(null)}
        onPrinted={(updatedBien) => {
          setThermalModalBien((prev) =>
            prev && prev.id === updatedBien.id ? updatedBien : prev
          );
          setBienes((prev) =>
            prev.map((item) => (item.id === updatedBien.id ? updatedBien : item))
          );
          setDetailModalBien((prev) =>
            prev && prev.id === updatedBien.id ? updatedBien : prev
          );
          fetchBienes();
        }}
      />
    </div>
  );
};

export default BienesPage;
