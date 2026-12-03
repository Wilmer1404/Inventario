import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import type { Bien } from '../types';
import escudoMarconaUrl from '../assets/etiqueta/escudo-marcona.jpg';
import logoOtiUrl from '../assets/etiqueta/logo-oti-isotipo.png';

interface EtiquetaPatrimonialCanvasProps {
  bien: Bien;
  className?: string;
  onCanvasReady?: (canvas: HTMLCanvasElement) => void;
}

// Binarizar región del canvas a blanco y negro puro (#000000 o #FFFFFF)
function binarizeRegion(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  threshold = 210
) {
  try {
    const imgData = ctx.getImageData(x, y, w, h);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const alpha = d[i + 3];
      if (alpha < 60) {
        // Transparencia -> Fondo blanco
        d[i] = 255;
        d[i + 1] = 255;
        d[i + 2] = 255;
        d[i + 3] = 255;
      } else {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const val = lum < threshold ? 0 : 255;
        d[i] = val;
        d[i + 1] = val;
        d[i + 2] = val;
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(imgData, x, y);
  } catch {
    // Si hay restricción CORS en canvas, continuar sin romper
  }
}

// Ajuste automático de texto en múltiples líneas con truncado seguro en última línea
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let currentLine = words[0];

  for (let i = 1; i < words.length; i++) {
    const word = words[i];
    const width = ctx.measureText(currentLine + ' ' + word).width;
    if (width <= maxWidth) {
      currentLine += ' ' + word;
    } else {
      lines.push(currentLine);
      currentLine = word;
      if (lines.length === maxLines - 1) {
        const remaining = words.slice(i).join(' ');
        let lastLine = remaining;
        while (ctx.measureText(lastLine).width > maxWidth && lastLine.length > 4) {
          lastLine = lastLine.slice(0, -4) + '...';
        }
        lines.push(lastLine);
        return lines;
      }
    }
  }
  lines.push(currentLine);
  return lines;
}

// Escalado dinámico de tipografía para nombres de oficinas/subgerencias largas
function getColumnTypography(textLength: number): { font: string; lineHeight: number; maxLines: number } {
  if (textLength > 55) {
    return {
      font: 'bold 12px Arial, Helvetica, sans-serif',
      lineHeight: 15,
      maxLines: 5,
    };
  }
  if (textLength > 35) {
    return {
      font: 'bold 14px Arial, Helvetica, sans-serif',
      lineHeight: 18,
      maxLines: 5,
    };
  }
  return {
    font: 'bold 16.5px Arial, Helvetica, sans-serif',
    lineHeight: 22,
    maxLines: 4,
  };
}

// Dibujar líneas centradas verticalmente
function drawCenteredLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  centerX: number,
  centerY: number,
  lineHeight: number
) {
  const totalHeight = lines.length * lineHeight;
  let startY = centerY - totalHeight / 2 + lineHeight / 2;
  for (const line of lines) {
    ctx.fillText(line, centerX, startY);
    startY += lineHeight;
  }
}

// Rectángulo con esquinas redondeadas
function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export const EtiquetaPatrimonialCanvas: React.FC<EtiquetaPatrimonialCanvasProps> = ({
  bien,
  className = '',
  onCanvasReady,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [rendered, setRendered] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let isMounted = true;

    const render = async () => {
      // 1. Fondo blanco puro
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, 800, 480);

      // 2. Marco exterior con bordes redondeados y línea negra nítida
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 4;
      roundRect(ctx, 12, 12, 776, 456, 16);
      ctx.stroke();

      // 3. Cabecera Superior: Franja negra sólida centrada "MUNICIPALIDAD DE MARCONA"
      ctx.fillStyle = '#000000';
      roundRect(ctx, 96, 26, 608, 48, 8);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 22px Arial, Helvetica, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('MUNICIPALIDAD DE MARCONA', 400, 50);

      // 4. Cargar y dibujar Escudo de Marcona (Esquina Superior Izquierda)
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = escudoMarconaUrl;
        img.onload = () => {
          if (!isMounted) return resolve();
          // Dimensiones: 58x62 en (26, 20)
          ctx.drawImage(img, 26, 18, 58, 62);
          binarizeRegion(ctx, 26, 18, 58, 62, 220);
          resolve();
        };
        img.onerror = () => {
          // Fallback vector si la imagen no carga
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 2;
          ctx.strokeRect(28, 22, 54, 56);
          ctx.fillStyle = '#000000';
          ctx.font = 'bold 10px Arial';
          ctx.textAlign = 'center';
          ctx.fillText('ESCUDO', 55, 52);
          resolve();
        };
      });

      // 5. Cargar y dibujar Isotipo OTI (Esquina Superior Derecha)
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = logoOtiUrl;
        img.onload = () => {
          if (!isMounted) return resolve();
          // Dimensiones: 62x56 en (714, 20)
          ctx.drawImage(img, 714, 20, 62, 56);
          binarizeRegion(ctx, 714, 20, 62, 56, 220);
          resolve();
        };
        img.onerror = () => {
          // Fallback vector si la imagen no carga
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 2;
          ctx.strokeRect(716, 22, 54, 56);
          ctx.fillStyle = '#000000';
          ctx.font = 'bold 12px Arial';
          ctx.textAlign = 'center';
          ctx.fillText('OTI', 743, 52);
          resolve();
        };
      });

      // 6. Generar Código QR Nítido en el Centro (315, 92, 170x170)
      const cleanQr = (bien.codigo_qr || '').trim();
      if (cleanQr) {
        try {
          const qrCanvas = document.createElement('canvas');
          await QRCode.toCanvas(qrCanvas, cleanQr, {
            width: 170,
            margin: 1,
            errorCorrectionLevel: 'M',
            color: {
              dark: '#000000',
              light: '#FFFFFF',
            },
          });
          ctx.drawImage(qrCanvas, 315, 92, 170, 170);
        } catch {
          // Fallback de texto si falla QR
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 2;
          ctx.strokeRect(315, 92, 170, 170);
          ctx.fillStyle = '#000000';
          ctx.font = 'bold 16px Arial';
          ctx.textAlign = 'center';
          ctx.fillText('QR CODE', 400, 177);
        }
      }

      // 7. Zona Central Izquierda: Gerencia (o nombre de oficina)
      ctx.fillStyle = '#000000';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const textoGerencia = (
        bien.oficina?.gerencia ||
        bien.oficina?.nombre ||
        'OFICINA MUNICIPAL'
      ).toUpperCase();

      const typoGerencia = getColumnTypography(textoGerencia.length);
      ctx.font = typoGerencia.font;
      const lineasGerencia = wrapText(ctx, textoGerencia, 250, typoGerencia.maxLines);
      drawCenteredLines(ctx, lineasGerencia, 166, 177, typoGerencia.lineHeight);

      // 8. Zona Central Derecha: Subgerencia (o DESPACHO PRINCIPAL)
      let textoSubgerencia = '';
      if (bien.oficina?.subgerencia && bien.oficina.subgerencia.trim() !== '') {
        textoSubgerencia = bien.oficina.subgerencia.trim().toUpperCase();
      } else {
        const sigla = (bien.oficina?.sigla || '').trim().toUpperCase();
        if (sigla === 'SEMSEEM' || sigla === 'SEMAPAM') {
          textoSubgerencia = sigla;
        } else {
          textoSubgerencia = 'DESPACHO PRINCIPAL';
        }
      }

      const typoSubgerencia = getColumnTypography(textoSubgerencia.length);
      ctx.font = typoSubgerencia.font;
      const lineasSubgerencia = wrapText(ctx, textoSubgerencia, 250, typoSubgerencia.maxLines);
      drawCenteredLines(ctx, lineasSubgerencia, 634, 177, typoSubgerencia.lineHeight);

      // 9. Cápsula de Componente (debajo del QR, centrado)
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 3;
      roundRect(ctx, 36, 276, 728, 44, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#000000';
      ctx.font = 'bold 18px Arial, Helvetica, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      let compText = `COMPONENTE: ${(
        bien.nombre ||
        bien.subcategoria ||
        bien.categoria ||
        'BIEN PATRIMONIAL'
      ).toUpperCase()}`;
      while (ctx.measureText(compText).width > 700 && compText.length > 15) {
        compText = compText.slice(0, -4) + '...';
      }
      ctx.fillText(compText, 400, 298);

      // 10. Código Principal Grande sin espacios (ej. OTI-2026-0049)
      ctx.fillStyle = '#000000';
      ctx.font = '900 36px "Courier New", Courier, monospace, Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cleanQr, 400, 356);

      // 11. Pie Fijo Inferior: Franja centrada negra con "INV. TECNOLÓGICO"
      ctx.fillStyle = '#000000';
      roundRect(ctx, 240, 408, 320, 44, 8);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 21px Arial, Helvetica, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('INV. TECNOLÓGICO', 400, 430);

      if (isMounted) {
        setRendered(true);
        if (onCanvasReady) onCanvasReady(canvas);
      }
    };

    render();

    return () => {
      isMounted = false;
    };
  }, [bien, onCanvasReady]);

  return (
    <div className={`flex flex-col items-center ${className}`}>
      <canvas
        ref={canvasRef}
        width={800}
        height={480}
        className="w-full max-w-[440px] h-auto aspect-[50/30] border-2 border-slate-300 rounded-lg shadow-md bg-white block"
        style={{ imageRendering: 'pixelated' }}
      />
      {!rendered && (
        <span className="text-xs text-slate-400 mt-1">Generando vista previa de etiqueta térmica...</span>
      )}
    </div>
  );
};
