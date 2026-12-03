import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X,
  QrCode,
  PlusCircle,
  Camera,
  CheckCircle2,
  Printer,
  FileDown,
  RefreshCw,
  Cpu,
} from 'lucide-react';
import apiClient from '../services/apiClient';
import { compressImageFile } from '../utils/imageCompressor';
import type { Oficina, Trabajador, EstadoConservacion, TipoGestionBien, ApiResponse, Bien } from '../types';
import { EtiquetaPatrimonialCanvas } from './EtiquetaPatrimonialCanvas';
import {
  getThermalCalibration,
  printThermalLabel,
  downloadThermalLabel,
  type ThermalCalibration,
} from '../utils/thermalPrint';
import { ThermalCalibrationPanel } from './ThermalCalibrationPanel';
import {
  CATEGORIAS_PRINCIPALES,
  getSubcategorias,
  CPU_PROCESADORES,
  CPU_MEMORIAS_RAM,
  CPU_ALMACENAMIENTO_CATALOGO,
  isComputoSpecSelection,
  getBienDisplayName,
} from '../constants/categorias';

interface NuevoBienModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (bien: Bien) => void;
  onSuccess?: () => void;
}

export const NuevoBienModal: React.FC<NuevoBienModalProps> = ({
  isOpen,
  onClose,
  onCreated,
  onSuccess,
}) => {
  const [codigoQr, setCodigoQr] = useState('');
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [categoria, setCategoria] = useState('');
  const [subcategoria, setSubcategoria] = useState('');
  const [procesador, setProcesador] = useState('');
  const [memoriaRam, setMemoriaRam] = useState('');
  const [hasHdd, setHasHdd] = useState(false);
  const [capacidadHdd, setCapacidadHdd] = useState('');
  const [hasSsd, setHasSsd] = useState(false);
  const [capacidadSsd, setCapacidadSsd] = useState('');

  const subcategoriasActuales = useMemo(() => getSubcategorias(categoria), [categoria]);
  const isComputo = useMemo(
    () => isComputoSpecSelection(categoria, subcategoria),
    [categoria, subcategoria]
  );

  const clearComputoSpecs = () => {
    setProcesador('');
    setMemoriaRam('');
    setHasHdd(false);
    setCapacidadHdd('');
    setHasSsd(false);
    setCapacidadSsd('');
  };

  const handleCategoriaChange = (cat: string) => {
    setCategoria(cat);
    const subs = getSubcategorias(cat);
    const nextSub = subs.length === 1 ? subs[0] : '';
    setSubcategoria(nextSub);
    if (!isComputoSpecSelection(cat, nextSub)) {
      clearComputoSpecs();
    }
  };

  const handleSubcategoriaChange = (sub: string) => {
    setSubcategoria(sub);
    if (!isComputoSpecSelection(categoria, sub)) {
      clearComputoSpecs();
    }
  };

  const handleToggleHdd = () => {
    setHasHdd((prev) => {
      if (prev) setCapacidadHdd('');
      return !prev;
    });
  };

  const handleToggleSsd = () => {
    setHasSsd((prev) => {
      if (prev) setCapacidadSsd('');
      return !prev;
    });
  };
  const [marca, setMarca] = useState('');
  const [modelo, setModelo] = useState('');
  const [numeroSerie, setNumeroSerie] = useState('');
  const [estadoConservacion, setEstadoConservacion] = useState<EstadoConservacion>('BUENO');
  const [tipoGestion] = useState<TipoGestionBien>('ACTIVO_UNICO');
  const [selectedGerencia, setSelectedGerencia] = useState<string>('');
  const [oficinaId, setOficinaId] = useState<number | ''>('');
  const [trabajadorId, setTrabajadorId] = useState<number | ''>('');
  const [observaciones, setObservaciones] = useState('');

  // Fotografía
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoStats, setPhotoStats] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [oficinas, setOficinas] = useState<Oficina[]>([]);
  const [trabajadores, setTrabajadores] = useState<Trabajador[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Estado post-registro: éxito con vista previa de etiqueta
  const [registeredBien, setRegisteredBien] = useState<Bien | null>(null);
  const [canvasInstance, setCanvasInstance] = useState<HTMLCanvasElement | null>(null);
  const [calibration, setCalibration] = useState<ThermalCalibration>(getThermalCalibration());
  const [printSuccess, setPrintSuccess] = useState(false);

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

  // Subunidades de la gerencia seleccionada
  const subunidadesActuales = useMemo(() => {
    if (!selectedGerencia) return [];
    const list = gerenciasMap.get(selectedGerencia) || [];
    return [...list].sort((a, b) => {
      const aIsMain = !a.subgerencia || a.subgerencia.trim() === '' || a.nombre === a.gerencia;
      const bIsMain = !b.subgerencia || b.subgerencia.trim() === '' || b.nombre === b.gerencia;
      if (aIsMain && !bIsMain) return -1;
      if (!aIsMain && bIsMain) return 1;
      return a.nombre.localeCompare(b.nombre);
    });
  }, [selectedGerencia, gerenciasMap]);

  // Filtrar trabajadores coherentes con la oficina seleccionada
  const trabajadoresDisponibles = useMemo(() => {
    if (!oficinaId) return trabajadores;
    const filtrados = trabajadores.filter((t) => t.oficina_id === oficinaId);
    return filtrados.length > 0 ? filtrados : trabajadores;
  }, [trabajadores, oficinaId]);

  const handleGerenciaChange = (nuevaGerencia: string) => {
    setSelectedGerencia(nuevaGerencia);
    const subunidades = gerenciasMap.get(nuevaGerencia) || [];
    if (subunidades.length === 1) {
      setOficinaId(subunidades[0].id);
    } else if (subunidades.length > 1) {
      const exists = subunidades.find((o) => o.id === oficinaId);
      if (exists) {
        setOficinaId(exists.id);
      } else {
        const main = subunidades.find((o) => !o.subgerencia || o.subgerencia.trim() === '') || subunidades[0];
        setOficinaId(main.id);
      }
    } else {
      setOficinaId('');
    }
  };

  useEffect(() => {
    if (isOpen) {
      setErrorMsg(null);
      setRegisteredBien(null);
      setPrintSuccess(false);

      // Cargar catálogos completos (sin paginación para recibir todas las oficinas)
      Promise.all([
        apiClient.get<ApiResponse<Oficina[]>>('/oficinas'),
        apiClient.get<ApiResponse<Trabajador[]>>('/trabajadores'),
      ])
        .then(([ofRes, trabRes]) => {
          if (ofRes.data.success) {
            const loadedOf = ofRes.data.data;
            setOficinas(loadedOf);
          }
          if (trabRes.data.success) {
            setTrabajadores(trabRes.data.data);
          }
        })
        .catch(() => {});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setCompressing(true);
      setErrorMsg(null);
      const res = await compressImageFile(file);
      setPhotoFile(res.file);
      setPhotoPreview(res.previewUrl);
      setPhotoStats(`Optimizada: ${res.sizeKB} KB (desde ${res.originalSizeKB} KB)`);
    } catch (err: any) {
      setErrorMsg(err.message || 'Error al procesar la fotografía.');
    } finally {
      setCompressing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemovePhoto = () => {
    setPhotoFile(null);
    setPhotoPreview(null);
    setPhotoStats(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const resetForm = () => {
    setCodigoQr('');
    setCategoria('');
    setSubcategoria('');
    clearComputoSpecs();
    setNombre('');
    setDescripcion('');
    setMarca('');
    setModelo('');
    setNumeroSerie('');
    setObservaciones('');
    setSelectedGerencia('');
    setOficinaId('');
    setTrabajadorId('');
    handleRemovePhoto();
    setRegisteredBien(null);
    setErrorMsg(null);
    setPrintSuccess(false);
  };

  const handleFullClose = () => {
    resetForm();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const tiposAlmacenamiento: ('HDD' | 'SSD')[] = [];
    if (hasHdd) tiposAlmacenamiento.push('HDD');
    if (hasSsd) tiposAlmacenamiento.push('SSD');

    const hasSpecs =
      isComputo &&
      Boolean(
        procesador ||
          memoriaRam ||
          tiposAlmacenamiento.length > 0 ||
          capacidadHdd ||
          capacidadSsd
      );

    try {
      setLoading(true);
      setErrorMsg(null);
      const res = await apiClient.post<ApiResponse<Bien>>('/bienes', {
        codigo_qr: codigoQr.trim() ? codigoQr.trim().toUpperCase() : null,
        tipo_gestion: tipoGestion,
        nombre: nombre.trim() || null,
        descripcion: descripcion.trim() || null,
        categoria: categoria.trim() || null,
        subcategoria: subcategoria.trim() || null,
        especificaciones: hasSpecs
          ? {
              procesador: procesador || null,
              memoria_ram: memoriaRam || null,
              tipos_almacenamiento:
                tiposAlmacenamiento.length > 0 ? tiposAlmacenamiento : null,
              capacidad_hdd: hasHdd ? capacidadHdd || null : null,
              capacidad_ssd: hasSsd ? capacidadSsd || null : null,
            }
          : null,
        marca: marca.trim() || null,
        modelo: modelo.trim() || null,
        numero_serie: numeroSerie.trim() || null,
        estado_conservacion: estadoConservacion,
        oficina_id: oficinaId ? Number(oficinaId) : null,
        trabajador_id: trabajadorId ? Number(trabajadorId) : null,
        observaciones: observaciones.trim() || null,
      });

      if (res.data.success && res.data.data) {
        let finalBien = res.data.data;

        // Si se seleccionó foto, subirla
        if (photoFile) {
          try {
            const formData = new FormData();
            formData.append('foto', photoFile);
            const fotoRes = await apiClient.post<ApiResponse<{ foto_url: string; bien: Bien }>>(
              `/bienes/${finalBien.id}/foto`,
              formData,
              { headers: { 'Content-Type': 'multipart/form-data' } }
            );
            if (fotoRes.data.success && fotoRes.data.data?.bien) {
              finalBien = fotoRes.data.data.bien;
            }
          } catch {
            // Error silencioso al subir foto inicial
          }
        }

        // Garantizar que subcategoria, nombre y categoria estén presentes en la vista previa de etiqueta
        finalBien = {
          ...finalBien,
          nombre: (finalBien.nombre || '').trim() || nombre.trim() || null,
          categoria: (finalBien.categoria || '').trim() || categoria.trim() || null,
          subcategoria: (finalBien.subcategoria || '').trim() || subcategoria.trim() || null,
        };

        // Notificar al padre y emitir evento global para actualizar catálogos
        if (onCreated) onCreated(finalBien);
        if (onSuccess) onSuccess();
        window.dispatchEvent(new CustomEvent('bienes:refresh', { detail: finalBien }));

        // Mostrar vista de éxito con etiqueta térmica lista
        setRegisteredBien(finalBien);
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Error al registrar el bien.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden my-8 animate-scale-in">
        {/* Cabecera */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                registeredBien ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
              }`}
            >
              {registeredBien ? <Printer size={20} /> : <PlusCircle size={20} />}
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800">
                {registeredBien ? '¡Bien Registrado! Etiqueta Lista' : 'Registrar Nuevo Bien Patrimonial'}
              </h2>
              <p className="text-xs text-slate-500">
                {registeredBien
                  ? 'Etiqueta térmica estándar 50 × 30 mm lista para imprimir o descargar'
                  : 'Ingreso al catálogo institucional de la Municipalidad Distrital de Marcona'}
              </p>
            </div>
          </div>
          <button
            onClick={handleFullClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {errorMsg && (
          <div className="mx-6 mt-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg">
            {errorMsg}
          </div>
        )}

        {registeredBien ? (
          /* ========================================================
             VISTA DE ÉXITO: ETIQUETA TÉRMICA 50 × 30 MM
             ======================================================== */
          <div className="p-6 space-y-5">
            {/* Resumen del Bien Creado */}
            <div className="flex items-start gap-3.5 p-4 bg-emerald-50 border border-emerald-200 rounded-xl">
              <div className="w-9 h-9 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 shrink-0 mt-0.5">
                <CheckCircle2 size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-bold text-emerald-950">
                    Bien guardado en el sistema
                  </h3>
                  <span className="px-2 py-0.5 rounded text-xs font-mono font-bold bg-white text-emerald-800 border border-emerald-300">
                    {registeredBien.codigo_qr}
                  </span>
                </div>
                <p className="text-xs text-emerald-800 mt-1 font-medium truncate">
                  {getBienDisplayName(registeredBien)}
                </p>
                <p className="text-[11px] text-emerald-700 mt-0.5">
                  Oficina: <span className="font-semibold">{registeredBien.oficina?.nombre || 'No asignada'}</span> ({registeredBien.oficina?.sigla || 'S/S'})
                </p>
              </div>
            </div>

            {/* Vista Previa Canvas de la Etiqueta 50x30 mm */}
            <div className="bg-slate-900/5 rounded-2xl p-5 border border-slate-200/80 flex flex-col items-center">
              <div className="w-full flex items-center justify-between text-xs text-slate-500 font-medium mb-3 px-1">
                <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                  <Printer size={14} className="text-slate-600" />
                  Vista previa de etiqueta térmica (XP-P323B)
                </span>
                <span className="font-mono text-[11px] bg-slate-200 px-2 py-0.5 rounded text-slate-700">
                  50 × 30 mm (203 DPI)
                </span>
              </div>

              <div className="p-3 bg-white rounded-xl shadow-lg border border-slate-200 flex items-center justify-center max-w-full overflow-x-auto">
                <EtiquetaPatrimonialCanvas
                  bien={registeredBien}
                  onCanvasReady={(canvas) => setCanvasInstance(canvas)}
                />
              </div>

              {printSuccess && (
                <p className="mt-3 text-xs text-emerald-600 font-semibold flex items-center gap-1.5 animate-fade-in">
                  <CheckCircle2 size={14} /> Enviando etiqueta a la impresora térmica...
                </p>
              )}
            </div>

            {/* Calibración discreta para XP-P323B */}
            <ThermalCalibrationPanel
              calibration={calibration}
              onChange={setCalibration}
            />

            {/* Botones de Acción */}
            <div className="space-y-3 pt-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (canvasInstance) {
                      printThermalLabel(canvasInstance, calibration);
                      setPrintSuccess(true);
                      setTimeout(() => setPrintSuccess(false), 3000);
                    }
                  }}
                  className="w-full py-2.5 px-4 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-all hover:shadow active:scale-[0.99]"
                >
                  <Printer size={16} />
                  <span>Imprimir Etiqueta (50×30 mm)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (canvasInstance) {
                      downloadThermalLabel(canvasInstance, registeredBien.codigo_qr);
                    }
                  }}
                  className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition-all"
                >
                  <FileDown size={16} />
                  <span>Descargar PNG</span>
                </button>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-4 py-2 text-xs font-semibold text-red-700 hover:text-red-800 hover:bg-red-50 rounded-lg flex items-center gap-1.5 transition-colors"
                >
                  <RefreshCw size={14} />
                  <span>Registrar Otro Bien</span>
                </button>

                <button
                  type="button"
                  onClick={handleFullClose}
                  className="px-4 py-2 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* ========================================================
             FORMULARIO DE REGISTRO
             ======================================================== */
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <div className="grid grid-cols-1 gap-4">
              {/* Código QR (Opcional - Se autogenera si se deja vacío) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Código QR / Etiqueta <span className="text-slate-400 font-normal">(Opcional)</span>
                  </label>
                  <span className="text-[10px] text-emerald-700 font-medium bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                    Autogenerado
                  </span>
                </div>
                <div className="relative">
                  <QrCode size={16} className="absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Vacío para autogenerar (ej. OTI-2026-0001)"
                    value={codigoQr}
                    onChange={(e) => setCodigoQr(e.target.value.toUpperCase())}
                    className="w-full pl-9 pr-3 py-2 text-xs font-mono uppercase bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
                  />
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  Dejar vacío para generar automáticamente según la oficina seleccionada.
                </p>
              </div>
            </div>

            {/* Nombre del Bien */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nombre del Bien <span className="text-slate-400 font-normal">(Opcional)</span>
              </label>
              <input
                type="text"
                placeholder="Ej: Laptop HP ProBook 450 G9 Intel Core i7"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
              />
            </div>

            {/* Descripción (Multilínea opcional para todos los bienes) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Descripción <span className="text-slate-400 font-normal">(Opcional)</span>
              </label>
              <textarea
                rows={2}
                placeholder="Ej. Pantalla de 24 pulgadas, color negro, incluye cargador o cables..."
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white resize-none"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Categoría Principal */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Categoría Principal <span className="text-slate-400 font-normal">(Opcional)</span>
                </label>
                <select
                  value={categoria}
                  onChange={(e) => handleCategoriaChange(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
                >
                  <option value="">Sin especificar</option>
                  {CATEGORIAS_PRINCIPALES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {/* Subcategoría */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Subcategoría <span className="text-slate-400 font-normal">(Opcional)</span>
                </label>
                {subcategoriasActuales.length === 1 ? (
                  <div className="px-3 py-1.5 text-xs bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 flex flex-col justify-center min-h-[38px]">
                    <div className="font-semibold truncate">{subcategoriasActuales[0]}</div>
                    <span className="text-[10px] text-emerald-600 font-normal">
                      Única subcategoría · seleccionada automáticamente
                    </span>
                  </div>
                ) : (
                  <select
                    value={subcategoria}
                    onChange={(e) => handleSubcategoriaChange(e.target.value)}
                    disabled={subcategoriasActuales.length === 0}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    <option value="">
                      {categoria ? 'Sin especificar' : 'Primero elija una categoría'}
                    </option>
                    {subcategoriasActuales.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* Bloque condicional: Especificaciones Técnicas (CPU / Laptop) */}
            {isComputo && (
              <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center">
                      <Cpu size={15} />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-blue-950">
                        Especificaciones Técnicas (CPU / Laptop / All-in-One)
                      </h4>
                      <p className="text-[10px] text-blue-700">
                        Hardware interno · Todos los campos son opcionales
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-100 text-blue-700">
                    {subcategoria}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Procesador */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Procesador <span className="text-slate-400 font-normal">(Opcional)</span>
                    </label>
                    <select
                      value={procesador}
                      onChange={(e) => setProcesador(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-blue-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">Sin especificar</option>
                      {CPU_PROCESADORES.map((p) => (
                        <option key={p} value={p}>
                          Intel Core {p}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Memoria RAM */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Memoria RAM <span className="text-slate-400 font-normal">(Opcional)</span>
                    </label>
                    <select
                      value={memoriaRam}
                      onChange={(e) => setMemoriaRam(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-blue-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">Sin especificar</option>
                      {CPU_MEMORIAS_RAM.map((ram) => (
                        <option key={ram} value={ram}>
                          {ram}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Almacenamiento Dual (HDD y/o SSD) */}
                <div className="pt-2 border-t border-blue-200/70 space-y-2.5">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <label className="text-xs font-semibold text-slate-700">
                      Almacenamiento <span className="text-slate-400 font-normal">(puede marcar uno o ambos)</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleToggleHdd}
                        className={`px-3 py-1 rounded-lg text-xs font-bold border transition-colors ${
                          hasHdd
                            ? 'bg-blue-700 text-white border-blue-700 shadow-sm'
                            : 'bg-white text-slate-600 border-blue-200 hover:bg-blue-50'
                        }`}
                      >
                        {hasHdd ? '✓ HDD' : '+ HDD'}
                      </button>
                      <button
                        type="button"
                        onClick={handleToggleSsd}
                        className={`px-3 py-1 rounded-lg text-xs font-bold border transition-colors ${
                          hasSsd
                            ? 'bg-blue-700 text-white border-blue-700 shadow-sm'
                            : 'bg-white text-slate-600 border-blue-200 hover:bg-blue-50'
                        }`}
                      >
                        {hasSsd ? '✓ SSD' : '+ SSD'}
                      </button>
                    </div>
                  </div>

                  {(hasHdd || hasSsd) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {hasHdd && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Capacidad HDD
                          </label>
                          <select
                            value={capacidadHdd}
                            onChange={(e) => setCapacidadHdd(e.target.value)}
                            className="w-full px-3 py-2 text-xs bg-white border border-blue-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          >
                            <option value="">Sin especificar</option>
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
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Capacidad SSD
                          </label>
                          <select
                            value={capacidadSsd}
                            onChange={(e) => setCapacidadSsd(e.target.value)}
                            className="w-full px-3 py-2 text-xs bg-white border border-blue-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          >
                            <option value="">Sin especificar</option>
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
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Marca */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Marca <span className="text-slate-400 font-normal">(Opcional)</span>
                </label>
                <input
                  type="text"
                  placeholder="Ej: HP, Dell, Lenovo"
                  value={marca}
                  onChange={(e) => setMarca(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
                />
              </div>

              {/* Modelo */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Modelo <span className="text-slate-400 font-normal">(Opcional)</span>
                </label>
                <input
                  type="text"
                  placeholder="Ej: ProBook 450 G9"
                  value={modelo}
                  onChange={(e) => setModelo(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* N.º de Serie */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Número de Serie <span className="text-slate-400 font-normal">(Opcional)</span>
                </label>
                <input
                  type="text"
                  placeholder="Ej: 5CD2348KLM"
                  value={numeroSerie}
                  onChange={(e) => setNumeroSerie(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
                />
              </div>

              {/* Estado de Conservación */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Estado de Conservación
                </label>
                <select
                  value={estadoConservacion}
                  onChange={(e) => setEstadoConservacion(e.target.value as EstadoConservacion)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
                >
                  <option value="BUENO">BUENO (Operativo al 100%)</option>
                  <option value="REGULAR">REGULAR (Desgaste moderado)</option>
                  <option value="MALO">MALO (Falla operativa)</option>
                  <option value="EN_REPARACION">EN REPARACIÓN</option>
                </select>
              </div>
            </div>

            {/* Selector en Cascada: Gerencia / Órgano Principal y Subgerencia / Oficina */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Paso 1: Gerencia / Órgano Principal */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Gerencia / Órgano Principal <span className="text-slate-400 font-normal">(Opcional)</span>
                </label>
                <select
                  value={selectedGerencia}
                  onChange={(e) => handleGerenciaChange(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
                >
                  <option value="">Sin especificar</option>
                  {listaGerencias.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              {/* Paso 2: Subgerencia / Oficina */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Subgerencia / Oficina <span className="text-slate-400 font-normal">(Opcional)</span>
                </label>
                {subunidadesActuales.length === 1 ? (
                  <div className="px-3 py-1.5 text-xs bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 flex flex-col justify-center min-h-[38px]">
                    <div className="font-semibold truncate">
                      {subunidadesActuales[0].nombre} ({subunidadesActuales[0].sigla})
                    </div>
                    <span className="text-[10px] text-emerald-600 font-normal">
                      Despacho único seleccionado automáticamente · Sigla: {subunidadesActuales[0].sigla}
                    </span>
                  </div>
                ) : (
                  <select
                    value={oficinaId}
                    onChange={(e) => setOficinaId(e.target.value ? Number(e.target.value) : '')}
                    disabled={subunidadesActuales.length === 0}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    <option value="">Sin especificar</option>
                    {subunidadesActuales.map((sub) => {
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

            {/* Trabajador Responsable */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Custodio / Responsable <span className="text-slate-400 font-normal">(Opcional)</span>
              </label>
              <select
                value={trabajadorId}
                onChange={(e) => setTrabajadorId(e.target.value ? Number(e.target.value) : '')}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
              >
                <option value="">Sin custodio asignado (En almacén / reserva)</option>
                {trabajadoresDisponibles.map((tr) => (
                  <option key={tr.id} value={tr.id}>
                    {tr.nombre_completo} ({tr.cargo})
                  </option>
                ))}
              </select>
            </div>

            {/* Fotografía del Bien (Opcional) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Fotografía del Bien <span className="text-slate-400 font-normal">(Opcional)</span>
              </label>
              <input
                type="file"
                ref={fileInputRef}
                accept="image/*"
                onChange={handlePhotoSelect}
                className="hidden"
              />
              {photoPreview ? (
                <div className="flex items-center gap-3 p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <img
                    src={photoPreview}
                    alt="Vista previa"
                    className="w-16 h-16 rounded-lg object-cover border border-slate-200 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-slate-800 truncate">
                      {photoFile?.name || 'Foto seleccionada'}
                    </p>
                    {photoStats && (
                      <p className="text-[11px] text-emerald-600 font-medium flex items-center gap-1 mt-0.5">
                        <CheckCircle2 size={12} />
                        <span>{photoStats}</span>
                      </p>
                    )}
                    <div className="flex items-center gap-2 mt-1.5">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="text-[11px] font-semibold text-blue-600 hover:text-blue-800"
                      >
                        Cambiar foto
                      </button>
                      <span className="text-slate-300">·</span>
                      <button
                        type="button"
                        onClick={handleRemovePhoto}
                        className="text-[11px] font-semibold text-red-600 hover:text-red-800"
                      >
                        Quitar
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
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
                    disabled={compressing}
                    className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded shadow-sm"
                  >
                    {compressing ? 'Optimizando...' : 'Seleccionar'}
                  </button>
                </div>
              )}
            </div>

            {/* Observaciones */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Observaciones o Notas Adicionales <span className="text-slate-400 font-normal">(Opcional)</span>
              </label>
              <textarea
                rows={2}
                placeholder="Detalles sobre accesorios, estado físico o ubicación exacta..."
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white resize-none"
              />
            </div>

            {/* Botones de acción */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={handleFullClose}
                disabled={loading}
                className="px-4 py-2 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2 text-xs font-bold text-white bg-red-700 hover:bg-red-800 rounded-lg shadow-sm transition-colors flex items-center gap-2 disabled:opacity-50"
              >
                {loading ? 'Guardando...' : 'Guardar y Generar Etiqueta'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
