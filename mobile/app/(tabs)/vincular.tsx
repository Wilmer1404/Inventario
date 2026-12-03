import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Alert,
  Modal,
  TextInput,
  ActivityIndicator,
  StyleSheet,
  Platform,
  Vibration,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect, useIsFocused } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import {
  ArrowLeft,
  ArrowLeftRight,
  Camera,
  Trash2,
  Edit2,
  Save,
  Search,
  X,
  Zap,
  ZapOff,
  Keyboard,
  CheckCircle2,
  AlertTriangle,
  XCircle,
} from 'lucide-react-native';
import apiClient from '../../src/services/apiClient';
import { BienThumbnail } from '../../src/components/BienThumbnail';
import { Bien, Trabajador } from '../../src/types';
import { MARCONA_COLORS } from '../../src/theme/styles';
import { dataCache, CACHE_KEYS, DEFAULT_TTLS, clearAllCache } from '../../src/store/dataCache';

interface SessionBienItem {
  id: number;
  codigo_qr: string;
  nombre: string;
  categoria: string;
  foto_url?: string | null;
  observacion?: string;
}

export default function VincularScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();

  // Trabajador seleccionado
  const [trabajador, setTrabajador] = useState<Trabajador | null>(null);
  const [bienesSession, setBienesSession] = useState<SessionBienItem[]>([]);
  const [saving, setSaving] = useState(false);

  // Cámara y Escáner Continuo en Ráfaga
  const [permission, requestPermission] = useCameraPermissions();
  const [scannerVisible, setScannerVisible] = useState(false);
  const [manualModalVisible, setManualModalVisible] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [focusMode, setFocusMode] = useState<'on' | 'off'>('on');
  const [scanBanner, setScanBanner] = useState<{
    type: 'success' | 'warning' | 'error';
    title: string;
    subtitle?: string;
  } | null>(null);

  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scanLockRef = useRef(false);
  const lastScannedCodeRef = useRef<string>('');
  const lastScannedTimeRef = useRef<number>(0);
  const lastProcessedTimeRef = useRef<number>(0);
  const bienesSessionRef = useRef<SessionBienItem[]>(bienesSession);

  const handleTriggerRefocus = useCallback(() => {
    setFocusMode('off');
    setTimeout(() => {
      setFocusMode('on');
    }, 150);
  }, []);

  useEffect(() => {
    bienesSessionRef.current = bienesSession;
  }, [bienesSession]);

  const showFloatingBanner = (
    banner: { type: 'success' | 'warning' | 'error'; title: string; subtitle?: string },
    duration = 2200
  ) => {
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    setScanBanner(banner);
    bannerTimerRef.current = setTimeout(() => {
      setScanBanner(null);
    }, duration);
  };

  const handleOpenScanner = async () => {
    if (!trabajador) {
      Alert.alert(
        'Seleccionar Responsable',
        'Por favor, selecciona primero un trabajador antes de escanear bienes.'
      );
      return;
    }

    let isGranted = permission?.granted ?? false;
    if (!isGranted) {
      const result = await requestPermission();
      isGranted = result.granted;
    }

    if (!isGranted) {
      Alert.alert(
        'Permiso de cámara requerido',
        'Activa el permiso de cámara para Expo Go en los ajustes de tu teléfono para escanear códigos QR.'
      );
      return;
    }

    setManualModalVisible(false); // asegura que el modal manual esté cerrado
    setWorkerModalVisible(false); // asegura que el modal de trabajador esté cerrado
    scanLockRef.current = false;
    lastScannedCodeRef.current = '';
    lastScannedTimeRef.current = 0;
    lastProcessedTimeRef.current = 0;
    setScannerVisible(true);      // abre directamente la cámara CameraView
  };

  const handleSwitchToManualModal = () => {
    setScannerVisible(false);
    setTimeout(() => {
      setManualModalVisible(true);
    }, 150);
  };

  const handleBarcodeScanned = async ({ data }: { data: string }) => {
    const code = (data || '').trim();
    if (!code) return;

    const now = Date.now();
    if (scanLockRef.current) return;

    // Si es el MISMO código escaneado recientemente: ignorar por 2.0 segundos
    if (code.toUpperCase() === lastScannedCodeRef.current.toUpperCase()) {
      if (now - lastScannedTimeRef.current < 2000) {
        return;
      }
    } else {
      // Si es un código DIFERENTE: esperar solo 450ms tras terminar el escaneo previo
      if (now - lastProcessedTimeRef.current < 450) {
        return;
      }
    }

    scanLockRef.current = true;
    lastScannedCodeRef.current = code;
    lastScannedTimeRef.current = now;

    // 1. Si el código ya está en la lista del kit en pantalla: aviso flotante ámbar sin duplicar
    const yaExiste = bienesSessionRef.current.some(
      (item) => item.codigo_qr.trim().toUpperCase() === code.toUpperCase()
    );

    if (yaExiste) {
      showFloatingBanner({
        type: 'warning',
        title: 'Este bien ya está en el kit',
        subtitle: code,
      });
      scanLockRef.current = false;
      lastProcessedTimeRef.current = Date.now();
      return;
    }

    // 2. Si no está en la lista: consultar GET /api/v1/bienes/qr/${encodeURIComponent(code)}
    try {
      const res = await apiClient.get(`/bienes/qr/${encodeURIComponent(code)}`, {
        params: { _t: Date.now() },
      });
      if (res.data.success && res.data.data) {
        const b: Bien = res.data.data;

        // Validación de baja patrimonial
        if (b.estado_registro === 'BAJA') {
          showFloatingBanner({
            type: 'error',
            title: 'Bien dado de baja: no se puede vincular a un kit',
            subtitle: `${b.codigo_qr} · ${b.nombre || b.subcategoria || b.categoria || 'Bien patrimonial'}`,
          }, 3000);
          return;
        }

        const nuevoItem: SessionBienItem = {
          id: b.id,
          codigo_qr: b.codigo_qr,
          nombre: b.nombre || b.subcategoria || b.categoria || 'Bien patrimonial',
          categoria: b.categoria || 'Sin categoría',
          foto_url: b.foto_url,
        };

        setBienesSession((prev) => {
          if (
            prev.some(
              (item) =>
                item.id === b.id || item.codigo_qr.toUpperCase() === b.codigo_qr.toUpperCase()
            )
          ) {
            return prev;
          }
          return [...prev, nuevoItem];
        });

        Vibration.vibrate(60);

        const reasignarInfo = b.trabajador
          ? `(Custodio previo: ${b.trabajador.nombre_completo} · Reasignando)`
          : undefined;

        showFloatingBanner({
          type: 'success',
          title: `+ ${b.nombre}`,
          subtitle: `${b.codigo_qr} ${reasignarInfo ? `· ${reasignarInfo}` : ''}`.trim(),
        });
      }
    } catch (e: any) {
      if (e.response?.status === 404) {
        showFloatingBanner({
          type: 'error',
          title: 'Código no registrado aún',
          subtitle: code,
        });
      } else {
        showFloatingBanner({
          type: 'error',
          title: 'Error al consultar código',
          subtitle: code,
        });
      }
    } finally {
      scanLockRef.current = false;
      lastProcessedTimeRef.current = Date.now();
    }
  };

  // Modales
  const [workerModalVisible, setWorkerModalVisible] = useState(false);
  const [workersList, setWorkersList] = useState<Trabajador[]>([]);
  const [workerSearch, setWorkerSearch] = useState('');
  const [loadingWorkers, setLoadingWorkers] = useState(false);

  const [qrInput, setQrInput] = useState('');
  const [loadingAdd, setLoadingAdd] = useState(false);

  const loadTrabajadoresFresh = useCallback(async (searchQuery = '') => {
    try {
      if (searchQuery) setLoadingWorkers(true);
      const res = await apiClient.get('/trabajadores', {
        params: searchQuery ? { search: searchQuery } : undefined,
      });
      if (res.data.success) {
        const fresh: Trabajador[] = Array.isArray(res.data.data) ? res.data.data : [];
        setWorkersList(fresh);
        if (!searchQuery) {
          dataCache.set(CACHE_KEYS.TRABAJADORES, fresh, DEFAULT_TTLS.TRABAJADORES);
        }
        if (fresh.length > 0) {
          setTrabajador((prev) => {
            if (!prev) return fresh[0];
            const exists = fresh.find((w) => w.id === prev.id);
            return exists || fresh[0];
          });
        } else {
          setTrabajador(null);
          setBienesSession([]);
        }
      }
    } catch {
      // Manejo silencioso de error
    } finally {
      setLoadingWorkers(false);
    }
  }, []);

  // Cargar trabajador inicial y catálogo inicial con caché instantáneo (SWR)
  useEffect(() => {
    // 1. Mostrar de inmediato trabajadores desde caché
    dataCache.get<Trabajador[]>(CACHE_KEYS.TRABAJADORES).then((cached) => {
      if (cached?.data && cached.data.length > 0) {
        const workers = cached.data;
        setWorkersList(workers);
        setTrabajador((prev) => prev || workers[0]);
      }
    });

    // 2. Revalidar siempre en segundo plano con el servidor
    loadTrabajadoresFresh();
  }, [loadTrabajadoresFresh]);

  useFocusEffect(
    useCallback(() => {
      loadTrabajadoresFresh();
      scanLockRef.current = false;
      lastScannedCodeRef.current = '';
      lastScannedTimeRef.current = 0;
      lastProcessedTimeRef.current = 0;
    }, [loadTrabajadoresFresh])
  );

  const openWorkerSelector = async () => {
    setWorkerModalVisible(true);
    // Disparar siempre petición fresca al servidor sin retornar antes por caché
    loadTrabajadoresFresh(workerSearch);
  };

  const loadTrabajadorKit = useCallback(async (trabajadorId: number) => {
    try {
      const res = await apiClient.get(`/kits/trabajador/${trabajadorId}`, {
        params: { _t: Date.now() },
      });
      if (res.data.success && res.data.data?.bienes) {
        const rawBienes = res.data.data.bienes;
        const mapped: SessionBienItem[] = (Array.isArray(rawBienes) ? rawBienes : []).map((b: Bien) => ({
          id: b.id,
          codigo_qr: b.codigo_qr,
          nombre: b.nombre || b.subcategoria || b.categoria || 'Bien patrimonial',
          categoria: b.categoria || 'Sin categoría',
          foto_url: b.foto_url,
        }));
        setBienesSession(mapped);
        bienesSessionRef.current = mapped;
      } else {
        setBienesSession([]);
        bienesSessionRef.current = [];
      }
    } catch {
      setBienesSession([]);
      bienesSessionRef.current = [];
    }
  }, []);

  const prevTrabajadorIdRef = useRef<number | null>(null);
  useEffect(() => {
    if (trabajador?.id && trabajador.id !== prevTrabajadorIdRef.current) {
      prevTrabajadorIdRef.current = trabajador.id;
      loadTrabajadorKit(trabajador.id);
    }
  }, [trabajador?.id, loadTrabajadorKit]);

  const handleSelectWorker = async (w: Trabajador) => {
    setTrabajador(w);
    setWorkerModalVisible(false);
    await loadTrabajadorKit(w.id);
  };

  const handleAddBienByQr = async () => {
    if (!qrInput.trim()) {
      Alert.alert('Atención', 'Ingrese el código QR del bien.');
      return;
    }

    const code = qrInput.trim();
    if (bienesSession.some((item) => item.codigo_qr.toUpperCase() === code.toUpperCase())) {
      Alert.alert('Aviso', 'Este bien ya se encuentra en la lista actual.');
      return;
    }

    try {
      setLoadingAdd(true);
      const res = await apiClient.get(`/bienes/qr/${encodeURIComponent(code)}`, {
        params: { _t: Date.now() },
      });
      if (res.data.success) {
        const b = res.data.data;

        // Validación de baja patrimonial
        if (b.estado_registro === 'BAJA') {
          setManualModalVisible(false);
          setQrInput('');
          showFloatingBanner({
            type: 'error',
            title: 'Bien dado de baja: no se puede vincular a un kit',
            subtitle: `${b.codigo_qr} · ${b.nombre}`,
          }, 3500);
          return;
        }

        setBienesSession((prev) => [
          ...prev,
          {
            id: b.id,
            codigo_qr: b.codigo_qr,
            nombre: b.nombre,
            categoria: b.categoria,
            foto_url: b.foto_url,
          },
        ]);
        setQrInput('');
        setManualModalVisible(false);
      }
    } catch (e: any) {
      if (e.response?.status === 404) {
        Alert.alert(
          'Bien no encontrado',
          `No se encontró ningún bien registrado con el código ${code}.`,
          [
            { text: 'Cancelar', style: 'cancel' },
            {
              text: 'Registrar Nuevo',
              onPress: () => {
                setManualModalVisible(false);
                router.push({
                  pathname: '/bien/nuevo',
                  params: { qr: code },
                });
              },
            },
          ]
        );
      } else {
        Alert.alert('Error', 'Fallo al buscar el bien.');
      }
    } finally {
      setLoadingAdd(false);
    }
  };

  const handleRemoveBien = (id: number) => {
    setBienesSession((prev) => prev.filter((item) => item.id !== id));
  };

  const handleGuardarVinculacion = async () => {
    if (!trabajador) {
      Alert.alert('Atención', 'Seleccione un trabajador responsable.');
      return;
    }

    if (bienesSession.length === 0) {
      Alert.alert('Atención', 'Agregue al menos un bien a la sesión antes de guardar.');
      return;
    }

    try {
      setSaving(true);
      const res = await apiClient.post('/kits/vincular', {
        trabajador_id: trabajador.id,
        oficina_id: trabajador.oficina_id,
        bienes_ids: bienesSession.map((b) => b.id),
        motivo: 'Vinculación de kit patrimonial desde aplicación móvil',
      });

      if (res.data.success) {
        const total = bienesSession.length;

        // Limpiar sesión local del kit
        setBienesSession([]);
        bienesSessionRef.current = [];

        // Limpiar completamente toda la caché local (memoria y AsyncStorage)
        await clearAllCache();

        // Recargar lista fresca de trabajadores para actualizar contadores
        await loadTrabajadoresFresh();

        // Recargar el kit fresco del trabajador asignado
        if (trabajador?.id) {
          await loadTrabajadorKit(trabajador.id);
        }

        Alert.alert(
          '¡Vinculación Exitosa!',
          `Se vincularon ${total} bienes al funcionario ${trabajador.nombre_completo}.`
        );
      }
    } catch (e: any) {
      Alert.alert('Error', e.response?.data?.message || 'Error al guardar la vinculación.');
    } finally {
      setSaving(false);
    }
  };

  const getInitials = (name?: string) => {
    if (!name) return 'TM';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Header Superior */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.circleBtn}
          onPress={() => router.push('/(tabs)')}
          activeOpacity={0.7}
        >
          <ArrowLeft size={20} color={MARCONA_COLORS.slate700} />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Vincular Bienes a Responsable</Text>
      </View>

      {/* Aviso Flotante en Pantalla Principal */}
      {scanBanner && !scannerVisible && (
        <View
          style={[
            styles.scannerFloatingBanner,
            scanBanner.type === 'success' && styles.bannerSuccess,
            scanBanner.type === 'warning' && styles.bannerWarning,
            scanBanner.type === 'error' && styles.bannerError,
            styles.mainFloatingBanner,
          ]}
        >
          {scanBanner.type === 'success' && (
            <CheckCircle2 size={18} color={MARCONA_COLORS.white} />
          )}
          {scanBanner.type === 'warning' && (
            <AlertTriangle size={18} color={MARCONA_COLORS.white} />
          )}
          {scanBanner.type === 'error' && (
            <XCircle size={18} color={MARCONA_COLORS.white} />
          )}
          <View style={styles.bannerTextBox}>
            <Text style={styles.bannerTitleText}>{scanBanner.title}</Text>
            {scanBanner.subtitle ? (
              <Text style={styles.bannerSubtitleText} numberOfLines={2}>
                {scanBanner.subtitle}
              </Text>
            ) : null}
          </View>
        </View>
      )}

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Bloque Trabajador Municipal Asignado */}
        <Text style={styles.sectionLabel}>Trabajador Municipal Asignado</Text>

        <View style={styles.workerCard}>
          <View style={styles.workerInfo}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {getInitials(trabajador?.nombre_completo)}
              </Text>
            </View>

            <View style={styles.workerTexts}>
              <Text style={styles.workerName} numberOfLines={1}>
                {trabajador?.nombre_completo || 'Seleccionar Trabajador'}
              </Text>
              <Text style={styles.workerRole} numberOfLines={1}>
                {trabajador?.cargo || 'Cargo'} · {trabajador?.oficina?.sigla || 'Oficina'}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.changeWorkerBtn}
            onPress={openWorkerSelector}
            activeOpacity={0.8}
          >
            <ArrowLeftRight size={16} color={MARCONA_COLORS.blue} />
          </TouchableOpacity>
        </View>

        {/* Botón Escanear QR para agregar al kit */}
        <TouchableOpacity
          style={styles.dashedAddBtn}
          onPress={handleOpenScanner}
          activeOpacity={0.85}
        >
          <Camera size={18} color={MARCONA_COLORS.red} />
          <Text style={styles.dashedAddBtnText}>
            + Escanear QR para agregar bien al kit
          </Text>
        </TouchableOpacity>

        {/* Encabezado Lista de Bienes */}
        <View style={styles.sessionHeaderRow}>
          <Text style={styles.sessionTitle}>
            Bienes en esta sesión ({bienesSession.length})
          </Text>

          <View style={styles.officeTag}>
            <Text style={styles.officeTagText}>
              Kit {trabajador?.oficina?.sigla ? `[${trabajador.oficina.sigla}]` : 'Municipal'}
            </Text>
          </View>
        </View>

        {/* Lista de Bienes Acumulados */}
        {bienesSession.length === 0 ? (
          <TouchableOpacity
            style={styles.emptyCard}
            onPress={handleOpenScanner}
            activeOpacity={0.7}
          >
            <Camera size={26} color={MARCONA_COLORS.slate400} style={{ marginBottom: 6 }} />
            <Text style={styles.emptyText}>
              No hay bienes agregados para vincular.{'\n'}
              Toca aquí o en el botón superior para escanear con la cámara.
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.sessionList}>
            {bienesSession.map((item) => (
              <View key={item.id} style={styles.bienItemCard}>
                <BienThumbnail
                  fotoUrl={item.foto_url}
                  categoria={item.categoria}
                  size={44}
                />

                <View style={styles.bienItemTexts}>
                  <Text style={styles.bienItemName} numberOfLines={1}>
                    {item.nombre}
                  </Text>
                  <Text style={styles.bienItemQr}>{item.codigo_qr}</Text>
                </View>

                {/* Acciones */}
                <View style={styles.actionsRow}>
                  <TouchableOpacity
                    style={styles.actionIconBtn}
                    onPress={() => router.push(`/bien/${encodeURIComponent(item.codigo_qr)}`)}
                  >
                    <Edit2 size={16} color={MARCONA_COLORS.slate500} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.actionIconBtn}
                    onPress={() => handleRemoveBien(item.id)}
                  >
                    <Trash2 size={16} color={MARCONA_COLORS.red} />
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Botón Inferior Fijo de Guardar Vinculación */}
      <View style={styles.bottomBar}>
        <TouchableOpacity
          style={styles.saveBtn}
          onPress={handleGuardarVinculacion}
          disabled={saving}
          activeOpacity={0.88}
        >
          {saving ? (
            <ActivityIndicator color={MARCONA_COLORS.white} />
          ) : (
            <>
              <Save size={18} color={MARCONA_COLORS.white} />
              <Text style={styles.saveBtnText}>
                Guardar Vinculación ({bienesSession.length} bienes)
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* Modal Buscador de Trabajadores */}
      <Modal
        visible={workerModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setWorkerModalVisible(false)}
      >
        <SafeAreaView style={styles.modalBackdrop}>
          <View style={styles.workerModalSheet}>
            <View style={styles.workerModalHeader}>
              <Text style={styles.workerModalTitle}>Seleccionar Responsable</Text>
              <TouchableOpacity onPress={() => setWorkerModalVisible(false)}>
                <Text style={styles.workerModalClose}>Cerrar</Text>
              </TouchableOpacity>
            </View>

            {/* Buscador de trabajadores */}
            <View style={styles.searchBar}>
              <Search size={16} color={MARCONA_COLORS.slate500} />
              <TextInput
                style={styles.searchInput}
                placeholder="Buscar por nombre o DNI..."
                placeholderTextColor={MARCONA_COLORS.slate400}
                value={workerSearch}
                onChangeText={setWorkerSearch}
                onSubmitEditing={openWorkerSelector}
              />
            </View>

            {loadingWorkers ? (
              <ActivityIndicator color={MARCONA_COLORS.red} style={{ marginVertical: 24 }} />
            ) : (
              <ScrollView style={styles.workersList} showsVerticalScrollIndicator={false}>
                {workersList.map((w) => (
                  <TouchableOpacity
                    key={w.id}
                    style={styles.workerListItem}
                    onPress={() => handleSelectWorker(w)}
                    activeOpacity={0.7}
                  >
                    <View style={styles.workerListDetails}>
                      <Text style={styles.workerListName}>{w.nombre_completo}</Text>
                      <Text style={styles.workerListDni}>
                        DNI: {w.dni} · {w.cargo}
                      </Text>
                    </View>
                    <Text style={styles.workerListOffice}>{w.oficina?.sigla}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
          </View>
        </SafeAreaView>
      </Modal>

      {/* Modal Escáner Real de Cámara (Ráfaga continua) */}
      <Modal
        visible={scannerVisible}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setScannerVisible(false)}
      >
        <View style={styles.scannerContainer}>
          {isFocused && scannerVisible && permission?.granted ? (
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              autofocus={focusMode}
              enableTorch={torchOn}
              barcodeScannerSettings={{
                barcodeTypes: ['qr'],
              }}
              onBarcodeScanned={handleBarcodeScanned}
            />
          ) : (
            <View style={styles.cameraPlaceholder} />
          )}

          {/* Overlay Superior */}
          <SafeAreaView style={styles.scannerTopOverlay} edges={['top']}>
            <View style={styles.scannerTopBar}>
              {/* Botón Cerrar (X) */}
              <TouchableOpacity
                style={styles.scannerCircleBtn}
                onPress={() => setScannerVisible(false)}
                activeOpacity={0.8}
              >
                <X size={20} color={MARCONA_COLORS.white} />
              </TouchableOpacity>

              {/* Pill Central con Nombre del Custodio / Trabajador Activo */}
              <View style={styles.scannerWorkerPill}>
                <Text style={styles.scannerWorkerPillLabel}>CUSTODIO:</Text>
                <Text style={styles.scannerWorkerPillText} numberOfLines={1}>
                  {trabajador?.nombre_completo || 'Sin Custodio'}
                </Text>
              </View>

              {/* Botón Linterna */}
              <TouchableOpacity
                style={[
                  styles.scannerCircleBtn,
                  torchOn && { backgroundColor: MARCONA_COLORS.gold, borderColor: '#FDE68A' },
                ]}
                onPress={() => setTorchOn(!torchOn)}
                activeOpacity={0.8}
              >
                {torchOn ? (
                  <ZapOff size={18} color={MARCONA_COLORS.white} />
                ) : (
                  <Zap size={18} color={MARCONA_COLORS.white} />
                )}
              </TouchableOpacity>
            </View>

            {/* Aviso Flotante (Verde, Ámbar, Rojo) */}
            {scanBanner && (
              <View
                style={[
                  styles.scannerFloatingBanner,
                  scanBanner.type === 'success' && styles.bannerSuccess,
                  scanBanner.type === 'warning' && styles.bannerWarning,
                  scanBanner.type === 'error' && styles.bannerError,
                ]}
              >
                {scanBanner.type === 'success' && (
                  <CheckCircle2 size={18} color={MARCONA_COLORS.white} />
                )}
                {scanBanner.type === 'warning' && (
                  <AlertTriangle size={18} color={MARCONA_COLORS.white} />
                )}
                {scanBanner.type === 'error' && (
                  <XCircle size={18} color={MARCONA_COLORS.white} />
                )}
                <View style={styles.bannerTextBox}>
                  <Text style={styles.bannerTitleText}>{scanBanner.title}</Text>
                  {scanBanner.subtitle ? (
                    <Text style={styles.bannerSubtitleText} numberOfLines={2}>
                      {scanBanner.subtitle}
                    </Text>
                  ) : null}
                </View>
              </View>
            )}
          </SafeAreaView>

          {/* Visor Central con toque para forzar autoenfoque */}
          <View style={styles.scannerCenterContainer} pointerEvents="box-none">
            <TouchableOpacity
              style={styles.viewfinderTouchable}
              onPress={handleTriggerRefocus}
              activeOpacity={0.9}
            >
              <View style={styles.viewfinder}>
                {/* Esquinas Estilizadas en L (#D97706 y Blanco) */}
                <View style={[styles.corner, styles.cornerTL, { borderColor: '#D97706' }]} />
                <View style={[styles.corner, styles.cornerTR, { borderColor: MARCONA_COLORS.white }]} />
                <View style={[styles.corner, styles.cornerBL, { borderColor: MARCONA_COLORS.white }]} />
                <View style={[styles.corner, styles.cornerBR, { borderColor: '#D97706' }]} />

                {/* Línea Central Dorada */}
                <View style={styles.scanLine} />
              </View>
            </TouchableOpacity>

            {/* Indicador de Bienes en Kit */}
            <View style={styles.scannerCounterChip}>
              <Text style={styles.scannerCounterChipText}>
                {bienesSession.length} {bienesSession.length === 1 ? 'bien en kit' : 'bienes en kit'}
              </Text>
            </View>
          </View>

          {/* Pie del modal de cámara */}
          <SafeAreaView style={styles.scannerBottomBar} edges={['bottom']}>
            {/* Botón secundario discreto: Ingresar código manual */}
            <TouchableOpacity
              style={styles.scannerManualBtn}
              onPress={handleSwitchToManualModal}
              activeOpacity={0.8}
            >
              <Keyboard size={15} color={MARCONA_COLORS.slate300} />
              <Text style={styles.scannerManualBtnText}>Ingresar código manual</Text>
            </TouchableOpacity>

            {/* Botón principal rojo #B91C1C: Listo ({N} bienes en kit) */}
            <TouchableOpacity
              style={styles.scannerDoneBtn}
              onPress={() => setScannerVisible(false)}
              activeOpacity={0.88}
            >
              <CheckCircle2 size={18} color={MARCONA_COLORS.white} />
              <Text style={styles.scannerDoneBtnText}>
                Listo ({bienesSession.length} {bienesSession.length === 1 ? 'bien en kit' : 'bienes en kit'})
              </Text>
            </TouchableOpacity>
          </SafeAreaView>
        </View>
      </Modal>

      {/* Modal Agregar Bien por QR (Manual) */}
      <Modal
        visible={manualModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setManualModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Agregar Bien al Kit</Text>
            <Text style={styles.modalSubtitle}>
              Escribe o escanea el código QR del bien municipal.
            </Text>

            <TextInput
              style={styles.modalInput}
              placeholder="Ej: MDM-00142"
              placeholderTextColor={MARCONA_COLORS.slate400}
              value={qrInput}
              onChangeText={setQrInput}
              autoCapitalize="characters"
              autoFocus
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setManualModalVisible(false)}
              >
                <Text style={styles.modalCancelText}>Cancelar</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalSubmitBtn}
                onPress={handleAddBienByQr}
                disabled={loadingAdd}
              >
                {loadingAdd ? (
                  <ActivityIndicator color={MARCONA_COLORS.white} />
                ) : (
                  <Text style={styles.modalSubmitText}>Agregar</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: MARCONA_COLORS.slate100,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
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
    paddingTop: 14,
    paddingBottom: 100,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: MARCONA_COLORS.slate500,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  workerCard: {
    backgroundColor: MARCONA_COLORS.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  workerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: MARCONA_COLORS.blue,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: {
    color: MARCONA_COLORS.white,
    fontWeight: '900',
    fontSize: 16,
  },
  workerTexts: {
    flex: 1,
  },
  workerName: {
    fontSize: 14,
    fontWeight: '800',
    color: MARCONA_COLORS.slate900,
  },
  workerRole: {
    fontSize: 12,
    color: MARCONA_COLORS.slate500,
    marginTop: 2,
  },
  changeWorkerBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: MARCONA_COLORS.slate100,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dashedAddBtn: {
    borderStyle: 'dashed',
    borderWidth: 1.5,
    borderColor: MARCONA_COLORS.red,
    backgroundColor: '#FEF2F2',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  dashedAddBtnText: {
    color: MARCONA_COLORS.red,
    fontWeight: '700',
    fontSize: 14,
    marginLeft: 8,
  },
  sessionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingHorizontal: 2,
  },
  sessionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: MARCONA_COLORS.slate800,
  },
  officeTag: {
    backgroundColor: MARCONA_COLORS.blueLight,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 6,
  },
  officeTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: MARCONA_COLORS.blue,
  },
  emptyCard: {
    backgroundColor: MARCONA_COLORS.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    padding: 32,
    alignItems: 'center',
    marginBottom: 20,
  },
  emptyText: {
    fontSize: 12,
    color: MARCONA_COLORS.slate400,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 18,
  },
  sessionList: {
    gap: 10,
    marginBottom: 20,
  },
  bienItemCard: {
    backgroundColor: MARCONA_COLORS.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.03,
        shadowRadius: 3,
      },
      android: {
        elevation: 1,
      },
    }),
  },
  bienItemTexts: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  bienItemName: {
    fontSize: 13,
    fontWeight: '700',
    color: MARCONA_COLORS.slate900,
  },
  bienItemQr: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 11,
    fontWeight: '700',
    color: MARCONA_COLORS.blue,
    marginTop: 2,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionIconBtn: {
    padding: 6,
  },
  bottomBar: {
    backgroundColor: MARCONA_COLORS.white,
    borderTopWidth: 1,
    borderTopColor: MARCONA_COLORS.slate200,
    padding: 16,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -3 },
        shadowOpacity: 0.05,
        shadowRadius: 5,
      },
      android: {
        elevation: 6,
      },
    }),
  },
  saveBtn: {
    backgroundColor: MARCONA_COLORS.red,
    height: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    color: MARCONA_COLORS.white,
    fontSize: 15,
    fontWeight: '800',
    marginLeft: 8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  workerModalSheet: {
    backgroundColor: MARCONA_COLORS.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '80%',
    padding: 20,
  },
  workerModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  workerModalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: MARCONA_COLORS.slate900,
  },
  workerModalClose: {
    fontSize: 14,
    fontWeight: '700',
    color: MARCONA_COLORS.red,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MARCONA_COLORS.slate100,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 13,
    color: MARCONA_COLORS.slate900,
  },
  workersList: {
    maxHeight: 300,
  },
  workerListItem: {
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: MARCONA_COLORS.slate100,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  workerListDetails: {
    flex: 1,
    paddingRight: 10,
  },
  workerListName: {
    fontSize: 13,
    fontWeight: '700',
    color: MARCONA_COLORS.slate800,
  },
  workerListDni: {
    fontSize: 11,
    color: MARCONA_COLORS.slate500,
    marginTop: 2,
  },
  workerListOffice: {
    fontSize: 11,
    fontWeight: '700',
    color: MARCONA_COLORS.blue,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  modalCard: {
    backgroundColor: MARCONA_COLORS.white,
    borderRadius: 20,
    padding: 20,
    width: '100%',
    maxWidth: 360,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: MARCONA_COLORS.slate900,
    marginBottom: 4,
  },
  modalSubtitle: {
    fontSize: 12,
    color: MARCONA_COLORS.slate500,
    marginBottom: 16,
  },
  modalInput: {
    backgroundColor: MARCONA_COLORS.slate100,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate300,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 14,
    color: MARCONA_COLORS.slate900,
    marginBottom: 16,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    backgroundColor: MARCONA_COLORS.slate100,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: '700',
    color: MARCONA_COLORS.slate600,
  },
  modalSubmitBtn: {
    flex: 1,
    paddingVertical: 12,
    backgroundColor: MARCONA_COLORS.red,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalSubmitText: {
    fontSize: 14,
    fontWeight: '700',
    color: MARCONA_COLORS.white,
  },
  scannerContainer: {
    flex: 1,
    backgroundColor: MARCONA_COLORS.black,
  },
  scannerTopOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 30,
    paddingHorizontal: 16,
  },
  scannerTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  scannerCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scannerWorkerPill: {
    flex: 1,
    marginHorizontal: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    alignItems: 'center',
  },
  scannerWorkerPillLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: MARCONA_COLORS.gold,
    letterSpacing: 0.5,
  },
  scannerWorkerPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: MARCONA_COLORS.white,
    marginTop: 1,
  },
  scannerFloatingBanner: {
    marginHorizontal: 4,
    marginTop: 6,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.35,
        shadowRadius: 6,
      },
      android: {
        elevation: 6,
      },
    }),
  },
  bannerSuccess: {
    backgroundColor: '#15803D',
    borderColor: '#86EFAC',
  },
  bannerWarning: {
    backgroundColor: '#D97706',
    borderColor: '#FDE68A',
  },
  bannerError: {
    backgroundColor: '#DC2626',
    borderColor: '#FECACA',
  },
  bannerTextBox: {
    marginLeft: 10,
    flex: 1,
  },
  bannerTitleText: {
    fontSize: 13,
    fontWeight: '800',
    color: MARCONA_COLORS.white,
  },
  bannerSubtitleText: {
    fontSize: 11,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.9)',
    marginTop: 1,
  },
  mainFloatingBanner: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 70 : 60,
    left: 16,
    right: 16,
    zIndex: 9999,
  },
  scannerCenterContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -20,
  },
  viewfinder: {
    width: 240,
    height: 240,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  corner: {
    position: 'absolute',
    width: 32,
    height: 32,
  },
  cornerTL: {
    top: 0,
    left: 0,
    borderTopWidth: 3.5,
    borderLeftWidth: 3.5,
    borderTopLeftRadius: 16,
  },
  cornerTR: {
    top: 0,
    right: 0,
    borderTopWidth: 3.5,
    borderRightWidth: 3.5,
    borderTopRightRadius: 16,
  },
  cornerBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 3.5,
    borderLeftWidth: 3.5,
    borderBottomLeftRadius: 16,
  },
  cornerBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 3.5,
    borderRightWidth: 3.5,
    borderBottomRightRadius: 16,
  },
  scanLine: {
    width: '85%',
    height: 2,
    backgroundColor: MARCONA_COLORS.gold,
    ...Platform.select({
      ios: {
        shadowColor: MARCONA_COLORS.gold,
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.8,
        shadowRadius: 6,
      },
    }),
  },
  scannerCounterChip: {
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(217, 119, 6, 0.8)',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 999,
    marginTop: 20,
  },
  scannerCounterChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: MARCONA_COLORS.gold,
  },
  scannerBottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 30,
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === 'ios' ? 16 : 20,
    paddingTop: 12,
    backgroundColor: 'rgba(2, 6, 23, 0.85)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    gap: 10,
  },
  scannerManualBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  scannerManualBtnText: {
    color: MARCONA_COLORS.slate300,
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 6,
    textDecorationLine: 'underline',
  },
  scannerDoneBtn: {
    width: '100%',
    height: 48,
    backgroundColor: '#B91C1C',
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...Platform.select({
      ios: {
        shadowColor: '#B91C1C',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.4,
        shadowRadius: 8,
      },
      android: {
        elevation: 5,
      },
    }),
  },
  scannerDoneBtnText: {
    color: MARCONA_COLORS.white,
    fontSize: 15,
    fontWeight: '800',
  },
  cameraPlaceholder: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewfinderTouchable: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
