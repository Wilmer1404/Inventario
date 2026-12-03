import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import {
  FileDown,
  ChevronLeft,
  ChevronRight,
  Info,
  Printer,
  History,
} from 'lucide-react';
import QRCode from 'qrcode';
import exportService from '../utils/exportService';
import apiClient from '../services/apiClient';
import type { ApiResponse, Bien, LoteQrItem, SiguienteQrData, PaginationMeta } from '../types';
import TablePagination from '../components/TablePagination';
import { getEtiquetaComponenteLabel } from '../constants/categorias';

interface CodeItem {
  codigo: string;
  nombre?: string;
  oficina?: string;
}

export const GeneradorQrPage: React.FC = () => {
  const location = useLocation();

  // Tabs: 'correlativo' | 'existentes'
  const [activeTab, setActiveTab] = useState<'correlativo' | 'existentes'>('correlativo');

  // Parámetros Correlativo
  const [prefix, setPrefix] = useState('MDM-2026-');
  const [initialNumber, setInitialNumber] = useState('0001');
  const [quantity, setQuantity] = useState<number>(24);
  const [loadingCorrelativo, setLoadingCorrelativo] = useState(false);

  // Parámetros Bienes Existentes con Paginación
  const [catalogBienes, setCatalogBienes] = useState<Bien[]>([]);
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogPagination, setCatalogPagination] = useState<PaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 10,
    total: 0,
  });
  const [selectedCatalogIds, setSelectedCatalogIds] = useState<number[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  // Formato de etiqueta
  const [format, setFormat] = useState<'a4_24' | 'a4_40' | 'termica'>('a4_24');

  // Opciones de contenido
  const [includeEscudo, setIncludeEscudo] = useState(true);
  const [includeTexto, setIncludeTexto] = useState(true);
  const [includeCodigo, setIncludeCodigo] = useState(true);

  // Historial de lotes emitidos con Paginación
  const [lotesHistorial, setLotesHistorial] = useState<LoteQrItem[]>([]);
  const [pageLotes, setPageLotes] = useState(1);
  const [paginationLotes, setPaginationLotes] = useState<PaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 10,
    total: 0,
  });
  const [loadingLotes, setLoadingLotes] = useState(false);
  const [reprintingId, setReprintingId] = useState<number | null>(null);

  // Vista previa
  const [previewPage, setPreviewPage] = useState(1);
  const [previewQrMap, setPreviewQrMap] = useState<Record<string, string>>({});
  const [generatingPdf, setGeneratingPdf] = useState(false);

  // 1. Consultar siguiente correlativo al montar o al cambiar prefijo (debounce 300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchSiguienteCorrelativo(prefix);
    }, 300);

    return () => clearTimeout(timer);
  }, [prefix]);

  const fetchLotes = async (page = 1, prefijoConsultar?: string) => {
    try {
      setLoadingLotes(true);
      const pref = prefijoConsultar !== undefined ? prefijoConsultar : prefix;
      const res = await apiClient.get<ApiResponse<{ items: LoteQrItem[]; meta: PaginationMeta }>>('/qr/lotes', {
        params: {
          per_page: 10,
          page,
          prefijo: pref.trim() || 'MDM-2026-',
        },
      });
      if (res.data.success && res.data.data) {
        if (res.data.data.items) {
          setLotesHistorial(res.data.data.items);
          if (res.data.data.meta) {
            setPaginationLotes(res.data.data.meta);
          }
        } else if (Array.isArray(res.data.data)) {
          setLotesHistorial(res.data.data);
        }
      }
    } catch {
    } finally {
      setLoadingLotes(false);
    }
  };

  const fetchSiguienteCorrelativo = async (prefijoConsultar: string) => {
    try {
      setLoadingCorrelativo(true);
      const res = await apiClient.get<ApiResponse<SiguienteQrData>>('/qr/siguiente', {
        params: { prefijo: prefijoConsultar.trim() || 'MDM-2026-' },
      });

      if (res.data.success && res.data.data) {
        const nextNum = res.data.data.siguiente_numero;
        setInitialNumber(String(nextNum).padStart(4, '0'));
      }
      fetchLotes(1, prefijoConsultar);
    } catch {
      // Manejo tolerante
    } finally {
      setLoadingCorrelativo(false);
    }
  };

  // Recibir bienes pasados desde /bienes si existen
  useEffect(() => {
    if (location.state?.initialBienes && Array.isArray(location.state.initialBienes)) {
      setActiveTab('existentes');
      const codes = location.state.initialBienes.map((b: any) => b.codigo);
      loadCatalog(1, codes);
    }
  }, [location.state]);

  const loadCatalog = async (page = 1, preselectCodes?: string[]) => {
    try {
      setLoadingCatalog(true);
      const res = await apiClient.get<ApiResponse<{ items: Bien[]; pagination?: PaginationMeta; meta?: PaginationMeta }>>('/bienes', {
        params: { per_page: 10, page },
      });
      if (res.data.success && res.data.data?.items) {
        setCatalogBienes(res.data.data.items);
        const meta = res.data.data.meta || res.data.data.pagination;
        if (meta) {
          setCatalogPagination(meta);
        }
        if (preselectCodes && preselectCodes.length > 0) {
          const matchedIds = res.data.data.items
            .filter((b) => preselectCodes.includes(b.codigo_qr))
            .map((b) => b.id);
          setSelectedCatalogIds((prev) => Array.from(new Set([...prev, ...matchedIds])));
        }
      }
    } catch {
      // Manejo silencioso
    } finally {
      setLoadingCatalog(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'existentes' && catalogBienes.length === 0) {
      loadCatalog(1);
    }
  }, [activeTab]);

  // Generar lista consolidada de códigos a imprimir para la simulación visual
  const getGeneratedCodes = (): CodeItem[] => {
    if (activeTab === 'correlativo') {
      const items: CodeItem[] = [];
      const startNum = parseInt(initialNumber, 10) || 1;
      const count = Math.min(Math.max(quantity || 1, 1), 500);

      for (let i = 0; i < count; i++) {
        const curNum = startNum + i;
        const formattedCode = `${prefix}${String(curNum).padStart(4, '0')}`;
        items.push({
          codigo: formattedCode,
          nombre: 'Activo Municipal',
          oficina: 'Control Patrimonial',
        });
      }
      return items;
    } else {
      return catalogBienes
        .filter((b) => selectedCatalogIds.includes(b.id))
        .map((b) => ({
          codigo: b.codigo_qr,
          nombre: getEtiquetaComponenteLabel(b),
          oficina: b.oficina?.sigla || 'MDM',
        }));
    }
  };

  const codesList = getGeneratedCodes();

  // Configuración según formato
  const itemsPerPage = format === 'a4_24' ? 24 : format === 'a4_40' ? 40 : 1;
  const totalPages = Math.max(1, Math.ceil(codesList.length / itemsPerPage));

  // Generar códigos QR para la página actual de vista previa
  useEffect(() => {
    const startIndex = (previewPage - 1) * itemsPerPage;
    const pageItems = codesList.slice(startIndex, startIndex + itemsPerPage);

    const generateQrs = async () => {
      const map: Record<string, string> = {};
      const previewSlice = pageItems.slice(0, format === 'termica' ? 1 : 12);
      for (const item of previewSlice) {
        try {
          const url = await QRCode.toDataURL(item.codigo, {
            margin: 0,
            width: 128,
            errorCorrectionLevel: 'M',
          });
          map[item.codigo] = url;
        } catch {
          // Ignorar
        }
      }
      setPreviewQrMap(map);
    };

    generateQrs();
  }, [previewPage, format, activeTab, prefix, initialNumber, quantity, selectedCatalogIds]);

  // Acción principal: Generar y descargar PDF imprimible
  const handleDescargarPdf = async () => {
    if (codesList.length === 0) {
      alert('No hay códigos seleccionados para generar el PDF.');
      return;
    }

    try {
      setGeneratingPdf(true);

      if (activeTab === 'correlativo') {
        // 1. Registrar lote en el backend para reservar los correlativos atómicamente
        const formatoBackend =
          format === 'a4_24' ? 'A4_24' : format === 'a4_40' ? 'A4_40' : 'TERMICA_50X30';

        const res = await apiClient.post<
          ApiResponse<{
            lote: LoteQrItem;
            codigos: string[];
            siguiente_numero: number;
            siguiente_codigo: string;
          }>
        >('/qr/generar-lote', {
          prefijo: prefix.trim(),
          cantidad: quantity,
          formato: formatoBackend,
        });

        if (res.data.success && res.data.data?.codigos) {
          const codigosGenerados = res.data.data.codigos.map((c) => ({
            codigo: c,
            nombre: 'Activo Municipal',
            oficina: 'Control Patrimonial',
          }));

          // 2. Generar y descargar el PDF con los códigos exactos del servidor
          await exportService.exportLoteStickersQrPdf({
            codes: codigosGenerados,
            format,
            includeEscudo,
            includeTexto,
            includeCodigo,
          });

          // 3. Actualizar correlativo siguiente inmediatamente en la UI
          const nextNum = res.data.data.siguiente_numero;
          setInitialNumber(String(nextNum).padStart(4, '0'));

          // 4. Recargar el historial paginado de lotes
          fetchLotes(1);
        } else {
          throw new Error('Respuesta inesperada al generar lote.');
        }
      } else {
        // Caso de bienes existentes seleccionados del catálogo
        await exportService.exportLoteStickersQrPdf({
          codes: codesList,
          format,
          includeEscudo,
          includeTexto,
          includeCodigo,
        });
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Error al generar el lote y descargar el PDF imprimible.');
    } finally {
      setGeneratingPdf(false);
    }
  };

  // Reimprimir un lote histórico existente sin avanzar los correlativos
  const handleReimprimirLote = async (lote: LoteQrItem) => {
    try {
      setReprintingId(lote.id);
      let targetFormat: 'a4_24' | 'a4_40' | 'termica' = 'a4_24';
      if (lote.formato === 'A4_40') targetFormat = 'a4_40';
      if (lote.formato === 'TERMICA_50X30') targetFormat = 'termica';

      const items: CodeItem[] = (lote.codigos || []).map((code) => ({
        codigo: code,
        nombre: 'Activo Municipal',
        oficina: 'Control Patrimonial',
      }));

      await exportService.exportLoteStickersQrPdf({
        codes: items,
        format: targetFormat,
        includeEscudo: true,
        includeTexto: true,
        includeCodigo: true,
      });
    } catch {
      alert('Error al reimprimir el lote histórico.');
    } finally {
      setReprintingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Columna Izquierda: Configuración del Lote (40% / 5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-6">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Configuración del Lote de Etiquetas</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Define el rango correlativo institucional y formato de papel para impresión.
              </p>
            </div>

            {/* Selector de Tabs: Correlativo Nuevo vs Bienes Existentes */}
            <div className="flex rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('correlativo');
                  setPreviewPage(1);
                }}
                className={`flex-1 py-1.5 text-xs font-bold rounded-md transition-all ${
                  activeTab === 'correlativo'
                    ? 'bg-white text-slate-800 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Correlativo Nuevo
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('existentes');
                  setPreviewPage(1);
                }}
                className={`flex-1 py-1.5 text-xs font-bold rounded-md transition-all ${
                  activeTab === 'existentes'
                    ? 'bg-white text-slate-800 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Bienes Existentes ({selectedCatalogIds.length})
              </button>
            </div>

            {/* Contenido del Tab Activo */}
            {activeTab === 'correlativo' ? (
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Prefijo
                  </label>
                  <input
                    type="text"
                    value={prefix}
                    onChange={(e) => setPrefix(e.target.value.toUpperCase())}
                    className="w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-red-500"
                    placeholder="MDM-2026-"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[10px] font-bold text-slate-500 uppercase">
                      N.º Inicial
                    </label>
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      value={loadingCorrelativo ? '...' : initialNumber}
                      readOnly
                      title="Asignado automáticamente por el servidor para evitar códigos duplicados"
                      className="w-full px-2.5 py-1.5 text-xs font-mono font-extrabold bg-slate-100 border border-slate-200 rounded-lg text-blue-900 cursor-not-allowed select-none"
                    />
                  </div>
                  <span className="block mt-1 text-[9px] text-emerald-700 font-bold tracking-tight">
                    ● Automático · Sin duplicados
                  </span>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Cantidad
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs font-bold bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-red-500"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Selecciona los bienes a imprimir:</span>
                  <button
                    onClick={() =>
                      setSelectedCatalogIds(
                        selectedCatalogIds.length === catalogBienes.length
                          ? []
                          : catalogBienes.map((b) => b.id)
                      )
                    }
                    className="text-blue-700 font-semibold hover:underline"
                  >
                    {selectedCatalogIds.length === catalogBienes.length ? 'Deseleccionar todos' : 'Todos'}
                  </button>
                </div>
                <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 p-1 bg-slate-50 text-xs">
                  {loadingCatalog ? (
                    <p className="p-3 text-center text-slate-400">Cargando catálogo...</p>
                  ) : catalogBienes.length === 0 ? (
                    <p className="p-3 text-center text-slate-400">No hay bienes disponibles</p>
                  ) : (
                    catalogBienes.map((b) => (
                      <label
                        key={b.id}
                        className="flex items-center gap-2 p-1.5 hover:bg-white rounded cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={selectedCatalogIds.includes(b.id)}
                          onChange={() =>
                            setSelectedCatalogIds((prev) =>
                              prev.includes(b.id) ? prev.filter((i) => i !== b.id) : [...prev, b.id]
                            )
                          }
                          className="rounded text-red-600 accent-red-600"
                        />
                        <span className="font-mono font-bold text-blue-700">{b.codigo_qr}</span>
                        <span className="truncate text-slate-700 flex-1">{b.nombre}</span>
                      </label>
                    ))
                  )}
                </div>
                <TablePagination
                  currentPage={catalogPage}
                  lastPage={catalogPagination.last_page}
                  total={catalogPagination.total}
                  perPage={10}
                  from={catalogPagination.from}
                  to={catalogPagination.to}
                  onPageChange={(p) => {
                    setCatalogPage(p);
                    loadCatalog(p);
                  }}
                  itemLabel="bienes"
                />
              </div>
            )}

            {/* Selector de Tamaño de Etiqueta y Papel (Radio-cards) */}
            <div className="space-y-2.5">
              <label className="block text-xs font-bold text-slate-800">
                Tamaño de etiqueta y papel
              </label>

              {/* Opción 1: Hoja A4 - 24 etiquetas */}
              <div
                onClick={() => {
                  setFormat('a4_24');
                  setPreviewPage(1);
                }}
                className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start gap-3 ${
                  format === 'a4_24'
                    ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <input
                  type="radio"
                  checked={format === 'a4_24'}
                  onChange={() => {}}
                  className="mt-0.5 text-blue-700 accent-blue-700"
                />
                <div>
                  <p className="text-xs font-bold text-slate-800">Hoja A4 — 24 etiquetas (63×38mm)</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Recomendado para laptops, monitores y escritorios (3 columnas × 8 filas)
                  </p>
                </div>
              </div>

              {/* Opción 2: Hoja A4 - 40 etiquetas */}
              <div
                onClick={() => {
                  setFormat('a4_40');
                  setPreviewPage(1);
                }}
                className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start gap-3 ${
                  format === 'a4_40'
                    ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <input
                  type="radio"
                  checked={format === 'a4_40'}
                  onChange={() => {}}
                  className="mt-0.5 text-blue-700 accent-blue-700"
                />
                <div>
                  <p className="text-xs font-bold text-slate-800">Hoja A4 — 40 etiquetas (52×29mm)</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Compacto para periféricos y accesorios (4 columnas × 10 filas)
                  </p>
                </div>
              </div>

              {/* Opción 3: Térmica Rollo 50x30mm */}
              <div
                onClick={() => {
                  setFormat('termica');
                  setPreviewPage(1);
                }}
                className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start gap-3 ${
                  format === 'termica'
                    ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <input
                  type="radio"
                  checked={format === 'termica'}
                  onChange={() => {}}
                  className="mt-0.5 text-blue-700 accent-blue-700"
                />
                <div>
                  <p className="text-xs font-bold text-slate-800">Térmica Rollo 50×30mm</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Para impresora Zebra / etiquetadora térmica (1 por página)
                  </p>
                </div>
              </div>
            </div>

            {/* Checkboxes de Contenido del Sticker */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Contenido del sticker
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700 font-medium">
                <input
                  type="checkbox"
                  checked={includeEscudo}
                  onChange={(e) => setIncludeEscudo(e.target.checked)}
                  className="rounded text-red-600 accent-red-600"
                />
                <span>Incluir Escudo Marcona</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700 font-medium">
                <input
                  type="checkbox"
                  checked={includeTexto}
                  onChange={(e) => setIncludeTexto(e.target.checked)}
                  className="rounded text-red-600 accent-red-600"
                />
                <span>Incluir texto de oficina / Control Patrimonial</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700 font-medium">
                <input
                  type="checkbox"
                  checked={includeCodigo}
                  onChange={(e) => setIncludeCodigo(e.target.checked)}
                  className="rounded text-red-600 accent-red-600"
                />
                <span>Incluir código legible debajo</span>
              </label>
            </div>

            {/* Caja Resumen Azul */}
            <div className="p-3.5 bg-blue-50 border border-blue-200 text-blue-900 rounded-xl flex items-center gap-2.5 text-xs font-medium">
              <Info size={16} className="text-blue-600 shrink-0" />
              <span>
                Se generarán <strong>{totalPages} páginas</strong> ({codesList.length} códigos únicos)
              </span>
            </div>

            {/* Botón Rojo Ancho de Descarga */}
            <button
              onClick={handleDescargarPdf}
              disabled={generatingPdf || codesList.length === 0}
              className="w-full py-3 px-4 bg-[#B91C1C] hover:bg-red-800 text-white rounded-xl text-xs font-bold shadow-md shadow-red-700/20 flex items-center justify-center gap-2 transition-all disabled:opacity-50"
            >
              <FileDown size={16} />
              <span>{generatingPdf ? 'Registrando lote y generando PDF...' : 'Generar y Descargar PDF Imprimible'}</span>
            </button>
          </div>

          {/* Tarjeta Compacta: Historial de Lotes Generados para Reimpresión */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History size={16} className="text-slate-600" />
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                  Historial de Lotes Generados
                </h3>
              </div>
              <span className="text-[11px] text-slate-400 font-medium">
                {paginationLotes.total} lotes registrados
              </span>
            </div>

            {loadingLotes ? (
              <p className="text-xs text-slate-400 py-3 text-center">Cargando lotes...</p>
            ) : lotesHistorial.length === 0 ? (
              <p className="text-xs text-slate-400 py-3 text-center">
                Aún no hay lotes de etiquetas registrados en el servidor.
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto divide-y divide-slate-100 pr-1">
                {lotesHistorial.map((lote) => (
                  <div key={lote.id} className="pt-2 first:pt-0 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-blue-700 text-[11px]">
                          {lote.rango}
                        </span>
                        <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-slate-100 text-slate-600">
                          {lote.cantidad} uds
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                        {lote.fecha} · {lote.formato} · {lote.usuario}
                      </p>
                    </div>

                    <button
                      onClick={() => handleReimprimirLote(lote)}
                      disabled={reprintingId === lote.id}
                      title="Reimprimir este lote exacto sin avanzar la numeración"
                      className="px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:text-red-700 bg-slate-50 hover:bg-red-50 border border-slate-200 rounded-md transition-colors flex items-center gap-1 shrink-0 disabled:opacity-50"
                    >
                      <Printer size={13} />
                      <span>{reprintingId === lote.id ? 'Reimprimiendo...' : 'Reimprimir PDF'}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}

            {lotesHistorial.length > 0 && (
              <TablePagination
                currentPage={pageLotes}
                lastPage={paginationLotes.last_page}
                total={paginationLotes.total}
                perPage={10}
                from={paginationLotes.from}
                to={paginationLotes.to}
                onPageChange={(p) => {
                  setPageLotes(p);
                  fetchLotes(p);
                }}
                itemLabel="lotes"
              />
            )}
          </div>
        </div>

        {/* Columna Derecha: Vista Previa de Hoja Imprimible (60% / 7 cols) */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
          {/* Cabecera de la Vista Previa con Paginación */}
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-800">
              Vista Previa de Hoja Imprimible — Página {previewPage} de {totalPages}
            </h3>

            <div className="flex items-center gap-1.5 text-xs">
              <button
                onClick={() => setPreviewPage((p) => Math.max(1, p - 1))}
                disabled={previewPage <= 1}
                className="p-1 rounded bg-slate-100 hover:bg-slate-200 disabled:opacity-40"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="font-semibold text-slate-700 px-1">
                {previewPage} / {totalPages}
              </span>
              <button
                onClick={() => setPreviewPage((p) => Math.min(totalPages, p + 1))}
                disabled={previewPage >= totalPages}
                className="p-1 rounded bg-slate-100 hover:bg-slate-200 disabled:opacity-40"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          {/* Simulación Visual de la Hoja A4 o Térmica */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-6 min-h-[500px] flex items-center justify-center overflow-hidden">
            <div className="w-full bg-white shadow-md border border-slate-300 rounded p-4 max-w-xl">
              {format === 'termica' ? (
                // Vista de Etiqueta Térmica Única (50x30mm)
                <div className="w-64 h-36 mx-auto border-2 border-dashed border-slate-300 rounded-lg p-2.5 flex flex-col justify-between items-center text-center bg-white">
                  {includeTexto && (
                    <p className="text-[9px] font-extrabold text-blue-900 tracking-tight">
                      MUNICIPALIDAD DE MARCONA
                    </p>
                  )}

                  <div className="flex items-center justify-center gap-3 my-1">
                    {includeEscudo && (
                      <img src="/images/escudo-marcona.png" alt="" className="w-7 h-7 object-contain" />
                    )}
                    {previewQrMap[codesList[(previewPage - 1)]?.codigo] ? (
                      <img
                        src={previewQrMap[codesList[(previewPage - 1)]?.codigo]}
                        alt="QR"
                        className="w-14 h-14"
                      />
                    ) : (
                      <div className="w-14 h-14 bg-slate-100 flex items-center justify-center text-[10px] text-slate-400">
                        QR
                      </div>
                    )}
                  </div>

                  <div className="leading-tight">
                    {includeCodigo && (
                      <p className="font-mono text-xs font-bold text-slate-900">
                        {codesList[(previewPage - 1)]?.codigo || 'MDM-0001'}
                      </p>
                    )}
                    {includeTexto && (
                      <p className="text-[8px] text-slate-500 font-medium">Control Patrimonial</p>
                    )}
                  </div>
                </div>
              ) : (
                // Vista en Rejilla A4 (3x4 o 4x4 en simulación visual compacta)
                <div
                  className={`grid gap-2 ${
                    format === 'a4_24' ? 'grid-cols-3' : 'grid-cols-4'
                  }`}
                >
                  {codesList
                    .slice((previewPage - 1) * itemsPerPage, (previewPage - 1) * itemsPerPage + 12)
                    .map((item) => (
                      <div
                        key={item.codigo}
                        className="border border-dashed border-slate-300 rounded p-1.5 flex flex-col items-center justify-between text-center bg-white h-28"
                      >
                        {includeTexto && (
                          <p className="text-[6.5px] font-extrabold text-blue-900 tracking-tighter truncate w-full">
                            MUNICIPALIDAD DE MARCONA
                          </p>
                        )}

                        <div className="flex items-center justify-center gap-1.5 my-0.5">
                          {includeEscudo && (
                            <img
                              src="/images/escudo-marcona.png"
                              alt=""
                              className="w-4 h-4 object-contain shrink-0"
                            />
                          )}
                          {previewQrMap[item.codigo] ? (
                            <img
                              src={previewQrMap[item.codigo]}
                              alt="QR"
                              className="w-11 h-11 object-contain"
                            />
                          ) : (
                            <div className="w-11 h-11 bg-slate-100 flex items-center justify-center text-[8px] text-slate-400">
                              QR
                            </div>
                          )}
                        </div>

                        <div className="leading-none">
                          {includeCodigo && (
                            <p className="font-mono text-[8px] font-bold text-slate-900">
                              {item.codigo}
                            </p>
                          )}
                          {includeTexto && (
                            <p className="text-[6px] text-slate-400 font-medium mt-0.5">
                              Control Patrimonial
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GeneradorQrPage;
