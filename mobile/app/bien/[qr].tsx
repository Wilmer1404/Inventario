import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  StyleSheet,
  Platform,
  Modal,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import {
  ArrowLeft,
  QrCode,
  CheckCircle2,
  Clock,
  Laptop,
  Ban,
  Camera,
  X,
  Printer,
  Cpu,
} from 'lucide-react-native';
import apiClient from '../../src/services/apiClient';
import { compressMobileImage, uploadBienFoto } from '../../src/utils/imageCompressor';
import { BienThumbnail } from '../../src/components/BienThumbnail';
import { Bien, BienVinculadoResumen, CampanaInventario } from '../../src/types';
import { MARCONA_COLORS } from '../../src/theme/styles';
import { dataCache, CACHE_KEYS } from '../../src/store/dataCache';
import { EtiquetaTermicaModal } from '../../src/components/EtiquetaTermicaModal';
import {
  formatCategoria,
  formatEspecificacionesCpu,
  extractAlmacenamientoSpecs,
  getBienDisplayName,
} from '../../src/constants/categorias';

export default function FichaBienScreen() {
  const { qr } = useLocalSearchParams<{ qr: string }>();
  const router = useRouter();

  const [bien, setBien] = useState<Bien | null>(null);
  const [campana, setCampana] = useState<CampanaInventario | null>(null);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [enlargedPhoto, setEnlargedPhoto] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [thermalModalVisible, setThermalModalVisible] = useState(false);

  const fetchBienData = useCallback(async () => {
    if (!qr) return;
    try {
      setLoading(true);
      const [bienRes, campanaRes] = await Promise.all([
        apiClient.get(`/bienes/qr/${encodeURIComponent(qr)}`, { params: { _t: Date.now() } }),
        apiClient.get('/campanas/activa', { params: { _t: Date.now() } }).catch(() => ({ data: { success: false, data: null } })),
      ]);

      if (bienRes.data.success) {
        setBien(bienRes.data.data);
      }
      if (campanaRes.data.success) {
        setCampana(campanaRes.data.data);
      }
    } catch (e: any) {
      Alert.alert(
        'Bien No Localizado',
        e.response?.data?.message || `No se encontró el bien con código QR ${qr}`
      );
    } finally {
      setLoading(false);
    }
  }, [qr]);

  useFocusEffect(
    useCallback(() => {
      fetchBienData();
    }, [fetchBienData])
  );

  const handleConfirmarInventario = async () => {
    if (!bien) return;

    try {
      setVerifying(true);
      const campanaId = campana?.id || 1;

      const res = await apiClient.post('/verificaciones', {
        campana_id: campanaId,
        bien_id: bien.id,
        estado_verificado: 'CONFORME',
        observacion: 'Inventariado físicamente mediante verificación móvil',
      });

      if (res.data.success) {
        await Promise.all([
          dataCache.invalidate(CACHE_KEYS.DASHBOARD),
          dataCache.invalidate(CACHE_KEYS.BIENES),
        ]);

        setBien((prev) =>
          prev
            ? {
                ...prev,
                estado_inventario_actual: 'INVENTARIADO',
                ultima_verificacion: {
                  fecha: new Date().toISOString(),
                  estado: 'CONFORME',
                  usuario: 'Operador Móvil',
                },
              }
            : null
        );
        Alert.alert('¡Verificación Exitosa!', 'El bien quedó registrado como Inventariado.');
      }
    } catch (e: any) {
      Alert.alert('Error', e.response?.data?.message || 'Error al registrar inventario.');
    } finally {
      setVerifying(false);
    }
  };

  const handleCapturePhoto = async (fromCamera: boolean) => {
    if (!bien) return;

    try {
      if (fromCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permiso requerido', 'Se requiere acceso a la cámara para tomar la fotografía.');
          return;
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permiso requerido', 'Se requiere acceso a la galería para seleccionar la fotografía.');
          return;
        }
      }

      const result = fromCamera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setUploadingPhoto(true);

        const compressed = await compressMobileImage(asset.uri, asset.width, asset.height);
        const uploadRes = await uploadBienFoto(bien.id, compressed.uri);

        if (uploadRes.data.success) {
          const nuevaFotoUrl = uploadRes.data.data?.foto_url || compressed.uri;
          setBien((prev) => (prev ? { ...prev, foto_url: nuevaFotoUrl } : null));

          await Promise.all([
            dataCache.invalidate(CACHE_KEYS.BIENES),
            dataCache.invalidate(CACHE_KEYS.DASHBOARD),
          ]);

          Alert.alert('¡Foto Actualizada!', 'La fotografía del bien patrimonial fue optimizada y guardada exitosamente.');
        }
      }
    } catch (err: any) {
      Alert.alert('Error', err.response?.data?.message || 'Error al procesar y subir la fotografía.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handlePromptPhotoSource = () => {
    Alert.alert(
      'Fotografía del Bien',
      'Selecciona el origen para capturar o actualizar la foto del activo:',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Galería', onPress: () => handleCapturePhoto(false) },
        { text: 'Tomar Foto', onPress: () => handleCapturePhoto(true) },
      ]
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.centerContainer} edges={['top']}>
        <ActivityIndicator size="large" color={MARCONA_COLORS.red} />
        <Text style={styles.loadingText}>Cargando ficha patrimonial...</Text>
      </SafeAreaView>
    );
  }

  if (!bien) {
    return (
      <SafeAreaView style={styles.centerContainer} edges={['top']}>
        <QrCode size={48} color={MARCONA_COLORS.slate400} />
        <Text style={styles.notFoundTitle}>Bien no encontrado</Text>
        <Text style={styles.notFoundText}>No existe ningún bien registrado con el código: {qr}</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>Regresar</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const isInventariado = bien.estado_inventario_actual === 'INVENTARIADO';
  const otrosBienes = bien.otros_bienes_vinculados || [];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Header Superior */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.circleBtn}
          onPress={() => router.back()}
          activeOpacity={0.7}
        >
          <ArrowLeft size={20} color={MARCONA_COLORS.slate700} />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Ficha del Bien</Text>

        <View style={styles.headerRightActions}>
          <TouchableOpacity
            style={styles.circleBtn}
            onPress={() => setThermalModalVisible(true)}
            activeOpacity={0.7}
          >
            <Printer size={18} color={MARCONA_COLORS.slate700} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.circleBtn}
            onPress={() => router.push('/(tabs)/escanear')}
            activeOpacity={0.7}
          >
            <QrCode size={18} color={MARCONA_COLORS.blue} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Banner Rojo Destacado si el Bien está de Baja */}
        {bien.estado_registro === 'BAJA' && (
          <View style={styles.bajaBannerTop}>
            <View style={styles.bajaBannerHeader}>
              <Ban size={20} color="#DC2626" />
              <Text style={styles.bajaBannerTitle}>BIEN DADO DE BAJA</Text>
            </View>
            <Text style={styles.bajaBannerSubtitle}>
              Este bien patrimonial ha sido retirado formalmente del inventario activo.
            </Text>
            <View style={styles.bajaBannerInfoBox}>
              <Text style={styles.bajaBannerText}>
                <Text style={styles.bajaBannerBold}>Fecha de retiro: </Text>
                {bien.fecha_baja
                  ? new Date(bien.fecha_baja).toLocaleDateString('es-PE', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : 'S/F'}
              </Text>
              <Text style={styles.bajaBannerText}>
                <Text style={styles.bajaBannerBold}>Motivo de baja: </Text>
                {bien.motivo_baja || 'Sin motivo especificado'}
              </Text>
            </View>
          </View>
        )}

        {/* Tarjeta de Foto Superior Grande */}
        <View style={styles.photoCard}>
          {/* Contenedor Imagen con altura fija 200px */}
          <TouchableOpacity
            style={styles.photoBox}
            activeOpacity={bien.foto_url ? 0.9 : 1}
            onPress={() => {
              if (bien.foto_url) {
                setEnlargedPhoto(true);
              }
            }}
          >
            {bien.foto_url ? (
              <Image
                source={{ uri: bien.foto_url }}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={150}
              />
            ) : (
              <View style={styles.photoPlaceholder}>
                <Laptop size={56} color={MARCONA_COLORS.slate400} />
                <Text style={styles.photoCategoryText}>
                  {formatCategoria(bien.categoria, bien.subcategoria)}
                </Text>
              </View>
            )}

            {/* Badges Flotantes Superiores en position: 'absolute' */}
            <View style={styles.badgeFloatingLeft}>
              <CheckCircle2 size={12} color={MARCONA_COLORS.green} />
              <Text style={styles.badgeFloatingTextLeft}>
                {bien.estado_conservacion || 'Bueno'}
              </Text>
            </View>

            {bien.estado_registro === 'BAJA' ? (
              <View style={[styles.badgeFloatingRight, styles.badgeBaja]}>
                <Ban size={12} color="#DC2626" />
                <Text style={[styles.badgeFloatingTextRight, { color: '#DC2626' }]}>
                  Dado de Baja
                </Text>
              </View>
            ) : (
              <View
                style={[
                  styles.badgeFloatingRight,
                  isInventariado ? styles.badgeGreen : styles.badgeAmber,
                ]}
              >
                {isInventariado ? (
                  <CheckCircle2 size={12} color={MARCONA_COLORS.green} />
                ) : (
                  <Clock size={12} color={MARCONA_COLORS.gold} />
                )}
                <Text
                  style={[
                    styles.badgeFloatingTextRight,
                    isInventariado
                      ? { color: MARCONA_COLORS.green }
                      : { color: MARCONA_COLORS.gold },
                  ]}
                >
                  {isInventariado ? 'Inventariado' : 'Pendiente de Inventario'}
                </Text>
              </View>
            )}
          </TouchableOpacity>

          {/* Fila de Acciones: Chip QR y Botón Tomar / Cambiar Foto */}
          <View style={styles.photoCardActionsRow}>
            <View style={styles.qrChip}>
              <QrCode size={13} color={MARCONA_COLORS.blue} />
              <Text style={styles.qrChipText}>QR: {bien.codigo_qr}</Text>
            </View>

            {bien.estado_registro !== 'BAJA' && (
              <TouchableOpacity
                style={styles.changePhotoBtn}
                onPress={handlePromptPhotoSource}
                disabled={uploadingPhoto}
                activeOpacity={0.8}
              >
                {uploadingPhoto ? (
                  <ActivityIndicator size="small" color={MARCONA_COLORS.slate700} />
                ) : (
                  <>
                    <Camera size={14} color={MARCONA_COLORS.slate700} />
                    <Text style={styles.changePhotoBtnText}>
                      {bien.foto_url ? 'Cambiar Foto' : 'Tomar Foto'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            )}
          </View>

          {/* Título Grande */}
          <Text style={styles.bienTitle}>{getBienDisplayName(bien)}</Text>
        </View>

        {/* Botón de Confirmar Inventario o Banner */}
        {bien.estado_registro === 'BAJA' ? (
          <View style={styles.bajaActionDisabled}>
            <Ban size={18} color="#9CA3AF" />
            <Text style={styles.bajaActionDisabledText}>
              Bien retirado — Operación deshabilitada
            </Text>
          </View>
        ) : isInventariado ? (
          <View style={styles.verifiedBanner}>
            <CheckCircle2 size={24} color={MARCONA_COLORS.green} />
            <View style={styles.verifiedTextContainer}>
              <Text style={styles.verifiedTitle}>Bien Inventariado en Campaña Activa</Text>
              <Text style={styles.verifiedSubtitle}>
                Verificado el{' '}
                {bien.ultima_verificacion?.fecha
                  ? new Date(bien.ultima_verificacion.fecha).toLocaleDateString('es-PE', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : 'en campaña'}
              </Text>
            </View>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.confirmBtn}
            onPress={handleConfirmarInventario}
            disabled={verifying}
            activeOpacity={0.88}
          >
            {verifying ? (
              <ActivityIndicator color={MARCONA_COLORS.white} />
            ) : (
              <>
                <CheckCircle2 size={20} color={MARCONA_COLORS.white} />
                <Text style={styles.confirmBtnText}>Confirmar como Inventariado</Text>
              </>
            )}
          </TouchableOpacity>
        )}

        {/* Botón de Impresión de Etiqueta Térmica */}
        <TouchableOpacity
          style={styles.printLabelBtn}
          onPress={() => setThermalModalVisible(true)}
          activeOpacity={0.85}
        >
          <Printer size={18} color="#FFFFFF" />
          <Text style={styles.printLabelBtnText}>Imprimir Etiqueta (50 × 30 mm)</Text>
        </TouchableOpacity>

        {/* Tarjeta Especificaciones Técnicas */}
        <View style={styles.card}>
          <Text style={styles.specTitle}>ESPECIFICACIONES TÉCNICAS</Text>

          {/* Grilla Real de 2 Columnas */}
          <View style={styles.gridRow}>
            <View style={styles.gridCol}>
              <Text style={styles.specLabel}>Marca</Text>
              <Text style={styles.specValue}>{bien.marca || '—'}</Text>
            </View>
            <View style={styles.gridCol}>
              <Text style={styles.specLabel}>Modelo</Text>
              <Text style={styles.specValue}>{bien.modelo || '—'}</Text>
            </View>
          </View>

          <View style={styles.gridRow}>
            <View style={styles.gridCol}>
              <Text style={styles.specLabel}>N.º de Serie</Text>
              <Text style={styles.specValueMono}>{bien.numero_serie || 'S/N'}</Text>
            </View>
            <View style={styles.gridCol}>
              <Text style={styles.specLabel}>Categoría</Text>
              <Text style={styles.specValue}>
                {formatCategoria(bien.categoria, bien.subcategoria)}
              </Text>
            </View>
          </View>

          {Boolean(bien.descripcion && bien.descripcion.trim()) && (
            <View style={styles.descripcionBox}>
              <Text style={styles.specLabel}>Descripción</Text>
              <Text style={styles.descripcionText}>{bien.descripcion}</Text>
            </View>
          )}

          {formatEspecificacionesCpu(bien.especificaciones) && (() => {
            const { hasHdd, capacidadHdd, hasSsd, capacidadSsd } =
              extractAlmacenamientoSpecs(bien.especificaciones);
            const storageLines: string[] = [];
            if (hasSsd) storageLines.push(capacidadSsd ? `SSD: ${capacidadSsd}` : 'SSD');
            if (hasHdd) storageLines.push(capacidadHdd ? `HDD: ${capacidadHdd}` : 'HDD');
            return (
              <View style={styles.cpuSpecsBox}>
                <View style={styles.cpuSpecsHeader}>
                  <Cpu size={14} color={MARCONA_COLORS.blue} />
                  <Text style={styles.cpuSpecsHeaderTitle}>Especificaciones</Text>
                </View>
                <View style={styles.cpuSpecsRow}>
                  <View style={styles.cpuSpecsCol}>
                    <Text style={styles.cpuSpecsLabel}>Procesador</Text>
                    <Text style={styles.cpuSpecsValue}>
                      {bien.especificaciones?.procesador || '—'}
                    </Text>
                  </View>
                  <View style={styles.cpuSpecsCol}>
                    <Text style={styles.cpuSpecsLabel}>Memoria RAM</Text>
                    <Text style={styles.cpuSpecsValue}>
                      {bien.especificaciones?.memoria_ram || '—'}
                    </Text>
                  </View>
                  <View style={styles.cpuSpecsCol}>
                    <Text style={styles.cpuSpecsLabel}>Almacenamiento</Text>
                    <Text style={styles.cpuSpecsValue}>
                      {storageLines.length > 0 ? storageLines.join('\n') : '—'}
                    </Text>
                  </View>
                </View>
              </View>
            );
          })()}

          <View style={styles.divider} />

          <View style={styles.specItem}>
            <Text style={styles.specLabel}>Oficina</Text>
            <Text style={styles.specValue}>
              {bien.oficina?.nombre || 'Sin oficina asignada'}
            </Text>
          </View>

          <View style={styles.specItem}>
            <Text style={styles.specLabel}>Responsable</Text>
            <Text style={styles.specValue}>
              {bien.trabajador
                ? `${bien.trabajador.nombre_completo}${bien.trabajador.cargo ? ` (${bien.trabajador.cargo})` : ''} — DNI ${bien.trabajador.dni}`
                : 'Sin custodio asignado'}
            </Text>
          </View>
        </View>

        {/* Sección: Otros bienes vinculados */}
        {otrosBienes.length > 0 && (
          <View style={styles.linkedSection}>
            <Text style={styles.linkedTitle}>
              Otros bienes vinculados a este responsable ({otrosBienes.length})
            </Text>

            <View style={styles.linkedList}>
              {otrosBienes.map((otro: BienVinculadoResumen) => (
                <TouchableOpacity
                  key={otro.id}
                  style={styles.linkedCard}
                  onPress={() => router.push(`/bien/${encodeURIComponent(otro.codigo_qr)}`)}
                  activeOpacity={0.75}
                >
                  <BienThumbnail
                    fotoUrl={otro.foto_url}
                    categoria={otro.nombre}
                    size={42}
                  />

                  <View style={styles.linkedDetails}>
                    <Text style={styles.linkedName} numberOfLines={1}>
                      {otro.nombre || 'Bien patrimonial'}
                    </Text>
                    <Text style={styles.linkedQr}>{otro.codigo_qr}</Text>
                  </View>

                  <View
                    style={[
                      styles.linkedBadge,
                      otro.estado_inventario_actual === 'INVENTARIADO'
                        ? { backgroundColor: '#DCFCE7' }
                        : otro.estado_inventario_actual === 'FALTANTE'
                        ? { backgroundColor: '#FEE2E2' }
                        : { backgroundColor: '#FEF3C7' },
                    ]}
                  >
                    <Text
                      style={[
                        styles.linkedBadgeText,
                        otro.estado_inventario_actual === 'INVENTARIADO'
                          ? { color: MARCONA_COLORS.green }
                          : otro.estado_inventario_actual === 'FALTANTE'
                          ? { color: MARCONA_COLORS.red }
                          : { color: MARCONA_COLORS.gold },
                      ]}
                    >
                      {otro.estado_inventario_actual === 'INVENTARIADO'
                        ? 'Inventariado'
                        : otro.estado_inventario_actual === 'FALTANTE'
                        ? 'Faltante'
                        : 'Pendiente'}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}
      </ScrollView>

      {/* Modal Centrado para Ver Foto Ampliada */}
      <Modal
        visible={enlargedPhoto}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setEnlargedPhoto(false)}
      >
        <TouchableOpacity
          style={styles.photoBackdrop}
          activeOpacity={1}
          onPress={() => setEnlargedPhoto(false)}
        >
          <TouchableOpacity
            style={styles.photoCardModal}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            {/* Cabecera interna */}
            <View style={styles.photoCardHeader}>
              <View style={styles.photoCardTitleContainer}>
                <Text style={styles.photoCardTitle}>Foto del bien</Text>
                {bien.codigo_qr ? (
                  <Text style={styles.photoCardSubtitle} numberOfLines={1}>
                    {bien.codigo_qr} · {getBienDisplayName(bien)}
                  </Text>
                ) : null}
              </View>

              <TouchableOpacity
                style={styles.photoCardCloseBtn}
                onPress={() => setEnlargedPhoto(false)}
                activeOpacity={0.7}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <X size={18} color={MARCONA_COLORS.slate600} />
              </TouchableOpacity>
            </View>

            {/* Imagen encuadrada */}
            <View style={styles.photoCardBody}>
              {bien.foto_url && (
                <Image
                  source={{ uri: bien.foto_url }}
                  style={styles.photoCardImage}
                  contentFit="contain"
                  transition={200}
                />
              )}
            </View>

            {/* Pie con botón de cierre con una mano */}
            <View style={styles.photoCardFooter}>
              <TouchableOpacity
                style={styles.photoCardFooterBtn}
                onPress={() => setEnlargedPhoto(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.photoCardFooterBtnText}>Cerrar</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Modal de Impresión de Etiqueta Térmica 50 × 30 mm */}
      <EtiquetaTermicaModal
        visible={thermalModalVisible}
        bien={bien}
        onClose={() => setThermalModalVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: MARCONA_COLORS.slate50,
  },
  centerContainer: {
    flex: 1,
    backgroundColor: MARCONA_COLORS.slate50,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingText: {
    color: MARCONA_COLORS.slate500,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 12,
  },
  notFoundTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: MARCONA_COLORS.slate900,
    marginTop: 14,
  },
  notFoundText: {
    fontSize: 12,
    color: MARCONA_COLORS.slate500,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 20,
  },
  backBtn: {
    backgroundColor: MARCONA_COLORS.red,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
  },
  backBtnText: {
    color: MARCONA_COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
  header: {
    backgroundColor: MARCONA_COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: MARCONA_COLORS.slate200,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  printLabelBtn: {
    backgroundColor: '#000000',
    height: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    gap: 8,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.18,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  printLabelBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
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
    paddingBottom: 28,
  },
  photoCard: {
    backgroundColor: MARCONA_COLORS.white,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    marginBottom: 14,
  },
  photoBox: {
    height: 200,
    backgroundColor: MARCONA_COLORS.slate50,
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate100,
    marginBottom: 14,
  },
  photoPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoCategoryText: {
    fontSize: 12,
    color: MARCONA_COLORS.slate400,
    fontWeight: '600',
    marginTop: 6,
  },
  badgeFloatingLeft: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: 'rgba(220, 252, 231, 0.95)',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
  },
  badgeFloatingTextLeft: {
    fontSize: 11,
    fontWeight: '700',
    color: MARCONA_COLORS.green,
    marginLeft: 4,
  },
  badgeFloatingRight: {
    position: 'absolute',
    top: 10,
    right: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
  },
  badgeGreen: {
    backgroundColor: 'rgba(220, 252, 231, 0.95)',
    borderColor: '#BBF7D0',
  },
  badgeAmber: {
    backgroundColor: 'rgba(254, 243, 199, 0.95)',
    borderColor: '#FDE68A',
  },
  badgeBaja: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FCA5A5',
  },
  bajaBannerTop: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1.5,
    borderColor: '#F87171',
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    ...Platform.select({
      ios: {
        shadowColor: '#DC2626',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  bajaBannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  bajaBannerTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#991B1B',
    marginLeft: 8,
    letterSpacing: 0.5,
  },
  bajaBannerSubtitle: {
    fontSize: 12,
    color: '#B91C1C',
    marginBottom: 10,
    fontWeight: '500',
  },
  bajaBannerInfoBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
    gap: 4,
  },
  bajaBannerText: {
    fontSize: 12,
    color: '#7F1D1D',
    lineHeight: 18,
  },
  bajaBannerBold: {
    fontWeight: '700',
    color: '#991B1B',
  },
  bajaActionDisabled: {
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    height: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  bajaActionDisabledText: {
    color: '#9CA3AF',
    fontSize: 13,
    fontWeight: '700',
    marginLeft: 8,
  },
  badgeFloatingTextRight: {
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 4,
  },
  photoCardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  changePhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MARCONA_COLORS.slate100,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate300,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 6,
  },
  changePhotoBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: MARCONA_COLORS.slate700,
  },
  qrChip: {
    alignSelf: 'flex-start',
    backgroundColor: MARCONA_COLORS.blueLight,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
  },
  qrChipText: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 12,
    fontWeight: '700',
    color: MARCONA_COLORS.blue,
    marginLeft: 6,
  },
  bienTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: MARCONA_COLORS.slate900,
    lineHeight: 24,
  },
  verifiedBanner: {
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 16,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  verifiedTextContainer: {
    marginLeft: 12,
    flex: 1,
  },
  verifiedTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#14532D',
  },
  verifiedSubtitle: {
    fontSize: 11,
    color: MARCONA_COLORS.green,
    marginTop: 2,
  },
  confirmBtn: {
    backgroundColor: MARCONA_COLORS.green,
    height: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    ...Platform.select({
      ios: {
        shadowColor: MARCONA_COLORS.green,
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.25,
        shadowRadius: 5,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  confirmBtnText: {
    color: MARCONA_COLORS.white,
    fontSize: 15,
    fontWeight: '700',
    marginLeft: 8,
  },
  card: {
    backgroundColor: MARCONA_COLORS.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    marginBottom: 14,
  },
  specTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: MARCONA_COLORS.blue,
    letterSpacing: 0.8,
    marginBottom: 14,
  },
  gridRow: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  gridCol: {
    width: '50%',
    paddingRight: 8,
  },
  specLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: MARCONA_COLORS.slate400,
    marginBottom: 2,
  },
  specValue: {
    fontSize: 13,
    fontWeight: '700',
    color: MARCONA_COLORS.slate800,
  },
  specValueMono: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 13,
    fontWeight: '700',
    color: MARCONA_COLORS.slate800,
  },
  divider: {
    height: 1,
    backgroundColor: MARCONA_COLORS.slate100,
    marginVertical: 8,
  },
  specItem: {
    marginTop: 8,
  },
  linkedSection: {
    marginTop: 4,
    marginBottom: 16,
  },
  linkedTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: MARCONA_COLORS.slate800,
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  linkedList: {
    gap: 8,
  },
  linkedCard: {
    backgroundColor: MARCONA_COLORS.white,
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    flexDirection: 'row',
    alignItems: 'center',
  },
  linkedDetails: {
    flex: 1,
    marginLeft: 10,
    marginRight: 8,
  },
  linkedName: {
    fontSize: 13,
    fontWeight: '700',
    color: MARCONA_COLORS.slate800,
  },
  linkedQr: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 11,
    fontWeight: '600',
    color: MARCONA_COLORS.blue,
    marginTop: 2,
  },
  linkedBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  linkedBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  photoBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  photoCardModal: {
    width: '90%',
    maxWidth: 420,
    backgroundColor: MARCONA_COLORS.white,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.25,
        shadowRadius: 16,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  photoCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: MARCONA_COLORS.slate100,
  },
  photoCardTitleContainer: {
    flex: 1,
    marginRight: 10,
  },
  photoCardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: MARCONA_COLORS.slate900,
  },
  photoCardSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: MARCONA_COLORS.slate500,
    marginTop: 2,
  },
  photoCardCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: MARCONA_COLORS.slate100,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoCardBody: {
    width: '100%',
    backgroundColor: MARCONA_COLORS.slate950,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photoCardImage: {
    width: '100%',
    aspectRatio: 4 / 3,
    maxHeight: 380,
  },
  photoCardFooter: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: MARCONA_COLORS.white,
    borderTopWidth: 1,
    borderTopColor: MARCONA_COLORS.slate100,
    alignItems: 'flex-end',
  },
  photoCardFooterBtn: {
    paddingVertical: 8,
    paddingHorizontal: 18,
    borderRadius: 10,
    backgroundColor: MARCONA_COLORS.slate100,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
  },
  photoCardFooterBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: MARCONA_COLORS.slate700,
  },
  cpuSpecsBox: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    padding: 12,
    marginTop: 6,
    marginBottom: 4,
  },
  cpuSpecsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  cpuSpecsHeaderTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1E3A8A',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  cpuSpecsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  cpuSpecsCol: {
    flex: 1,
  },
  cpuSpecsLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#2563EB',
    marginBottom: 2,
  },
  cpuSpecsValue: {
    fontSize: 12.5,
    fontWeight: '800',
    color: MARCONA_COLORS.slate900,
  },
  descripcionBox: {
    backgroundColor: MARCONA_COLORS.slate50,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    borderRadius: 12,
    padding: 12,
    marginTop: 6,
    marginBottom: 4,
  },
  descripcionText: {
    fontSize: 13,
    lineHeight: 18,
    color: MARCONA_COLORS.slate800,
    fontWeight: '500',
    marginTop: 3,
  },
});
