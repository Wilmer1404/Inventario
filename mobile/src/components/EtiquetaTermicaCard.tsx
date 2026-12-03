import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Path } from 'react-native-svg';
import QRCode from 'qrcode';
import type { Bien } from '../types';
import { getEtiquetaComponenteLabel } from '../constants/categorias';

interface EtiquetaTermicaCardProps {
  bien: Bien;
  scale?: number;
}

const escudoImg = require('../../assets/etiqueta/escudo-marcona.jpg');
const otiImg = require('../../assets/etiqueta/logo-oti-isotipo.png');

export const EtiquetaTermicaCard: React.FC<EtiquetaTermicaCardProps> = ({ bien }) => {
  const cleanQr = (bien.codigo_qr || '').trim();

  // Generar datos vectoriales del código QR sin espacios y con quiet zone
  const qrSvgData = useMemo(() => {
    if (!cleanQr) return { path: '', size: 21 };
    try {
      const qr = QRCode.create(cleanQr, { errorCorrectionLevel: 'M' });
      const { size, data } = qr.modules;
      let path = '';
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (data[r * size + c]) {
            path += `M${c},${r}h1v1h-1z `;
          }
        }
      }
      return { path, size };
    } catch {
      return { path: '', size: 21 };
    }
  }, [cleanQr]);

  const textoGerencia = (
    bien.oficina?.gerencia ||
    bien.oficina?.nombre ||
    'OFICINA MUNICIPAL'
  ).toUpperCase();

  const textoSubgerencia = useMemo(() => {
    if (bien.oficina?.subgerencia && bien.oficina.subgerencia.trim() !== '') {
      return bien.oficina.subgerencia.trim().toUpperCase();
    }
    const sigla = (bien.oficina?.sigla || '').trim().toUpperCase();
    if (sigla === 'SEMSEEM' || sigla === 'SEMAPAM') {
      return sigla;
    }
    return 'DESPACHO PRINCIPAL';
  }, [bien.oficina]);

  const getSideColumnTextStyle = (len: number) => {
    if (len > 55) {
      return styles.sideColumnTextSmall;
    }
    if (len > 35) {
      return styles.sideColumnTextMedium;
    }
    return styles.sideColumnText;
  };

  let compText = getEtiquetaComponenteLabel(bien);
  if (compText.length > 34) {
    compText = compText.slice(0, 31) + '...';
  }

  return (
    <View style={styles.container}>
      {/* 1. Cabecera: Escudo | Franja Negra MUNICIPALIDAD DE MARCONA | Isotipo OTI */}
      <View style={styles.headerRow}>
        <Image source={escudoImg} style={styles.logoEscudo} contentFit="contain" />

        <View style={styles.headerTitleBox}>
          <Text style={styles.headerTitleText} numberOfLines={1}>
            MUNICIPALIDAD DE MARCONA
          </Text>
        </View>

        <Image source={otiImg} style={styles.logoOti} contentFit="contain" />
      </View>

      {/* 2. Zona Central: 3 Columnas (Gerencia | QR | Subgerencia) */}
      <View style={styles.middleRow}>
        <View style={styles.sideColumn}>
          <Text
            style={[styles.sideColumnBase, getSideColumnTextStyle(textoGerencia.length)]}
            numberOfLines={5}
            ellipsizeMode="tail"
          >
            {textoGerencia}
          </Text>
        </View>

        <View style={styles.qrColumn}>
          {qrSvgData.path ? (
            <Svg
              width={76}
              height={76}
              viewBox={`-1 -1 ${qrSvgData.size + 2} ${qrSvgData.size + 2}`}
            >
              <Path d={qrSvgData.path} fill="#000000" />
            </Svg>
          ) : (
            <View style={styles.qrFallback}>
              <Text style={styles.qrFallbackText}>QR</Text>
            </View>
          )}
        </View>

        <View style={styles.sideColumn}>
          <Text
            style={[styles.sideColumnBase, getSideColumnTextStyle(textoSubgerencia.length)]}
            numberOfLines={5}
            ellipsizeMode="tail"
          >
            {textoSubgerencia}
          </Text>
        </View>
      </View>

      {/* 3. Cápsula de Componente */}
      <View style={styles.capsuleBox}>
        <Text style={styles.capsuleText} numberOfLines={1} ellipsizeMode="tail">
          {`COMPONENTE: ${compText}`}
        </Text>
      </View>

      {/* 4. Código Principal Grande sin espacios */}
      <View style={styles.codeRow}>
        <Text style={styles.codeText} numberOfLines={1}>
          {cleanQr}
        </Text>
      </View>

      {/* 5. Pie Fijo Inferior */}
      <View style={styles.footerBox}>
        <Text style={styles.footerText}>INV. TECNOLÓGICO</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: 320,
    height: 196,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#000000',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 7,
    justifyContent: 'space-between',
    // Sombra sutil en pantalla
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.12,
        shadowRadius: 4,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 28,
  },
  logoEscudo: {
    width: 26,
    height: 28,
  },
  headerTitleBox: {
    flex: 1,
    backgroundColor: '#000000',
    borderRadius: 4,
    height: 22,
    marginHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  headerTitleText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.2,
  },
  logoOti: {
    width: 28,
    height: 26,
  },
  middleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 76,
  },
  sideColumn: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  sideColumnBase: {
    color: '#000000',
    fontWeight: '800',
    textAlign: 'center',
  },
  sideColumnText: {
    fontSize: 8.5,
    lineHeight: 11,
  },
  sideColumnTextMedium: {
    fontSize: 7.2,
    lineHeight: 9.5,
  },
  sideColumnTextSmall: {
    fontSize: 6.2,
    lineHeight: 8.2,
  },
  qrColumn: {
    width: 76,
    height: 76,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrFallback: {
    width: 76,
    height: 76,
    borderWidth: 1,
    borderColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrFallbackText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#000000',
  },
  capsuleBox: {
    width: '100%',
    minHeight: 20,
    borderWidth: 1.2,
    borderColor: '#000000',
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  capsuleText: {
    width: '100%',
    flexShrink: 1,
    color: '#000000',
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.1,
    textAlign: 'center',
    includeFontPadding: false,
  },
  codeRow: {
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeText: {
    color: '#000000',
    fontSize: 17,
    fontWeight: '900',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    letterSpacing: 0.4,
  },
  footerBox: {
    backgroundColor: '#000000',
    borderRadius: 4,
    height: 18,
    paddingHorizontal: 12,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerText: {
    color: '#FFFFFF',
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
});
