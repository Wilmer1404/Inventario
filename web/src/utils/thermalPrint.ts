export interface ThermalCalibration {
  pageMode: '72mm_centered' | '50mm_exact';
  offsetXMm: number; // default 0, rango [-15, +15], paso 0.5
  offsetYMm: number; // default 0, rango [-6, +6], paso 0.5
}

export const STORAGE_CALIBRATION_KEY = 'patrimonio_thermal_calibration_v1';

export const DEFAULT_THERMAL_CALIBRATION: ThermalCalibration = {
  pageMode: '72mm_centered',
  offsetXMm: 0,
  offsetYMm: 0,
};

/**
 * Obtener la calibración guardada en localStorage o los valores por defecto
 */
export function getThermalCalibration(): ThermalCalibration {
  try {
    const raw = localStorage.getItem(STORAGE_CALIBRATION_KEY);
    if (!raw) return { ...DEFAULT_THERMAL_CALIBRATION };
    const parsed = JSON.parse(raw);
    return {
      pageMode: parsed.pageMode === '50mm_exact' ? '50mm_exact' : '72mm_centered',
      offsetXMm:
        typeof parsed.offsetXMm === 'number'
          ? Math.max(-15, Math.min(15, parsed.offsetXMm))
          : 0,
      offsetYMm:
        typeof parsed.offsetYMm === 'number'
          ? Math.max(-6, Math.min(6, parsed.offsetYMm))
          : 0,
    };
  } catch {
    return { ...DEFAULT_THERMAL_CALIBRATION };
  }
}

/**
 * Guardar la calibración térmica en localStorage
 */
export function saveThermalCalibration(cal: ThermalCalibration): void {
  try {
    const sanitized: ThermalCalibration = {
      pageMode: cal.pageMode === '50mm_exact' ? '50mm_exact' : '72mm_centered',
      offsetXMm: Math.max(-15, Math.min(15, Math.round((Number(cal.offsetXMm) || 0) * 10) / 10)),
      offsetYMm: Math.max(-6, Math.min(6, Math.round((Number(cal.offsetYMm) || 0) * 10) / 10)),
    };
    localStorage.setItem(STORAGE_CALIBRATION_KEY, JSON.stringify(sanitized));
  } catch {
    // Manejo seguro si localStorage está deshabilitado o lleno
  }
}

/**
 * Restablecer calibración a los valores recomendados de fábrica para XP-P323B
 */
export function resetThermalCalibration(): ThermalCalibration {
  saveThermalCalibration(DEFAULT_THERMAL_CALIBRATION);
  return { ...DEFAULT_THERMAL_CALIBRATION };
}

/**
 * Disparar impresión térmica usando dataUrl y calibración física (XP-P323B / 50x30 mm)
 */
export function printThermalLabelDataUrl(
  dataUrl: string,
  calibration?: ThermalCalibration
): void {
  const cal = calibration || getThermalCalibration();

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

  const is72mm = cal.pageMode === '72mm_centered';
  const pageWidthMm = is72mm ? 72 : 50;
  // En cabezal de 72mm centrado, el rollo de 50mm tiene un margen físico de 11mm ((72-50)/2)
  const leftPosition = is72mm
    ? `calc(11mm + ${cal.offsetXMm}mm)`
    : `${cal.offsetXMm}mm`;
  const topPosition = `${cal.offsetYMm}mm`;

  doc.open();
  doc.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Etiqueta ${Date.now()}</title>
        <style>
          @page {
            size: ${pageWidthMm}mm 30mm;
            margin: 0;
          }
          * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
          }
          html, body {
            width: ${pageWidthMm}mm;
            height: 30mm;
            margin: 0;
            padding: 0;
            background: #ffffff;
            overflow: hidden;
            position: relative;
          }
          img {
            position: absolute;
            width: 50mm;
            height: 30mm;
            left: ${leftPosition};
            top: ${topPosition};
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
 * Disparar impresión térmica a partir de un elemento HTMLCanvasElement
 */
export function printThermalLabel(
  canvas: HTMLCanvasElement,
  calibration?: ThermalCalibration
): void {
  printThermalLabelDataUrl(canvas.toDataURL('image/png'), calibration);
}

/**
 * Descargar imagen PNG de la etiqueta 50 × 30 mm
 */
export function downloadThermalLabel(canvas: HTMLCanvasElement, codigoQr: string): void {
  const link = document.createElement('a');
  link.download = `${(codigoQr || 'etiqueta-50x30').trim().toUpperCase()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
