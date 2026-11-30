import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Platform,
} from 'react-native';
import {
  X,
  Printer,
  RefreshCw,
  Check,
  AlertTriangle,
  Bluetooth,
} from 'lucide-react-native';
import {
  scanPrinters,
  getSavedPrinter,
  savePrinter,
  isBluetoothNativeAvailable,
  type SavedPrinter,
} from '../services/bluetoothPrinter';
import { MARCONA_COLORS } from '../theme/styles';

interface BluetoothPrinterPickerModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectPrinter: (printer: SavedPrinter) => void;
}

export const BluetoothPrinterPickerModal: React.FC<BluetoothPrinterPickerModalProps> = ({
  visible,
  onClose,
  onSelectPrinter,
}) => {
  const [printers, setPrinters] = useState<SavedPrinter[]>([]);
  const [scanning, setScanning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [currentSaved, setCurrentSaved] = useState<SavedPrinter | null>(null);
  const stopScanRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (visible) {
      setErrorMsg(null);
      setPrinters([]);
      getSavedPrinter().then((p) => setCurrentSaved(p));
      startScan();
    } else {
      if (stopScanRef.current) {
        stopScanRef.current();
        stopScanRef.current = null;
      }
      setScanning(false);
    }

    return () => {
      if (stopScanRef.current) {
        stopScanRef.current();
        stopScanRef.current = null;
      }
    };
  }, [visible]);

  const startScan = async () => {
    setErrorMsg(null);

    if (!isBluetoothNativeAvailable()) {
      setErrorMsg(
        'La búsqueda Bluetooth directa requiere la app compilada (APK). Si está usando Expo Go, use la opción universal "Imprimir / PDF".'
      );
      return;
    }

    try {
      setScanning(true);
      const stopFn = await scanPrinters((device) => {
        setPrinters((prev) => {
          if (prev.some((p) => p.id === device.id)) return prev;
          const updated = [...prev, device];
          // Priorizar dispositivos con nombre de impresora térmica
          return updated.sort((a, b) => {
            const isPrinterA = /xp-|p323|xprinter|printer|bt-/i.test(a.name);
            const isPrinterB = /xp-|p323|xprinter|printer|bt-/i.test(b.name);
            if (isPrinterA && !isPrinterB) return -1;
            if (!isPrinterA && isPrinterB) return 1;
            return a.name.localeCompare(b.name);
          });
        });
      }, 8000);

      stopScanRef.current = stopFn;

      setTimeout(() => {
        setScanning(false);
      }, 8000);
    } catch (err: any) {
      setScanning(false);
      setErrorMsg(err.message || 'Error al iniciar escaneo Bluetooth.');
    }
  };

  const handlePick = async (printer: SavedPrinter) => {
    if (stopScanRef.current) {
      stopScanRef.current();
      stopScanRef.current = null;
    }
    setScanning(false);
    await savePrinter(printer);
    setCurrentSaved(printer);
    onSelectPrinter(printer);
    onClose();
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {/* Cabecera */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.iconBox}>
                <Bluetooth size={18} color={MARCONA_COLORS.blue} />
              </View>
              <View>
                <Text style={styles.title}>Vincular Impresora</Text>
                <Text style={styles.subtitle}>Xprinter XP-P323B (TSPL 50×30 mm)</Text>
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

          {/* Estado de escaneo y botón Reintentar */}
          <View style={styles.scanStatusRow}>
            <View style={styles.scanStatusLeft}>
              {scanning ? (
                <>
                  <ActivityIndicator size="small" color={MARCONA_COLORS.blue} />
                  <Text style={styles.scanStatusText}>Buscando impresoras cercanas...</Text>
                </>
              ) : (
                <Text style={styles.scanStatusText}>
                  {printers.length > 0
                    ? `${printers.length} dispositivo(s) encontrado(s)`
                    : 'Búsqueda finalizada'}
                </Text>
              )}
            </View>

            <TouchableOpacity
              style={styles.rescanBtn}
              onPress={startScan}
              disabled={scanning}
              activeOpacity={0.8}
            >
              <RefreshCw
                size={14}
                color={scanning ? MARCONA_COLORS.slate400 : MARCONA_COLORS.blue}
              />
              <Text
                style={[
                  styles.rescanBtnText,
                  scanning && { color: MARCONA_COLORS.slate400 },
                ]}
              >
                Buscar
              </Text>
            </TouchableOpacity>
          </View>

          {/* Mensaje de error / advertencia */}
          {errorMsg && (
            <View style={styles.errorBox}>
              <AlertTriangle size={16} color="#DC2626" />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          {/* Lista de Dispositivos */}
          <ScrollView
            style={styles.listScroll}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {printers.length === 0 && !errorMsg ? (
              <View style={styles.emptyBox}>
                {scanning ? (
                  <Text style={styles.emptyText}>
                    Encienda la impresora térmica XP-P323B y manténgala cerca del celular...
                  </Text>
                ) : (
                  <Text style={styles.emptyText}>
                    No se encontraron dispositivos Bluetooth. Asegúrese de que la impresora esté encendida y pulse "Buscar".
                  </Text>
                )}
              </View>
            ) : (
              printers.map((p) => {
                const isSelected = currentSaved?.id === p.id;
                const isXprinter = /xp-|p323|xprinter/i.test(p.name);

                return (
                  <TouchableOpacity
                    key={p.id}
                    style={[
                      styles.deviceItem,
                      isSelected && styles.deviceItemSelected,
                    ]}
                    onPress={() => handlePick(p)}
                    activeOpacity={0.75}
                  >
                    <View style={styles.deviceItemLeft}>
                      <View
                        style={[
                          styles.deviceIconBox,
                          isXprinter && styles.deviceIconBoxXprinter,
                          isSelected && styles.deviceIconBoxSelected,
                        ]}
                      >
                        <Printer
                          size={18}
                          color={
                            isSelected
                              ? '#FFFFFF'
                              : isXprinter
                              ? MARCONA_COLORS.red
                              : MARCONA_COLORS.slate600
                          }
                        />
                      </View>

                      <View style={styles.deviceTexts}>
                        <View style={styles.deviceNameRow}>
                          <Text style={styles.deviceName}>{p.name}</Text>
                          {isXprinter && (
                            <View style={styles.badgeXprinter}>
                              <Text style={styles.badgeXprinterText}>Recomendada</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.deviceId}>{p.id}</Text>
                      </View>
                    </View>

                    {isSelected && (
                      <View style={styles.selectedPill}>
                        <Check size={14} color={MARCONA_COLORS.green} />
                        <Text style={styles.selectedPillText}>Activa</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>

          {/* Pie de modal */}
          <View style={styles.footer}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={onClose}
              activeOpacity={0.8}
            >
              <Text style={styles.cancelBtnText}>Cerrar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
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
  card: {
    width: '100%',
    maxWidth: 380,
    maxHeight: '85%',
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
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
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
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: MARCONA_COLORS.slate200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: MARCONA_COLORS.slate50,
    borderBottomWidth: 1,
    borderBottomColor: MARCONA_COLORS.slate200,
  },
  scanStatusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  scanStatusText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: MARCONA_COLORS.slate600,
  },
  rescanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 4,
  },
  rescanBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: MARCONA_COLORS.blue,
  },
  errorBox: {
    margin: 12,
    padding: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  errorText: {
    flex: 1,
    fontSize: 11,
    color: '#B91C1C',
    lineHeight: 15,
  },
  listScroll: {
    maxHeight: 280,
  },
  listContent: {
    padding: 12,
    gap: 8,
  },
  emptyBox: {
    paddingVertical: 32,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 12,
    color: MARCONA_COLORS.slate500,
    textAlign: 'center',
    lineHeight: 17,
  },
  deviceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: MARCONA_COLORS.slate50,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    borderRadius: 12,
    padding: 12,
  },
  deviceItemSelected: {
    backgroundColor: '#EFF6FF',
    borderColor: '#93C5FD',
  },
  deviceItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: 8,
  },
  deviceIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: MARCONA_COLORS.slate200,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  deviceIconBoxXprinter: {
    backgroundColor: '#FEE2E2',
  },
  deviceIconBoxSelected: {
    backgroundColor: MARCONA_COLORS.blue,
  },
  deviceTexts: {
    flex: 1,
  },
  deviceNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  deviceName: {
    fontSize: 13,
    fontWeight: '700',
    color: MARCONA_COLORS.slate800,
  },
  badgeXprinter: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  badgeXprinterText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: MARCONA_COLORS.green,
  },
  deviceId: {
    fontSize: 10.5,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    color: MARCONA_COLORS.slate400,
    marginTop: 2,
  },
  selectedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    gap: 4,
  },
  selectedPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: MARCONA_COLORS.green,
  },
  footer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: MARCONA_COLORS.slate200,
    backgroundColor: MARCONA_COLORS.slate50,
  },
  cancelBtn: {
    width: '100%',
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: MARCONA_COLORS.slate200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: MARCONA_COLORS.slate700,
  },
});
