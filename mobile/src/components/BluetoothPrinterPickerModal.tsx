import React, { useState, useEffect, useRef, useCallback } from 'react';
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
  Search,
  Info,
} from 'lucide-react-native';
import {
  scanPrinters,
  getSavedPrinter,
  savePrinter,
  isBluetoothNativeAvailable,
  isClassicBluetoothAvailable,
  isBleBluetoothAvailable,
  getBondedClassicPrinters,
  discoverClassicPrinters,
  cancelClassicDiscovery,
  isLikelyThermalPrinter,
  sortDiscoveredPrinters,
  type SavedPrinter,
  type DiscoveredPrinter,
} from '../services/bluetoothPrinter';
import { MARCONA_COLORS } from '../theme/styles';

interface BluetoothPrinterPickerModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectPrinter: (printer: SavedPrinter) => void;
}

const SCAN_DURATION_MS = 8000;

export const BluetoothPrinterPickerModal: React.FC<BluetoothPrinterPickerModalProps> = ({
  visible,
  onClose,
  onSelectPrinter,
}) => {
  const [bondedPrinters, setBondedPrinters] = useState<DiscoveredPrinter[]>([]);
  const [loadingBonded, setLoadingBonded] = useState(false);

  const [nearbyPrinters, setNearbyPrinters] = useState<DiscoveredPrinter[]>([]);
  const [scanningNearby, setScanningNearby] = useState(false);
  const [hasSearchedNearby, setHasSearchedNearby] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [currentSaved, setCurrentSaved] = useState<SavedPrinter | null>(null);

  const isActiveRef = useRef(false);
  const bondedIdsRef = useRef<Set<string>>(new Set());
  const stopBleScanRef = useRef<(() => void) | null>(null);
  const bleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopAllScans = useCallback(() => {
    if (bleTimerRef.current) {
      clearTimeout(bleTimerRef.current);
      bleTimerRef.current = null;
    }
    if (stopBleScanRef.current) {
      stopBleScanRef.current();
      stopBleScanRef.current = null;
    }
    cancelClassicDiscovery().catch(() => {});
    setScanningNearby(false);
  }, []);

  const loadBondedPrinters = useCallback(async () => {
    if (Platform.OS !== 'android') return;

    if (!isClassicBluetoothAvailable()) {
      return;
    }

    try {
      setLoadingBonded(true);
      setErrorMsg(null);
      const bonded = await getBondedClassicPrinters();
      if (!isActiveRef.current) return;

      bondedIdsRef.current = new Set(bonded.map((d) => d.id.trim().toUpperCase()));
      setBondedPrinters(bonded);
      // Evitar duplicados si ya había resultados cercanos
      setNearbyPrinters((prev) =>
        prev.filter((d) => !bondedIdsRef.current.has(d.id.trim().toUpperCase()))
      );
    } catch (err: any) {
      if (!isActiveRef.current) return;
      setErrorMsg(err?.message || 'No se pudieron consultar los dispositivos vinculados.');
    } finally {
      if (isActiveRef.current) {
        setLoadingBonded(false);
      }
    }
  }, []);

  const mergeNearbyDevice = useCallback((device: DiscoveredPrinter) => {
    if (!isActiveRef.current) return;
    const normalizedId = device.id.trim().toUpperCase();
    if (!normalizedId || bondedIdsRef.current.has(normalizedId)) return;

    setNearbyPrinters((prev) => {
      const existingIndex = prev.findIndex(
        (item) => item.id.trim().toUpperCase() === normalizedId
      );

      if (existingIndex !== -1) {
        const existing = prev[existingIndex];
        // Si aparece tanto por BLE como por Clásico, priorizar Clásico (SPP)
        if (existing.transport === 'ble' && device.transport === 'classic') {
          const next = [...prev];
          next[existingIndex] = device;
          return sortDiscoveredPrinters(next);
        }
        return prev;
      }

      return sortDiscoveredPrinters([...prev, device]);
    });
  }, []);

  const startNearbySearch = useCallback(async () => {
    stopAllScans();
    setErrorMsg(null);
    setHasSearchedNearby(true);
    setNearbyPrinters([]);

    const classicReady = isClassicBluetoothAvailable();
    const bleReady = isBleBluetoothAvailable();

    if (!classicReady && !bleReady) {
      setErrorMsg(
        'La búsqueda Bluetooth directa requiere la app compilada (APK). Si está usando Expo Go, use la opción universal "Imprimir / PDF".'
      );
      return;
    }

    setScanningNearby(true);
    const errors: string[] = [];
    const tasks: Promise<void>[] = [];

    if (classicReady) {
      tasks.push(
        discoverClassicPrinters(SCAN_DURATION_MS, (device) => {
          mergeNearbyDevice(device);
        })
          .then((found) => {
            found.forEach((dev) => mergeNearbyDevice(dev));
          })
          .catch((err: any) => {
            if (err?.message) errors.push(err.message);
          })
      );
    }

    if (bleReady) {
      tasks.push(
        new Promise<void>((resolve) => {
          scanPrinters((device) => {
            mergeNearbyDevice(device);
          }, SCAN_DURATION_MS)
            .then((stopFn) => {
              if (!isActiveRef.current) {
                stopFn();
                resolve();
                return;
              }
              stopBleScanRef.current = stopFn;
              bleTimerRef.current = setTimeout(() => {
                stopFn();
                stopBleScanRef.current = null;
                resolve();
              }, SCAN_DURATION_MS);
            })
            .catch((err: any) => {
              if (err?.message) errors.push(err.message);
              resolve();
            });
        })
      );
    }

    await Promise.allSettled(tasks);

    if (!isActiveRef.current) return;
    setScanningNearby(false);

    if (errors.length === tasks.length && errors.length > 0) {
      setErrorMsg(errors[0]);
    }
  }, [mergeNearbyDevice, stopAllScans]);

  useEffect(() => {
    if (visible) {
      isActiveRef.current = true;
      setErrorMsg(null);
      setBondedPrinters([]);
      setNearbyPrinters([]);
      setHasSearchedNearby(false);
      bondedIdsRef.current = new Set();

      getSavedPrinter().then((p) => {
        if (isActiveRef.current) {
          setCurrentSaved(p);
        }
      });

      if (!isBluetoothNativeAvailable()) {
        setErrorMsg(
          'La búsqueda Bluetooth directa requiere la app compilada (APK). Si está usando Expo Go, use la opción universal "Imprimir / PDF".'
        );
      } else if (Platform.OS === 'android' && isClassicBluetoothAvailable()) {
        loadBondedPrinters();
      } else {
        startNearbySearch();
      }
    } else {
      isActiveRef.current = false;
      stopAllScans();
    }

    return () => {
      isActiveRef.current = false;
      stopAllScans();
    };
  }, [visible, loadBondedPrinters, startNearbySearch, stopAllScans]);

  const handlePick = async (printer: DiscoveredPrinter) => {
    stopAllScans();
    const toSave: SavedPrinter = {
      id: printer.id,
      name: printer.name,
      transport: printer.transport,
    };
    await savePrinter(toSave);
    setCurrentSaved(toSave);
    onSelectPrinter(toSave);
    onClose();
  };

  const renderDeviceItem = (p: DiscoveredPrinter, isBondedSection: boolean) => {
    const isSelected =
      currentSaved?.id.trim().toUpperCase() === p.id.trim().toUpperCase() &&
      currentSaved?.transport === p.transport;
    const isRecommended = isLikelyThermalPrinter(p.name);
    const isClassic = p.transport === 'classic';
    const transportLabel = isBondedSection
      ? 'Bluetooth Clásico'
      : isClassic
      ? 'Clásico'
      : 'BLE';

    return (
      <TouchableOpacity
        key={`${p.transport}-${p.id}`}
        style={[styles.deviceItem, isSelected && styles.deviceItemSelected]}
        onPress={() => handlePick(p)}
        activeOpacity={0.75}
      >
        <View style={styles.deviceItemLeft}>
          <View
            style={[
              styles.deviceIconBox,
              isRecommended && styles.deviceIconBoxXprinter,
              isSelected && styles.deviceIconBoxSelected,
            ]}
          >
            <Printer
              size={18}
              color={
                isSelected
                  ? '#FFFFFF'
                  : isRecommended
                  ? MARCONA_COLORS.red
                  : MARCONA_COLORS.slate600
              }
            />
          </View>

          <View style={styles.deviceTexts}>
            <View style={styles.deviceNameRow}>
              <Text style={styles.deviceName} numberOfLines={1}>
                {p.name}
              </Text>
              {isRecommended && (
                <View style={styles.badgeXprinter}>
                  <Text style={styles.badgeXprinterText}>Recomendada</Text>
                </View>
              )}
            </View>

            <View style={styles.deviceMetaRow}>
              <View
                style={[
                  styles.transportBadge,
                  isClassic ? styles.transportBadgeClassic : styles.transportBadgeBle,
                ]}
              >
                <Text
                  style={[
                    styles.transportBadgeText,
                    isClassic
                      ? styles.transportBadgeTextClassic
                      : styles.transportBadgeTextBle,
                  ]}
                >
                  {transportLabel}
                </Text>
              </View>
              <Text style={styles.deviceId} numberOfLines={1}>
                {p.id}
              </Text>
            </View>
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
  };

  if (!visible) return null;

  const isAndroidClassic = Platform.OS === 'android' && isClassicBluetoothAvailable();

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
              <View style={styles.headerTextCol}>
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

          {/* Indicación Android Bluetooth Clásico */}
          {Platform.OS === 'android' && (
            <View style={styles.hintBox}>
              <Info size={15} color={MARCONA_COLORS.blue} style={styles.hintIcon} />
              <Text style={styles.hintText}>
                Vincula tu XP-P323B en Ajustes → Bluetooth del celular (PIN 0000 o 1234) y aparecerá aquí al instante.
              </Text>
            </View>
          )}

          {/* Mensaje de error / advertencia */}
          {errorMsg && (
            <View style={styles.errorBox}>
              <AlertTriangle size={16} color="#DC2626" />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          {/* Contenido desplazable */}
          <ScrollView
            style={styles.listScroll}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Sección 1: Impresoras vinculadas en Android (Bluetooth Clásico) */}
            {isAndroidClassic && (
              <View style={styles.sectionBlock}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>
                    Impresoras vinculadas en Android (Recomendado)
                  </Text>
                  <TouchableOpacity
                    style={styles.refreshMiniBtn}
                    onPress={loadBondedPrinters}
                    disabled={loadingBonded}
                    activeOpacity={0.75}
                  >
                    {loadingBonded ? (
                      <ActivityIndicator size="small" color={MARCONA_COLORS.blue} />
                    ) : (
                      <RefreshCw size={13} color={MARCONA_COLORS.blue} />
                    )}
                  </TouchableOpacity>
                </View>

                {loadingBonded ? (
                  <View style={styles.loadingRow}>
                    <ActivityIndicator size="small" color={MARCONA_COLORS.blue} />
                    <Text style={styles.loadingText}>Cargando dispositivos vinculados...</Text>
                  </View>
                ) : bondedPrinters.length === 0 ? (
                  <View style={styles.emptySectionBox}>
                    <Text style={styles.emptySectionText}>
                      No hay dispositivos vinculados aún. Empareja la impresora en Ajustes → Bluetooth del celular y pulsa actualizar.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.deviceList}>
                    {bondedPrinters.map((p) => renderDeviceItem(p, true))}
                  </View>
                )}
              </View>
            )}

            {/* Botón Buscar dispositivos cercanos (Bluetooth Clásico + BLE) */}
            <TouchableOpacity
              style={[styles.nearbyBtn, scanningNearby && styles.nearbyBtnActive]}
              onPress={startNearbySearch}
              disabled={scanningNearby}
              activeOpacity={0.85}
            >
              {scanningNearby ? (
                <>
                  <ActivityIndicator size="small" color={MARCONA_COLORS.blue} />
                  <Text style={styles.nearbyBtnText}>Buscando dispositivos cercanos...</Text>
                </>
              ) : (
                <>
                  <Search size={15} color={MARCONA_COLORS.blue} />
                  <Text style={styles.nearbyBtnText}>Buscar dispositivos cercanos</Text>
                </>
              )}
            </TouchableOpacity>

            {/* Sección 2: Dispositivos cercanos encontrados (Clásico + BLE) */}
            {(hasSearchedNearby || nearbyPrinters.length > 0) && (
              <View style={styles.sectionBlock}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>Dispositivos cercanos</Text>
                  {!scanningNearby && (
                    <Text style={styles.sectionCount}>
                      {nearbyPrinters.length} encontrado(s)
                    </Text>
                  )}
                </View>

                {nearbyPrinters.length === 0 ? (
                  <View style={styles.emptySectionBox}>
                    <Text style={styles.emptySectionText}>
                      {scanningNearby
                        ? 'Escaneando equipos Bluetooth Clásico y BLE cercanos...'
                        : 'No se detectaron dispositivos adicionales cercanos.'}
                    </Text>
                  </View>
                ) : (
                  <View style={styles.deviceList}>
                    {nearbyPrinters.map((p) => renderDeviceItem(p, false))}
                  </View>
                )}
              </View>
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
    maxWidth: 390,
    maxHeight: '86%',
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
  headerTextCol: {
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
  hintBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#EFF6FF',
    borderBottomWidth: 1,
    borderBottomColor: '#DBEAFE',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  hintIcon: {
    marginTop: 1,
  },
  hintText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16,
    color: '#1E40AF',
    fontWeight: '500',
  },
  errorBox: {
    marginHorizontal: 12,
    marginTop: 10,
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
    maxHeight: 360,
  },
  listContent: {
    padding: 12,
    gap: 12,
  },
  sectionBlock: {
    gap: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: MARCONA_COLORS.slate600,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    flex: 1,
  },
  sectionCount: {
    fontSize: 11,
    fontWeight: '600',
    color: MARCONA_COLORS.slate400,
  },
  refreshMiniBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    gap: 8,
  },
  loadingText: {
    fontSize: 12,
    color: MARCONA_COLORS.slate500,
    fontWeight: '500',
  },
  emptySectionBox: {
    backgroundColor: MARCONA_COLORS.slate50,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    borderRadius: 10,
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  emptySectionText: {
    fontSize: 11.5,
    color: MARCONA_COLORS.slate500,
    textAlign: 'center',
    lineHeight: 16,
  },
  deviceList: {
    gap: 8,
  },
  nearbyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 8,
  },
  nearbyBtnActive: {
    backgroundColor: '#F8FAFC',
    borderColor: MARCONA_COLORS.slate200,
  },
  nearbyBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: MARCONA_COLORS.blue,
  },
  deviceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: MARCONA_COLORS.slate50,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    borderRadius: 12,
    padding: 11,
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
    flexShrink: 1,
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
  deviceMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  transportBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 5,
  },
  transportBadgeClassic: {
    backgroundColor: '#DBEAFE',
  },
  transportBadgeBle: {
    backgroundColor: '#F3E8FF',
  },
  transportBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  transportBadgeTextClassic: {
    color: '#1D4ED8',
  },
  transportBadgeTextBle: {
    color: '#7E22CE',
  },
  deviceId: {
    fontSize: 10,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    color: MARCONA_COLORS.slate400,
    flexShrink: 1,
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
