import { manipulateAsync, SaveFormat, Action } from 'expo-image-manipulator';
import apiClient from '../services/apiClient';

/**
 * Helper de compresión y redimensionado de imágenes móvil con expo-image-manipulator.
 * Redimensiona a un lado máximo de 1024px y codifica a JPEG con calidad 0.65 (~80-120 KB).
 */
export async function compressMobileImage(
  uri: string,
  width?: number,
  height?: number
): Promise<{ uri: string; sizeKB?: number }> {
  const actions: Action[] = [];
  const maxDim = 1024;

  if (width && height) {
    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        actions.push({ resize: { width: maxDim } });
      } else {
        actions.push({ resize: { height: maxDim } });
      }
    }
  } else {
    // Si no se conocen las dimensiones previas, limitamos el ancho máximo
    actions.push({ resize: { width: maxDim } });
  }

  const result = await manipulateAsync(
    uri,
    actions,
    {
      compress: 0.65,
      format: SaveFormat.JPEG,
    }
  );

  return {
    uri: result.uri,
  };
}

/**
 * Helper para subir la fotografía del bien a la API en multipart/form-data.
 * Previene que Axios serialice el FormData a JSON en React Native / iOS.
 */
export async function uploadBienFoto(bienId: number, imageUri: string) {
  const formData = new FormData();
  formData.append('foto', {
    uri: imageUri,
    name: 'bien.jpg',
    type: 'image/jpeg',
  } as any);

  return apiClient.post(`/bienes/${bienId}/foto`, formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    transformRequest: (data) => data,
  });
}
