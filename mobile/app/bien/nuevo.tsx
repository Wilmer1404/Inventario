import React, { useState, useEffect, useMemo } from 'react';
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
  Search,
  Cpu,
} from 'lucide-react-native';
import apiClient from '../../src/services/apiClient';
import { compressMobileImage, uploadBienFoto } from '../../src/utils/imageCompressor';
import { Oficina, Trabajador, EstadoConservacion, Bien } from '../../src/types';
import { MARCONA_COLORS } from '../../src/theme/styles';
import { dataCache, CACHE_KEYS, DEFAULT_TTLS } from '../../src/store/dataCache';
import { EtiquetaTermicaModal } from '../../src/components/EtiquetaTermicaModal';
import {
  CATEGORIAS_PRINCIPALES,
  getSubcategorias,
  CPU_PROCESADORES,
  CPU_MEMORIAS_RAM,
  CPU_ALMACENAMIENTO_CATALOGO,
  isComputoSpecSelection,
} from '../../src/constants/categorias';

type ComputoModalField =
  | 'procesador'
  | 'memoria_ram'
  | 'capacidad_hdd'
  | 'capacidad_ssd'
  | null;

export default function NuevoBienScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ qr?: string }>();

  const [codigoQr, setCodigoQr] = useState(params.qr || '');
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [categoria, setCategoria] = useState('');
  const [subcategoria, setSubcategoria] = useState('');
  const [categoriaModalVisible, setCategoriaModalVisible] = useState(false);
  const [subcategoriaModalVisible, setSubcategoriaModalVisible] = useState(false);

  // Especificaciones técnicas condicionales (CPU / Laptop) con almacenamiento dual
  const [procesador, setProcesador] = useState('');
  const [memoriaRam, setMemoriaRam] = useState('');
  const [hasHdd, setHasHdd] = useState(false);
  const [capacidadHdd, setCapacidadHdd] = useState('');
  const [hasSsd, setHasSsd] = useState(false);
  const [capacidadSsd, setCapacidadSsd] = useState('');
  const [computoModalField, setComputoModalField] = useState<ComputoModalField>(null);

  const subcategoriasActuales = getSubcategorias(categoria);
  const isComputo = isComputoSpecSelection(categoria, subcategoria);

  const clearComputoSpecs = () => {
    setProcesador('');
    setMemoriaRam('');
    setHasHdd(false);
    setCapacidadHdd('');
    setHasSsd(false);
    setCapacidadSsd('');
    setComputoModalField(null);
  };

  const handleSelectCategoria = (cat: string) => {
    setCategoria(cat);
    const subs = getSubcategorias(cat);
    const nextSub = subs.length === 1 ? subs[0] : '';
    setSubcategoria(nextSub);
    if (!isComputoSpecSelection(cat, nextSub)) {
      clearComputoSpecs();
    }
    setCategoriaModalVisible(false);
    if (subs.length > 1) {
      setTimeout(() => setSubcategoriaModalVisible(true), 350);
    }
  };

  const handleSelectSubcategoria = (sub: string) => {
    setSubcategoria(sub);
    if (!isComputoSpecSelection(categoria, sub)) {
      clearComputoSpecs();
    }
    setSubcategoriaModalVisible(false);
  };

  const handleToggleHdd = () => {
    setHasHdd((prev) => {
      if (prev) setCapacidadHdd('');
      return !prev;
    });
  };

  const handleToggleSsd = () => {
    setHasSsd((prev) => {
      if (prev) setCapacidadSsd('');
      return !prev;
    });
  };

  const handleSelectComputoOption = (value: string) => {
    if (computoModalField === 'procesador') {
      setProcesador(value);
    } else if (computoModalField === 'memoria_ram') {
      setMemoriaRam(value);
    } else if (computoModalField === 'capacidad_hdd') {
      setCapacidadHdd(value);
    } else if (computoModalField === 'capacidad_ssd') {
      setCapacidadSsd(value);
    }
    setComputoModalField(null);
  };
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
  const [selectedGerencia, setSelectedGerencia] = useState<string>('');
  const [gerenciaModalVisible, setGerenciaModalVisible] = useState(false);
  const [subgerenciaModalVisible, setSubgerenciaModalVisible] = useState(false);
  const [gerenciaSearchQuery, setGerenciaSearchQuery] = useState('');

  const [trabajadores, setTrabajadores] = useState<Trabajador[]>([]);
  const [selectedTrabajador, setSelectedTrabajador] = useState<Trabajador | null>(null);
  const [trabajadorModalVisible, setTrabajadorModalVisible] = useState(false);

  const [saving, setSaving] = useState(false);
  const [createdBien, setCreatedBien] = useState<Bien | null>(null);
  const [thermalModalVisible, setThermalModalVisible] = useState(false);

  // Agrupar oficinas por Gerencia / Órgano Principal
  const gerenciasMap = useMemo(() => {
    const map = new Map<string, Oficina[]>();
    oficinas.forEach((of) => {
      const gKey = (of.gerencia || of.nombre).trim();
      if (!map.has(gKey)) {
        map.set(gKey, []);
      }
      map.get(gKey)!.push(of);
    });
    return map;
  }, [oficinas]);

  const listaGerencias = useMemo(() => {
    return Array.from(gerenciasMap.keys());
  }, [gerenciasMap]);

  const filteredGerencias = useMemo(() => {
    const q = gerenciaSearchQuery.trim().toLowerCase();
    if (!q) return listaGerencias;
    return listaGerencias.filter((g) => g.toLowerCase().includes(q));
  }, [listaGerencias, gerenciaSearchQuery]);

  const subunidadesActuales = useMemo(() => {
    if (!selectedGerencia) return [];
    const list = gerenciasMap.get(selectedGerencia) || [];
    return [...list].sort((a, b) => {
      const aIsMain = !a.subgerencia || a.subgerencia.trim() === '' || a.nombre === a.gerencia;
      const bIsMain = !b.subgerencia || b.subgerencia.trim() === '' || b.nombre === b.gerencia;
      if (aIsMain && !bIsMain) return -1;
      if (!aIsMain && bIsMain) return 1;
      return a.nombre.localeCompare(b.nombre);
    });
  }, [selectedGerencia, gerenciasMap]);

  const trabajadoresDisponibles = useMemo(() => {
    if (!selectedOficina) return trabajadores;
    const filtrados = trabajadores.filter((t) => t.oficina_id === selectedOficina.id);
    return filtrados.length > 0 ? filtrados : trabajadores;
  }, [trabajadores, selectedOficina]);

  const syncOfficeSelection = (freshOf: Oficina[]) => {
    if (freshOf.length === 0) return;
    setSelectedOficina((prev) => {
      if (!prev) return null;
      const exists = freshOf.find((o) => o.id === prev.id);
      if (exists) {
        setSelectedGerencia((exists.gerencia || exists.nombre).trim());
        return exists;
      }
      return null;
    });
  };

  const handleSelectGerencia = (g: string) => {
    setSelectedGerencia(g);
    setGerenciaModalVisible(false);
    setGerenciaSearchQuery('');
    const subs = gerenciasMap.get(g) || [];
    if (subs.length === 1) {
      setSelectedOficina(subs[0]);
    } else if (subs.length > 1) {
      const exists = subs.find((o) => o.id === selectedOficina?.id);
      if (exists) {
        setSelectedOficina(exists);
      } else {
        const main = subs.find((o) => !o.subgerencia || o.subgerencia.trim() === '') || subs[0];
        setSelectedOficina(main);
      }
    } else {
      setSelectedOficina(null);
    }
  };

  const handleSelectSubgerencia = (of: Oficina) => {
    setSelectedOficina(of);
    setSubgerenciaModalVisible(false);
  };

  const loadRelacionesFresh = async () => {
    try {
      const [ofRes, trabRes] = await Promise.all([
        apiClient.get('/oficinas', { params: { _t: Date.now() } }),
        apiClient.get('/trabajadores', { params: { _t: Date.now() } }),
      ]);

      if (ofRes.data.success) {
        const freshOf: Oficina[] = Array.isArray(ofRes.data.data) ? ofRes.data.data : [];
        setOficinas(freshOf);
        dataCache.set(CACHE_KEYS.OFICINAS, freshOf, DEFAULT_TTLS.OFICINAS);
        syncOfficeSelection(freshOf);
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
        syncOfficeSelection(cachedOf.data);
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
    const tiposAlmacenamiento: ('HDD' | 'SSD')[] = [];
    if (hasHdd) tiposAlmacenamiento.push('HDD');
    if (hasSsd) tiposAlmacenamiento.push('SSD');

    const hasSpecs =
      isComputo &&
      Boolean(
        procesador ||
          memoriaRam ||
          tiposAlmacenamiento.length > 0 ||
          capacidadHdd ||
          capacidadSsd
      );

    try {
      setSaving(true);
      const res = await apiClient.post('/bienes', {
        codigo_qr: codigoQr.trim() ? codigoQr.trim().toUpperCase() : null,
        tipo_gestion: 'ACTIVO_UNICO',
        nombre: nombre.trim() || null,
        descripcion: descripcion.trim() || null,
        categoria: categoria.trim() || null,
        subcategoria: subcategoria.trim() || null,
        especificaciones: hasSpecs
          ? {
              procesador: procesador || null,
              memoria_ram: memoriaRam || null,
              tipos_almacenamiento:
                tiposAlmacenamiento.length > 0 ? tiposAlmacenamiento : null,
              capacidad_hdd: hasHdd ? capacidadHdd || null : null,
              capacidad_ssd: hasSsd ? capacidadSsd || null : null,
            }
          : null,
        marca: marca.trim() || null,
        modelo: modelo.trim() || null,
        numero_serie: numeroSerie.trim() || null,
        estado_conservacion: estadoConservacion,
        oficina_id: selectedOficina?.id || null,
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

        // Garantizar que subcategoria, nombre y categoria estén presentes en el modal de etiqueta
        nuevoBien = {
          ...nuevoBien,
          nombre: (nuevoBien.nombre || '').trim() || nombre.trim() || null,
          categoria: (nuevoBien.categoria || '').trim() || categoria.trim() || null,
          subcategoria: (nuevoBien.subcategoria || '').trim() || subcategoria.trim() || null,
        };

        // Abrir modal de vista previa e impresión de la etiqueta térmica
        setCreatedBien(nuevoBien);
        setThermalModalVisible(true);
      }
    } catch (e: any) {
      const errors = e?.response?.data?.errors;
      const details =
        errors && typeof errors === 'object'
          ? Object.values(errors).flat().join('\n')
          : '';
      Alert.alert(
        'Error',
        details || e.response?.data?.message || 'Error al registrar el bien.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRegistrarOtro = () => {
    setThermalModalVisible(false);
    setCreatedBien(null);
    setCodigoQr('');
    setCategoria('');
    setSubcategoria('');
    clearComputoSpecs();
    setNombre('');
    setDescripcion('');
    setMarca('');
    setModelo('');
    setNumeroSerie('');
    setSelectedGerencia('');
    setSelectedOficina(null);
    setSelectedTrabajador(null);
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
            <Text style={styles.label}>Nombre del Bien (Opcional)</Text>
            <TextInput
              style={styles.input}
              placeholder="Ej: Laptop HP ProBook 450 G9"
              placeholderTextColor={MARCONA_COLORS.slate400}
              value={nombre}
              onChangeText={setNombre}
            />
          </View>

          {/* Descripción multilínea opcional para todos los bienes */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Descripción (Opcional)</Text>
            <TextInput
              style={[styles.input, styles.textareaInput]}
              placeholder='Ej. Pantalla 24", color negro, detalles adicionales...'
              placeholderTextColor={MARCONA_COLORS.slate400}
              value={descripcion}
              onChangeText={setDescripcion}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
            />
          </View>

          {/* Paso 1: Categoría Principal */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Categoría Principal (Opcional)</Text>
            <TouchableOpacity
              style={styles.selectorBtn}
              onPress={() => setCategoriaModalVisible(true)}
              activeOpacity={0.8}
            >
              <View style={styles.selectorLeft}>
                <Text style={styles.selectorText} numberOfLines={1}>
                  {categoria || 'Sin especificar'}
                </Text>
              </View>
              <ChevronDown size={16} color={MARCONA_COLORS.slate500} />
            </TouchableOpacity>
          </View>

          {/* Paso 2: Subcategoría */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Subcategoría (Opcional)</Text>
            {subcategoriasActuales.length === 1 ? (
              <View style={styles.singleDespachoBox}>
                <View style={styles.singleDespachoRow}>
                  <Check size={16} color={MARCONA_COLORS.green} />
                  <Text style={styles.singleDespachoText} numberOfLines={1}>
                    {subcategoriasActuales[0]}
                  </Text>
                </View>
                <Text style={styles.singleDespachoHint}>
                  Única subcategoría · seleccionada automáticamente
                </Text>
              </View>
            ) : (
              <TouchableOpacity
                style={[
                  styles.selectorBtn,
                  subcategoriasActuales.length === 0 && styles.selectorBtnDisabled,
                ]}
                onPress={() => {
                  if (subcategoriasActuales.length > 0) setSubcategoriaModalVisible(true);
                }}
                disabled={subcategoriasActuales.length === 0}
                activeOpacity={0.8}
              >
                <View style={styles.selectorLeft}>
                  <Text style={styles.selectorText} numberOfLines={1}>
                    {subcategoria ||
                      (categoria ? 'Sin especificar' : 'Primero elija una categoría')}
                  </Text>
                </View>
                <ChevronDown size={16} color={MARCONA_COLORS.slate500} />
              </TouchableOpacity>
            )}
          </View>

          {/* Bloque condicional: Especificaciones Técnicas (CPU / Laptop / All-in-One) */}
          {isComputo && (
            <View style={styles.cpuSection}>
              <View style={styles.cpuHeaderRow}>
                <View style={styles.cpuIconBox}>
                  <Cpu size={16} color={MARCONA_COLORS.blue} />
                </View>
                <View style={styles.cpuHeaderTexts}>
                  <Text style={styles.cpuSectionTitle}>
                    Especificaciones Técnicas (CPU / Laptop / All-in-One)
                  </Text>
                  <Text style={styles.cpuSectionSubtitle}>
                    Todos los campos son opcionales · Almacenamiento dual HDD / SSD
                  </Text>
                </View>
              </View>

              {/* 1. Procesador */}
              <View style={styles.cpuFieldGroup}>
                <Text style={styles.label}>Procesador (Opcional)</Text>
                <TouchableOpacity
                  style={styles.cpuSelectorBtn}
                  onPress={() => setComputoModalField('procesador')}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.cpuSelectorText,
                      !procesador && styles.cpuSelectorPlaceholder,
                    ]}
                    numberOfLines={1}
                  >
                    {procesador ? `Intel Core ${procesador}` : 'Sin especificar'}
                  </Text>
                  <ChevronDown size={16} color={MARCONA_COLORS.slate500} />
                </TouchableOpacity>
              </View>

              {/* 2. Memoria RAM */}
              <View style={styles.cpuFieldGroup}>
                <Text style={styles.label}>Memoria RAM (Opcional)</Text>
                <TouchableOpacity
                  style={styles.cpuSelectorBtn}
                  onPress={() => setComputoModalField('memoria_ram')}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.cpuSelectorText,
                      !memoriaRam && styles.cpuSelectorPlaceholder,
                    ]}
                    numberOfLines={1}
                  >
                    {memoriaRam || 'Sin especificar'}
                  </Text>
                  <ChevronDown size={16} color={MARCONA_COLORS.slate500} />
                </TouchableOpacity>
              </View>

              {/* 3. Almacenamiento — Selección dual HDD y/o SSD */}
              <View style={styles.cpuFieldGroup}>
                <Text style={styles.label}>Almacenamiento (HDD, SSD o ambos)</Text>
                <View style={styles.storageChipsRow}>
                  <TouchableOpacity
                    style={[
                      styles.storageChipBtn,
                      hasHdd && styles.storageChipBtnActive,
                    ]}
                    onPress={handleToggleHdd}
                    activeOpacity={0.8}
                  >
                    {hasHdd && <Check size={14} color={MARCONA_COLORS.white} />}
                    <Text
                      style={[
                        styles.storageChipText,
                        hasHdd && styles.storageChipTextActive,
                      ]}
                    >
                      HDD
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.storageChipBtn,
                      hasSsd && styles.storageChipBtnActive,
                    ]}
                    onPress={handleToggleSsd}
                    activeOpacity={0.8}
                  >
                    {hasSsd && <Check size={14} color={MARCONA_COLORS.white} />}
                    <Text
                      style={[
                        styles.storageChipText,
                        hasSsd && styles.storageChipTextActive,
                      ]}
                    >
                      SSD
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* 4A. Capacidad HDD (si HDD está activo) */}
              {hasHdd && (
                <View style={hasSsd ? styles.cpuFieldGroup : styles.cpuFieldGroupLast}>
                  <Text style={styles.label}>Capacidad HDD (Opcional)</Text>
                  <TouchableOpacity
                    style={styles.cpuSelectorBtn}
                    onPress={() => setComputoModalField('capacidad_hdd')}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.cpuSelectorText,
                        !capacidadHdd && styles.cpuSelectorPlaceholder,
                      ]}
                      numberOfLines={1}
                    >
                      {capacidadHdd || 'Seleccionar Capacidad HDD (500GB / 1TB / 2TB)'}
                    </Text>
                    <ChevronDown size={16} color={MARCONA_COLORS.slate500} />
                  </TouchableOpacity>
                </View>
              )}

              {/* 4B. Capacidad SSD (si SSD está activo) */}
              {hasSsd && (
                <View style={styles.cpuFieldGroupLast}>
                  <Text style={styles.label}>Capacidad SSD (Opcional)</Text>
                  <TouchableOpacity
                    style={styles.cpuSelectorBtn}
                    onPress={() => setComputoModalField('capacidad_ssd')}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.cpuSelectorText,
                        !capacidadSsd && styles.cpuSelectorPlaceholder,
                      ]}
                      numberOfLines={1}
                    >
                      {capacidadSsd || 'Seleccionar Capacidad SSD (250GB / 500GB / 1TB)'}
                    </Text>
                    <ChevronDown size={16} color={MARCONA_COLORS.slate500} />
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}

          {/* Marca */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Marca (Opcional)</Text>
            <TextInput
              style={styles.input}
              placeholder="HP, Dell... (Opcional)"
              placeholderTextColor={MARCONA_COLORS.slate400}
              value={marca}
              onChangeText={setMarca}
            />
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

          {/* Paso 1: Gerencia / Órgano Principal */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Gerencia / Órgano Principal (Opcional)</Text>
            <TouchableOpacity
              style={styles.selectorBtn}
              onPress={() => {
                setGerenciaModalVisible(true);
                loadRelacionesFresh();
              }}
              activeOpacity={0.8}
            >
              <View style={styles.selectorLeft}>
                <Building size={16} color={MARCONA_COLORS.slate500} />
                <Text style={styles.selectorText} numberOfLines={1}>
                  {selectedGerencia || 'Sin especificar'}
                </Text>
              </View>
              <ChevronDown size={16} color={MARCONA_COLORS.slate500} />
            </TouchableOpacity>
          </View>

          {/* Paso 2: Subgerencia / Oficina */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Subgerencia / Oficina (Opcional)</Text>
            {subunidadesActuales.length === 1 ? (
              <View style={styles.singleDespachoBox}>
                <View style={styles.singleDespachoRow}>
                  <Building size={16} color={MARCONA_COLORS.green} />
                  <Text style={styles.singleDespachoText} numberOfLines={1}>
                    {subunidadesActuales[0].nombre} ({subunidadesActuales[0].sigla})
                  </Text>
                </View>
                <Text style={styles.singleDespachoHint}>
                  Despacho único seleccionado automáticamente · Sigla: {subunidadesActuales[0].sigla}
                </Text>
              </View>
            ) : (
              <TouchableOpacity
                style={[
                  styles.selectorBtn,
                  subunidadesActuales.length === 0 && styles.selectorBtnDisabled,
                ]}
                onPress={() => {
                  if (subunidadesActuales.length > 0) {
                    setSubgerenciaModalVisible(true);
                  }
                }}
                disabled={subunidadesActuales.length === 0}
                activeOpacity={0.8}
              >
                <View style={styles.selectorLeft}>
                  <Building size={16} color={MARCONA_COLORS.slate500} />
                  <Text style={styles.selectorText} numberOfLines={1}>
                    {selectedOficina && selectedOficina.subgerencia
                      ? `${selectedOficina.subgerencia} (${selectedOficina.sigla})`
                      : selectedOficina
                      ? `Despacho Principal (${selectedOficina.sigla})`
                      : 'Seleccionar Subgerencia / Oficina'}
                  </Text>
                </View>
                <ChevronDown size={16} color={MARCONA_COLORS.slate500} />
              </TouchableOpacity>
            )}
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

      {/* Modal Categoría Principal */}
      <Modal visible={categoriaModalVisible} transparent animationType="slide">
        <SafeAreaView style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Categoría Principal</Text>
              <TouchableOpacity
                onPress={() => setCategoriaModalVisible(false)}
                style={styles.modalCloseBtn}
              >
                <X size={20} color={MARCONA_COLORS.slate500} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalScroll}>
              <TouchableOpacity
                style={styles.modalItem}
                onPress={() => handleSelectCategoria('')}
                activeOpacity={0.7}
              >
                <Text style={styles.modalItemUnassigned}>Sin especificar (limpiar)</Text>
              </TouchableOpacity>
              {CATEGORIAS_PRINCIPALES.map((c) => {
                const isSelected = categoria === c;
                const subs = getSubcategorias(c);
                return (
                  <TouchableOpacity
                    key={c}
                    style={[styles.modalItem, isSelected && styles.modalItemSelected]}
                    onPress={() => handleSelectCategoria(c)}
                    activeOpacity={0.7}
                  >
                    <View style={styles.modalItemContent}>
                      <Text style={[styles.modalItemName, isSelected && styles.modalItemNameActive]}>
                        {c}
                      </Text>
                      <Text style={styles.modalItemCount}>
                        {subs.length === 1 ? '1 subcategoría' : `${subs.length} subcategorías`}
                      </Text>
                    </View>
                    {isSelected && <Check size={18} color={MARCONA_COLORS.red} />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </SafeAreaView>
      </Modal>

      {/* Modal Subcategoría */}
      <Modal visible={subcategoriaModalVisible} transparent animationType="slide">
        <SafeAreaView style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeaderRow}>
              <View style={styles.modalHeaderTitleBox}>
                <Text style={styles.modalTitle} numberOfLines={1}>
                  Subcategoría
                </Text>
                <Text style={styles.modalSubtitle} numberOfLines={1}>
                  {categoria}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setSubcategoriaModalVisible(false)}
                style={styles.modalCloseBtn}
              >
                <X size={20} color={MARCONA_COLORS.slate500} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalScroll}>
              <TouchableOpacity
                style={styles.modalItem}
                onPress={() => handleSelectSubcategoria('')}
                activeOpacity={0.7}
              >
                <Text style={styles.modalItemUnassigned}>Sin especificar (limpiar)</Text>
              </TouchableOpacity>
              {subcategoriasActuales.map((s) => {
                const isSelected = subcategoria === s;
                return (
                  <TouchableOpacity
                    key={s}
                    style={[styles.modalItem, isSelected && styles.modalItemSelected]}
                    onPress={() => handleSelectSubcategoria(s)}
                    activeOpacity={0.7}
                  >
                    <View style={styles.modalItemContent}>
                      <Text style={[styles.modalItemName, isSelected && styles.modalItemNameActive]}>
                        {s}
                      </Text>
                    </View>
                    {isSelected && <Check size={18} color={MARCONA_COLORS.red} />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </SafeAreaView>
      </Modal>

      {/* Modal Selector de Especificaciones Técnicas (CPU / Laptop / All-in-One) */}
      <Modal visible={computoModalField !== null} transparent animationType="slide">
        <SafeAreaView style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeaderRow}>
              <View style={styles.modalHeaderTitleBox}>
                <Text style={styles.modalTitle} numberOfLines={1}>
                  {computoModalField === 'procesador'
                    ? 'Procesador'
                    : computoModalField === 'memoria_ram'
                    ? 'Memoria RAM'
                    : computoModalField === 'capacidad_hdd'
                    ? 'Capacidad HDD'
                    : 'Capacidad SSD'}
                </Text>
                <Text style={styles.modalSubtitle} numberOfLines={1}>
                  Especificaciones Técnicas (CPU / Laptop / All-in-One)
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setComputoModalField(null)}
                style={styles.modalCloseBtn}
              >
                <X size={20} color={MARCONA_COLORS.slate500} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalScroll}>
              <TouchableOpacity
                style={styles.modalItem}
                onPress={() => handleSelectComputoOption('')}
                activeOpacity={0.7}
              >
                <Text style={styles.modalItemUnassigned}>Sin especificar (limpiar)</Text>
              </TouchableOpacity>
              {(computoModalField === 'procesador'
                ? CPU_PROCESADORES
                : computoModalField === 'memoria_ram'
                ? CPU_MEMORIAS_RAM
                : computoModalField === 'capacidad_hdd'
                ? CPU_ALMACENAMIENTO_CATALOGO.HDD
                : CPU_ALMACENAMIENTO_CATALOGO.SSD
              ).map((option) => {
                const currentVal =
                  computoModalField === 'procesador'
                    ? procesador
                    : computoModalField === 'memoria_ram'
                    ? memoriaRam
                    : computoModalField === 'capacidad_hdd'
                    ? capacidadHdd
                    : capacidadSsd;
                const isSelected = currentVal === option;
                const displayLabel =
                  computoModalField === 'procesador' ? `Intel Core ${option}` : option;
                return (
                  <TouchableOpacity
                    key={option}
                    style={[styles.modalItem, isSelected && styles.modalItemSelected]}
                    onPress={() => handleSelectComputoOption(option)}
                    activeOpacity={0.7}
                  >
                    <View style={styles.modalItemContent}>
                      <Text
                        style={[
                          styles.modalItemName,
                          isSelected && styles.modalItemNameActive,
                        ]}
                      >
                        {displayLabel}
                      </Text>
                    </View>
                    {isSelected && <Check size={18} color={MARCONA_COLORS.red} />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </SafeAreaView>
      </Modal>

      {/* Modal Paso 1: Gerencia / Órgano Principal */}
      <Modal visible={gerenciaModalVisible} transparent animationType="slide">
        <SafeAreaView style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Gerencia / Órgano Principal</Text>
              <TouchableOpacity
                onPress={() => {
                  setGerenciaModalVisible(false);
                  setGerenciaSearchQuery('');
                }}
                style={styles.modalCloseBtn}
              >
                <X size={20} color={MARCONA_COLORS.slate500} />
              </TouchableOpacity>
            </View>

            {/* Barra de búsqueda de Gerencias */}
            <View style={styles.modalSearchBox}>
              <Search size={16} color={MARCONA_COLORS.slate400} />
              <TextInput
                style={styles.modalSearchInput}
                placeholder="Buscar gerencia u órgano..."
                placeholderTextColor={MARCONA_COLORS.slate400}
                value={gerenciaSearchQuery}
                onChangeText={setGerenciaSearchQuery}
                clearButtonMode="while-editing"
              />
            </View>

            <ScrollView style={styles.modalScroll}>
              <TouchableOpacity
                style={styles.modalItem}
                onPress={() => {
                  setSelectedGerencia('');
                  setSelectedOficina(null);
                  setGerenciaModalVisible(false);
                  setGerenciaSearchQuery('');
                }}
                activeOpacity={0.7}
              >
                <Text style={styles.modalItemUnassigned}>Sin oficina asignada (limpiar)</Text>
              </TouchableOpacity>
              {filteredGerencias.map((g) => {
                const subs = gerenciasMap.get(g) || [];
                const isSelected = selectedGerencia === g;
                return (
                  <TouchableOpacity
                    key={g}
                    style={[styles.modalItem, isSelected && styles.modalItemSelected]}
                    onPress={() => handleSelectGerencia(g)}
                    activeOpacity={0.7}
                  >
                    <View style={styles.modalItemContent}>
                      <Text style={[styles.modalItemName, isSelected && styles.modalItemNameActive]}>
                        {g}
                      </Text>
                      <Text style={styles.modalItemCount}>
                        {subs.length === 1 ? '1 unidad (despacho único)' : `${subs.length} subunidades`}
                      </Text>
                    </View>
                    {isSelected && <Check size={18} color={MARCONA_COLORS.red} />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </SafeAreaView>
      </Modal>

      {/* Modal Paso 2: Subgerencia / Oficina */}
      <Modal visible={subgerenciaModalVisible} transparent animationType="slide">
        <SafeAreaView style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeaderRow}>
              <View style={styles.modalHeaderTitleBox}>
                <Text style={styles.modalTitle} numberOfLines={1}>
                  Subgerencias / Oficinas
                </Text>
                <Text style={styles.modalSubtitle} numberOfLines={1}>
                  {selectedGerencia}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setSubgerenciaModalVisible(false)}
                style={styles.modalCloseBtn}
              >
                <X size={20} color={MARCONA_COLORS.slate500} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll}>
              {subunidadesActuales.map((sub) => {
                const isSelected = selectedOficina?.id === sub.id;
                const isMain = !sub.subgerencia || sub.subgerencia.trim() === '' || sub.nombre === sub.gerencia;
                const title = isMain
                  ? `Despacho Principal (${sub.gerencia || sub.nombre})`
                  : sub.subgerencia || sub.nombre;
                return (
                  <TouchableOpacity
                    key={sub.id}
                    style={[styles.modalItem, isSelected && styles.modalItemSelected]}
                    onPress={() => handleSelectSubgerencia(sub)}
                    activeOpacity={0.7}
                  >
                    <View style={styles.modalItemContent}>
                      <Text style={[styles.modalItemName, isSelected && styles.modalItemNameActive]}>
                        {title}
                      </Text>
                      <Text style={styles.modalItemSigla}>{sub.sigla}</Text>
                    </View>
                    {isSelected && <Check size={18} color={MARCONA_COLORS.red} />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </SafeAreaView>
      </Modal>

      {/* Modal Trabajador */}
      <Modal visible={trabajadorModalVisible} transparent animationType="slide">
        <SafeAreaView style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Seleccionar Responsable</Text>
              <TouchableOpacity
                onPress={() => setTrabajadorModalVisible(false)}
                style={styles.modalCloseBtn}
              >
                <X size={20} color={MARCONA_COLORS.slate500} />
              </TouchableOpacity>
            </View>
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
              {trabajadoresDisponibles.map((t) => {
                const isSelected = selectedTrabajador?.id === t.id;
                return (
                  <TouchableOpacity
                    key={t.id}
                    style={[styles.modalItem, isSelected && styles.modalItemSelected]}
                    onPress={() => {
                      setSelectedTrabajador(t);
                      setTrabajadorModalVisible(false);
                    }}
                  >
                    <View style={styles.modalItemContent}>
                      <Text style={[styles.modalItemName, isSelected && styles.modalItemNameActive]}>
                        {t.nombre_completo}
                      </Text>
                      <Text style={styles.modalItemSubtitle}>{t.cargo}</Text>
                    </View>
                    {isSelected && <Check size={18} color={MARCONA_COLORS.red} />}
                  </TouchableOpacity>
                );
              })}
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
  singleDespachoBox: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  singleDespachoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  singleDespachoText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#065F46',
    flex: 1,
  },
  singleDespachoHint: {
    fontSize: 11,
    color: '#059669',
    marginTop: 3,
    fontWeight: '500',
  },
  selectorBtnDisabled: {
    backgroundColor: MARCONA_COLORS.slate100,
    borderColor: MARCONA_COLORS.slate200,
    opacity: 0.6,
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
    maxHeight: '75%',
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalHeaderTitleBox: {
    flex: 1,
    marginRight: 8,
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: MARCONA_COLORS.slate900,
    marginBottom: 4,
  },
  modalSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: MARCONA_COLORS.slate500,
    marginTop: 2,
    marginBottom: 4,
  },
  modalSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MARCONA_COLORS.slate100,
    borderRadius: 10,
    paddingHorizontal: 10,
    marginBottom: 12,
    height: 40,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
  },
  modalSearchInput: {
    flex: 1,
    fontSize: 13,
    color: MARCONA_COLORS.slate900,
    marginLeft: 8,
    paddingVertical: 0,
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
  modalItemSelected: {
    backgroundColor: 'rgba(197, 26, 44, 0.04)',
    borderRadius: 8,
  },
  modalItemContent: {
    flex: 1,
    marginRight: 8,
  },
  modalItemName: {
    fontSize: 13,
    fontWeight: '700',
    color: MARCONA_COLORS.slate800,
  },
  modalItemNameActive: {
    color: MARCONA_COLORS.red,
  },
  modalItemSigla: {
    fontSize: 12,
    fontWeight: '700',
    color: MARCONA_COLORS.blue,
  },
  modalItemCount: {
    fontSize: 11,
    color: MARCONA_COLORS.slate400,
    marginTop: 2,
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
  cpuSection: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
  },
  cpuHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 10,
  },
  cpuIconBox: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cpuHeaderTexts: {
    flex: 1,
  },
  cpuSectionTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#1E3A8A',
  },
  cpuSectionSubtitle: {
    fontSize: 10.5,
    color: '#1D4ED8',
    marginTop: 1,
  },
  cpuFieldGroup: {
    marginBottom: 12,
  },
  cpuFieldGroupLast: {
    marginBottom: 0,
  },
  cpuSelectorBtn: {
    backgroundColor: MARCONA_COLORS.white,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginTop: 5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cpuSelectorText: {
    fontSize: 13,
    fontWeight: '700',
    color: MARCONA_COLORS.slate800,
    flex: 1,
    marginRight: 8,
  },
  cpuSelectorPlaceholder: {
    fontWeight: '500',
    color: MARCONA_COLORS.slate400,
  },
  textareaInput: {
    minHeight: 78,
    paddingTop: 10,
  },
  storageChipsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  storageChipBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 11,
    backgroundColor: MARCONA_COLORS.white,
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
  },
  storageChipBtnActive: {
    backgroundColor: MARCONA_COLORS.blue,
    borderColor: MARCONA_COLORS.blue,
  },
  storageChipText: {
    fontSize: 13,
    fontWeight: '800',
    color: MARCONA_COLORS.slate700,
  },
  storageChipTextActive: {
    color: MARCONA_COLORS.white,
  },
});
