/**
 * Utilidad de compresión y redimensionado de imágenes en el cliente (navegador).
 * Utiliza HTML5 Canvas y APIs nativas sin dependencias externas.
 */

export interface CompressionResult {
  file: File;
  sizeKB: number;
  originalSizeKB: number;
  previewUrl: string;
}

export async function compressImageFile(
  file: File,
  maxDimension = 1024,
  quality = 0.65
): Promise<CompressionResult> {
  const originalSizeKB = Math.round((file.size / 1024) * 10) / 10;

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        let { width, height } = img;

        // Redimensionar proporcionalmente solo si excede maxDimension
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height / width) * maxDimension);
            width = maxDimension;
          } else {
            width = Math.round((width / height) * maxDimension);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo inicializar el contexto 2D del canvas.'));
          return;
        }

        // Rellenar fondo blanco (evita fondo negro si es PNG transparente)
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);

        // Dibujar imagen redimensionada
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Fallo al generar el archivo JPEG comprimido.'));
              return;
            }

            const cleanName = file.name.replace(/\.[^/.]+$/, '') + '.jpg';
            const compressedFile = new File([blob], cleanName, {
              type: 'image/jpeg',
              lastModified: Date.now(),
            });

            const sizeKB = Math.round((compressedFile.size / 1024) * 10) / 10;
            const previewUrl = URL.createObjectURL(compressedFile);

            resolve({
              file: compressedFile,
              sizeKB,
              originalSizeKB,
              previewUrl,
            });
          },
          'image/jpeg',
          quality
        );
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('No se pudo cargar la imagen para su procesamiento.'));
    };

    img.src = objectUrl;
  });
}
