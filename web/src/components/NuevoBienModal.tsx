import React, { useState, useEffect, useRef } from 'react';
import { X, QrCode, PlusCircle, Camera, CheckCircle2 } from 'lucide-react';
import apiClient from '../services/apiClient';
import { compressImageFile } from '../utils/imageCompressor';
import type { Oficina, Trabajador, EstadoConservacion, TipoGestionBien, ApiResponse, Bien } from '../types';

interface NuevoBienModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (bien: Bien) => void;
}

export const NuevoBienModal: React.FC<NuevoBienModalProps> = ({ isOpen, onClose, onCreated }) => {
  const [codigoQr, setCodigoQr] = useState('');
  const [codigoPatrimonial, setCodigoPatrimonial] = useState('');
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState('Equipos de Cómputo');
  const [marca, setMarca] = useState('');
  const [modelo, setModelo] = useState('');
  const [numeroSerie, setNumeroSerie] = useState('');
  const [estadoConservacion, setEstadoConservacion] = useState<EstadoConservacion>('BUENO');
  const [tipoGestion] = useState<TipoGestionBien>('ACTIVO_UNICO');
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

  useEffect(() => {
    if (isOpen) {
      setErrorMsg(null);
      // Cargar catálogos
      Promise.all([
        apiClient.get<ApiResponse<Oficina[]>>('/oficinas'),
        apiClient.get<ApiResponse<Trabajador[]>>('/trabajadores'),
      ])
        .then(([ofRes, trabRes]) => {
          if (ofRes.data.success) {
            setOficinas(ofRes.data.data);
            if (ofRes.data.data.length > 0 && !oficinaId) {
              setOficinaId(ofRes.data.data[0].id);
            }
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codigoQr.trim() || !nombre.trim() || !marca.trim() || !modelo.trim() || !oficinaId) {
      setErrorMsg('Por favor complete los campos obligatorios: Código QR, Nombre, Marca, Modelo y Oficina.');
      return;
    }

    try {
      setLoading(true);
      setErrorMsg(null);
      const res = await apiClient.post<ApiResponse<Bien>>('/bienes', {
        codigo_qr: codigoQr.trim().toUpperCase(),
        codigo_patrimonial: codigoPatrimonial.trim() || null,
        tipo_gestion: tipoGestion,
        nombre: nombre.trim(),
        categoria: categoria.trim(),
        marca: marca.trim(),
        modelo: modelo.trim(),
        numero_serie: numeroSerie.trim() || null,
        estado_conservacion: estadoConservacion,
        oficina_id: Number(oficinaId),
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
            alert('El bien fue registrado con éxito, pero hubo un error al subir la foto. Puede subirla desde la ficha del bien.');
          }
        }

        if (onCreated) onCreated(finalBien);
        onClose();

        // Reset
        setCodigoQr('');
        setCodigoPatrimonial('');
        setNombre('');
        setMarca('');
        setModelo('');
        setNumeroSerie('');
        setObservaciones('');
        handleRemovePhoto();
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Error al registrar el bien.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden my-8">
        {/* Cabecera */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-red-100 flex items-center justify-center text-red-700">
              <PlusCircle size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800">Registrar Nuevo Bien Patrimonial</h2>
              <p className="text-xs text-slate-500">Ingreso al catálogo institucional de la Municipalidad Distrital de Marcona</p>
            </div>
          </div>
          <button
            onClick={onClose}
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

        {/* Formulario */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Código QR */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Código QR / Etiqueta <span className="text-red-600">*</span>
              </label>
              <div className="relative">
                <QrCode size={16} className="absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Ej: MDM-2026-00125"
                  value={codigoQr}
                  onChange={(e) => setCodigoQr(e.target.value.toUpperCase())}
                  required
                  className="w-full pl-9 pr-3 py-2 text-xs font-mono uppercase bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
                />
              </div>
            </div>

            {/* Código Patrimonial */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Código Patrimonial SBN (Opcional)
              </label>
              <input
                type="text"
                placeholder="Ej: 7408.0500.0012"
                value={codigoPatrimonial}
                onChange={(e) => setCodigoPatrimonial(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
              />
            </div>
          </div>

          {/* Nombre */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Descripción / Nombre del Bien <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              placeholder="Ej: Laptop HP ProBook 450 G9 Intel Core i7"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              required
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Categoría */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Categoría <span className="text-red-600">*</span>
              </label>
              <select
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
              >
                <option value="Equipos de Cómputo">Equipos de Cómputo</option>
                <option value="Mobiliario">Mobiliario</option>
                <option value="Vehículos y Maquinaria">Vehículos y Maquinaria</option>
                <option value="Comunicaciones">Comunicaciones</option>
                <option value="Audio y Video">Audio y Video</option>
                <option value="Otros Activos">Otros Activos</option>
              </select>
            </div>

            {/* Marca */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Marca <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                placeholder="Ej: HP, Dell, Lenovo"
                value={marca}
                onChange={(e) => setMarca(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
              />
            </div>

            {/* Modelo */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Modelo <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                placeholder="Ej: ProBook 450 G9"
                value={modelo}
                onChange={(e) => setModelo(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* N.º de Serie */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Número de Serie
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
                <option value="BAJA">PARA BAJA PATRIMONIAL</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Oficina */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Oficina / Gerencia Asignada <span className="text-red-600">*</span>
              </label>
              <select
                value={oficinaId}
                onChange={(e) => setOficinaId(e.target.value ? Number(e.target.value) : '')}
                required
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
              >
                <option value="">Seleccione oficina...</option>
                {oficinas.map((of) => (
                  <option key={of.id} value={of.id}>
                    {of.sigla} - {of.nombre}
                  </option>
                ))}
              </select>
            </div>

            {/* Trabajador Responsable */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Custodio / Responsable (Opcional)
              </label>
              <select
                value={trabajadorId}
                onChange={(e) => setTrabajadorId(e.target.value ? Number(e.target.value) : '')}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
              >
                <option value="">Sin custodio asignado (En almacén / reserva)</option>
                {trabajadores.map((tr) => (
                  <option key={tr.id} value={tr.id}>
                    {tr.nombre_completo} ({tr.cargo})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Fotografía del Bien (Opcional) */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Fotografía del Bien (Opcional)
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
              Observaciones o Notas Adicionales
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
              onClick={onClose}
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
              {loading ? 'Guardando...' : 'Guardar y Registrar Bien'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
