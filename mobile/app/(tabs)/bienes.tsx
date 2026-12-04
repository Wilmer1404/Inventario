import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Search, ChevronDown, Building, PackageOpen, Plus, Printer } from 'lucide-react-native';
import apiClient from '../../src/services/apiClient';
import { BienThumbnail } from '../../src/components/BienThumbnail';
import { Bien, Oficina, EstadoInventario } from '../../src/types';
import { MARCONA_COLORS } from '../../src/theme/styles';
import { dataCache, CACHE_KEYS, DEFAULT_TTLS } from '../../src/store/dataCache';

export default function BienesScreen() {
  const router = useRouter();

  const [bienes, setBienes] = useState<Bien[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);

  // Filtros
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [estadoFilter, setEstadoFilter] = useState<'TODOS' | EstadoInventario>('TODOS');
  const [onlyPendingReprint, setOnlyPendingReprint] = useState(false);
  const [pendientesReimpresionCount, setPendientesReimpresionCount] = useState(0);
  const [selectedOficina, setSelectedOficina] = useState<Oficina | null>(null);
  const [oficinas, setOficinas] = useState<Oficina[]>([]);
  const [oficinaModalVisible, setOficinaModalVisible] = useState(false);

  // 300ms Debounce en la barra de búsqueda
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSearchChange = (text: string) => {
    setSearchInput(text);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      setDebouncedSearch(text);
      setPage(1);
    }, 300);
  };

  // Cargar oficinas con SWR y revalidación obligatoria
  const loadOficinasFresh = useCallback(async () => {
    try {
      const cached = await dataCache.get<Oficina[]>(CACHE_KEYS.OFICINAS);
      if (cached?.data) {
        setOficinas(cached.data);
      }
      const res = await apiClient.get('/oficinas', { params: { _t: Date.now() } });
      if (res.data.success) {
        const fresh: Oficina[] = Array.isArray(res.data.data) ? res.data.data : [];
        setOficinas(fresh);
        dataCache.set(CACHE_KEYS.OFICINAS, fresh, DEFAULT_TTLS.OFICINAS);
        if (selectedOficina && !fresh.some((o) => o.id === selectedOficina.id)) {
          setSelectedOficina(null);
        }
      }
    } catch {
      // Ignorar error
    }
  }, [selectedOficina]);

  useEffect(() => {
    loadOficinasFresh();
  }, [loadOficinasFresh]);

  const fetchBienes = useCallback(
    async (targetPage = 1, append = false) => {
      const isFirstPage = targetPage === 1;

      // Caché instantáneo en primera carga sin filtros (SWR sin bloqueo de revalidación)
      if (
        isFirstPage &&
        !debouncedSearch &&
        !selectedOficina &&
        estadoFilter === 'TODOS' &&
        !onlyPendingReprint &&
        !append
      ) {
        const cached = await dataCache.get<{ items: Bien[]; total: number }>(CACHE_KEYS.BIENES);
        if (cached?.data) {
          setBienes(cached.data.items);
          setTotalCount(cached.data.total);
          setLoading(false);
        }
      }

      try {
        if (isFirstPage) {
          if (bienes.length === 0) setLoading(true);
        } else {
          setLoadingMore(true);
        }

        const params: any = {
          page: targetPage,
          per_page: 25,
          _t: Date.now(),
        };

        if (debouncedSearch.trim()) {
          params.search = debouncedSearch.trim();
        }

        if (selectedOficina) {
          params.oficina_id = selectedOficina.id;
        }

        if (estadoFilter !== 'TODOS') {
          params.estado_inventario = estadoFilter;
        }

        if (onlyPendingReprint) {
          params.requiere_reimpresion = 1;
        }

        const res = await apiClient.get('/bienes', { params });
        if (res.data.success) {
          const items: Bien[] = Array.isArray(res.data.data?.items) ? res.data.data.items : [];
          const total: number =
            res.data.data?.pagination?.total ?? items.length;
          if (typeof res.data.data?.pendientes_reimpresion_count === 'number') {
            setPendientesReimpresionCount(res.data.data.pendientes_reimpresion_count);
          }

          if (append) {
            setBienes((prev) => [...prev, ...items]);
          } else {
            setBienes(items);
            // Guardar en caché si es listado base (incluso si está vacío)
            if (!debouncedSearch && !selectedOficina && estadoFilter === 'TODOS' && !onlyPendingReprint) {
              dataCache.set(CACHE_KEYS.BIENES, { items, total }, DEFAULT_TTLS.BIENES);
            }
          }

          setTotalCount(total);
          setHasMore(items.length >= 25);
          setPage(targetPage);
        }
      } catch {
        // Manejo silencioso tolerante a fallos
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [debouncedSearch, selectedOficina, estadoFilter, onlyPendingReprint, bienes.length]
  );

  useEffect(() => {
    fetchBienes(1, false);
  }, [debouncedSearch, selectedOficina, estadoFilter, onlyPendingReprint]);

  useFocusEffect(
    useCallback(() => {
      loadOficinasFresh();
      fetchBienes(1, false);
    }, [loadOficinasFresh, fetchBienes])
  );

  const handleEndReached = () => {
    if (!loading && !loadingMore && hasMore) {
      fetchBienes(page + 1, true);
    }
  };

  const renderItem = ({ item }: { item: Bien }) => {
    const estado = item.estado_inventario_actual || 'PENDIENTE';

    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => router.push(`/bien/${encodeURIComponent(item.codigo_qr)}`)}
        activeOpacity={0.85}
      >
        {/* Cabecera Tarjeta: QR + badge Reimprimir a la izquierda, Badge estado a la derecha */}
        <View style={styles.cardHeader}>
          <View style={styles.cardHeaderLeft}>
            <Text style={styles.qrBadge}>{item.codigo_qr}</Text>
            {Boolean(item.requiere_reimpresion) && (
              <View style={styles.reprintBadge}>
                <Printer size={10} color="#B45309" />
                <Text style={styles.reprintBadgeText}>Reimprimir</Text>
              </View>
            )}
          </View>

          <View
            style={[
              styles.statusBadge,
              estado === 'INVENTARIADO'
                ? styles.badgeInventariado
                : estado === 'FALTANTE'
                ? styles.badgeFaltante
                : styles.badgePendiente,
            ]}
          >
            <Text
              style={[
                styles.statusBadgeText,
                estado === 'INVENTARIADO'
                  ? { color: MARCONA_COLORS.green }
                  : estado === 'FALTANTE'
                  ? { color: MARCONA_COLORS.red }
                  : { color: MARCONA_COLORS.gold },
              ]}
            >
              {estado === 'INVENTARIADO'
                ? 'Inventariado'
                : estado === 'FALTANTE'
                ? 'Faltante'
                : 'Pendiente'}
            </Text>
          </View>
        </View>

        {/* Fila Contenido: Miniatura + Nombre y Subtítulo */}
        <View style={styles.cardBody}>
          <BienThumbnail
            fotoUrl={item.foto_url}
            categoria={item.categoria}
            size={52}
          />

          <View style={styles.cardTexts}>
            <Text style={styles.cardTitle} numberOfLines={1}>
              {item.nombre || item.subcategoria || item.categoria || 'Bien patrimonial'}
            </Text>
            <Text style={styles.cardSubtitle} numberOfLines={1}>
              {item.trabajador?.nombre_completo || 'Sin responsable'} ·{' '}
              {item.oficina?.sigla || item.oficina?.nombre || 'General'}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Header Superior */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle}>Catálogo de Bienes</Text>
          <Text style={styles.countBadge}>{totalCount} totales</Text>
        </View>

        <TouchableOpacity
          style={styles.nuevoBtn}
          onPress={() => router.push('/bien/nuevo')}
          activeOpacity={0.85}
        >
          <Plus size={15} color="#FFFFFF" />
          <Text style={styles.nuevoBtnText}>+ Nuevo</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.container}>
        {/* Barra de Búsqueda de Altura 44px con Debounce de 300ms */}
        <View style={styles.searchBar}>
          <Search size={18} color={MARCONA_COLORS.slate500} />
          <TextInput
            style={styles.searchInput}
            placeholder="Buscar por QR, serie, marca o trabajador..."
            placeholderTextColor={MARCONA_COLORS.slate400}
            value={searchInput}
            onChangeText={handleSearchChange}
            returnKeyType="search"
          />
        </View>

        {/* Chips Horizontales de Estado con Scroll */}
        <View style={styles.chipsContainer}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsScroll}
          >
            {(['TODOS', 'INVENTARIADO', 'PENDIENTE', 'FALTANTE'] as const).map((est) => {
              const isActive = estadoFilter === est;
              return (
                <TouchableOpacity
                  key={est}
                  style={[
                    styles.chip,
                    isActive ? styles.chipActive : styles.chipInactive,
                  ]}
                  onPress={() => {
                    setEstadoFilter(est);
                    setPage(1);
                  }}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.chipText,
                      isActive ? styles.chipTextActive : styles.chipTextInactive,
                    ]}
                  >
                    {est === 'TODOS'
                      ? 'Todos'
                      : est === 'INVENTARIADO'
                      ? 'Inventariados'
                      : est === 'PENDIENTE'
                      ? 'Pendientes'
                      : 'Faltantes'}
                  </Text>
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity
              style={[
                styles.chip,
                onlyPendingReprint ? styles.chipReprintActive : styles.chipReprintInactive,
              ]}
              onPress={() => {
                setOnlyPendingReprint((prev) => !prev);
                setPage(1);
              }}
              activeOpacity={0.8}
            >
              <View style={styles.chipReprintRow}>
                <Printer
                  size={12}
                  color={onlyPendingReprint ? '#FFFFFF' : '#B45309'}
                />
                <Text
                  style={[
                    styles.chipText,
                    onlyPendingReprint
                      ? styles.chipTextActive
                      : styles.chipReprintTextInactive,
                  ]}
                >
                  {pendientesReimpresionCount > 0
                    ? `Pendientes de reimprimir (${pendientesReimpresionCount})`
                    : 'Pendientes de reimprimir'}
                </Text>
              </View>
            </TouchableOpacity>
          </ScrollView>
        </View>

        {/* Fila Selector Desplegable de Oficina */}
        <View style={styles.officeSelectorRow}>
          <View style={styles.officeSelectorLeft}>
            <Building size={15} color={MARCONA_COLORS.slate500} />
            <Text style={styles.officeSelectorLabel}>Oficina:</Text>
            <Text style={styles.officeSelectorValue} numberOfLines={1}>
              {selectedOficina ? selectedOficina.nombre : 'Todas las oficinas'}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.filterBtn}
            onPress={() => {
              setOficinaModalVisible(true);
              loadOficinasFresh();
            }}
            activeOpacity={0.7}
          >
            <Text style={styles.filterBtnText}>Filtrar</Text>
            <ChevronDown size={14} color={MARCONA_COLORS.blue} />
          </TouchableOpacity>
        </View>

        {/* Listado Principal de Bienes Optimizado */}
        {loading && bienes.length === 0 ? (
          <View style={styles.skeletonList}>
            {[1, 2, 3, 4, 5].map((i) => (
              <View key={i} style={styles.skeletonCard}>
                <View style={styles.skeletonHeaderRow}>
                  <View style={[styles.skeletonBlock, { width: 90, height: 18 }]} />
                  <View style={[styles.skeletonBlock, { width: 75, height: 18, borderRadius: 999 }]} />
                </View>
                <View style={styles.skeletonBodyRow}>
                  <View style={[styles.skeletonBlock, { width: 52, height: 52, borderRadius: 12 }]} />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <View style={[styles.skeletonBlock, { width: '80%', height: 14, marginBottom: 8 }]} />
                    <View style={[styles.skeletonBlock, { width: '55%', height: 12 }]} />
                  </View>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <FlatList
            data={bienes}
            keyExtractor={(item) => item.id.toString()}
            renderItem={renderItem}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.listContent}
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={5}
            removeClippedSubviews={Platform.OS === 'android'}
            onEndReached={handleEndReached}
            onEndReachedThreshold={0.4}
            ListFooterComponent={
              loadingMore ? (
                <View style={{ paddingVertical: 14, alignItems: 'center' }}>
                  <ActivityIndicator size="small" color={MARCONA_COLORS.red} />
                </View>
              ) : undefined
            }
            ListEmptyComponent={
              <View style={styles.emptyCard}>
                <PackageOpen size={48} color={MARCONA_COLORS.slate400} />
                <Text style={styles.emptyTitle}>Sin resultados</Text>
                <Text style={styles.emptyText}>
                  No se encontraron bienes con los filtros seleccionados.
                </Text>
              </View>
            }
          />
        )}
      </View>

      {/* Modal Desplegable de Oficinas */}
      <Modal
        visible={oficinaModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setOficinaModalVisible(false)}
      >
        <SafeAreaView style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalSheetHeader}>
              <Text style={styles.modalSheetTitle}>Filtrar por Oficina</Text>
              <TouchableOpacity onPress={() => setOficinaModalVisible(false)}>
                <Text style={styles.modalSheetClose}>Cerrar</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              <TouchableOpacity
                style={[
                  styles.officeOption,
                  !selectedOficina && styles.officeOptionActive,
                ]}
                onPress={() => {
                  setSelectedOficina(null);
                  setOficinaModalVisible(false);
                  setPage(1);
                }}
              >
                <Text
                  style={[
                    styles.officeOptionText,
                    !selectedOficina && styles.officeOptionTextActive,
                  ]}
                >
                  Todas las oficinas
                </Text>
              </TouchableOpacity>

              {oficinas.map((of) => {
                const isSel = selectedOficina?.id === of.id;
                return (
                  <TouchableOpacity
                    key={of.id}
                    style={[
                      styles.officeOption,
                      isSel && styles.officeOptionActive,
                    ]}
                    onPress={() => {
                      setSelectedOficina(of);
                      setOficinaModalVisible(false);
                      setPage(1);
                    }}
                  >
                    <Text
                      style={[
                        styles.officeOptionText,
                        isSel && styles.officeOptionTextActive,
                      ]}
                    >
                      {of.nombre} ({of.sigla})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </SafeAreaView>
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
    paddingHorizontal: 20,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: MARCONA_COLORS.slate900,
  },
  countBadge: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 12,
    fontWeight: '700',
    color: MARCONA_COLORS.slate500,
    backgroundColor: MARCONA_COLORS.slate100,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  nuevoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MARCONA_COLORS.red,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    gap: 4,
    ...Platform.select({
      ios: {
        shadowColor: MARCONA_COLORS.red,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 3,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  nuevoBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  container: {
    flex: 1,
    padding: 16,
  },
  searchBar: {
    height: 44,
    backgroundColor: MARCONA_COLORS.white,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    borderRadius: 14,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    marginLeft: 10,
    fontSize: 13,
    color: MARCONA_COLORS.slate900,
  },
  chipsContainer: {
    marginBottom: 12,
  },
  chipsScroll: {
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  chipActive: {
    backgroundColor: MARCONA_COLORS.blue,
    borderColor: MARCONA_COLORS.blue,
  },
  chipInactive: {
    backgroundColor: MARCONA_COLORS.white,
    borderColor: MARCONA_COLORS.slate200,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  chipTextActive: {
    color: MARCONA_COLORS.white,
  },
  chipTextInactive: {
    color: MARCONA_COLORS.slate600,
  },
  officeSelectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: MARCONA_COLORS.white,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  officeSelectorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: 8,
  },
  officeSelectorLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: MARCONA_COLORS.slate700,
    marginLeft: 6,
  },
  officeSelectorValue: {
    fontSize: 12,
    color: MARCONA_COLORS.slate500,
    marginLeft: 6,
    flex: 1,
  },
  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: MARCONA_COLORS.slate100,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  filterBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: MARCONA_COLORS.blue,
    marginRight: 4,
  },
  listContent: {
    paddingBottom: 100,
  },
  card: {
    backgroundColor: MARCONA_COLORS.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    padding: 14,
    marginBottom: 10,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.04,
        shadowRadius: 3,
      },
      android: {
        elevation: 1,
      },
    }),
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  qrBadge: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 11,
    fontWeight: '700',
    color: MARCONA_COLORS.blue,
    backgroundColor: MARCONA_COLORS.blueSoft,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  badgeInventariado: {
    backgroundColor: '#DCFCE7',
    borderColor: '#BBF7D0',
  },
  badgeFaltante: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FECACA',
  },
  badgePendiente: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  cardBody: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardTexts: {
    flex: 1,
    marginLeft: 12,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: MARCONA_COLORS.slate900,
  },
  cardSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: MARCONA_COLORS.slate500,
    marginTop: 2,
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    backgroundColor: MARCONA_COLORS.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    marginTop: 16,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: MARCONA_COLORS.slate700,
    marginTop: 12,
  },
  emptyText: {
    fontSize: 12,
    color: MARCONA_COLORS.slate400,
    textAlign: 'center',
    marginTop: 4,
  },
  skeletonList: {
    paddingBottom: 24,
  },
  skeletonCard: {
    backgroundColor: MARCONA_COLORS.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: MARCONA_COLORS.slate200,
    padding: 14,
    marginBottom: 10,
  },
  skeletonHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  skeletonBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  skeletonBlock: {
    backgroundColor: MARCONA_COLORS.slate200,
    borderRadius: 6,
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
    maxHeight: '75%',
    padding: 20,
  },
  modalSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  modalSheetTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: MARCONA_COLORS.slate900,
  },
  modalSheetClose: {
    fontSize: 14,
    fontWeight: '700',
    color: MARCONA_COLORS.red,
  },
  modalScroll: {
    maxHeight: 320,
  },
  officeOption: {
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: MARCONA_COLORS.slate100,
    borderRadius: 10,
  },
  officeOptionActive: {
    backgroundColor: MARCONA_COLORS.blueSoft,
  },
  officeOptionText: {
    fontSize: 13,
    fontWeight: '600',
    color: MARCONA_COLORS.slate800,
  },
  officeOptionTextActive: {
    color: MARCONA_COLORS.blue,
    fontWeight: '800',
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    flexWrap: 'wrap',
  },
  reprintBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  reprintBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#B45309',
  },
  chipReprintActive: {
    backgroundColor: '#D97706',
    borderColor: '#D97706',
  },
  chipReprintInactive: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FCD34D',
  },
  chipReprintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  chipReprintTextInactive: {
    color: '#B45309',
  },
});
