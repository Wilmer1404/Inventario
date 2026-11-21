import AsyncStorage from '@react-native-async-storage/async-storage';

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number; // in milliseconds
}

const STORAGE_PREFIX = '@marcona_cache:';

export const CACHE_KEYS = {
  DASHBOARD: 'dashboard',
  BIENES: 'bienes',
  OFICINAS: 'oficinas',
  TRABAJADORES: 'trabajadores',
};

export const DEFAULT_TTLS = {
  DASHBOARD: 10 * 1000, // 10 segundos
  BIENES: 15 * 1000, // 15 segundos
  OFICINAS: 20 * 1000, // 20 segundos
  TRABAJADORES: 20 * 1000, // 20 segundos
};

class DataCacheService {
  private memoryCache = new Map<string, CacheEntry<any>>();

  /**
   * Obtiene datos desde memoria o AsyncStorage.
   * Retorna los datos inmediatamente si existen (incluso para stale-while-revalidate).
   */
  async get<T>(key: string): Promise<{ data: T; isStale: boolean } | null> {
    const now = Date.now();

    // 1. Verificar memoria
    const memEntry = this.memoryCache.get(key);
    if (memEntry) {
      const isStale = now - memEntry.timestamp > memEntry.ttl;
      return { data: memEntry.data as T, isStale };
    }

    // 2. Fallback a AsyncStorage
    try {
      const raw = await AsyncStorage.getItem(STORAGE_PREFIX + key);
      if (raw) {
        const entry: CacheEntry<T> = JSON.parse(raw);
        this.memoryCache.set(key, entry);
        const isStale = now - entry.timestamp > entry.ttl;
        return { data: entry.data, isStale };
      }
    } catch {
      // Ignorar errores de I/O
    }

    return null;
  }

  /**
   * Guarda en memoria y de forma asíncrona en disco.
   */
  async set<T>(key: string, data: T, ttlMs: number = 60000): Promise<void> {
    const entry: CacheEntry<T> = {
      data,
      timestamp: Date.now(),
      ttl: ttlMs,
    };

    this.memoryCache.set(key, entry);

    try {
      await AsyncStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(entry));
    } catch {
      // Ignorar errores de I/O
    }
  }

  /**
   * Invalida una clave o claves que inicien con un prefijo.
   */
  async invalidate(keyOrPrefix: string): Promise<void> {
    // Memoria
    for (const k of this.memoryCache.keys()) {
      if (k === keyOrPrefix || k.startsWith(keyOrPrefix)) {
        this.memoryCache.delete(k);
      }
    }

    // Disco
    try {
      const allKeys = await AsyncStorage.getAllKeys();
      const targetKeys = allKeys.filter(
        (k) =>
          k === STORAGE_PREFIX + keyOrPrefix ||
          k.startsWith(STORAGE_PREFIX + keyOrPrefix)
      );
      if (targetKeys.length > 0) {
        await AsyncStorage.multiRemove(targetKeys);
      }
    } catch {
      // Ignorar
    }
  }

  /**
   * Limpia toda la caché del sistema.
   */
  async clearAll(): Promise<void> {
    this.memoryCache.clear();
    try {
      const allKeys = await AsyncStorage.getAllKeys();
      const cacheKeys = allKeys.filter((k) => k.startsWith(STORAGE_PREFIX));
      if (cacheKeys.length > 0) {
        await AsyncStorage.multiRemove(cacheKeys);
      }
    } catch {
      // Ignorar
    }
  }
}

export const dataCache = new DataCacheService();

/**
 * Función global para vaciar la memoria y AsyncStorage de toda la caché.
 */
export const clearAllCache = async (): Promise<void> => {
  await dataCache.clearAll();
};
