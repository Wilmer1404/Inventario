import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Modal,
  StyleSheet,
  Platform,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import {
  ArrowLeft,
  QrCode,
  PlusCircle,
  Building,
  User,
  ChevronDown,
  Camera,
  Image as ImageIcon,
  X,
  Check,
  Printer,
} from 'lucide-react-native';
import apiClient from '../../src/services/apiClient';
import { compressMobileImage, uploadBienFoto } from '../../src/utils/imageCompressor';
import { Oficina, Trabajador, EstadoConservacion, Bien } from '../../src/types';
import { MARCONA_COLORS } from '../../src/theme/styles';
import { dataCache, CACHE_KEYS, DEFAULT_TTLS } from '../../src/store/dataCache';
import { EtiquetaTermicaModal } from '../../src/components/EtiquetaTermicaModal';

export default function NuevoBienScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ qr?: string }>();

  const [codigoQr, setCodigoQr] = useState(params.qr || '');
  const [codigoPatrimonial, setCodigoPatrimonial] = useState('');
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState('Equipos de Cómputo');
  const [marca, setMarca] = useState('');
  const [modelo, setModelo] = useState('');
  const [numeroSerie, setNumeroSerie] = useState('');
  const [estadoConservacion, setEstadoConservacion] = useState<EstadoConservacion>('BUENO');

  // Fotografía
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [compressingPhoto, setCompressingPhoto] = useState(false);

  // Relaciones
  const [oficinas, setOficinas] = useState<Oficina[]>([]);
  const [selectedOficina, setSelectedOficina] = useState<Oficina | null>(null);
  const [oficinaModalVisible, setOficinaModalVisible] = useState(false);

  const [trabajadores, setTrabajadores] = useState<Trabajador[]>([]);
  const [selectedTrabajador, setSelectedTrabajador] = useState<Trabajador | null>(null);
  const [trabajadorModalVisible, setTrabajadorModalVisible] = useState(false);

  const [saving, setSaving] = useState(false);
  const [createdBien, setCreatedBien] = useState<Bien | null>(null);
  const [thermalModalVisible, setThermalModalVisible] = useState(false);

  const loadRelacionesFresh = async () => {
    try {
      const [ofRes, trabRes] = await Promise.all([
        apiClient.get('/oficinas'),
        apiClient.get('/trabajadores'),
      ]);

      if (ofRes.data.success) {
        const freshOf: Oficina[] = Array.isArray(ofRes.data.data) ? ofRes.data.data : [];
        setOficinas(freshOf);
        dataCache.set(CACHE_KEYS.OFICINAS, freshOf, DEFAULT_TTLS.OFICINAS);
        setSelectedOficina((prev) => {
          if (!prev) return freshOf[0] || null;
          const exists = freshOf.find((o) => o.id === prev.id);
          return exists || freshOf[0] || null;
        });
      }

      if (trabRes.data.success) {
        const freshTrab: Trabajador[] = Array.isArray(trabRes.data.data) ? trabRes.data.data : [];
        setTrabajadores(freshTrab);
        dataCache.set(CACHE_KEYS.TRABAJADORES, freshTrab, DEFAULT_TTLS.TRABAJADORES);
        setSelectedTrabajador((prev) => {
          if (!prev) return null;
          const exists = freshTrab.find((t) => t.id === prev.id);
          return exists || null;
        });
      }
    } catch {
      // Ignorar error
    }
  };

  useEffect(() => {
    // 1. Cargar instantáneamente desde caché si existe
    Promise.all([
      dataCache.get<Oficina[]>(CACHE_KEYS.OFICINAS),
      dataCache.get<Trabajador[]>(CACHE_KEYS.TRABAJADORES),
    ]).then(([cachedOf, cachedTrab]) => {
      if (cachedOf?.data && cachedOf.data.length > 0) {
        setOficinas(cachedOf.data);
        setSelectedOficina((prev) => prev || cachedOf.data[0]);
      }
      if (cachedTrab?.data && cachedTrab.data.length > 0) {
        setTrabajadores(cachedTrab.data);
      }
    });

    // 2. Revalidar obligatoriamente en segundo plano con la API
    loadRelacionesFresh();
  }, []);

  const handleTakePhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permiso requerido', 'Se requiere acceso a la cámara para capturar la fotografía del bien.');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setCompressingPhoto(true);
        const compressed = await compressMobileImage(asset.uri, asset.width, asset.height);
        setPhotoUri(compressed.uri);
      }
    } catch {
      Alert.alert('Error', 'No se pudo capturar la fotografía.');
    } finally {
      setCompressingPhoto(false);
    }
  };

  const handlePickImage = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permiso requerido', 'Se requiere acceso a la galería para seleccionar la fotografía.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setCompressingPhoto(true);
        const compressed = await compressMobileImage(asset.uri, asset.width, asset.height);
        setPhotoUri(compressed.uri);
      }
    } catch {
      Alert.alert('Error', 'No se pudo seleccionar la fotografía.');
    } finally {
      setCompressingPhoto(false);
    }
  };

  const handleRegistrarBien = async () => {
    if (!nombre.trim() || !selectedOficina) {
      Alert.alert('Atención', 'Por favor complete los campos obligatorios: Nombre y Oficina asignada.');
      return;
    }

    try {
      setSaving(true);
      const res = await apiClient.post('/bienes', {
        codigo_qr: codigoQr.trim() ? codigoQr.trim().toUpperCase() : null,
        codigo_patrimonial: codigoPatrimonial.trim() || null,
        tipo_gestion: 'ACTIVO_UNICO',
        nombre: nombre.trim(),
        categoria: categoria.trim(),
        marca: marca.trim() || null,
        modelo: modelo.trim() || null,
        numero_serie: numeroSerie.trim() || null,
        estado_conservacion: estadoConservacion,
        oficina_id: selectedOficina.id,
        trabajador_id: selectedTrabajador?.id || null,
        observaciones: 'Registrado desde la app móvil',
      });

      if (res.data.success && res.data.data) {
        let nuevoBien: Bien = res.data.data;

        // Subir fotografía si fue capturada
        if (photoUri && nuevoBien?.id) {
          try {
            const uploadRes = await uploadBienFoto(nuevoBien.id, photoUri);
            if (uploadRes.data?.data?.bien) {
              nuevoBien = uploadRes.data.data.bien;
            } else if (uploadRes.data?.data?.foto_url) {
              nuevoBien = { ...nuevoBien, foto_url: uploadRes.data.data.foto_url };
            }
          } catch {
            // Error de red no bloquea el flujo
          }
        }

        await Promise.all([
          dataCache.invalidate(CACHE_KEYS.DASHBOARD),
          dataCache.invalidate(CACHE_KEYS.BIENES),
          dataCache.invalidate(CACHE_KEYS.TRABAJADORES),
        ]);

        // Abrir modal de vista previa e impresión de la etiqueta térmica
        setCreatedBien(nuevoBien);
        setThermalModalVisible(true);
      }
    } catch (e: any) {
      Alert.alert('Error', e.response?.data?.message || 'Error al registrar el bien.');
    } finally {
      setSaving(false);
    }
  };

  const handleRegistrarOtro = () => {
    setThermalModalVisible(false);
    setCreatedBien(null);
    setCodigoQr('');
    setCodigoPatrimonial('');
    setNombre('');
    setMarca('');
    setModelo('');
    setNumeroSerie('');
    setPhotoUri(null);
  };

  const handleCloseThermalModal = () => {
    setThermalModalVisible(false);
    setCreatedBien(null);
    router.back();
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.circleBtn}
          onPress={() => router.back()}
          activeOpacity={0.7}
        >
          <ArrowLeft size={20} color={MARCONA_COLORS.slate700} />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Registrar Nuevo Bien</Text>
      </View>

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
          {/* Código QR (Opcional - Autogenerado si no se ingresa) */}
          <View style={styles.inputGroup}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Código QR / Etiqueta</Text>
              {!params.qr && (
                <View style={styles.autoBadge}>
                  <Text style={styles.autoBadgeText}>Autogenerado</Text>
                </View>
              )}
            </View>
            <View style={styles.qrInputBox}>
              <QrCode size={18} color={MARCONA_COLORS.blue} />
              <TextInput
                style={styles.qrInput}
                placeholder={params.qr || 'Vacío para generar según oficina (ej. OTI-2026-0001)'}
                placeholderTextColor={MARCONA_COLORS.slate400}
                value={codigoQr}
                onChangeText={setCodigoQr}
                autoCapitalize="characters"
              />
            </View>
            <Text style={styles.helperText}>
              {params.qr
                ? 'Código asignado desde el escaneo previo'
                : 'Se generará automáticamente al guardar según la oficina (ej. OTI-2026-0001).'}
            </Text>
          </View>

          {/* Nombre del Bien */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Descripción o Nombre *</Text>
            <TextInput
              style={styles.input}
              placeholder="Ej: Laptop HP ProBook 450 G9"
              placeholderTextColor={MARCONA_COLORS.slate400}
              value={nombre}
              onChangeText={setNombre}
            />
          </View>

          {/* Código Patrimonial SBN */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Código Patrimonial SBN (Opcional)</Text>
            <TextInput
              style={styles.input}
              placeholder="Ej: 740877000120"
              placeholderTextColor={MARCONA_COLORS.slate400}
              value={codigoPatrimonial}
              onChangeText={setCodigoPatrimonial}
            />
          </View>

          {/* Categoría y Marca */}
          <View style={styles.row}>
            <View style={styles.col}>
              <Text style={styles.label}>Categoría</Text>
              <TextInput
                style={styles.input}
                placeholder="Cómputo"
                placeholderTextColor={MARCONA_COLORS.slate400}
                value={categoria}
                onChangeText={setCategoria}
              />
            </View>

            <View style={styles.col}>
              <Text style={styles.label}>Marca (Opcional)</Text>
              <TextInput
                style={styles.input}
                placeholder="HP, Dell... (Opcional)"
                placeholderTextColor={MARCONA_COLORS.slate400}
                value={marca}
                onChangeText={setMarca}
              />
            </View>
          </View>

          {/* Modelo y N° Serie */}
          <View style={styles.row}>
            <View style={styles.col}>
              <Text style={styles.label}>Modelo (Opcional)</Text>
              <TextInput
                style={styles.input}
                placeholder="ProBook 450... (Opcional)"
                placeholderTextColor={MARCONA_COLORS.slate400}
                value={modelo}
                onChangeText={setModelo}
              />
            </View>

            <View style={styles.col}>
              <Text style={styles.label}>N.º de Serie</Text>
              <TextInput
                style={[styles.input, styles.monoText]}
                placeholder="5CD2348KLM"
                placeholderTextColor={MARCONA_COLORS.slate400}
                value={numeroSerie}
                onChangeText={setNumeroSerie}
                autoCapitalize="characters"
              />
            </View>
          </View>

          {/* Estado de Conservación */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Estado de Conservación</Text>
            <View style={styles.conservacionRow}>
              {(['BUENO', 'REGULAR', 'MALO', 'EN_REPARACION'] as const).map((est) => {
                const isSelected = estadoConservacion === est;
                const label =
                  est === 'EN_REPARACION'
                    ? 'En Reparación'
                    : est.charAt(0) + est.slice(1).toLowerCase();
                return (
                  <TouchableOpacity
                    key={est}
                    style={[
                      styles.conservacionPill,
                      isSelected && styles.conservacionPillActive,
                    ]}
                    onPress={() => setEstadoConservacion(est)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.conservacionText,
                        isSelected && styles.conservacionTextActive,
                      ]}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Selector de Oficina */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Oficina de Asignación *</Text>
            <TouchableOpacity
              style={styles.selectorBtn}
              onPress={() => {
                setOficinaModalVisible(true);
                loadRelacionesFresh();
              }}
              activeOpacity={0.8}
            >
              <View style={styles.selectorLeft}>
                <Building size={16} color={MARCONA_COLORS.slate500} />
                <Text style={styles.selectorText} numberOfLines={1}>
                  {selectedOficina ? selectedOficina.nombre : 'Seleccionar Oficina'}
                </Text>
              </View>
              <ChevronDown size={16} color={MARCONA_COLORS.slate500} />
            </TouchableOpacity>
          </View>

          {/* Selector de Trabajador */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Responsable / Custodio (Opcional)</Text>
            <TouchableOpacity
              style={styles.selectorBtn}
              onPress={() => {
                setTrabajadorModalVisible(true);
                loadRelacionesFresh();
              }}
              activeOpacity={0.8}
            >
              <View style={styles.selectorLeft}>
                <User size={16} color={MARCONA_COLORS.slate500} />
                <Text style={styles.selectorText} numberOfLines={1}>
                  {selectedTrabajador ? selectedTrabajador.nombre_completo : 'Sin asignar (disponible)'}
                </Text>
              </View>
              <ChevronDown size={16} color={MARCONA_COLORS.slate500} />
            </TouchableOpacity>
          </View>

          {/* Fotografía del Bien (Opcional) */}
          <View style={styles.photoSection}>
            <Text style={styles.label}>Fotografía del Bien (Opcional)</Text>
            <Text style={styles.photoHelperText}>
              Captura o adjunta una fotografía del equipo. Se optimizará a ~100 KB automáticamente.
            </Text>

            {compressingPhoto ? (
              <View style={styles.photoCompressingBox}>
                <ActivityIndicator size="small" color={MARCONA_COLORS.red} />
                <Text style={styles.photoCompressingText}>Optimizando fotografía...</Text>
              </View>
            ) : photoUri ? (
              <View style={styles.photoPreviewBox}>
                <Image
                  source={{ uri: photoUri }}
                  style={styles.photoPreviewImage}
                  contentFit="cover"
                  transition={200}
                />
                <TouchableOpacity
                  style={styles.photoRemoveBtn}
                  onPress={() => setPhotoUri(null)}
                  activeOpacity={0.8}
                >
                  <X size={16} color={MARCONA_COLORS.white} />
                </TouchableOpacity>
                <View style={styles.photoBadge}>
                  <Check size={12} color={MARCONA_COLORS.white} />
                  <Text style={styles.photoBadgeText}>Optimizada ~100 KB</Text>
                </View>
              </View>
            ) : (
              <View style={styles.photoButtonsRow}>
                <TouchableOpacity
                  style={styles.photoActionBtn}
                  onPress={handleTakePhoto}
                  activeOpacity={0.8}
                >
                  <Camera size={18} color={MARCONA_COLORS.slate700} />
                  <Text style={styles.photoActionBtnText}>Tomar Foto</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.photoActionBtn}
                  onPress={handlePickImage}
                  activeOpacity={0.8}
                >
                  <ImageIcon size={18} color={MARCONA_COLORS.slate700} />
                  <Text style={styles.photoActionBtnText}>Galería</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Botón Registrar */}
          <TouchableOpacity
            style={styles.submitBtn}
            onPress={handleRegistrarBien}
            disabled={saving}
            activeOpacity={0.88}
          >
            {saving ? (
              <ActivityIndicator color={MARCONA_COLORS.white} />
            ) : (
              <>
                <Printer size={18} color={MARCONA_COLORS.white} />
                <Text style={styles.submitBtnText}>Guardar y Generar Etiqueta</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Modal Oficina */}
      <Modal visible={oficinaModalVisible} transparent animationType="slide">
        <SafeAreaView style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Seleccionar Oficina</Text>
            <ScrollView style={styles.modalScroll}>
              {oficinas.map((of) => (
                <TouchableOpacity
                  key={of.id}
                  style={styles.modalItem}
                  onPress={() => {
                    setSelectedOficina(of);
                    setOficinaModalVisible(false);
                  }}
                >
                  <Text style={styles.modalItemName}>{of.nombre}</Text>
                  <Text style={styles.modalItemSigla}>{of.sigla}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </SafeAreaView>
      </Modal>

      {/* Modal Trabajador */}
      <Modal visible={trabajadorModalVisible} transparent animationType="slide">
        <SafeAreaView style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Seleccionar Responsable</Text>
            <ScrollView style={styles.modalScroll}>
              <TouchableOpacity
                style={styles.modalItem}
                onPress={() => {
                  setSelectedTrabajador(null);
                  setTrabajadorModalVisible(false);
                }}
              >
                <Text style={styles.modalItemUnassigned}>Dejar sin asignar</Text>
              </TouchableOpacity>
              {trabajadores.map((t) => (
                <TouchableOpacity
                  key={t.id}
                  style={styles.modalItem}
                  onPress={() => {
                    setSelectedTrabajador(t);
                    setTrabajadorModalVisible(false);
                  }}
                >
                  <Text style={styles.modalItemName}>{t.nombre_completo}</Text>
                  <Text style={styles.modalItemSubtitle}>{t.cargo}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </SafeAreaView>
      </Modal>

      {/* Modal de Impresión de Etiqueta Térmica 50 × 30 mm */}
      <EtiquetaTermicaModal
        visible={thermalModalVisible}
        bien={createdBien}
        onClose={handleCloseThermalModal}
        onRegistrarOtro={handleRegistrarOtro}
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
    paddingTop: 16,
    paddingBottom: 28,
  },
  card: {
    backgroundColor: MARCONA_COLORS.white,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
  },
  inputGroup: {
    marginBottom: 16,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  label: {
    fontSize: 11,
    fontWeight: '800',
    color: MARCONA_COLORS.slate700,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  autoBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  autoBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: MARCONA_COLORS.green,
  },
  helperText: {
    fontSize: 11,
    color: MARCONA_COLORS.slate400,
    marginTop: 5,
    lineHeight: 15,
  },
  qrInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MARCONA_COLORS.blueLight,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  qrInput: {
    flex: 1,
    marginLeft: 8,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 14,
    fontWeight: '700',
    color: MARCONA_COLORS.blue,
  },
  input: {
    backgroundColor: MARCONA_COLORS.slate50,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: MARCONA_COLORS.slate900,
  },
  monoText: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  row: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  col: {
    flex: 1,
  },
  selectorBtn: {
    backgroundColor: MARCONA_COLORS.slate50,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: 8,
  },
  selectorText: {
    fontSize: 13,
    fontWeight: '600',
    color: MARCONA_COLORS.slate800,
    marginLeft: 8,
  },
  submitBtn: {
    backgroundColor: MARCONA_COLORS.red,
    height: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    ...Platform.select({
      ios: {
        shadowColor: MARCONA_COLORS.red,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 6,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  submitBtnText: {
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
  modalSheet: {
    backgroundColor: MARCONA_COLORS.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '70%',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: MARCONA_COLORS.slate900,
    marginBottom: 14,
  },
  modalScroll: {
    maxHeight: 300,
  },
  modalItem: {
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: MARCONA_COLORS.slate100,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalItemName: {
    fontSize: 13,
    fontWeight: '700',
    color: MARCONA_COLORS.slate800,
  },
  modalItemSigla: {
    fontSize: 12,
    fontWeight: '700',
    color: MARCONA_COLORS.blue,
  },
  modalItemSubtitle: {
    fontSize: 11,
    color: MARCONA_COLORS.slate400,
  },
  modalItemUnassigned: {
    fontSize: 13,
    fontWeight: '600',
    color: MARCONA_COLORS.slate500,
  },
  photoSection: {
    marginTop: 4,
    marginBottom: 16,
    backgroundColor: MARCONA_COLORS.slate50,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
  },
  photoHelperText: {
    fontSize: 11,
    color: MARCONA_COLORS.slate500,
    marginBottom: 10,
    lineHeight: 16,
  },
  photoButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  photoActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: MARCONA_COLORS.white,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate300,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  photoActionBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: MARCONA_COLORS.slate700,
    marginLeft: 6,
  },
  photoPreviewBox: {
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
    height: 180,
    backgroundColor: MARCONA_COLORS.slate200,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate300,
  },
  photoPreviewImage: {
    width: '100%',
    height: '100%',
  },
  photoRemoveBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(20, 83, 45, 0.9)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
  },
  photoBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: MARCONA_COLORS.white,
    marginLeft: 4,
  },
  photoCompressingBox: {
    paddingVertical: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoCompressingText: {
    fontSize: 12,
    color: MARCONA_COLORS.slate500,
    marginTop: 6,
    fontWeight: '600',
  },
  conservacionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  conservacionPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: MARCONA_COLORS.slate100,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
  },
  conservacionPillActive: {
    backgroundColor: MARCONA_COLORS.red,
    borderColor: MARCONA_COLORS.red,
  },
  conservacionText: {
    fontSize: 12,
    fontWeight: '700',
    color: MARCONA_COLORS.slate600,
  },
  conservacionTextActive: {
    color: MARCONA_COLORS.white,
  },
});
