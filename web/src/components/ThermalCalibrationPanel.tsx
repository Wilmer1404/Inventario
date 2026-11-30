import React, { useState } from 'react';
import { SlidersHorizontal, ChevronDown, ChevronUp, RotateCcw, Info } from 'lucide-react';
import {
  type ThermalCalibration,
  saveThermalCalibration,
  resetThermalCalibration,
} from '../utils/thermalPrint';

interface ThermalCalibrationPanelProps {
  calibration: ThermalCalibration;
  onChange: (cal: ThermalCalibration) => void;
  className?: string;
}

export const ThermalCalibrationPanel: React.FC<ThermalCalibrationPanelProps> = ({
  calibration,
  onChange,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);

  const handleModeChange = (mode: '72mm_centered' | '50mm_exact') => {
    const updated: ThermalCalibration = {
      ...calibration,
      pageMode: mode,
    };
    saveThermalCalibration(updated);
    onChange(updated);
  };

  const handleOffsetXChange = (delta: number) => {
    const next = Math.max(-15, Math.min(15, Math.round((calibration.offsetXMm + delta) * 10) / 10));
    const updated: ThermalCalibration = {
      ...calibration,
      offsetXMm: next,
    };
    saveThermalCalibration(updated);
    onChange(updated);
  };

  const handleOffsetYChange = (delta: number) => {
    const next = Math.max(-6, Math.min(6, Math.round((calibration.offsetYMm + delta) * 10) / 10));
    const updated: ThermalCalibration = {
      ...calibration,
      offsetYMm: next,
    };
    saveThermalCalibration(updated);
    onChange(updated);
  };

  const handleReset = () => {
    const reset = resetThermalCalibration();
    onChange(reset);
  };

  const isDefault =
    calibration.pageMode === '72mm_centered' &&
    calibration.offsetXMm === 0 &&
    calibration.offsetYMm === 0;

  const summaryText =
    calibration.pageMode === '72mm_centered'
      ? `72mm centrado (${calibration.offsetXMm >= 0 ? '+' : ''}${calibration.offsetXMm.toFixed(1)}mm)`
      : `50mm exacto (${calibration.offsetXMm >= 0 ? '+' : ''}${calibration.offsetXMm.toFixed(1)}mm)`;

  return (
    <div className={`w-full bg-slate-50 border border-slate-200/90 rounded-xl overflow-hidden text-xs ${className}`}>
      {/* Botón de apertura / cabecera */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-slate-100/70 transition-colors text-left"
      >
        <div className="flex items-center gap-2 text-slate-700">
          <SlidersHorizontal size={14} className="text-slate-500" />
          <span className="font-semibold text-slate-800">Calibración de impresora (XP-P323B)</span>
          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-200/80 text-slate-700 font-medium">
            {summaryText}
          </span>
        </div>
        <div className="text-slate-400">
          {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </div>
      </button>

      {/* Contenido desplegable */}
      {isOpen && (
        <div className="p-3.5 pt-2 border-t border-slate-200/80 space-y-3 bg-white/60 animate-fade-in">
          {/* Selector de Modo de Cabezal */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Ancho de cabezal y centrado
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleModeChange('72mm_centered')}
                className={`px-3 py-2 rounded-lg border text-left transition-all ${
                  calibration.pageMode === '72mm_centered'
                    ? 'border-red-500 bg-red-50/70 text-red-900 font-bold shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 font-medium'
                }`}
              >
                <div className="text-[11px] font-bold">Cabezal 72 mm centrado</div>
                <div className="text-[10px] text-slate-500 font-normal">
                  Recomendado para Xprinter XP-P323B
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleModeChange('50mm_exact')}
                className={`px-3 py-2 rounded-lg border text-left transition-all ${
                  calibration.pageMode === '50mm_exact'
                    ? 'border-red-500 bg-red-50/70 text-red-900 font-bold shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 font-medium'
                }`}
              >
                <div className="text-[11px] font-bold">Etiqueta exacta 50 mm</div>
                <div className="text-[10px] text-slate-500 font-normal">
                  Impresoras de 58 mm o driver alineado a x=0
                </div>
              </button>
            </div>
          </div>

          {/* Ajustes milimétricos X / Y */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {/* Horizontal (X mm) */}
            <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
              <div className="flex justify-between items-center mb-1.5">
                <span className="text-[11px] font-bold text-slate-700">Horizontal (X mm)</span>
                <span className="font-mono text-xs font-bold text-slate-900 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                  {calibration.offsetXMm >= 0 ? `+${calibration.offsetXMm.toFixed(1)}` : calibration.offsetXMm.toFixed(1)} mm
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleOffsetXChange(-0.5)}
                  disabled={calibration.offsetXMm <= -15}
                  className="w-8 h-7 bg-white hover:bg-slate-100 disabled:opacity-40 border border-slate-300 rounded font-bold text-slate-700 flex items-center justify-center text-xs transition-colors"
                  title="Mover 0.5 mm a la izquierda"
                >
                  -0.5
                </button>
                <button
                  type="button"
                  onClick={() => handleOffsetXChange(+0.5)}
                  disabled={calibration.offsetXMm >= 15}
                  className="w-8 h-7 bg-white hover:bg-slate-100 disabled:opacity-40 border border-slate-300 rounded font-bold text-slate-700 flex items-center justify-center text-xs transition-colors"
                  title="Mover 0.5 mm a la derecha"
                >
                  +0.5
                </button>
                <span className="text-[10px] text-slate-400 ml-1">
                  {calibration.offsetXMm < 0 ? '← Izquierda' : calibration.offsetXMm > 0 ? 'Derecha →' : 'Centrado'}
                </span>
              </div>
            </div>

            {/* Vertical (Y mm) */}
            <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
              <div className="flex justify-between items-center mb-1.5">
                <span className="text-[11px] font-bold text-slate-700">Vertical (Y mm)</span>
                <span className="font-mono text-xs font-bold text-slate-900 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                  {calibration.offsetYMm >= 0 ? `+${calibration.offsetYMm.toFixed(1)}` : calibration.offsetYMm.toFixed(1)} mm
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleOffsetYChange(-0.5)}
                  disabled={calibration.offsetYMm <= -6}
                  className="w-8 h-7 bg-white hover:bg-slate-100 disabled:opacity-40 border border-slate-300 rounded font-bold text-slate-700 flex items-center justify-center text-xs transition-colors"
                  title="Subir 0.5 mm"
                >
                  -0.5
                </button>
                <button
                  type="button"
                  onClick={() => handleOffsetYChange(+0.5)}
                  disabled={calibration.offsetYMm >= 6}
                  className="w-8 h-7 bg-white hover:bg-slate-100 disabled:opacity-40 border border-slate-300 rounded font-bold text-slate-700 flex items-center justify-center text-xs transition-colors"
                  title="Bajar 0.5 mm"
                >
                  +0.5
                </button>
                <span className="text-[10px] text-slate-400 ml-1">
                  {calibration.offsetYMm < 0 ? '↑ Subir' : calibration.offsetYMm > 0 ? 'Bajar ↓' : 'Centrado'}
                </span>
              </div>
            </div>
          </div>

          {/* Pie del panel con botón Restablecer y Nota */}
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-start gap-1.5 text-slate-500 text-[10.5px] max-w-[340px]">
              <Info size={13} className="shrink-0 mt-0.5 text-slate-400" />
              <span>En XP-P323B, deja el papel del driver en 72×30 mm y ajusta X si se corre a izquierda o derecha.</span>
            </div>

            <button
              type="button"
              onClick={handleReset}
              disabled={isDefault}
              className="flex items-center gap-1 px-2.5 py-1 text-[11px] text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors disabled:opacity-40 font-medium"
            >
              <RotateCcw size={12} />
              <span>Restablecer</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
