import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import * as XLSX from 'xlsx';
import type { ActaTrabajadorData, ReporteFaltanteItem, ReporteInventarioItem, ReportePorOficinaItem } from '../types';

/**
 * Servicio Centralizado de Exportación Oficial (Excel .xlsx y PDF)
 * Municipalidad Distrital de Marcona - Control Patrimonial
 */

export const exportService = {
  /**
   * Exporta cualquier conjunto de datos JSON a archivo Excel .xlsx
   */
  exportToExcel(data: Record<string, any>[], filename: string, sheetName: string = 'Datos') {
    const worksheet = XLSX.utils.json_to_sheet(data);

    // Ajustar ancho de columnas automáticamente
    if (data.length > 0) {
      const keys = Object.keys(data[0]);
      worksheet['!cols'] = keys.map((key) => {
        let maxLen = key.length;
        data.forEach((row) => {
          const val = row[key];
          if (val !== undefined && val !== null) {
            maxLen = Math.max(maxLen, String(val).length);
          }
        });
        return { wch: Math.min(Math.max(maxLen + 3, 10), 45) };
      });
    }

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
    XLSX.writeFile(workbook, `${filename}.xlsx`);
  },

  /**
   * Exporta reporte de Inventario General a Excel
   */
  exportInventarioGeneralExcel(items: ReporteInventarioItem[], campanaNombre?: string) {
    const formatted = items.map((b) => ({
      'Código QR': b.codigo_qr,
      'Código Patrimonial': b.codigo_patrimonial || '-',
      'Descripción / Nombre': b.nombre,
      'Categoría': b.categoria,
      'Marca': b.marca,
      'Modelo': b.modelo,
      'N.º Serie': b.numero_serie || '-',
      'Conservación': b.estado_conservacion,
      'Oficina': b.oficina ? `${b.oficina.sigla} - ${b.oficina.nombre}` : 'Sin Asignar',
      'Responsable / Custodio': b.trabajador ? `${b.trabajador.nombre_completo} (DNI ${b.trabajador.dni})` : 'Sin Custodio',
      'Estado Inventario': b.estado_inventario,
      'Fecha Última Verificación': b.ultima_verificacion?.fecha ? new Date(b.ultima_verificacion.fecha).toLocaleString() : 'No verificado',
      'Verificador': b.ultima_verificacion?.usuario || '-',
      'Observación': b.ultima_verificacion?.observacion || '-',
    }));

    this.exportToExcel(formatted, `Inventario_General_${campanaNombre || '2026'}_${Date.now()}`, 'Inventario General');
  },

  /**
   * Exporta reporte de Bienes Faltantes u Observados a Excel
   */
  exportFaltantesExcel(items: ReporteFaltanteItem[]) {
    const formatted = items.map((b) => ({
      'Código QR': b.codigo_qr,
      'Código Patrimonial': b.codigo_patrimonial || '-',
      'Nombre del Bien': b.nombre,
      'Categoría': b.categoria,
      'Marca / Modelo': `${b.marca} ${b.modelo}`,
      'N.º Serie': b.numero_serie || '-',
      'Conservación': b.estado_conservacion,
      'Estado Inventario': b.estado_inventario,
      'Motivo Alerta': b.motivo_alerta,
      'Oficina': b.oficina,
      'Responsable': b.responsable,
      'Observación Verificación': b.observacion_verificacion || '-',
    }));

    this.exportToExcel(formatted, `Reporte_Faltantes_Observados_${Date.now()}`, 'Bienes Faltantes');
  },

  /**
   * Exporta Consolidado por Oficina a Excel
   */
  exportConsolidadoOficinaExcel(items: ReportePorOficinaItem[], campanaNombre?: string) {
    const formatted = items.map((o) => ({
      'Código': o.codigo,
      'Sigla': o.sigla,
      'Gerencia / Oficina': o.nombre,
      'Total Bienes': o.total_bienes,
      'Inventariados': o.inventariados,
      'Pendientes': o.pendientes,
      'Faltantes': o.faltantes,
      '% Avance': `${o.porcentaje}%`,
    }));

    this.exportToExcel(formatted, `Consolidado_Oficinas_${campanaNombre || '2026'}_${Date.now()}`, 'Avance Oficinas');
  },

  /**
   * Exporta reporte de Inventario General a PDF Oficial con membrete de Marcona
   */
  exportInventarioGeneralPdf(items: ReporteInventarioItem[], campanaNombre?: string) {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

    // Cabecera institucional
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(30, 58, 138); // Azul Marcona #1E3A8A
    doc.text('MUNICIPALIDAD DISTRITAL DE MARCONA', 14, 15);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text('Subgerencia de Logística y Control Patrimonial · Sistema de Control Patrimonial', 14, 20);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(185, 28, 28); // Rojo #B91C1C
    doc.text(`REPORTE DE INVENTARIO GENERAL FÍSICO — ${campanaNombre || 'CAMPAÑA ACTIVA'}`, 14, 28);

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(`Total de registros: ${items.length} bienes patrimoniales | Fecha de emisión: ${new Date().toLocaleString()}`, 14, 33);

    const tableRows = items.map((b) => [
      b.codigo_qr,
      b.codigo_patrimonial || '-',
      b.nombre,
      b.categoria,
      `${b.marca} / ${b.modelo}`,
      b.numero_serie || '-',
      b.oficina?.sigla || '-',
      b.trabajador?.nombre_completo || 'Sin Custodio',
      b.estado_conservacion,
      b.estado_inventario,
    ]);

    autoTable(doc, {
      startY: 37,
      head: [['Código QR', 'Cód. Patr.', 'Descripción', 'Categoría', 'Marca/Mod.', 'N.º Serie', 'Ofic.', 'Custodio', 'Cons.', 'Estado']],
      body: tableRows,
      theme: 'grid',
      headStyles: {
        fillColor: [30, 58, 138],
        textColor: [255, 255, 255],
        fontSize: 7.5,
        fontStyle: 'bold',
        halign: 'center',
      },
      styles: {
        fontSize: 7,
        cellPadding: 1.5,
        valign: 'middle',
      },
      columnStyles: {
        0: { fontStyle: 'bold', halign: 'center' },
        8: { halign: 'center' },
        9: { halign: 'center' },
      },
    });

    doc.save(`Inventario_General_${campanaNombre || '2026'}.pdf`);
  },

  /**
   * Exporta reporte de Faltantes a PDF Oficial
   */
  exportFaltantesPdf(items: ReporteFaltanteItem[], campanaNombre?: string) {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(30, 58, 138);
    doc.text('MUNICIPALIDAD DISTRITAL DE MARCONA', 14, 15);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text('Subgerencia de Logística y Control Patrimonial', 14, 20);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(185, 28, 28);
    doc.text(`REPORTE DE BIENES FALTANTES, OBSERVADOS Y EN RIESGO — ${campanaNombre || '2026'}`, 14, 28);

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(`Total alertas detectadas: ${items.length} bienes | Fecha: ${new Date().toLocaleString()}`, 14, 33);

    const tableRows = items.map((b) => [
      b.codigo_qr,
      b.nombre,
      `${b.marca} ${b.modelo}`,
      b.numero_serie || '-',
      b.oficina,
      b.responsable,
      b.estado_conservacion,
      b.estado_inventario,
      b.motivo_alerta,
    ]);

    autoTable(doc, {
      startY: 37,
      head: [['Código QR', 'Bien', 'Marca / Modelo', 'N.º Serie', 'Oficina', 'Responsable', 'Conservación', 'Estado', 'Motivo de Alerta']],
      body: tableRows,
      theme: 'grid',
      headStyles: {
        fillColor: [185, 28, 28], // Rojo
        textColor: [255, 255, 255],
        fontSize: 7.5,
        fontStyle: 'bold',
      },
      styles: {
        fontSize: 7,
        cellPadding: 1.5,
      },
      columnStyles: {
        0: { fontStyle: 'bold' },
        6: { halign: 'center' },
        7: { halign: 'center' },
      },
    });

    doc.save(`Reporte_Faltantes_${campanaNombre || '2026'}.pdf`);
  },

  /**
   * Exporta Consolidado por Oficina a PDF Oficial
   */
  exportConsolidadoOficinasPdf(items: ReportePorOficinaItem[], campanaNombre?: string) {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(30, 58, 138);
    doc.text('MUNICIPALIDAD DISTRITAL DE MARCONA', 14, 15);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text('Subgerencia de Logística y Control Patrimonial', 14, 20);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(185, 28, 28);
    doc.text(`CONSOLIDADO DE AVANCE POR GERENCIA / OFICINA — ${campanaNombre || '2026'}`, 14, 28);

    const tableRows = items.map((o) => [
      o.sigla,
      o.nombre,
      String(o.total_bienes),
      String(o.inventariados),
      String(o.pendientes),
      String(o.faltantes),
      `${o.porcentaje}%`,
    ]);

    autoTable(doc, {
      startY: 35,
      head: [['Sigla', 'Gerencia / Subgerencia / Oficina', 'Total', 'Inventariados', 'Pendientes', 'Faltantes', '% Avance']],
      body: tableRows,
      theme: 'striped',
      headStyles: {
        fillColor: [30, 58, 138],
        textColor: [255, 255, 255],
        fontSize: 8.5,
        fontStyle: 'bold',
      },
      styles: {
        fontSize: 8,
        cellPadding: 2,
      },
      columnStyles: {
        0: { fontStyle: 'bold', halign: 'center' },
        2: { halign: 'center' },
        3: { halign: 'center' },
        4: { halign: 'center' },
        5: { halign: 'center' },
        6: { halign: 'center', fontStyle: 'bold' },
      },
    });

    doc.save(`Consolidado_Oficinas_${campanaNombre || '2026'}.pdf`);
  },

  /**
   * Genera el Acta Oficial de Asignación y Cargo Patrimonial Individual
   */
  exportActaCargoPdf(data: ActaTrabajadorData) {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    // Encabezado Institucional
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(30, 58, 138);
    doc.text('MUNICIPALIDAD DISTRITAL DE MARCONA', 105, 18, { align: 'center' });

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text('SUBGERENCIA DE LOGÍSTICA Y CONTROL PATRIMONIAL', 105, 23, { align: 'center' });

    doc.setDrawColor(30, 58, 138);
    doc.setLineWidth(0.5);
    doc.line(14, 27, 196, 27);

    // Título de Acta
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(185, 28, 28);
    doc.text('ACTA DE ASIGNACIÓN Y CARGO DE BIENES PATRIMONIALES', 105, 34, { align: 'center' });

    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(`Campaña de Auditoría: ${data.campana?.nombre || 'Inventario Físico Institucional'}`, 105, 39, { align: 'center' });

    // Cuadro de datos del custodio
    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(14, 43, 182, 28, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 58, 138);
    doc.text('DATOS DEL FUNCIONARIO / CUSTODIO RESPONSABLE', 18, 49);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 41, 59);
    doc.text(`Nombres y Apellidos: ${data.trabajador.nombre_completo}`, 18, 55);
    doc.text(`DNI: ${data.trabajador.dni}`, 130, 55);
    doc.text(`Cargo / Función: ${data.trabajador.cargo}`, 18, 61);
    doc.text(`Oficina Asignada: ${data.trabajador.oficina || data.trabajador.oficina_sigla || 'No especificada'}`, 18, 67);

    // Texto de compromiso legal
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    const compromiso =
      'Por medio de la presente, el trabajador custodio declara haber recibido a su entera conformidad los bienes patrimoniales que se detallan a continuación, asumiendo la responsabilidad directa por su adecuada conservación, uso exclusivo en funciones municipales y custodia, conforme a la normativa de Control Patrimonial de la MDM.';
    doc.text(compromiso, 14, 76, { maxWidth: 182 });

    // Tabla de Bienes Asignados
    const tableRows = data.bienes.map((b, idx) => [
      String(idx + 1),
      b.codigo_qr,
      b.codigo_patrimonial || '-',
      b.nombre,
      `${b.marca} / ${b.modelo}`,
      b.numero_serie || '-',
      b.estado_conservacion,
      b.estado_inventario,
    ]);

    autoTable(doc, {
      startY: 85,
      head: [['#', 'Código QR', 'Cód. Patr.', 'Descripción del Bien', 'Marca / Modelo', 'N.º Serie', 'Conserv.', 'Estado']],
      body: tableRows,
      theme: 'grid',
      headStyles: {
        fillColor: [30, 58, 138],
        textColor: [255, 255, 255],
        fontSize: 7.5,
        fontStyle: 'bold',
        halign: 'center',
      },
      styles: {
        fontSize: 7.5,
        cellPadding: 2,
      },
      columnStyles: {
        0: { halign: 'center' },
        1: { fontStyle: 'bold', halign: 'center' },
        6: { halign: 'center' },
        7: { halign: 'center' },
      },
    });

    // Sección de firmas al final
    const finalY = Math.min((doc as any).lastAutoTable.finalY + 28, 250);

    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.5);

    // Línea Responsable Control Patrimonial
    doc.line(25, finalY, 85, finalY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(30, 41, 59);
    doc.text('Control Patrimonial', 55, finalY + 4, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text('Municipalidad Distrital de Marcona', 55, finalY + 8, { align: 'center' });

    // Línea Custodio
    doc.line(125, finalY, 185, finalY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(data.trabajador.nombre_completo, 155, finalY + 4, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text(`DNI: ${data.trabajador.dni} (Custodio)`, 155, finalY + 8, { align: 'center' });

    doc.save(`Acta_Cargo_${data.trabajador.dni}_${Date.now()}.pdf`);
  },

  /**
   * Generación de Lote de Stickers / Etiquetas QR Imprimibles en PDF (A4 24, A4 40, o Térmica)
   */
  async exportLoteStickersQrPdf(options: {
    codes: Array<{ codigo: string; nombre?: string; oficina?: string }>;
    format: 'a4_24' | 'a4_40' | 'termica';
    includeEscudo?: boolean;
    includeTexto?: boolean;
    includeCodigo?: boolean;
  }) {
    const { codes, format, includeEscudo = true, includeTexto = true, includeCodigo = true } = options;

    if (codes.length === 0) return;

    // Cargar imagen del escudo en base64 si se requiere
    let escudoBase64: string | null = null;
    if (includeEscudo) {
      try {
        escudoBase64 = await this.getBase64ImageFromUrl('/images/escudo-marcona.png');
      } catch {
        // Continuar sin escudo si no carga
      }
    }

    if (format === 'termica') {
      // 1 etiqueta por página: 50mm ancho x 30mm alto
      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: [50, 30],
      });

      for (let i = 0; i < codes.length; i++) {
        if (i > 0) doc.addPage([50, 30], 'landscape');

        const item = codes[i];
        const qrDataUrl = await QRCode.toDataURL(item.codigo, {
          margin: 0,
          errorCorrectionLevel: 'M',
        });

        // Borde punteado
        doc.setDrawColor(203, 213, 225);
        doc.setLineDashPattern([1, 1], 0);
        doc.rect(1, 1, 48, 28);
        doc.setLineDashPattern([], 0);

        // Cabecera
        let qrTop = 3;
        if (includeTexto) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(6);
          doc.setTextColor(30, 58, 138);
          doc.text('MUNICIPALIDAD DE MARCONA', 25, 4.5, { align: 'center' });
          qrTop = 6;
        }

        // Escudo opcional a la izquierda
        if (escudoBase64 && includeEscudo) {
          doc.addImage(escudoBase64, 'PNG', 3, qrTop + 2, 7, 9);
        }

        // Código QR al centro
        const qrSize = 16;
        const qrX = escudoBase64 && includeEscudo ? 18 : 17;
        doc.addImage(qrDataUrl, 'PNG', qrX, qrTop, qrSize, qrSize);

        // Código legible debajo
        if (includeCodigo) {
          doc.setFont('courier', 'bold');
          doc.setFontSize(7.5);
          doc.setTextColor(15, 23, 42);
          doc.text(item.codigo, 25, qrTop + qrSize + 3.5, { align: 'center' });
        }

        if (includeTexto) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(4.5);
          doc.setTextColor(100, 116, 139);
          doc.text('Control Patrimonial', 25, qrTop + qrSize + 5.5, { align: 'center' });
        }
      }

      doc.save(`Stickers_Termica_${codes.length}_etiquetas.pdf`);
      return;
    }

    // Formato Hoja A4
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const isA4_24 = format === 'a4_24';

    // A4_24: 3 columnas x 8 filas = 24 por página (63mm x 38mm)
    // A4_40: 4 columnas x 10 filas = 40 por página (48mm x 27mm)
    const cols = isA4_24 ? 3 : 4;
    const rows = isA4_24 ? 8 : 10;
    const itemsPerPage = cols * rows;

    const cellW = isA4_24 ? 64 : 48;
    const cellH = isA4_24 ? 34 : 27;
    const startX = isA4_24 ? 9 : 9;
    const startY = isA4_24 ? 11 : 11;

    for (let i = 0; i < codes.length; i++) {
      const pageIndex = Math.floor(i / itemsPerPage);
      const indexInPage = i % itemsPerPage;

      if (indexInPage === 0 && pageIndex > 0) {
        doc.addPage('a4', 'portrait');
      }

      const col = indexInPage % cols;
      const row = Math.floor(indexInPage / cols);
      const x = startX + col * cellW;
      const y = startY + row * cellH;

      const item = codes[i];
      const qrDataUrl = await QRCode.toDataURL(item.codigo, {
        margin: 0,
        errorCorrectionLevel: 'M',
      });

      // Borde de corte punteado sutil
      doc.setDrawColor(226, 232, 240);
      doc.setLineDashPattern([1, 1], 0);
      doc.rect(x, y, cellW - 2, cellH - 2);
      doc.setLineDashPattern([], 0);

      const midX = x + (cellW - 2) / 2;

      // Cabecera institucional
      let curY = y + 3.5;
      if (includeTexto) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(isA4_24 ? 5.5 : 4.5);
        doc.setTextColor(30, 58, 138);
        doc.text('MUNICIPALIDAD DE MARCONA', midX, curY, { align: 'center' });
        curY += 2.5;
      }

      // QR e ícono / escudo
      const qrSize = isA4_24 ? 16 : 12;
      const qrY = curY;

      if (escudoBase64 && includeEscudo) {
        const escW = isA4_24 ? 6.5 : 5;
        const escH = isA4_24 ? 8 : 6;
        doc.addImage(escudoBase64, 'PNG', x + 3, qrY + (qrSize - escH) / 2, escW, escH);
      }

      const qrX = midX - qrSize / 2;
      doc.addImage(qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize);

      // Código legible debajo
      if (includeCodigo) {
        doc.setFont('courier', 'bold');
        doc.setFontSize(isA4_24 ? 7.5 : 6);
        doc.setTextColor(15, 23, 42);
        doc.text(item.codigo, midX, qrY + qrSize + 3, { align: 'center' });
      }

      if (includeTexto) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(isA4_24 ? 5 : 4);
        doc.setTextColor(100, 116, 139);
        doc.text('Control Patrimonial', midX, qrY + qrSize + (includeCodigo ? 5.5 : 3), { align: 'center' });
      }
    }

    doc.save(`Etiquetas_QR_${format.toUpperCase()}_${codes.length}_unidades.pdf`);
  },

  /**
   * Helper para obtener base64 de una imagen pública
   */
  async getBase64ImageFromUrl(imageUrl: string): Promise<string> {
    const res = await fetch(imageUrl);
    const blob = await res.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  },
};

export default exportService;
