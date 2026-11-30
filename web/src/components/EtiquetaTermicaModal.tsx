import React, { useState } from 'react';
import { X, Printer, FileDown, CheckCircle2 } from 'lucide-react';
import type { Bien } from '../types';
import { EtiquetaPatrimonialCanvas } from './EtiquetaPatrimonialCanvas';

interface EtiquetaTermicaModalProps {
  isOpen: boolean;
  onClose: () => void;
  bien: Bien | null;
}

/**
 * Disparar impresión térmica directa (50 × 30 mm) vía iframe sin márgenes ni cabeceras
 */
export function printThermalLabel(canvas: HTMLCanvasElement) {
  const dataUrl = canvas.toDataURL('image/png');

  // Eliminar iframe previo si existe
  const oldIframe = document.getElementById('thermal-print-iframe');
  if (oldIframe) {
    oldIframe.remove();
  }

  const iframe = document.createElement('iframe');
  iframe.id = 'thermal-print-iframe';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) return;

  doc.open();
  doc.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Etiqueta ${Date.now()}</title>
        <style>
          @page {
            size: 50mm 30mm;
            margin: 0;
          }
          * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
          }
          html, body {
            width: 50mm;
            height: 30mm;
            margin: 0;
            padding: 0;
            background: #ffffff;
            overflow: hidden;
          }
          img {
            width: 50mm;
            height: 30mm;
            display: block;
            image-rendering: -webkit-optimize-contrast;
            image-rendering: crisp-edges;
            image-rendering: pixelated;
          }
        </style>
      </head>
      <body>
        <img src="${dataUrl}" onload="window.focus(); window.print();" />
      </body>
    </html>
  `);
  doc.close();

  // Limpiar iframe tras la llamada de impresión
  setTimeout(() => {
    iframe.remove();
  }, 4000);
}

/**
 * Descargar imagen PNG de la etiqueta 50 × 30 mm
 */
export function downloadThermalLabel(canvas: HTMLCanvasElement, codigoQr: string) {
  const link = document.createElement('a');
  link.download = `${(codigoQr || 'etiqueta-50x30').trim().toUpperCase()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export const EtiquetaTermicaModal: React.FC<EtiquetaTermicaModalProps> = ({
  isOpen,
  onClose,
  bien,
}) => {
  const [canvasInstance, setCanvasInstance] = useState<HTMLCanvasElement | null>(null);
  const [printSuccess, setPrintSuccess] = useState(false);

  if (!isOpen || !bien) return null;

  const handlePrint = () => {
    if (!canvasInstance) return;
    printThermalLabel(canvasInstance);
    setPrintSuccess(true);
    setTimeout(() => setPrintSuccess(false), 3000);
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
                {bien.nombre}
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
