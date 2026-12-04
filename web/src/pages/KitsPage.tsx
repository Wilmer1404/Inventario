import React, { useState, useEffect } from 'react';
import {
  ArrowLeftRight,
  Package,
  Plus,
  Trash2,
  CheckCircle2,
  Search,
  ShieldCheck,
} from 'lucide-react';
import apiClient from '../services/apiClient';
import type { ApiResponse, Bien, Trabajador } from '../types';
import TablePagination from '../components/TablePagination';

export const KitsPage: React.FC = () => {
  const [trabajadores, setTrabajadores] = useState<Trabajador[]>([]);
  const [selectedTrabajadorId, setSelectedTrabajadorId] = useState<number | ''>('');
  const [availableBienes, setAvailableBienes] = useState<Bien[]>([]);
  const [searchBien, setSearchBien] = useState('');
  const [pageBienes, setPageBienes] = useState(1);
  const [sessionBienes, setSessionBienes] = useState<Bien[]>([]);
  const [motivo, setMotivo] = useState('Vinculación de kit patrimonial desde panel web');

  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const reloadData = async () => {
    try {
      const [trabRes, bienRes] = await Promise.all([
        apiClient.get<ApiResponse<Trabajador[]>>('/trabajadores', { params: { _t: Date.now() } }),
        apiClient.get<ApiResponse<{ items: Bien[] }>>('/bienes', { params: { per_page: 100, _t: Date.now() } }),
      ]);
      if (trabRes.data.success) {
        setTrabajadores(trabRes.data.data);
        if (trabRes.data.data.length > 0) {
          setSelectedTrabajadorId((prev) => (prev ? prev : trabRes.data.data[0].id));
        }
      }
      if (bienRes.data.success && bienRes.data.data?.items) {
        setAvailableBienes(bienRes.data.data.items);
      }
    } catch {
      // Manejo silencioso
    }
  };

  useEffect(() => {
    reloadData();
  }, []);

  const selectedTrabajador = trabajadores.find((t) => t.id === Number(selectedTrabajadorId));

  const handleAddBienToSession = (bien: Bien) => {
    if (sessionBienes.some((b) => b.id === bien.id)) return;
    setSessionBienes((prev) => [...prev, bien]);
  };

  const handleRemoveFromSession = (id: number) => {
    setSessionBienes((prev) => prev.filter((b) => b.id !== id));
  };

  const handleConfirmarVinculacion = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMessage(null);
    setErrorMessage(null);

    if (!selectedTrabajadorId) {
      setErrorMessage('Seleccione un trabajador responsable.');
      return;
    }

    if (sessionBienes.length === 0) {
      setErrorMessage('Agregue al menos un bien patrimonial a la sesión.');
      return;
    }

    try {
      setLoading(true);
      const res = await apiClient.post<ApiResponse<any>>('/kits/vincular', {
        trabajador_id: Number(selectedTrabajadorId),
        oficina_id: selectedTrabajador?.oficina_id,
        bienes_ids: sessionBienes.map((b) => b.id),
        motivo: motivo.trim(),
      });

      if (res.data.success) {
        setSuccessMessage(
          `¡Vinculación Exitosa! Se asignaron ${sessionBienes.length} bienes al funcionario ${selectedTrabajador?.nombre_completo}.`
        );
        setSessionBienes([]);
        await reloadData();
      }
    } catch (err: any) {
      const errors = err.response?.data?.errors;
      const details =
        errors && typeof errors === 'object'
          ? Object.values(errors).flat().join(' · ')
          : '';
      setErrorMessage(details || err.response?.data?.message || 'Error al guardar la vinculación del kit.');
    } finally {
      setLoading(false);
    }
  };

  const filteredBienes = availableBienes.filter((b) => {
    const s = searchBien.toLowerCase().trim();
    if (!s) return true;
    return (
      b.codigo_qr.toLowerCase().includes(s) ||
      (b.nombre || '').toLowerCase().includes(s) ||
      (b.marca || '').toLowerCase().includes(s) ||
      (b.categoria || '').toLowerCase().includes(s)
    );
  });

  return (
    <div className="space-y-6">
      {/* Mensajes de Estado */}
      {successMessage && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2.5 text-xs font-semibold shadow-sm animate-fade-in">
          <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 flex items-center gap-2.5 text-xs font-semibold shadow-sm animate-fade-in">
          <ShieldCheck size={18} className="text-red-600 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Columna Izquierda: Selección de Custodio y Catálogo Disponible (5 cols) */}
        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900">1. Seleccionar Custodio Responsable</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Elige el trabajador municipal al que se le vinculará el kit de bienes.
            </p>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Trabajador Municipal
            </label>
            <select
              value={selectedTrabajadorId}
              onChange={(e) => setSelectedTrabajadorId(e.target.value ? Number(e.target.value) : '')}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-red-500 font-medium"
            >
              {trabajadores.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nombre_completo} · DNI: {t.dni} ({t.cargo} - {t.oficina?.sigla})
                </option>
              ))}
            </select>
          </div>

          {selectedTrabajador && (
            <div className="p-3 bg-blue-50/60 border border-blue-200/80 rounded-xl flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#1E3A8A] text-white flex items-center justify-center font-bold text-xs shrink-0">
                {selectedTrabajador.nombre_completo.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1 text-xs">
                <p className="font-bold text-slate-900 truncate">{selectedTrabajador.nombre_completo}</p>
                <p className="text-[11px] text-slate-500 truncate">
                  {selectedTrabajador.cargo} · {selectedTrabajador.oficina?.nombre}
                </p>
              </div>
            </div>
          )}

          {/* Buscador de Bienes para Agregar al Kit */}
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-800">2. Buscar Bienes del Catálogo</h3>
              <span className="text-[11px] text-slate-400">Clic en + para agregar</span>
            </div>

            <div className="relative">
              <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar por código QR, nombre o marca..."
                value={searchBien}
                onChange={(e) => {
                  setSearchBien(e.target.value);
                  setPageBienes(1);
                }}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-red-500"
              />
            </div>

            {/* Lista con Scroll de Bienes Disponibles */}
            <div className="max-h-64 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 bg-slate-50 text-xs">
              {filteredBienes.length === 0 ? (
                <p className="p-4 text-center text-slate-400">No se encontraron bienes</p>
              ) : (
                filteredBienes.slice((pageBienes - 1) * 10, pageBienes * 10).map((b) => {
                  const isAlreadyInSession = sessionBienes.some((item) => item.id === b.id);
                  return (
                    <div
                      key={b.id}
                      className="p-2.5 flex items-center justify-between gap-3 hover:bg-white transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="font-mono text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                            {b.codigo_qr}
                          </span>
                          <span className="text-[10px] text-slate-400 truncate">{b.categoria}</span>
                        </div>
                        <p className="font-semibold text-slate-800 truncate">{b.nombre}</p>
                        <div className="mt-1 flex items-center gap-1.5">
                          {b.trabajador ? (
                            <span
                              className="inline-flex items-center text-[10px] font-medium text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded truncate max-w-xs"
                              title={`Asignado a: ${b.trabajador.nombre_completo}`}
                            >
                              Asignado a: <strong className="ml-1 font-semibold">{b.trabajador.nombre_completo}</strong>
                            </span>
                          ) : (
                            <span className="inline-flex items-center text-[10px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                              Libre / Sin custodio
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isAlreadyInSession}
                        onClick={() => handleAddBienToSession(b)}
                        className={`p-1.5 rounded-lg text-xs font-bold transition-all ${
                          isAlreadyInSession
                            ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                            : 'bg-red-50 text-[#B91C1C] hover:bg-red-700 hover:text-white'
                        }`}
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {filteredBienes.length > 0 && (
              <TablePagination
                currentPage={pageBienes}
                lastPage={Math.max(1, Math.ceil(filteredBienes.length / 10))}
                total={filteredBienes.length}
                perPage={10}
                from={filteredBienes.length === 0 ? 0 : (pageBienes - 1) * 10 + 1}
                to={Math.min(pageBienes * 10, filteredBienes.length)}
                onPageChange={(p) => setPageBienes(p)}
                itemLabel="bienes"
              />
            )}
          </div>
        </div>

        {/* Columna Derecha: Bienes en esta Sesión y Confirmación (7 cols) */}
        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                3. Bienes en esta Sesión ({sessionBienes.length})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Revisa los equipos antes de confirmar la vinculación atómica.
              </p>
            </div>

            {sessionBienes.length > 0 && (
              <button
                type="button"
                onClick={() => setSessionBienes([])}
                className="text-[11px] font-semibold text-red-600 hover:underline"
              >
                Limpiar lista
              </button>
            )}
          </div>

          {/* Lista de bienes agregados */}
          {sessionBienes.length === 0 ? (
            <div className="py-16 text-center border-2 border-dashed border-slate-200 rounded-xl p-6 bg-slate-50">
              <Package size={32} className="mx-auto text-slate-300 mb-2" />
              <p className="text-xs font-semibold text-slate-600">No hay bienes en la sesión actual</p>
              <p className="text-[11px] text-slate-400 mt-1 max-w-xs mx-auto">
                Selecciona bienes del panel izquierdo para agregarlos al kit de trabajo del custodio.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {sessionBienes.map((b) => (
                <div
                  key={b.id}
                  className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="font-mono text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                        {b.codigo_qr}
                      </span>
                      <span className="text-[10px] text-slate-400">{b.marca}</span>
                    </div>
                    <p className="font-bold text-slate-800 truncate">{b.nombre}</p>
                    <p className="text-[11px] text-slate-500">
                      Serie: {b.numero_serie || 'Sin Serie'} · {b.estado_conservacion}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemoveFromSession(b.id)}
                    className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Motivo de Asignación */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Motivo o Detalle de Asignación
            </label>
            <input
              type="text"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-red-500"
              placeholder="Ej: Entrega de equipamiento para nueva función"
            />
          </div>

          {/* Botón de Confirmación */}
          <button
            type="button"
            disabled={loading || sessionBienes.length === 0}
            onClick={handleConfirmarVinculacion}
            className="w-full py-3 px-4 bg-[#B91C1C] hover:bg-red-800 text-white rounded-xl text-xs font-bold shadow-md shadow-red-700/20 flex items-center justify-center gap-2 transition-all disabled:opacity-50"
          >
            <ArrowLeftRight size={16} />
            <span>
              {loading
                ? 'Procesando Vinculación...'
                : `Confirmar Vinculación (${sessionBienes.length} bienes)`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default KitsPage;
