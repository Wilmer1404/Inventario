import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Alert,
  ScrollView,
  StyleSheet,
  Platform,
  Switch,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import {
  LogOut,
  ShieldCheck,
  CreditCard,
  Mail,
  Building,
  Server,
  Calendar,
  RefreshCw,
  Printer,
  Bluetooth,
  DownloadCloud,
} from 'lucide-react-native';
import apiClient from '../../src/services/apiClient';
import { authStore } from '../../src/store/authStore';
import { clearAllCache } from '../../src/store/dataCache';
import { EscudoMarcona } from '../../src/components/EscudoMarcona';
import { CampanaInventario, User as UserType } from '../../src/types';
import { MARCONA_COLORS } from '../../src/theme/styles';
import {
  getSavedPrinter,
  getInvertPolarity,
  setInvertPolarity,
  getRotate180Preference,
  setRotate180Preference,
  getPrinterOffsetXMm,
  setPrinterOffsetXMm,
  getPrinterOffsetYMm,
  setPrinterOffsetYMm,
  printTestLabelTspl,
  isClassicBluetoothAvailable,
  isBleBluetoothAvailable,
  type SavedPrinter,
} from '../../src/services/bluetoothPrinter';
import { BluetoothPrinterPickerModal } from '../../src/components/BluetoothPrinterPickerModal';

type ExpoUpdatesModule = typeof import('expo-updates');

function getSafeUpdatesModule(): ExpoUpdatesModule | null {
  try {
    return require('expo-updates') as ExpoUpdatesModule;
  } catch {
    return null;
  }
}

export default function PerfilScreen() {
  const router = useRouter();
  const [user, setUser] = useState<UserType | null>(null);
  const [campana, setCampana] = useState<CampanaInventario | null>(null);

  // Estados de Impresora Bluetooth
  const [savedPrinter, setSavedPrinter] = useState<SavedPrinter | null>(null);
  const [invertPolarity, setInvertPolarityState] = useState(false);
  const [rotate180, setRotate180State] = useState(true);
  const [offsetXMm, setOffsetXMm] = useState<number>(0);
  const [offsetYMm, setOffsetYMm] = useState<number>(0);
  const [testingPrinter, setTestingPrinter] = useState(false);
  const [pickerVisible, setPickerVisible] = useState(false);

  useEffect(() => {
    authStore.getUser().then((u) => {
      if (u) setUser(u);
    });

    apiClient
      .get('/campanas/activa')
      .then((res) => {
        if (res.data.success) {
          setCampana(res.data.data);
        }
      })
      .catch(() => {});

    getSavedPrinter().then((p) => setSavedPrinter(p));
    getInvertPolarity().then((inv) => setInvertPolarityState(inv));
    getRotate180Preference().then((rot) => setRotate180State(rot));
    getPrinterOffsetXMm().then((x) => setOffsetXMm(x));
    getPrinterOffsetYMm().then((y) => setOffsetYMm(y));
  }, []);

  const [syncing, setSyncing] = useState(false);
  const [checkingOta, setCheckingOta] = useState(false);
  const [otaStatusText, setOtaStatusText] = useState<string | null>(null);

  const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
  const appVersion = Constants.expoConfig?.version || '1.0.0';
  const updatesMod = getSafeUpdatesModule();
  const isOtaSupported = Boolean(
    !__DEV__ &&
      !isExpoGo &&
      Platform.OS !== 'web' &&
      updatesMod &&
      updatesMod.isEnabled &&
      typeof updatesMod.checkForUpdateAsync === 'function'
  );
  const otaChannel = updatesMod?.channel || null;
  const otaShortId = updatesMod?.updateId ? updatesMod.updateId.slice(0, 8) : null;

  const handleCheckOtaUpdate = async () => {
    if (!isOtaSupported || !updatesMod) {
      Alert.alert(
        'Actualizaciones OTA',
        'La verificación de actualizaciones OTA opera en el APK instalado. En modo desarrollo o Expo Go no está habilitada.'
      );
      return;
    }

    try {
      setCheckingOta(true);
      setOtaStatusText('Buscando actualizaciones...');
      const check = await updatesMod.checkForUpdateAsync();

      if (!check.isAvailable) {
        setOtaStatusText('App actualizada');
        Alert.alert(
          'Sin actualizaciones',
          'Tu aplicación ya cuenta con la última versión disponible.'
        );
        return;
      }

      setOtaStatusText('Descargando actualización...');
      const fetched = await updatesMod.fetchUpdateAsync();
      if (fetched.isNew) {
        setOtaStatusText('Actualización lista para reiniciar');
        Alert.alert(
          'Actualización disponible',
          'Se descargó una nueva versión de Patrimonio Marcona. ¿Desea reiniciar ahora para aplicarla?',
          [
            { text: 'Más tarde', style: 'cancel' },
            {
              text: 'Reiniciar ahora',
              onPress: () => {
                updatesMod.reloadAsync().catch(() => {
                  Alert.alert(
                    'Reinicio pendiente',
                    'Cierre y vuelva a abrir la app para aplicar la actualización.'
                  );
                });
              },
            },
          ]
        );
      } else {
        setOtaStatusText('App actualizada');
      }
    } catch (err: any) {
      setOtaStatusText(null);
      Alert.alert(
        'Error al verificar actualización',
        err?.message || 'No se pudo consultar el servidor de actualizaciones. Verifique su conexión a internet.'
      );
    } finally {
      setCheckingOta(false);
    }
  };

  const handleSyncData = async () => {
    try {
      setSyncing(true);
      await clearAllCache();
      const [u, cRes] = await Promise.all([
        authStore.getUser(),
        apiClient.get('/campanas/activa').catch(() => ({ data: { success: false, data: null } })),
      ]);
      if (u) setUser(u);
      if (cRes.data.success) setCampana(cRes.data.data);

      Alert.alert(
        'Sincronización Completa',
        'Se ha vaciado la memoria caché local. Los datos de oficinas, trabajadores, bienes y campañas se han actualizado directamente desde el servidor.'
      );
    } catch {
      Alert.alert('Error', 'No se pudo sincronizar los datos.');
    } finally {
      setSyncing(false);
    }
  };

  const handlePrintTest = async () => {
    if (!savedPrinter) {
      setPickerVisible(true);
      return;
    }

    const nativeAvailable =
      savedPrinter.transport === 'classic'
        ? isClassicBluetoothAvailable()
        : isBleBluetoothAvailable();

    if (!nativeAvailable) {
      Alert.alert(
        'Modo Expo Go Detectado',
        'La comunicación Bluetooth TSPL directa requiere el APK compilado instalado en el celular.'
      );
      return;
    }

    try {
      setTestingPrinter(true);
      await printTestLabelTspl(savedPrinter, undefined, { offsetXMm, offsetYMm, rotate180 });
      Alert.alert('Prueba Enviada', `Se envió la etiqueta de calibración 50×30 mm a ${savedPrinter.name}.`);
    } catch (err: any) {
      Alert.alert('Error de Conexión', err.message || 'No se pudo comunicar con la impresora.');
    } finally {
      setTestingPrinter(false);
    }
  };

  const handleTogglePolarity = async (val: boolean) => {
    setInvertPolarityState(val);
    await setInvertPolarity(val);
  };

  const handleToggleRotate180 = async (val: boolean) => {
    setRotate180State(val);
    await setRotate180Preference(val);
  };

  const handleUpdateOffsetX = async (delta: number) => {
    const newVal = Math.max(-15, Math.min(15, offsetXMm + delta));
    setOffsetXMm(newVal);
    await setPrinterOffsetXMm(newVal);
  };

  const handleSetOffsetX = async (val: number) => {
    const clamped = Math.max(-15, Math.min(15, val));
    setOffsetXMm(clamped);
    await setPrinterOffsetXMm(clamped);
  };

  const handleUpdateOffsetY = async (delta: number) => {
    const newVal = Math.max(-6, Math.min(6, offsetYMm + delta));
    setOffsetYMm(newVal);
    await setPrinterOffsetYMm(newVal);
  };

  const handleSetOffsetY = async (val: number) => {
    const clamped = Math.max(-6, Math.min(6, val));
    setOffsetYMm(clamped);
    await setPrinterOffsetYMm(clamped);
  };

  const handleLogout = () => {
    Alert.alert(
      'Cerrar Sesión',
      '¿Desea cerrar la sesión actual del sistema?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Cerrar Sesión',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiClient.post('/auth/logout');
            } catch {
              // Continuar con limpieza local
            } finally {
              await authStore.clearAuth();
              router.replace('/(auth)/login');
            }
          },
        },
      ]
    );
  };

  const apiUrl =
    process.env.EXPO_PUBLIC_API_URL || 'https://api-patrimonio.munimarcona.gob.pe/api/v1';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Mi Cuenta y Configuración</Text>
      </View>

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Tarjeta de Identidad */}
        <View style={styles.identityCard}>
          <View style={styles.escudoCircle}>
            <EscudoMarcona size={54} />
          </View>

          <Text style={styles.userName}>
            {user?.name || 'Carlos Mendoza Sánchez'}
          </Text>

          <View
            style={[
              styles.rolePill,
              user?.rol?.toUpperCase() === 'ADMIN' ? styles.rolePillAdmin : styles.rolePillInventariador,
            ]}
          >
            <ShieldCheck
              size={13}
              color={user?.rol?.toUpperCase() === 'ADMIN' ? MARCONA_COLORS.blue : '#047857'}
            />
            <Text
              style={[
                styles.rolePillText,
                user?.rol?.toUpperCase() === 'ADMIN' ? { color: MARCONA_COLORS.blue } : { color: '#047857' },
              ]}
            >
              {user?.rol?.toUpperCase() === 'ADMIN' ? 'ADMINISTRADOR' : 'INVENTARIADOR'}
            </Text>
          </View>
          <Text style={styles.roleScopeText}>
            {user?.rol?.toUpperCase() === 'ADMIN'
              ? 'Control total del sistema'
              : 'Operador de campo · Escaneo, registro y kits'}
          </Text>
        </View>

        {/* Datos de Sesión */}
        <View style={styles.card}>
          <Text style={styles.sectionHeader}>Datos del Usuario</Text>

          <View style={styles.dataRow}>
            <View style={styles.dataLabelRow}>
              <CreditCard size={16} color={MARCONA_COLORS.slate500} />
              <Text style={styles.dataLabel}>DNI:</Text>
            </View>
            <Text style={styles.dataValueMono}>{user?.dni || '45821930'}</Text>
          </View>

          <View style={styles.dataRow}>
            <View style={styles.dataLabelRow}>
              <Mail size={16} color={MARCONA_COLORS.slate500} />
              <Text style={styles.dataLabel}>Correo:</Text>
            </View>
            <Text style={styles.dataValue}>{user?.email || 'cmendoza@marcona.gob.pe'}</Text>
          </View>

          <View style={[styles.dataRow, { borderBottomWidth: 0 }]}>
            <View style={styles.dataLabelRow}>
              <Building size={16} color={MARCONA_COLORS.slate500} />
              <Text style={styles.dataLabel}>Municipio:</Text>
            </View>
            <Text style={styles.dataValue}>Muni. Distrital de Marcona</Text>
          </View>
        </View>

        {/* Campaña Activa */}
        <View style={styles.card}>
          <Text style={styles.sectionHeader}>Campaña Activa en el Servidor</Text>
          <View style={styles.campaignRow}>
            <View style={styles.campaignLeft}>
              <Calendar size={16} color={MARCONA_COLORS.gold} />
              <Text style={styles.campaignName}>
                {campana?.nombre || 'Inventario Físico 2026'}
              </Text>
            </View>
            <View style={styles.activeTag}>
              <Text style={styles.activeTagText}>ACTIVA</Text>
            </View>
          </View>
        </View>

        {/* Impresora Térmica Bluetooth (50×30 mm) */}
        <View style={styles.card}>
          <Text style={styles.sectionHeader}>Impresora Térmica Bluetooth (50×30 mm)</Text>

          {/* Estado de Impresora */}
          <View style={styles.printerStatusRow}>
            <View
              style={[
                styles.printerIconCircle,
                savedPrinter ? styles.printerIconCircleActive : styles.printerIconCircleInactive,
              ]}
            >
              <Printer
                size={20}
                color={savedPrinter ? MARCONA_COLORS.red : MARCONA_COLORS.slate400}
              />
            </View>
            <View style={styles.printerInfoCol}>
              <View style={styles.printerNameRow}>
                <Text style={styles.printerNameText} numberOfLines={1}>
                  {savedPrinter ? savedPrinter.name : 'Sin impresora vinculada'}
                </Text>
                {savedPrinter && (
                  <View
                    style={[
                      styles.printerTransportBadge,
                      savedPrinter.transport === 'classic'
                        ? styles.printerTransportBadgeClassic
                        : styles.printerTransportBadgeBle,
                    ]}
                  >
                    <Text
                      style={[
                        styles.printerTransportBadgeText,
                        savedPrinter.transport === 'classic'
                          ? styles.printerTransportBadgeTextClassic
                          : styles.printerTransportBadgeTextBle,
                      ]}
                    >
                      {savedPrinter.transport === 'classic' ? 'Bluetooth Clásico' : 'BLE'}
                    </Text>
                  </View>
                )}
              </View>
              <Text style={styles.printerMacText}>
                {savedPrinter ? savedPrinter.id : 'Compatible con Xprinter XP-P323B (TSPL)'}
              </Text>
            </View>
          </View>

          {/* Botones Buscar/Cambiar e Imprimir Prueba */}
          <View style={styles.printerButtonsRow}>
            <TouchableOpacity
              style={styles.printerActionBtn}
              onPress={() => setPickerVisible(true)}
              activeOpacity={0.8}
            >
              <Bluetooth size={15} color={MARCONA_COLORS.blue} />
              <Text style={styles.printerActionBtnText}>
                {savedPrinter ? 'Cambiar Impresora' : 'Vincular Impresora'}
              </Text>
            </TouchableOpacity>

            {savedPrinter && (
              <TouchableOpacity
                style={[styles.printerActionBtn, styles.printerTestBtn]}
                onPress={handlePrintTest}
                disabled={testingPrinter}
                activeOpacity={0.8}
              >
                {testingPrinter ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Printer size={15} color="#FFFFFF" />
                    <Text style={styles.printerTestBtnText}>Imprimir Prueba</Text>
                  </>
                )}
              </TouchableOpacity>
            )}
          </View>

          {/* Switch Invertir Contraste Térmico */}
          <View style={styles.polarityRow}>
            <View style={styles.polarityLeft}>
              <Text style={styles.polarityTitle}>Invertir contraste térmico</Text>
              <Text style={styles.polaritySubtitle}>
                Activar si el cabezal térmico imprime en negativo
              </Text>
            </View>
            <Switch
              value={invertPolarity}
              onValueChange={handleTogglePolarity}
              trackColor={{ false: MARCONA_COLORS.slate200, true: '#BFDBFE' }}
              thumbColor={invertPolarity ? MARCONA_COLORS.blue : '#FFFFFF'}
            />
          </View>

          {/* Switch Rotar Impresión 180° */}
          <View style={styles.switchSecondaryRow}>
            <View style={styles.polarityLeft}>
              <Text style={styles.polarityTitle}>Rotar impresión 180°</Text>
              <Text style={styles.polaritySubtitle}>
                Mantiene la etiqueta mirando hacia ti al salir de la XP-P323B.
              </Text>
            </View>
            <Switch
              value={rotate180}
              onValueChange={handleToggleRotate180}
              trackColor={{ false: MARCONA_COLORS.slate200, true: '#BFDBFE' }}
              thumbColor={rotate180 ? MARCONA_COLORS.blue : '#FFFFFF'}
            />
          </View>

          {/* Calibración de Cabezal XP-P323B */}
          <View style={styles.calibrationSection}>
            <View style={styles.calibrationHeaderRow}>
              <Text style={styles.calibrationTitle}>Calibración de Posición (XP-P323B)</Text>
              <Text style={styles.calibrationSubtitle}>
                Ajuste fino de márgenes para centrar en cabezal de 72 mm
              </Text>
            </View>

            {/* Ajuste Horizontal (X mm) */}
            <View style={styles.stepperControlRow}>
              <View style={styles.stepperLabelCol}>
                <Text style={styles.stepperLabel}>Ajuste Horizontal (X mm)</Text>
                <Text style={styles.stepperSubtext}>
                  {offsetXMm > 0
                    ? `+${offsetXMm} mm (desplazado a la derecha)`
                    : offsetXMm < 0
                    ? `${offsetXMm} mm (desplazado a la izquierda)`
                    : '0 mm (borde izquierdo estándar)'}
                </Text>
              </View>

              <View style={styles.stepperActionGroup}>
                <TouchableOpacity
                  style={[styles.stepperBtn, offsetXMm <= -15 && styles.stepperBtnDisabled]}
                  onPress={() => handleUpdateOffsetX(-1)}
                  disabled={offsetXMm <= -15}
                  activeOpacity={0.7}
                >
                  <Text style={styles.stepperBtnText}>-</Text>
                </TouchableOpacity>

                <View style={styles.stepperValueBadge}>
                  <Text style={styles.stepperValueText}>
                    {offsetXMm >= 0 ? `+${offsetXMm}` : `${offsetXMm}`} mm
                  </Text>
                </View>

                <TouchableOpacity
                  style={[styles.stepperBtn, offsetXMm >= 15 && styles.stepperBtnDisabled]}
                  onPress={() => handleUpdateOffsetX(1)}
                  disabled={offsetXMm >= 15}
                  activeOpacity={0.7}
                >
                  <Text style={styles.stepperBtnText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Accesos rápidos Horizontal */}
            <View style={styles.quickPresetsRow}>
              <TouchableOpacity
                style={[
                  styles.quickPresetBtn,
                  offsetXMm === 11 && styles.quickPresetBtnActive,
                ]}
                onPress={() => handleSetOffsetX(11)}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.quickPresetBtnText,
                    offsetXMm === 11 && styles.quickPresetBtnTextActive,
                  ]}
                >
                  +11 mm (XP-P323B)
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.quickPresetBtn,
                  offsetXMm === 0 && styles.quickPresetBtnActive,
                ]}
                onPress={() => handleSetOffsetX(0)}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.quickPresetBtnText,
                    offsetXMm === 0 && styles.quickPresetBtnTextActive,
                  ]}
                >
                  0 mm
                </Text>
              </TouchableOpacity>
            </View>

            {/* Ajuste Vertical (Y mm) */}
            <View style={styles.stepperControlRow}>
              <View style={styles.stepperLabelCol}>
                <Text style={styles.stepperLabel}>Ajuste Vertical (Y mm)</Text>
                <Text style={styles.stepperSubtext}>
                  {offsetYMm > 0
                    ? `+${offsetYMm} mm (hacia abajo)`
                    : offsetYMm < 0
                    ? `${offsetYMm} mm (hacia arriba)`
                    : '0 mm'}
                </Text>
              </View>

              <View style={styles.stepperActionGroup}>
                <TouchableOpacity
                  style={[styles.stepperBtn, offsetYMm <= -6 && styles.stepperBtnDisabled]}
                  onPress={() => handleUpdateOffsetY(-1)}
                  disabled={offsetYMm <= -6}
                  activeOpacity={0.7}
                >
                  <Text style={styles.stepperBtnText}>-</Text>
                </TouchableOpacity>

                <View style={styles.stepperValueBadge}>
                  <Text style={styles.stepperValueText}>
                    {offsetYMm >= 0 ? `+${offsetYMm}` : `${offsetYMm}`} mm
                  </Text>
                </View>

                <TouchableOpacity
                  style={[styles.stepperBtn, offsetYMm >= 6 && styles.stepperBtnDisabled]}
                  onPress={() => handleUpdateOffsetY(1)}
                  disabled={offsetYMm >= 6}
                  activeOpacity={0.7}
                >
                  <Text style={styles.stepperBtnText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Accesos rápidos Vertical */}
            <View style={styles.quickPresetsRow}>
              <TouchableOpacity
                style={[
                  styles.quickPresetBtn,
                  offsetYMm === 0 && styles.quickPresetBtnActive,
                ]}
                onPress={() => handleSetOffsetY(0)}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.quickPresetBtnText,
                    offsetYMm === 0 && styles.quickPresetBtnTextActive,
                  ]}
                >
                  0 mm (Centrado Y)
                </Text>
              </TouchableOpacity>
            </View>

            {/* Nota informativa XP-P323B */}
            <View style={styles.calibNoteBox}>
              <Text style={styles.calibNoteText}>
                XP-P323B tiene cabezal de 72 mm y etiqueta de 50 mm centrada entre guías físicas. Si la etiqueta sale corrida a la izquierda recortando el escudo, usa <Text style={styles.calibNoteBold}>+11 mm (XP-P323B)</Text> para centrarla de inmediato sin recompilar el APK.
              </Text>
            </View>
          </View>
        </View>

        {/* Configuración de API (Solo lectura) */}
        <View style={styles.card}>
          <Text style={styles.sectionHeader}>Conexión de API (Solo Lectura)</Text>
          <View style={styles.apiBox}>
            <Server size={16} color={MARCONA_COLORS.slate500} />
            <Text style={styles.apiText} numberOfLines={1}>
              {apiUrl}
            </Text>
          </View>
        </View>

        {/* Control discreto de Actualización OTA */}
        <View style={styles.card}>
          <Text style={styles.sectionHeader}>Versión y Actualización (OTA)</Text>
          <View style={styles.otaRow}>
            <View style={styles.otaInfoCol}>
              <Text style={styles.otaVersionText}>
                v{appVersion}
                {otaChannel ? ` · canal ${otaChannel}` : ''}
              </Text>
              <Text style={styles.otaSubtext}>
                {otaStatusText
                  ? otaStatusText
                  : isOtaSupported
                  ? otaShortId
                    ? `Parche OTA: ${otaShortId}`
                    : 'Compilación base (APK)'
                  : 'Modo Expo Go / Desarrollo'}
              </Text>
            </View>

            <TouchableOpacity
              style={[styles.otaBtn, checkingOta && styles.otaBtnDisabled]}
              onPress={handleCheckOtaUpdate}
              disabled={checkingOta}
              activeOpacity={0.8}
            >
              {checkingOta ? (
                <ActivityIndicator size="small" color={MARCONA_COLORS.blue} />
              ) : (
                <>
                  <DownloadCloud size={14} color={MARCONA_COLORS.blue} />
                  <Text style={styles.otaBtnText}>Buscar</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Botón Sincronizar datos ahora */}
        <TouchableOpacity
          style={styles.syncBtn}
          onPress={handleSyncData}
          disabled={syncing}
          activeOpacity={0.88}
        >
          <RefreshCw size={18} color={MARCONA_COLORS.blue} />
          <Text style={styles.syncText}>
            {syncing ? 'Sincronizando...' : 'Sincronizar datos ahora'}
          </Text>
        </TouchableOpacity>

        {/* Botón Cerrar Sesión */}
        <TouchableOpacity
          style={styles.logoutBtn}
          onPress={handleLogout}
          activeOpacity={0.88}
        >
          <LogOut size={18} color={MARCONA_COLORS.red} />
          <Text style={styles.logoutText}>Cerrar Sesión Activa</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Modal de búsqueda y selección de impresora Bluetooth */}
      <BluetoothPrinterPickerModal
        visible={pickerVisible}
        onClose={() => setPickerVisible(false)}
        onSelectPrinter={(p) => setSavedPrinter(p)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: MARCONA_COLORS.slate50,
  },
  header: {
    backgroundColor: MARCONA_COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: MARCONA_COLORS.slate200,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: MARCONA_COLORS.slate900,
  },
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 100,
  },
  identityCard: {
    backgroundColor: MARCONA_COLORS.white,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    padding: 24,
    alignItems: 'center',
    marginBottom: 16,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 5,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  escudoCircle: {
    width: 80,
    height: 80,
    backgroundColor: MARCONA_COLORS.slate100,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    marginBottom: 12,
  },
  userName: {
    fontSize: 18,
    fontWeight: '800',
    color: MARCONA_COLORS.slate900,
    textAlign: 'center',
  },
  rolePill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  rolePillAdmin: {
    backgroundColor: MARCONA_COLORS.blueLight,
  },
  rolePillInventariador: {
    backgroundColor: '#D1FAE5',
  },
  rolePillText: {
    fontWeight: '800',
    fontSize: 11,
    marginLeft: 6,
    letterSpacing: 0.5,
  },
  roleScopeText: {
    fontSize: 11,
    color: MARCONA_COLORS.slate500,
    marginTop: 6,
    textAlign: 'center',
    fontWeight: '500',
  },
  card: {
    backgroundColor: MARCONA_COLORS.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    padding: 16,
    marginBottom: 14,
  },
  sectionHeader: {
    fontSize: 11,
    fontWeight: '800',
    color: MARCONA_COLORS.slate400,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  dataRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: MARCONA_COLORS.slate100,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dataLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dataLabel: {
    fontSize: 12,
    color: MARCONA_COLORS.slate500,
    marginLeft: 8,
  },
  dataValue: {
    fontSize: 12,
    fontWeight: '600',
    color: MARCONA_COLORS.slate800,
  },
  dataValueMono: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 12,
    fontWeight: '700',
    color: MARCONA_COLORS.slate800,
  },
  campaignRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  campaignLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: 8,
  },
  campaignName: {
    fontSize: 13,
    fontWeight: '700',
    color: MARCONA_COLORS.slate800,
    marginLeft: 8,
  },
  activeTag: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  activeTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: MARCONA_COLORS.green,
  },
  apiBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MARCONA_COLORS.slate50,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  apiText: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 11,
    color: MARCONA_COLORS.slate600,
    marginLeft: 8,
    flex: 1,
  },
  logoutBtn: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    height: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    marginBottom: 24,
  },
  logoutText: {
    color: MARCONA_COLORS.red,
    fontWeight: '800',
    fontSize: 14,
    marginLeft: 8,
  },
  syncBtn: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
    height: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
    marginBottom: 4,
  },
  syncText: {
    color: MARCONA_COLORS.blue,
    fontWeight: '800',
    fontSize: 14,
    marginLeft: 8,
  },
  printerStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    marginBottom: 10,
  },
  printerIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  printerIconCircleActive: {
    backgroundColor: '#FEE2E2',
  },
  printerIconCircleInactive: {
    backgroundColor: MARCONA_COLORS.slate100,
  },
  printerInfoCol: {
    flex: 1,
  },
  printerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  printerNameText: {
    fontSize: 14,
    fontWeight: '700',
    color: MARCONA_COLORS.slate800,
    flexShrink: 1,
  },
  printerTransportBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  printerTransportBadgeClassic: {
    backgroundColor: '#DBEAFE',
  },
  printerTransportBadgeBle: {
    backgroundColor: '#F3E8FF',
  },
  printerTransportBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  printerTransportBadgeTextClassic: {
    color: '#1D4ED8',
  },
  printerTransportBadgeTextBle: {
    color: '#7E22CE',
  },
  printerMacText: {
    fontSize: 11,
    color: MARCONA_COLORS.slate500,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    marginTop: 2,
  },
  printerButtonsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  printerActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 10,
    gap: 6,
  },
  printerActionBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: MARCONA_COLORS.blue,
  },
  printerTestBtn: {
    backgroundColor: '#000000',
    borderColor: '#000000',
  },
  printerTestBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  polarityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: MARCONA_COLORS.slate100,
  },
  switchSecondaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: MARCONA_COLORS.slate100,
  },
  polarityLeft: {
    flex: 1,
    paddingRight: 10,
  },
  polarityTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: MARCONA_COLORS.slate800,
  },
  polaritySubtitle: {
    fontSize: 10.5,
    color: MARCONA_COLORS.slate400,
    marginTop: 2,
  },
  calibrationSection: {
    paddingTop: 12,
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: MARCONA_COLORS.slate100,
  },
  calibrationHeaderRow: {
    marginBottom: 6,
  },
  calibrationTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: MARCONA_COLORS.slate800,
  },
  calibrationSubtitle: {
    fontSize: 10.5,
    color: MARCONA_COLORS.slate500,
    marginTop: 2,
  },
  stepperControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: MARCONA_COLORS.slate50,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 8,
  },
  stepperLabelCol: {
    flex: 1,
  },
  stepperLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: MARCONA_COLORS.slate800,
  },
  stepperSubtext: {
    fontSize: 10,
    color: MARCONA_COLORS.slate500,
    marginTop: 1,
  },
  stepperActionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepperBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: MARCONA_COLORS.white,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate300,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperBtnDisabled: {
    opacity: 0.35,
  },
  stepperBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: MARCONA_COLORS.slate700,
  },
  stepperValueBadge: {
    minWidth: 54,
    paddingHorizontal: 6,
    paddingVertical: 5,
    backgroundColor: MARCONA_COLORS.white,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperValueText: {
    fontSize: 11.5,
    fontWeight: '800',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    color: MARCONA_COLORS.slate900,
  },
  quickPresetsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
    marginBottom: 4,
  },
  quickPresetBtn: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 6,
    backgroundColor: MARCONA_COLORS.slate100,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
  },
  quickPresetBtnActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#93C5FD',
  },
  quickPresetBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: MARCONA_COLORS.slate600,
  },
  quickPresetBtnTextActive: {
    color: MARCONA_COLORS.blue,
    fontWeight: '700',
  },
  calibNoteBox: {
    marginTop: 10,
    padding: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 8,
  },
  calibNoteText: {
    fontSize: 10.5,
    lineHeight: 15,
    color: '#92400E',
  },
  calibNoteBold: {
    fontWeight: '700',
    color: '#78350F',
  },
  otaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  otaInfoCol: {
    flex: 1,
  },
  otaVersionText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: MARCONA_COLORS.slate800,
  },
  otaSubtext: {
    fontSize: 11,
    color: MARCONA_COLORS.slate500,
    marginTop: 2,
  },
  otaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 7,
    gap: 6,
    minWidth: 84,
  },
  otaBtnDisabled: {
    opacity: 0.65,
  },
  otaBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: MARCONA_COLORS.blue,
  },
});
