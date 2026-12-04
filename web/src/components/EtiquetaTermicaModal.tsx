import React, { useState, useEffect } from 'react';
import { X, Printer, FileDown, CheckCircle2, Check } from 'lucide-react';
import type { Bien } from '../types';
import { getEtiquetaComponenteLabel } from '../constants/categorias';
import { marcarBienImpreso } from '../services/apiClient';
import { EtiquetaPatrimonialCanvas } from './EtiquetaPatrimonialCanvas';
import {
  printThermalLabel,
  downloadThermalLabel,
  printThermalLabelDataUrl,
  getThermalCalibration,
  type ThermalCalibration,
} from '../utils/thermalPrint';
import { ThermalCalibrationPanel } from './ThermalCalibrationPanel';

// Re-exportar funciones para compatibilidad
export { printThermalLabel, downloadThermalLabel, printThermalLabelDataUrl };

interface EtiquetaTermicaModalProps {
  isOpen: boolean;
  onClose: () => void;
  bien: Bien | null;
  onPrinted?: (updatedBien: Bien) => void;
}

export const EtiquetaTermicaModal: React.FC<EtiquetaTermicaModalProps> = ({
  isOpen,
  onClose,
  bien,
  onPrinted,
}) => {
  const [canvasInstance, setCanvasInstance] = useState<HTMLCanvasElement | null>(null);
  const [printSuccess, setPrintSuccess] = useState(false);
  const [markingPrinted, setMarkingPrinted] = useState(false);
  const [markedDone, setMarkedDone] = useState(false);
  const [calibration, setCalibration] = useState<ThermalCalibration>(getThermalCalibration());

  useEffect(() => {
    setMarkedDone(false);
    setPrintSuccess(false);
  }, [bien?.id, bien?.requiere_reimpresion, isOpen]);

  if (!isOpen || !bien) return null;

  const isPendingReprint = Boolean(bien.requiere_reimpresion) && !markedDone;

  const syncMarkPrinted = async () => {
    if (!bien.requiere_reimpresion || markedDone) return;
    try {
      setMarkingPrinted(true);
      const updated = await marcarBienImpreso(bien.id);
      setMarkedDone(true);
      if (updated && onPrinted) {
        onPrinted(updated);
      } else if (onPrinted) {
        onPrinted({ ...bien, requiere_reimpresion: false });
      }
    } catch {
      // No bloquear la impresión si falla la sincronización en segundo plano
    } finally {
      setMarkingPrinted(false);
    }
  };

  const handlePrint = () => {
    if (!canvasInstance) return;
    printThermalLabel(canvasInstance, calibration);
    setPrintSuccess(true);
    setTimeout(() => setPrintSuccess(false), 3000);
    if (bien.requiere_reimpresion && !markedDone) {
      void syncMarkPrinted();
    }
  };

  const handleDownload = () => {
    if (!canvasInstance) return;
    downloadThermalLabel(canvasInstance, bien.codigo_qr);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-6 animate-scale-in">
        {/* Cabecera del Modal */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/80">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-red-100 text-[#B91C1C] flex items-center justify-center font-bold">
              <Printer size={18} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Imprimir Etiqueta Térmica
              </h3>
              <p className="text-[11px] text-slate-500 font-mono">
                Formato estándar: 50 × 30 mm (203 DPI)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200/60 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Contenido Central: Vista Previa Canvas + Info */}
        <div className="p-6 space-y-5">
          {/* Badge informativo de hardware */}
          <div className="flex items-center justify-between px-3.5 py-2 bg-slate-100/80 rounded-lg border border-slate-200 text-[11px] text-slate-600">
            <span className="font-semibold text-slate-800">
              Compatible: Xprinter XP-P323B / Rollo Térmico 50×30mm
            </span>
            <span className="font-mono text-slate-500">1-bit B&W</span>
          </div>

          {/* Canvas de Alta Nitidez */}
          <div className="py-2">
            <EtiquetaPatrimonialCanvas
              bien={bien}
              onCanvasReady={(c) => setCanvasInstance(c)}
            />
          </div>

          {/* Calibración de Impresora Térmica */}
          <ThermalCalibrationPanel
            calibration={calibration}
            onChange={setCalibration}
          />

          {/* Resumen del Bien */}
          <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200/80 space-y-1.5 text-xs">
            <div className="flex justify-between items-center">
              <span className="text-slate-500 font-medium">Código Patrimonial / QR:</span>
              <span className="font-mono font-bold text-slate-900 text-sm">
                {bien.codigo_qr}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-500 font-medium">Componente:</span>
              <span className="font-semibold text-slate-800 text-right truncate max-w-[260px]">
                {getEtiquetaComponenteLabel(bien)}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-500 font-medium">Oficina asignada:</span>
              <span className="font-semibold text-blue-700">
                {bien.oficina?.sigla ? `[${bien.oficina.sigla}] ` : ''}
                {bien.oficina?.nombre || 'General'}
              </span>
            </div>
            {bien.oficina?.gerencia && (
              <div className="flex justify-between items-center text-[11px]">
                <span className="text-slate-400">Gerencia:</span>
                <span className="text-slate-600 font-medium text-right truncate max-w-[260px]">
                  {bien.oficina.gerencia}
                </span>
              </div>
            )}
            {bien.oficina?.subgerencia && (
              <div className="flex justify-between items-center text-[11px]">
                <span className="text-slate-400">Subgerencia:</span>
                <span className="text-slate-600 font-medium text-right truncate max-w-[260px]">
                  {bien.oficina.subgerencia}
                </span>
              </div>
            )}
          </div>

          {printSuccess && (
            <div className="flex items-center gap-2 p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs font-semibold">
              <CheckCircle2 size={16} className="text-emerald-600" />
              <span>Diálogo de impresión térmica enviado al navegador.</span>
            </div>
          )}

          {isPendingReprint && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 bg-amber-50 border border-amber-200 text-amber-900 rounded-lg text-[11px]">
              <span className="font-medium">
                Este bien tiene etiqueta pendiente de reimprimir.
              </span>
              <button
                type="button"
                disabled={markingPrinted}
                onClick={syncMarkPrinted}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-md font-bold shrink-0 transition-colors disabled:opacity-50"
              >
                <Check size={12} />
                <span>{markingPrinted ? 'Marcando...' : 'Marcar como impresa'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Footer con Acciones */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-t border-slate-200">
          <button
            type="button"
            onClick={handleDownload}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold rounded-xl shadow-sm transition-colors"
          >
            <FileDown size={15} />
            <span>Descargar PNG</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-200/80 hover:bg-slate-300 text-slate-700 text-xs font-bold rounded-xl transition-colors"
            >
              Cerrar
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={!canvasInstance}
              className="flex items-center gap-1.5 px-5 py-2 bg-[#B91C1C] hover:bg-red-800 text-white text-xs font-bold rounded-xl shadow-md transition-all active:scale-95 disabled:opacity-50"
            >
              <Printer size={15} />
              <span>Imprimir Etiqueta (50×30 mm)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
