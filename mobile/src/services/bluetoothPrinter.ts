import { NativeModules, PermissionsAndroid, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import UPNG from 'upng-js';
import type {
  BluetoothDevice,
  BluetoothEventSubscription,
  BluetoothNativeDevice,
} from 'react-native-bluetooth-classic';

type RNBluetoothClassicModule = typeof import('react-native-bluetooth-classic').default;

// Claves de almacenamiento persistente
const STORAGE_PRINTER_KEY = '@marcona_printer:preferred';
const STORAGE_POLARITY_KEY = '@marcona_printer:invert_polarity';
const STORAGE_OFFSET_X_KEY = '@marcona_printer:offset_x_mm';
const STORAGE_OFFSET_Y_KEY = '@marcona_printer:offset_y_mm';
const STORAGE_ROTATE_180_KEY = '@marcona_printer:rotate_180';

export type PrinterTransport = 'classic' | 'ble';

export interface SavedPrinter {
  id: string;
  name: string;
  transport: PrinterTransport;
}

export interface DiscoveredPrinter extends SavedPrinter {
  bonded?: boolean;
}

export const PRIORITY_PRINTER_REGEX = /xp-|p323|5e29|xprinter|printer|bt-/i;

export function isLikelyThermalPrinter(name: string): boolean {
  return PRIORITY_PRINTER_REGEX.test(name);
}

export function sortDiscoveredPrinters<T extends { name: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const prioA = isLikelyThermalPrinter(a.name);
    const prioB = isLikelyThermalPrinter(b.name);
    if (prioA && !prioB) return -1;
    if (!prioA && prioB) return 1;
    return a.name.localeCompare(b.name);
  });
}

// -------------------------------------------------------------
// HELPERS BASE64 <-> UINT8ARRAY (100% HERMES SEGURO, SIN BUFFER)
// -------------------------------------------------------------
const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let result = '';
  const len = bytes.length;
  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < len ? bytes[i + 1] : 0;
    const b2 = i + 2 < len ? bytes[i + 2] : 0;

    const n = (b0 << 16) | (b1 << 8) | b2;

    result += B64_CHARS[(n >> 18) & 63];
    result += B64_CHARS[(n >> 12) & 63];
    result += i + 1 < len ? B64_CHARS[(n >> 6) & 63] : '=';
    result += i + 2 < len ? B64_CHARS[n & 63] : '=';
  }
  return result;
}

export function base64ToUint8Array(base64Str: string): Uint8Array {
  // Limpiar encabezados data:image/png;base64,... y espacios
  const clean = base64Str.replace(/^data:image\/[a-z]+;base64,/, '').replace(/[^A-Za-z0-9+/=]/g, '');
  const len = clean.length;
  if (len === 0) return new Uint8Array(0);

  let bufferLength = Math.floor((len * 3) / 4);
  if (clean.charAt(len - 1) === '=') bufferLength--;
  if (clean.charAt(len - 2) === '=') bufferLength--;

  const bytes = new Uint8Array(bufferLength);
  let p = 0;
  for (let i = 0; i < len; i += 4) {
    const enc1 = B64_CHARS.indexOf(clean.charAt(i));
    const enc2 = B64_CHARS.indexOf(clean.charAt(i + 1));
    const enc3 = B64_CHARS.indexOf(clean.charAt(i + 2));
    const enc4 = B64_CHARS.indexOf(clean.charAt(i + 3));

    const chr1 = (enc1 << 2) | (enc2 >> 4);
    const chr2 = ((enc2 & 15) << 4) | (enc3 >> 2);
    const chr3 = ((enc3 & 3) << 6) | enc4;

    if (p < bufferLength) bytes[p++] = chr1;
    if (enc3 !== -1 && clean.charAt(i + 2) !== '=' && p < bufferLength) bytes[p++] = chr2;
    if (enc4 !== -1 && clean.charAt(i + 3) !== '=' && p < bufferLength) bytes[p++] = chr3;
  }
  return bytes;
}

export function stringToUint8Array(str: string): Uint8Array {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    bytes[i] = str.charCodeAt(i) & 0xff;
  }
  return bytes;
}

// -------------------------------------------------------------
// CARGA SEGURA DE MÓDULOS NATIVOS (BLUETOOTH CLÁSICO SPP + BLE)
// -------------------------------------------------------------
let classicChecked = false;
let classicAvailable = false;
let classicModuleRef: RNBluetoothClassicModule | null = null;

export function isClassicBluetoothAvailable(): boolean {
  if (Platform.OS !== 'android') return false;
  if (classicChecked) return classicAvailable;
  try {
    if (!NativeModules?.RNBluetoothClassic) {
      classicAvailable = false;
      classicChecked = true;
      return false;
    }
    const mod = require('react-native-bluetooth-classic');
    const classic: RNBluetoothClassicModule | undefined = mod?.default ?? mod;
    if (
      classic &&
      typeof classic.getBondedDevices === 'function' &&
      typeof classic.connectToDevice === 'function' &&
      typeof classic.writeToDevice === 'function'
    ) {
      classicModuleRef = classic;
      classicAvailable = true;
    } else {
      classicAvailable = false;
    }
  } catch {
    classicAvailable = false;
  }
  classicChecked = true;
  return classicAvailable;
}

function getClassicBluetooth(): RNBluetoothClassicModule {
  if (!isClassicBluetoothAvailable() || !classicModuleRef) {
    throw new Error(
      'La impresión por Bluetooth Clásico requiere el APK instalado en Android. En Expo Go use la opción "Imprimir / PDF".'
    );
  }
  return classicModuleRef;
}

let bleManagerInstance: any = null;
let bleChecked = false;
let bleAvailable = false;

export function isBleBluetoothAvailable(): boolean {
  if (bleChecked) return bleAvailable;
  try {
    const plx = require('react-native-ble-plx');
    if (plx && plx.BleManager) {
      bleAvailable = true;
    } else {
      bleAvailable = false;
    }
  } catch {
    bleAvailable = false;
  }
  bleChecked = true;
  return bleAvailable;
}

export function isBluetoothNativeAvailable(): boolean {
  return isClassicBluetoothAvailable() || isBleBluetoothAvailable();
}

export function getBleManager(): any {
  if (!isBleBluetoothAvailable()) {
    throw new Error(
      'La impresión Bluetooth directa requiere el APK instalado en el dispositivo. En Expo Go use la opción "Imprimir / PDF".'
    );
  }
  if (!bleManagerInstance) {
    const { BleManager } = require('react-native-ble-plx');
    bleManagerInstance = new BleManager();
  }
  return bleManagerInstance;
}

// -------------------------------------------------------------
// PERMISOS EN TIEMPO DE EJECUCIÓN (ANDROID 12+ / ANDROID < 12)
// -------------------------------------------------------------
export async function requestBluetoothPermissions(): Promise<boolean> {
  if (Platform.OS === 'ios') {
    return true;
  }

  if (Platform.OS === 'android') {
    const apiLevel = Number(Platform.Version);
    if (apiLevel >= 31) {
      // Android 12+ (API 31+)
      const results = await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
      ]);
      const scanOk =
        results[PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN] ===
        PermissionsAndroid.RESULTS.GRANTED;
      const connOk =
        results[PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT] ===
        PermissionsAndroid.RESULTS.GRANTED;
      return scanOk && connOk;
    } else {
      // Android 6 - 11
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        {
          title: 'Permiso de ubicación para Bluetooth',
          message:
            'Android requiere acceso de ubicación para detectar impresoras térmicas Bluetooth cercanas.',
          buttonPositive: 'Aceptar',
        }
      );
      return granted === PermissionsAndroid.RESULTS.GRANTED;
    }
  }

  return true;
}

// -------------------------------------------------------------
// PERSISTENCIA DE IMPRESORA PREFERIDA Y CONFIGURACIÓN
// -------------------------------------------------------------
export async function getSavedPrinter(): Promise<SavedPrinter | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_PRINTER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.id !== 'string' || typeof parsed.name !== 'string') {
      return null;
    }
    const transport: PrinterTransport =
      parsed.transport === 'classic' || parsed.transport === 'ble'
        ? parsed.transport
        : 'ble';
    return {
      id: parsed.id,
      name: parsed.name,
      transport,
    };
  } catch {
    return null;
  }
}

export async function savePrinter(printer: SavedPrinter): Promise<void> {
  const normalized: SavedPrinter = {
    id: printer.id,
    name: printer.name,
    transport: printer.transport === 'classic' ? 'classic' : 'ble',
  };
  await AsyncStorage.setItem(STORAGE_PRINTER_KEY, JSON.stringify(normalized));
}

export async function removeSavedPrinter(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_PRINTER_KEY);
}

export async function getInvertPolarity(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_POLARITY_KEY);
    return raw === 'true';
  } catch {
    return false;
  }
}

export async function setInvertPolarity(invert: boolean): Promise<void> {
  await AsyncStorage.setItem(STORAGE_POLARITY_KEY, invert ? 'true' : 'false');
}

export async function getPrinterOffsetXMm(): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_OFFSET_X_KEY);
    if (raw !== null) {
      const parsed = parseFloat(raw);
      if (!isNaN(parsed)) {
        return Math.max(-15, Math.min(15, parsed));
      }
    }
    return 0;
  } catch {
    return 0;
  }
}

export async function setPrinterOffsetXMm(val: number): Promise<void> {
  const clamped = Math.max(-15, Math.min(15, val));
  await AsyncStorage.setItem(STORAGE_OFFSET_X_KEY, String(clamped));
}

export async function getPrinterOffsetYMm(): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_OFFSET_Y_KEY);
    if (raw !== null) {
      const parsed = parseFloat(raw);
      if (!isNaN(parsed)) {
        return Math.max(-6, Math.min(6, parsed));
      }
    }
    return 0;
  } catch {
    return 0;
  }
}

export async function setPrinterOffsetYMm(val: number): Promise<void> {
  const clamped = Math.max(-6, Math.min(6, val));
  await AsyncStorage.setItem(STORAGE_OFFSET_Y_KEY, String(clamped));
}

export async function getRotate180Preference(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_ROTATE_180_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

export async function setRotate180Preference(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(STORAGE_ROTATE_180_KEY, enabled ? 'true' : 'false');
}

// -------------------------------------------------------------
// BLUETOOTH CLÁSICO (RFCOMM / SPP — PRINCIPAL EN ANDROID)
// -------------------------------------------------------------
function mapClassicDevice(
  device: BluetoothDevice | BluetoothNativeDevice,
  bonded?: boolean
): DiscoveredPrinter | null {
  const id = (device.address || device.id || '').trim();
  if (!id) return null;
  const name = (device.name || id).trim();
  return {
    id,
    name,
    transport: 'classic',
    bonded: bonded ?? Boolean(device.bonded),
  };
}

export async function getBondedClassicPrinters(): Promise<DiscoveredPrinter[]> {
  const classic = getClassicBluetooth();

  const permOk = await requestBluetoothPermissions();
  if (!permOk) {
    throw new Error('Permisos Bluetooth denegados por el sistema.');
  }

  const enabled = await classic.isBluetoothEnabled();
  if (!enabled) {
    throw new Error('Activa el Bluetooth del teléfono e intenta nuevamente.');
  }

  const bondedDevices = await classic.getBondedDevices();
  const dedupMap = new Map<string, DiscoveredPrinter>();

  for (const device of bondedDevices) {
    const mapped = mapClassicDevice(device, true);
    if (!mapped) continue;
    const key = mapped.id.toUpperCase();
    if (!dedupMap.has(key)) {
      dedupMap.set(key, mapped);
    }
  }

  return sortDiscoveredPrinters(Array.from(dedupMap.values()));
}

export async function cancelClassicDiscovery(): Promise<void> {
  if (!isClassicBluetoothAvailable() || !classicModuleRef) return;
  try {
    await classicModuleRef.cancelDiscovery();
  } catch {
    // Ignorar si no había descubrimiento activo
  }
}

export async function discoverClassicPrinters(
  timeoutMs: number = 8000,
  onDeviceFound?: (device: DiscoveredPrinter) => void
): Promise<DiscoveredPrinter[]> {
  const classic = getClassicBluetooth();

  const permOk = await requestBluetoothPermissions();
  if (!permOk) {
    throw new Error('Permisos Bluetooth denegados por el sistema.');
  }

  const enabled = await classic.isBluetoothEnabled();
  if (!enabled) {
    throw new Error('Activa el Bluetooth del teléfono e intenta nuevamente.');
  }

  const foundMap = new Map<string, DiscoveredPrinter>();
  let subscription: BluetoothEventSubscription | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const registerDevice = (rawDevice: BluetoothDevice | BluetoothNativeDevice) => {
    const mapped = mapClassicDevice(rawDevice);
    if (!mapped) return;
    const key = mapped.id.toUpperCase();
    if (!foundMap.has(key)) {
      foundMap.set(key, mapped);
      onDeviceFound?.(mapped);
    }
  };

  try {
    try {
      subscription = classic.onDeviceDiscovered((event) => {
        if (event?.device) {
          registerDevice(event.device);
        }
      });
    } catch {
      subscription = null;
    }

    timer = setTimeout(() => {
      classic.cancelDiscovery().catch(() => {});
    }, timeoutMs);

    const discovered = await classic.startDiscovery();
    if (Array.isArray(discovered)) {
      for (const dev of discovered) {
        registerDevice(dev);
      }
    }
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
    if (subscription) {
      try {
        subscription.remove();
      } catch {
        // Ignorar
      }
    }
    try {
      await classic.cancelDiscovery();
    } catch {
      // Ignorar si ya fue cancelado
    }
  }

  return sortDiscoveredPrinters(Array.from(foundMap.values()));
}

export async function sendTsplClassic(
  address: string,
  payload: Uint8Array,
  onProgress?: (message: string) => void
): Promise<void> {
  const classic = getClassicBluetooth();

  const permOk = await requestBluetoothPermissions();
  if (!permOk) {
    throw new Error('Permisos Bluetooth denegados por el sistema.');
  }

  const enabled = await classic.isBluetoothEnabled();
  if (!enabled) {
    throw new Error('Activa el Bluetooth del teléfono e intenta nuevamente.');
  }

  onProgress?.('Conectando por Bluetooth Clásico...');

  try {
    let connected = false;
    try {
      connected = await classic.isDeviceConnected(address);
    } catch {
      connected = false;
    }

    if (!connected) {
      await classic.connectToDevice(address, { delimiter: '\n' });
    }

    onProgress?.('Transmitiendo etiqueta...');

    const chunkSize = 512;
    const totalBytes = payload.length;

    for (let offset = 0; offset < totalBytes; offset += chunkSize) {
      const end = Math.min(offset + chunkSize, totalBytes);
      const chunk = payload.subarray(offset, end);
      const chunkBase64 = uint8ArrayToBase64(chunk);

      const written = await classic.writeToDevice(address, chunkBase64, 'base64');
      if (written === false) {
        throw new Error('La impresora no confirmó la escritura de datos.');
      }

      await new Promise((r) => setTimeout(r, 25));
    }

    onProgress?.('Finalizando impresión...');
    await new Promise((r) => setTimeout(r, 300));
  } catch (err: any) {
    throw new Error(
      err?.message || 'Error al comunicarse con la impresora por Bluetooth Clásico.'
    );
  } finally {
    try {
      const stillConnected = await classic.isDeviceConnected(address);
      if (stillConnected) {
        await classic.disconnectFromDevice(address);
      }
    } catch {
      // Ignorar si la impresora ya cerró el socket
    }
  }
}

// -------------------------------------------------------------
// ESCANEO DE DISPOSITIVOS BLE
// -------------------------------------------------------------
export async function scanPrinters(
  onDeviceFound: (device: DiscoveredPrinter) => void,
  durationMs: number = 8000
): Promise<() => void> {
  const permOk = await requestBluetoothPermissions();
  if (!permOk) {
    throw new Error('Permisos Bluetooth denegados por el sistema.');
  }

  const manager = getBleManager();
  const seenIds = new Set<string>();

  // Verificar estado del adaptador Bluetooth
  const state = await manager.state();
  if (state !== 'PoweredOn') {
    throw new Error('Activa el Bluetooth del teléfono e intenta nuevamente.');
  }

  manager.startDeviceScan(
    null,
    { allowDuplicates: false },
    (error: any, device: any) => {
      if (error) {
        return;
      }
      if (!device) return;

      const deviceId = (device.id || '').trim();
      const deviceName = (device.name || device.localName || '').trim();
      const normalizedKey = deviceId.toUpperCase();

      if (deviceId && deviceName && !seenIds.has(normalizedKey)) {
        seenIds.add(normalizedKey);
        onDeviceFound({
          id: deviceId,
          name: deviceName,
          transport: 'ble',
        });
      }
    }
  );

  let stopped = false;
  const stopScan = () => {
    if (stopped) return;
    stopped = true;
    try {
      manager.stopDeviceScan();
    } catch {
      // Ignorar
    }
  };

  setTimeout(stopScan, durationMs);
  return stopScan;
}

// -------------------------------------------------------------
// CONVERSIÓN PNG BASE64 -> TRAMA TSPL BITMAP 50 × 30 mm (400 × 240)
// -------------------------------------------------------------
export function buildTsplFromPngBase64(
  pngBase64: string,
  options?: {
    invertPolarity?: boolean;
    density?: number;
    offsetXMm?: number;
    offsetYMm?: number;
    rotate180?: boolean;
  }
): Uint8Array {
  const invert = options?.invertPolarity ?? false;
  const density = options?.density ?? 8;
  const offsetXMm = Math.max(-15, Math.min(15, options?.offsetXMm ?? 0));
  const offsetYMm = Math.max(-6, Math.min(6, options?.offsetYMm ?? 0));
  const rotate180 = options?.rotate180 ?? true;

  // 1. Decodificar PNG usando UPNG (JS puro)
  const rawBytes = base64ToUint8Array(pngBase64);
  const img = UPNG.decode(rawBytes.buffer as ArrayBuffer);
  const rgbaFrames = UPNG.toRGBA8(img);
  if (!rgbaFrames || rgbaFrames.length === 0) {
    throw new Error('No se pudo decodificar el formato PNG de la etiqueta.');
  }
  const rgba = new Uint8Array(rgbaFrames[0]);

  const srcWidth = img.width;
  const srcHeight = img.height;

  // 2. Dimensiones exactas 203 DPI para 50 mm × 30 mm (8 dots/mm)
  const targetWidth = 400; // 50 mm * 8 dots/mm = 400 dots
  const targetHeight = 240; // 30 mm * 8 dots/mm = 240 dots
  const bytesPerRow = targetWidth / 8; // 50 bytes por fila

  // 3. Crear buffer de bitmap empaquetado (12,000 bytes)
  const bitmapBytes = new Uint8Array(bytesPerRow * targetHeight);
  // En TSPL estándar modo 0: bit 1 = blanco, bit 0 = negro
  if (!invert) {
    bitmapBytes.fill(0xff);
  } else {
    bitmapBytes.fill(0x00);
  }

  // 4. Remuestreo, rotación 180° opcional (pura, sin espejo) y binarización
  for (let y = 0; y < targetHeight; y++) {
    const rawSrcY = Math.min(srcHeight - 1, Math.floor((y / targetHeight) * srcHeight));
    const srcY = rotate180 ? srcHeight - 1 - rawSrcY : rawSrcY;
    const rowOffset = y * bytesPerRow;

    for (let x = 0; x < targetWidth; x++) {
      const rawSrcX = Math.min(srcWidth - 1, Math.floor((x / targetWidth) * srcWidth));
      const srcX = rotate180 ? srcWidth - 1 - rawSrcX : rawSrcX;
      const pixelIdx = (srcY * srcWidth + srcX) * 4;

      const r = rgba[pixelIdx];
      const g = rgba[pixelIdx + 1];
      const b = rgba[pixelIdx + 2];
      const a = rgba[pixelIdx + 3];

      let isBlack = false;
      if (a >= 60) {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        isBlack = lum < 175;
      }

      if (isBlack) {
        const byteIdx = rowOffset + (x >> 3);
        const bitIdx = 7 - (x & 7);

        if (!invert) {
          // bit 0 = negro
          bitmapBytes[byteIdx] &= ~(1 << bitIdx);
        } else {
          // bit 1 = negro
          bitmapBytes[byteIdx] |= (1 << bitIdx);
        }
      }
    }
  }

  // 5. Ensamblar trama TSPL completa con compensación de cabezal (203 DPI: 8 dots/mm)
  // En impresoras con cabezal de 72 mm (como XP-P323B) con etiqueta de 50 mm centrada:
  // offsetXMm = +11 desplaza la referencia 88 dots a la derecha, centrando la impresión en el rollo.
  const dotsX = Math.round(offsetXMm * 8);
  const dotsY = Math.round(offsetYMm * 8);
  const refX = Math.max(0, dotsX);
  const refY = Math.max(0, dotsY);
  const shiftCmd = dotsY < 0 ? `SHIFT ${dotsY}\r\n` : '';
  const sizeWidth = Math.max(50, Math.min(72, Math.round(50 + Math.max(0, offsetXMm))));

  const headerStr =
    `SIZE ${sizeWidth} mm,30 mm\r\n` +
    `GAP 2 mm,0 mm\r\n` +
    `DIRECTION 1,0\r\n` +
    `REFERENCE ${refX},${refY}\r\n` +
    shiftCmd +
    `DENSITY ${density}\r\n` +
    `CLS\r\n` +
    `BITMAP 0,0,${bytesPerRow},${targetHeight},0,`;

  const footerStr = `\r\nPRINT 1,1\r\n`;

  const headerBytes = stringToUint8Array(headerStr);
  const footerBytes = stringToUint8Array(footerStr);

  const totalLength = headerBytes.length + bitmapBytes.length + footerBytes.length;
  const tsplPayload = new Uint8Array(totalLength);

  tsplPayload.set(headerBytes, 0);
  tsplPayload.set(bitmapBytes, headerBytes.length);
  tsplPayload.set(footerBytes, headerBytes.length + bitmapBytes.length);

  return tsplPayload;
}

// -------------------------------------------------------------
// BÚSQUEDA DE CARACTERÍSTICA ESCRIBIBLE BLE
// -------------------------------------------------------------
const KNOWN_PRINTER_SERVICES = [
  '18f0', // Standard Bluetooth Printing
  '49535343', // ISSC Transparent
  'ffe0', // Common thermal
  'e7810a71', // Xprinter custom
];

async function discoverWritableCharacteristic(device: any): Promise<{
  serviceUUID: string;
  characteristicUUID: string;
  isWithoutResponse: boolean;
}> {
  const services = await device.services();

  // 1. Buscar entre servicios estándar de impresoras térmicas
  for (const s of services) {
    const sUuidLower = s.uuid.toLowerCase();
    const isKnownService = KNOWN_PRINTER_SERVICES.some((k) => sUuidLower.includes(k));

    const characteristics = await s.characteristics();
    for (const c of characteristics) {
      if (c.isWritableWithoutResponse || c.isWritableWithResponse) {
        if (
          isKnownService ||
          c.uuid.toLowerCase().includes('2af1') ||
          c.uuid.toLowerCase().includes('ffe1')
        ) {
          return {
            serviceUUID: s.uuid,
            characteristicUUID: c.uuid,
            isWithoutResponse: Boolean(c.isWritableWithoutResponse),
          };
        }
      }
    }
  }

  // 2. Respaldo: primera característica escribible disponible en el dispositivo
  for (const s of services) {
    const characteristics = await s.characteristics();
    for (const c of characteristics) {
      if (c.isWritableWithoutResponse || c.isWritableWithResponse) {
        return {
          serviceUUID: s.uuid,
          characteristicUUID: c.uuid,
          isWithoutResponse: Boolean(c.isWritableWithoutResponse),
        };
      }
    }
  }

  throw new Error('No se encontró un canal de escritura compatible en la impresora.');
}

// -------------------------------------------------------------
// ENVÍO DE DATOS TSPL POR BLOQUES (BLE CHUNKING)
// -------------------------------------------------------------
async function sendTsplBle(
  printerId: string,
  tsplBytes: Uint8Array,
  onProgress?: (message: string) => void
): Promise<void> {
  const manager = getBleManager();

  onProgress?.('Conectando a impresora (BLE)...');
  let device: any = null;

  try {
    device = await manager.connectToDevice(printerId, { timeout: 12000 });

    if (Platform.OS === 'android') {
      try {
        await device.requestMTU(256);
      } catch {
        // Fallback MTU por defecto
      }
    }

    onProgress?.('Verificando canal de impresión...');
    await device.discoverAllServicesAndCharacteristics();

    const target = await discoverWritableCharacteristic(device);

    onProgress?.('Transmitiendo etiqueta...');

    // Chunk size seguro para evitar overflow en el buffer térmico
    const chunkSize = 120;
    const totalBytes = tsplBytes.length;

    for (let offset = 0; offset < totalBytes; offset += chunkSize) {
      const end = Math.min(offset + chunkSize, totalBytes);
      const chunk = tsplBytes.subarray(offset, end);
      const chunkB64 = uint8ArrayToBase64(chunk);

      if (target.isWithoutResponse) {
        try {
          await device.writeCharacteristicWithoutResponseForService(
            target.serviceUUID,
            target.characteristicUUID,
            chunkB64
          );
        } catch {
          await device.writeCharacteristicWithResponseForService(
            target.serviceUUID,
            target.characteristicUUID,
            chunkB64
          );
        }
      } else {
        await device.writeCharacteristicWithResponseForService(
          target.serviceUUID,
          target.characteristicUUID,
          chunkB64
        );
      }

      // Pausa obligatoria para no saturar el buffer serie de la XP-P323B
      await new Promise((r) => setTimeout(r, 18));
    }

    onProgress?.('Finalizando impresión...');
    // Pausa para asegurar recepción completa antes de cerrar conexión
    await new Promise((r) => setTimeout(r, 250));
  } catch (err: any) {
    throw new Error(err?.message || 'Error al comunicarse con la impresora Bluetooth.');
  } finally {
    if (device) {
      try {
        await device.cancelConnection();
      } catch {
        // Ignorar
      }
    }
  }
}

// -------------------------------------------------------------
// ENRUTAMIENTO AUTOMÁTICO (BLUETOOTH CLÁSICO SPP vs BLE)
// -------------------------------------------------------------
async function resolvePrinterTarget(
  printerOrId: SavedPrinter | string,
  transportOverride?: PrinterTransport
): Promise<{ id: string; transport: PrinterTransport }> {
  if (typeof printerOrId !== 'string') {
    return {
      id: printerOrId.id,
      transport: transportOverride ?? printerOrId.transport ?? 'ble',
    };
  }

  if (transportOverride) {
    return { id: printerOrId, transport: transportOverride };
  }

  const saved = await getSavedPrinter();
  if (saved && saved.id.toUpperCase() === printerOrId.toUpperCase()) {
    return { id: saved.id, transport: saved.transport };
  }

  return { id: printerOrId, transport: 'ble' };
}

export async function printTsplData(
  printerOrId: SavedPrinter | string,
  tsplBytes: Uint8Array,
  onProgress?: (message: string) => void,
  transportOverride?: PrinterTransport
): Promise<void> {
  const target = await resolvePrinterTarget(printerOrId, transportOverride);

  if (target.transport === 'classic') {
    await sendTsplClassic(target.id, tsplBytes, onProgress);
  } else {
    await sendTsplBle(target.id, tsplBytes, onProgress);
  }
}

export async function printPngLabelToSavedPrinter(
  pngBase64: string,
  onProgress?: (message: string) => void,
  printerOverride?: SavedPrinter,
  options?: { rotate180?: boolean }
): Promise<void> {
  const targetPrinter = printerOverride ?? (await getSavedPrinter());
  if (!targetPrinter) {
    throw new Error('No hay una impresora Bluetooth vinculada.');
  }

  onProgress?.('Generando trama TSPL (400×240)...');
  const [invertPolarity, offsetXMm, offsetYMm, savedRotate180] = await Promise.all([
    getInvertPolarity(),
    getPrinterOffsetXMm(),
    getPrinterOffsetYMm(),
    options?.rotate180 !== undefined
      ? Promise.resolve(options.rotate180)
      : getRotate180Preference(),
  ]);

  const tsplPayload = buildTsplFromPngBase64(pngBase64, {
    invertPolarity,
    offsetXMm,
    offsetYMm,
    rotate180: savedRotate180,
  });

  await printTsplData(targetPrinter, tsplPayload, onProgress);
}

// -------------------------------------------------------------
// IMPRESIÓN DE ETIQUETA DE PRUEBA (50 × 30 mm)
// -------------------------------------------------------------
export async function printTestLabelTspl(
  printerOrId: SavedPrinter | string,
  onProgress?: (msg: string) => void,
  calibration?: { offsetXMm?: number; offsetYMm?: number; rotate180?: boolean }
): Promise<void> {
  const offsetXMm =
    calibration?.offsetXMm !== undefined
      ? calibration.offsetXMm
      : await getPrinterOffsetXMm();
  const offsetYMm =
    calibration?.offsetYMm !== undefined
      ? calibration.offsetYMm
      : await getPrinterOffsetYMm();
  const rotate180 =
    calibration?.rotate180 !== undefined
      ? calibration.rotate180
      : await getRotate180Preference();

  const dotsX = Math.round(offsetXMm * 8);
  const dotsY = Math.round(offsetYMm * 8);
  const refX = Math.max(0, dotsX);
  const refY = Math.max(0, dotsY);
  const shiftCmd = dotsY < 0 ? `SHIFT ${dotsY}\r\n` : '';
  const sizeWidth = Math.max(50, Math.min(72, Math.round(50 + Math.max(0, offsetXMm))));
  const directionCmd = rotate180 ? `DIRECTION 0,0\r\n` : `DIRECTION 1,0\r\n`;

  const testTspl =
    `SIZE ${sizeWidth} mm,30 mm\r\n` +
    `GAP 2 mm,0 mm\r\n` +
    directionCmd +
    `REFERENCE ${refX},${refY}\r\n` +
    shiftCmd +
    `DENSITY 8\r\n` +
    `CLS\r\n` +
    `BOX 12,12,388,228,3\r\n` +
    `TEXT 200,32,"3",0,1,1,2,"MUNI MARCONA"\r\n` +
    `TEXT 200,74,"2",0,1,1,2,"TEST XP-P323B (TSPL)"\r\n` +
    `QRCODE 200,105,M,4,A,0,M2,S3,"XP-P323B-OK"\r\n` +
    `TEXT 200,195,"2",0,1,1,2,"CALIBRACION 50x30 OK"\r\n` +
    `PRINT 1,1\r\n`;

  const bytes = stringToUint8Array(testTspl);
  await printTsplData(printerOrId, bytes, onProgress);
}
