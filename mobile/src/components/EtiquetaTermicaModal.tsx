import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Platform,
} from 'react-native';
import {
  X,
  Printer,
  Share2,
  Bluetooth,
  PlusCircle,
  CheckCircle2,
  Settings2,
} from 'lucide-react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import type { Bien } from '../types';
import { EtiquetaTermicaCard } from './EtiquetaTermicaCard';
import { BluetoothPrinterPickerModal } from './BluetoothPrinterPickerModal';
import { buildThermalLabelHtml } from '../utils/thermalLabelAssets';
import {
  getSavedPrinter,
  printPngLabelToSavedPrinter,
  isClassicBluetoothAvailable,
  isBleBluetoothAvailable,
  type SavedPrinter,
} from '../services/bluetoothPrinter';
import { MARCONA_COLORS } from '../theme/styles';
import { getEtiquetaComponenteLabel } from '../constants/categorias';
import { marcarBienImpreso } from '../services/apiClient';
import { dataCache, CACHE_KEYS } from '../store/dataCache';

interface EtiquetaTermicaModalProps {
  visible: boolean;
  bien: Bien | null;
  onClose: () => void;
  onRegistrarOtro?: () => void;
  onPrintBluetooth?: (bien: Bien) => void;
  onMarkedPrinted?: (updatedBien: Bien) => void;
}

export const EtiquetaTermicaModal: React.FC<EtiquetaTermicaModalProps> = ({
  visible,
  bien,
  onClose,
  onRegistrarOtro,
  onPrintBluetooth,
  onMarkedPrinted,
}) => {
  const [printingSystem, setPrintingSystem] = useState(false);
  const [sharingPdf, setSharingPdf] = useState(false);
  const [printingBt, setPrintingBt] = useState(false);
  const [markingPrinted, setMarkingPrinted] = useState(false);
  const [markedDone, setMarkedDone] = useState(false);
  const [bluetoothStatus, setBluetoothStatus] = useState<string | null>(null);
  const [savedPrinter, setSavedPrinter] = useState<SavedPrinter | null>(null);
  const [pickerVisible, setPickerVisible] = useState(false);

  const viewShotRef = useRef<any>(null);

  useEffect(() => {
    if (visible) {
      setBluetoothStatus(null);
      setMarkedDone(false);
      getSavedPrinter().then((p) => setSavedPrinter(p));
    }
  }, [visible, bien?.id, bien?.requiere_reimpresion]);

  if (!visible || !bien) return null;

  const isPendingReprint = Boolean(bien.requiere_reimpresion) && !markedDone;

  const syncMarkPrinted = async () => {
    if (!bien.requiere_reimpresion || markedDone) return;
    try {
      setMarkingPrinted(true);
      const updated = await marcarBienImpreso(bien.id);
      setMarkedDone(true);
      await Promise.all([
        dataCache.invalidate(CACHE_KEYS.BIENES),
        dataCache.invalidate(CACHE_KEYS.DASHBOARD),
      ]);
      if (onMarkedPrinted) {
        onMarkedPrinted(updated || { ...bien, requiere_reimpresion: false });
      }
    } catch {
      // No interrumpir flujo de impresión si falla red
    } finally {
      setMarkingPrinted(false);
    }
  };

  // 1. Ejecutar impresión Bluetooth TSPL
  const executeBluetoothPrint = async (targetPrinter: SavedPrinter) => {
    if (!viewShotRef.current) return;

    const nativeAvailable =
      targetPrinter.transport === 'classic'
        ? isClassicBluetoothAvailable()
        : isBleBluetoothAvailable();

    if (!nativeAvailable) {
      Alert.alert(
        'Modo Expo Go Detectado',
        'La impresión Bluetooth TSPL directa requiere el APK compilado instalado en el celular. Puede usar la opción universal "Imprimir / PDF (Sistema)".'
      );
      return;
    }

    try {
      setPrintingBt(true);
      setBluetoothStatus('Capturando etiqueta térmica...');

      // Capturar la vista como PNG en Base64 a resolución 400x240 (203 DPI)
      const pngBase64 = await captureRef(viewShotRef.current, {
        format: 'png',
        result: 'base64',
        width: 400,
        height: 240,
        quality: 1,
      });

      await printPngLabelToSavedPrinter(
        pngBase64,
        (progressMsg) => {
          setBluetoothStatus(progressMsg);
        },
        targetPrinter
      );

      setBluetoothStatus('¡Etiqueta impresa con éxito!');
      if (bien.requiere_reimpresion && !markedDone) {
        await syncMarkPrinted();
      }
      setTimeout(() => {
        setBluetoothStatus(null);
      }, 3500);
    } catch (err: any) {
      setBluetoothStatus(null);
      Alert.alert(
        'Error de Impresión Bluetooth',
        err.message || 'No se pudo conectar o transmitir a la impresora XP-P323B.'
      );
    } finally {
      setPrintingBt(false);
    }
  };

  const handleMainBluetoothPress = () => {
    if (onPrintBluetooth) {
      onPrintBluetooth(bien);
      return;
    }

    if (!savedPrinter) {
      setPickerVisible(true);
    } else {
      executeBluetoothPrint(savedPrinter);
    }
  };

  // 2. Imprimir mediante el servicio nativo del sistema operativo (AirPrint / Android Print Service)
  const handlePrintSystem = async () => {
    try {
      setPrintingSystem(true);
      const html = await buildThermalLabelHtml(bien);
      await Print.printAsync({ html });
      if (bien.requiere_reimpresion && !markedDone) {
        await syncMarkPrinted();
      }
    } catch {
      Alert.alert(
        'Impresión',
        'No se pudo abrir el servicio de impresión. Puede usar "Compartir / Guardar PDF".'
      );
    } finally {
      setPrintingSystem(false);
    }
  };

  // 3. Generar y compartir archivo PDF de 50 × 30 mm
  const handleSharePdf = async () => {
    try {
      setSharingPdf(true);
      const html = await buildThermalLabelHtml(bien);
      const { uri } = await Print.printToFileAsync({
        html,
        width: 141.73,
        height: 85.04,
      });

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          UTI: '.pdf',
          mimeType: 'application/pdf',
          dialogTitle: `Etiqueta ${bien.codigo_qr}`,
        });
      } else {
        Alert.alert('Archivo generado', `Guardado en: ${uri}`);
      }
      if (bien.requiere_reimpresion && !markedDone) {
        await syncMarkPrinted();
      }
    } catch {
      Alert.alert('Error', 'No se pudo generar el archivo PDF.');
    } finally {
      setSharingPdf(false);
    }
  };

  return (
    <>
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={onClose}
      >
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            {/* Cabecera */}
            <View style={styles.header}>
              <View style={styles.headerTitleContainer}>
                <View style={styles.printerIconBox}>
                  <Printer size={18} color={MARCONA_COLORS.red} />
                </View>
                <View style={styles.headerTextCol}>
                  <Text style={styles.title}>Etiqueta Térmica 50 × 30 mm</Text>
                  <Text style={styles.subtitle}>Xprinter XP-P323B (TSPL 203 DPI)</Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.closeBtn}
                onPress={onClose}
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <X size={18} color={MARCONA_COLORS.slate600} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollContent}
            >
              {/* Resumen del Bien */}
              <View style={styles.bienSummaryCard}>
                <View style={styles.qrBadgeContainer}>
                  <Text style={styles.qrBadgeText}>{bien.codigo_qr}</Text>
                </View>
                <Text style={styles.bienNameText} numberOfLines={1}>
                  {getEtiquetaComponenteLabel(bien)}
                </Text>
                <Text style={styles.bienOfficeText} numberOfLines={1}>
                  {bien.oficina?.nombre || 'Oficina no asignada'} (
                  {bien.oficina?.sigla || 'S/S'})
                </Text>
              </View>

              {/* Vista Previa de la Etiqueta Térmica (Envuelto en ref para view-shot) */}
              <View style={styles.previewContainer}>
                <Text style={styles.previewLabel}>VISTA PREVIA DE ETIQUETA</Text>
                <View
                  ref={viewShotRef}
                  collapsable={false}
                  style={styles.cardWrapper}
                >
                  <EtiquetaTermicaCard bien={bien} />
                </View>

                {bluetoothStatus && (
                  <View
                    style={[
                      styles.statusPill,
                      bluetoothStatus.includes('éxito')
                        ? styles.statusPillSuccess
                        : styles.statusPillInfo,
                    ]}
                  >
                    {bluetoothStatus.includes('éxito') ? (
                      <CheckCircle2 size={13} color={MARCONA_COLORS.green} />
                    ) : (
                      <ActivityIndicator size="small" color={MARCONA_COLORS.blue} />
                    )}
                    <Text
                      style={[
                        styles.statusPillText,
                        bluetoothStatus.includes('éxito')
                          ? { color: MARCONA_COLORS.green }
                          : { color: MARCONA_COLORS.blue },
                      ]}
                    >
                      {bluetoothStatus}
                    </Text>
                  </View>
                )}
              </View>

              {/* Acciones de Impresión */}
              <View style={styles.actionsSection}>
                {/* BOTÓN PRINCIPAL DESTACADO: Impresión Bluetooth XP-P323B */}
                <View style={styles.mainBtContainer}>
                  <TouchableOpacity
                    style={styles.mainBtBtn}
                    onPress={handleMainBluetoothPress}
                    disabled={printingBt}
                    activeOpacity={0.88}
                  >
                    {printingBt ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Bluetooth size={18} color="#FFFFFF" />
                        <Text style={styles.mainBtBtnText}>
                          Imprimir por Bluetooth (XP-P323B)
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>

                  {/* Indicador de impresora vinculada + botón cambiar */}
                  <View style={styles.btPrinterInfoRow}>
                    <Text style={styles.btPrinterInfoText} numberOfLines={1}>
                      {savedPrinter
                        ? `Impresora: ${savedPrinter.name} (${
                            savedPrinter.transport === 'classic'
                              ? 'Bluetooth Clásico'
                              : 'BLE'
                          })`
                        : 'Sin impresora vinculada'}
                    </Text>
                    <TouchableOpacity
                      onPress={() => setPickerVisible(true)}
                      style={styles.changePrinterBtn}
                      activeOpacity={0.7}
                    >
                      <Settings2 size={12} color={MARCONA_COLORS.blue} />
                      <Text style={styles.changePrinterBtnText}>
                        {savedPrinter ? 'Cambiar' : 'Vincular'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {isPendingReprint && (
                  <View style={styles.reprintBanner}>
                    <Text style={styles.reprintBannerText}>
                      Etiqueta pendiente de reimpresión
                    </Text>
                    <TouchableOpacity
                      style={styles.reprintMarkBtn}
                      onPress={syncMarkPrinted}
                      disabled={markingPrinted}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.reprintMarkBtnText}>
                        {markingPrinted ? 'Marcando...' : 'Marcar impresa'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* Botones Secundarios de Respaldo */}
                <View style={styles.secondaryActionsRow}>
                  <TouchableOpacity
                    style={styles.secondaryActionBtn}
                    onPress={handlePrintSystem}
                    disabled={printingSystem}
                    activeOpacity={0.85}
                  >
                    {printingSystem ? (
                      <ActivityIndicator size="small" color={MARCONA_COLORS.slate700} />
                    ) : (
                      <>
                        <Printer size={14} color={MARCONA_COLORS.slate700} />
                        <Text style={styles.secondaryActionBtnText}>
                          Imprimir / PDF
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.secondaryActionBtn}
                    onPress={handleSharePdf}
                    disabled={sharingPdf}
                    activeOpacity={0.85}
                  >
                    {sharingPdf ? (
                      <ActivityIndicator size="small" color={MARCONA_COLORS.slate700} />
                    ) : (
                      <>
                        <Share2 size={14} color={MARCONA_COLORS.slate700} />
                        <Text style={styles.secondaryActionBtnText}>
                          Compartir PDF
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </ScrollView>

            {/* Barra de botones inferior */}
            <View style={styles.footerRow}>
              {onRegistrarOtro && (
                <TouchableOpacity
                  style={styles.registerAnotherBtn}
                  onPress={onRegistrarOtro}
                  activeOpacity={0.8}
                >
                  <PlusCircle size={15} color={MARCONA_COLORS.red} />
                  <Text style={styles.registerAnotherBtnText}>Registrar Otro</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[
                  styles.closeModalBtn,
                  !onRegistrarOtro && { width: '100%' },
                ]}
                onPress={onClose}
                activeOpacity={0.8}
              >
                <Text style={styles.closeModalBtnText}>Cerrar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal de búsqueda y selección de impresora Bluetooth */}
      <BluetoothPrinterPickerModal
        visible={pickerVisible}
        onClose={() => setPickerVisible(false)}
        onSelectPrinter={(printer) => {
          setSavedPrinter(printer);
          executeBluetoothPrint(printer);
        }}
      />
    </>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    maxHeight: '90%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.18,
        shadowRadius: 10,
      },
      android: {
        elevation: 6,
      },
    }),
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: MARCONA_COLORS.slate200,
    backgroundColor: MARCONA_COLORS.slate50,
  },
  headerTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  printerIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  headerTextCol: {
    flex: 1,
  },
  title: {
    fontSize: 14,
    fontWeight: '800',
    color: MARCONA_COLORS.slate900,
  },
  subtitle: {
    fontSize: 11,
    fontWeight: '500',
    color: MARCONA_COLORS.slate500,
    marginTop: 1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: MARCONA_COLORS.slate100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 8,
  },
  bienSummaryCard: {
    backgroundColor: MARCONA_COLORS.slate50,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
  },
  qrBadgeContainer: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate300,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 4,
  },
  qrBadgeText: {
    fontSize: 12,
    fontWeight: '900',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    color: MARCONA_COLORS.slate900,
  },
  bienNameText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: MARCONA_COLORS.slate800,
  },
  bienOfficeText: {
    fontSize: 11,
    fontWeight: '500',
    color: MARCONA_COLORS.slate500,
    marginTop: 1,
  },
  previewContainer: {
    alignItems: 'center',
    marginBottom: 14,
  },
  previewLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: MARCONA_COLORS.slate400,
    letterSpacing: 0.5,
    marginBottom: 8,
    alignSelf: 'flex-start',
  },
  cardWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    marginTop: 10,
    gap: 6,
  },
  statusPillSuccess: {
    backgroundColor: '#DCFCE7',
  },
  statusPillInfo: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  statusPillText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  actionsSection: {
    gap: 10,
    marginBottom: 8,
  },
  mainBtContainer: {
    backgroundColor: MARCONA_COLORS.slate50,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    borderRadius: 14,
    padding: 6,
  },
  mainBtBtn: {
    backgroundColor: '#000000',
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 8,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.22,
        shadowRadius: 3,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  mainBtBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  btPrinterInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingTop: 6,
    paddingBottom: 2,
  },
  btPrinterInfoText: {
    fontSize: 11,
    fontWeight: '600',
    color: MARCONA_COLORS.slate600,
    flex: 1,
    marginRight: 8,
  },
  changePrinterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 3,
  },
  changePrinterBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: MARCONA_COLORS.blue,
  },
  secondaryActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  secondaryActionBtn: {
    flex: 1,
    backgroundColor: MARCONA_COLORS.slate100,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    paddingHorizontal: 8,
    gap: 5,
  },
  secondaryActionBtnText: {
    color: MARCONA_COLORS.slate700,
    fontSize: 11.5,
    fontWeight: '600',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: MARCONA_COLORS.slate200,
    backgroundColor: MARCONA_COLORS.slate50,
    gap: 10,
  },
  registerAnotherBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    gap: 5,
  },
  registerAnotherBtnText: {
    color: MARCONA_COLORS.red,
    fontSize: 11.5,
    fontWeight: '700',
  },
  closeModalBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: MARCONA_COLORS.slate200,
  },
  closeModalBtnText: {
    color: MARCONA_COLORS.slate700,
    fontSize: 12,
    fontWeight: '700',
  },
  reprintBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  reprintBannerText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    color: '#92400E',
  },
  reprintMarkBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  reprintMarkBtnText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#B45309',
  },
});
