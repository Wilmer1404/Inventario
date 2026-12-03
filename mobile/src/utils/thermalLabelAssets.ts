import QRCode from 'qrcode';
import type { Bien } from '../types';

export const ESCUDO_THERMAL_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAIwAAACWAQAAAAAk9l1uAAAEHUlEQVR4nJWWPW8cVRSGn7kz2Cvi' +
  'ZNcFYkGRPVL+gIsUQUTZCVXKlClAQQhRgjsoIjyR0tAQSzR0+C/QkghPIsRHldAARYjHJOAIiswa' +
  'C2atmXkp7p2vXYLELezZ55577nvOPffDE3NtauqvWcMaVMQL6PlkAXmXFxDnFtHpRfTCIlqKF5AX' +
  '1l9q2oH9l3n/EVDb/iea9tH+gtX0DOzATpdPpGGmoZTjK2MDJqqRYoYZE6v55kzrTn09Y57sdf1I' +
  '0g+vfL3bsyrjVQbJ467UIgl+2+VhFwU/b8Pbd7vIHN6OVx/f6CLv0wGervRm/HFd+ni3p2scw2rS' +
  's3p/T7rwtGMlfRvCnZ/yjvvofvvXour7DwCNz7fIHL0OVG8EHfdfSbt7+msiSS5fMymTZl1dSzA6' +
  'xVI3oCcwPEZxB80oN29z2LUiKljjfj/RU2XqJnoKirabIphIynxlQ1TQWmXACCAGCADWC7x0hm8r' +
  'MgBKFxv4hRPRll0Az6xCr/k1aKxiAKVuWgMQAT5jCOd8BbbPopBe70RSBvhS3Alo4Lo9AItq9abv' +
  'wE1cI8cvBADpvwQUtJ+zvOsRPBhs95GYnaGP4N5bC2hpMIdCnd2eQ+k1ZY3UO7WOK0DpRQQkFcAY' +
  'tv+AghQDAniKV4wgd+rjLSium8PSrnvtfgWqtHYfkQBjttaAlBDj0pRGkAAhBJAK2LBpSEI1vgZP' +
  'msgCwtEecOcWAHGyi4EUILpkTZJWRBLVZY9hdCKz3XeBkhhjFTctfkbJ2UxgJdtMxEEMDAsADskw' +
  'XNaNZkw55jJBXam6bqMAw2sWPUxsNCEGu+11ZIP0k0ZE9e6DVgR2ros3ACqLRgAmjubVH/NyO1Ah' +
  'QM4QgHNg3AU0wAdQCIYqDoAgtmNWwDj1BVWr3k1gxRPQpDBIq0ZEZPeLvx/idowbFrp96lAKZHy+' +
  'Wbs0MYwg51Ltqh64XJ9nLRpNPa+DErzrOwCMIWVky/lqCMCbnYH2nvXjBoU2C6xABIlznwJs9mYc' +
  'M8CLe2iZnFMutqbkYMN+xcY5OoeX2J5mhZY6EUnJUJKSiSQx0aYBjgA2EqAEYSAsB2CXMSACpAzf' +
  'Hc8FqMhMe1SBTb7pnTEYPEy/zgMKDE1swOkxxyApG9VPikz6MzPA4O/a6iQcWUdF3nHnfB/vAPaG' +
  'eeKQDiLKg02A+xh31UxfOnsNgB0MY4AP0/zwS1GgCPRIhZ8Fq5+YMNKBCmWGk/iJQfGvEI8pwbAS' +
  '8yrn8/BWsAL8DqiaSLr40Wr4zlVJ3yhDuilJ34023pOkdWVIjyRJD2wSt5Qh5e1LSvtShqRJQ6pl' +
  'h9qWrs8/tsrnqvnH1tEawLOfZNOos3DWqjyRz1v5X1A1Zm76fOugXqVG1/pnC+jeZAH90ixvI/XF' +
  'uXWETqn+A8xae86yu3znAAAAAElFTkSuQmCC';

export const OTI_THERMAL_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAJYAAACHAQAAAADc8J1xAAADtElEQVR4nI2WPWglVRTHf/fOmHlC' +
  'fG/sogTelBYu+wQXHriYsbJ0W7vANulMYbELkb26IhaitoKFdlts40cpcgOCKVReKwhOcDHpnCQi' +
  'E/fOHIs78958JG5Od3/zP3PuOed+KaFvpe4Mz1UKIC3LARHXZhXARBz+a2OvEpw5RLIWm1geO0Rs' +
  'i0UFdx0ipsWCik2HdCYYCOM+U2LW9jS9RFJlu3kgJI4eg5htTdWD1UBnIA9BtZSKkaDpSA2QDmJA' +
  'cQHzjqUZMmeH7HEH+dzybKgLd1pRVT05d0GMj4fsmRdWINeejYK2zGgoCe1q0pn3TQP9lVrCEA0K' +
  'lK8IgPW12lfhW1WTnhmNNLAl/+RqmUqFhhKCeUPOiH0MSNgFC5yyGWvQBr3HHLkFHFM0cX9hEwrg' +
  'J9Kkrv0RMVUGbLDbNO19ShUCzMiavs3MqE5NLZv7vA2bQlmDuEBE/piKuNdFDJFyGigNsQF9wAIi' +
  'QFzgQH0iIlP5ANYDh7jA3RP3o4iIzGAjcogLKhF3u2HzidOAAv2zUkqpmWEeU8eVGABlyLacrns7' +
  'ERERjcpAUwCQAAhG2xTkUSDiRORcpAgZI65eGykcGYq3GSvQHOMrl8HiDptroFkAZxmMLa8tmI9A' +
  'Y5AkNLCPrFnyGEJJjqqcQ8X0UE8MWVLXz5ICcA1sCrpK4dnkdxGzZW4CBrSD0pefd3cgAChcUB5l' +
  'UxF7MzAQiThdgBzHCSQvrxvMiDpGOkohvnUNxQzg0AXVVGRLhILA3BOfr8ogo1TH9crUft3JiQol' +
  '4YZvcd3qBPyqa1hJ9U3FHdSDFXMqfPRvsMOa/1FoXwFQB8+tf8HoLtLonpLTOLluuH5/5avJP1Nf' +
  'w/d+cWl/hAXHawuCvzfac/kzu5ES5ts1MwA/qO/gxS9NW7c7PoBv3/ODEAuc85eGd9apdQvgw+AU' +
  'xp/PGl0BTxdHn8JL+7bWpQ4pNn41YO/T+ALRoYWIj2oWJsCbETAvZw2DMqwA7IltfGP8KRtxRsPq' +
  'fcach0vW7DPLbMnq5KKmGYBWpnZdmWYbILAdtgGwR4eFwMS0WQi6uv0bPabk5I0O82diOmSRGbKe' +
  'XcLal4+p44oa6q76v4EpkQ6WwR3/f//rzETVOtN3u8gX6d47fg92mWV1XjWWXTqXvDPOAU3WYcWl' +
  'vrYzdpfo+s8IJeL08I008BVA+05OpXnvmKUuAeKl76oEfgfYq/cy9KXaV0/QLffWk3RXYWlrX7at' +
  '/2wScbq3cBUQ9ot6Sdz/AOvujlVQV/kAAAAASUVORK5CYII=';

/**
 * Genera el documento HTML completo para impresión térmica 50 × 30 mm
 */
export async function buildThermalLabelHtml(bien: Bien): Promise<string> {
  const cleanQr = (bien.codigo_qr || '').trim();

  // Generar SVG del QR con QRCode (pure JS)
  let qrSvg = '';
  try {
    qrSvg = await QRCode.toString(cleanQr, {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    });
  } catch {
    qrSvg = `<div style="font-size:7pt;font-weight:bold;text-align:center;">${cleanQr}</div>`;
  }

  const gerenciaTexto = (
    bien.oficina?.gerencia ||
    bien.oficina?.nombre ||
    'OFICINA MUNICIPAL'
  ).toUpperCase();

  let subgerenciaTexto = '';
  if (bien.oficina?.subgerencia && bien.oficina.subgerencia.trim() !== '') {
    subgerenciaTexto = bien.oficina.subgerencia.trim().toUpperCase();
  } else {
    const sigla = (bien.oficina?.sigla || '').trim().toUpperCase();
    if (sigla === 'SEMSEEM' || sigla === 'SEMAPAM') {
      subgerenciaTexto = sigla;
    } else {
      subgerenciaTexto = 'DESPACHO PRINCIPAL';
    }
  }

  const getSideColInlineStyle = (len: number): string => {
    if (len > 55) {
      return 'font-size: 3.1pt; line-height: 1.05;';
    }
    if (len > 35) {
      return 'font-size: 3.6pt; line-height: 1.10;';
    }
    return 'font-size: 4.4pt; line-height: 1.15;';
  };

  let compText = (
    bien.nombre ||
    bien.subcategoria ||
    bien.categoria ||
    'BIEN PATRIMONIAL'
  ).toUpperCase();
  if (compText.length > 36) {
    compText = compText.slice(0, 33) + '...';
  }

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Etiqueta ${cleanQr}</title>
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
      font-family: Arial, Helvetica, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .label-container {
      width: 50mm;
      height: 30mm;
      padding: 1.1mm 1.4mm 1.1mm 1.4mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      border: 0.55mm solid #000000;
      border-radius: 1.4mm;
      background: #ffffff;
      color: #000000;
    }
    .header-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      height: 4.6mm;
    }
    .header-logo {
      height: 4.6mm;
      width: 4.6mm;
      object-fit: contain;
      image-rendering: -webkit-optimize-contrast;
      image-rendering: crisp-edges;
      image-rendering: pixelated;
    }
    .header-title-box {
      flex: 1;
      margin: 0 1mm;
      background: #000000;
      color: #ffffff;
      border-radius: 0.6mm;
      height: 4mm;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .header-title-text {
      font-size: 5.4pt;
      font-weight: 900;
      letter-spacing: 0.15px;
      text-transform: uppercase;
      color: #ffffff;
    }
    .middle-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      height: 12.5mm;
      gap: 0.8mm;
    }
    .side-col {
      flex: 1;
      font-size: 4.4pt;
      font-weight: 800;
      line-height: 1.15;
      text-align: center;
      text-transform: uppercase;
      word-wrap: break-word;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
      max-height: 12.5mm;
    }
    .qr-col {
      width: 13.5mm;
      height: 13.5mm;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .qr-col svg {
      width: 13.5mm !important;
      height: 13.5mm !important;
      shape-rendering: crispEdges;
    }
    .capsule-box {
      width: 100%;
      height: 3.1mm;
      border: 0.35mm solid #000000;
      border-radius: 0.8mm;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0 1mm;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .capsule-text {
      font-size: 4.7pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.1px;
    }
    .code-text {
      font-size: 8.6pt;
      font-weight: 900;
      font-family: "Courier New", Courier, monospace;
      text-align: center;
      letter-spacing: 0.3px;
      line-height: 1;
    }
    .footer-bar {
      width: 22mm;
      height: 2.9mm;
      margin: 0 auto;
      background: #000000;
      color: #ffffff;
      border-radius: 0.6mm;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .footer-text {
      font-size: 4.7pt;
      font-weight: 900;
      letter-spacing: 0.2px;
      text-transform: uppercase;
      color: #ffffff;
    }
  </style>
</head>
<body>
  <div class="label-container">
    <div class="header-row">
      <img src="data:image/png;base64,${ESCUDO_THERMAL_B64}" class="header-logo" alt="Escudo" />
      <div class="header-title-box">
        <span class="header-title-text">MUNICIPALIDAD DE MARCONA</span>
      </div>
      <img src="data:image/png;base64,${OTI_THERMAL_B64}" class="header-logo" alt="OTI" />
    </div>

    <div class="middle-row">
      <div class="side-col" style="${getSideColInlineStyle(gerenciaTexto.length)}">${gerenciaTexto}</div>
      <div class="qr-col">${qrSvg}</div>
      <div class="side-col" style="${getSideColInlineStyle(subgerenciaTexto.length)}">${subgerenciaTexto}</div>
    </div>

    <div class="capsule-box">
      <span class="capsule-text">COMPONENTE: ${compText}</span>
    </div>

    <div class="code-text">${cleanQr}</div>

    <div class="footer-bar">
      <span class="footer-text">INV. TECNOLÓGICO</span>
    </div>
  </div>
</body>
</html>`;
}
