import { ImageFormat, ResizeMode } from '../types';

interface CompressionOptions {
  format: ImageFormat;
  quality: number;
  resizeMode: ResizeMode;
  scale: number;
  targetWidth: number;
  targetHeight: number;
}

interface CompressionResult {
  url: string;
  size: number;
  width: number;
  height: number;
}

export const compressImage = (
  image: HTMLImageElement,
  options: CompressionOptions,
  onProgress?: (progress: number) => void
): Promise<CompressionResult> => {
  return new Promise((resolve, reject) => {
    try {
      const { format, quality, resizeMode, scale, targetWidth, targetHeight } = options;
      
      let finalWidth = image.width;
      let finalHeight = image.height;
      
      onProgress?.(10);
      
      switch (resizeMode) {
        case 'scale':
          finalWidth = Math.round(image.width * scale);
          finalHeight = Math.round(image.height * scale);
          break;
        case 'fixed':
          if (targetWidth > 0 && targetHeight > 0) {
            const ratio = Math.min(targetWidth / image.width, targetHeight / image.height);
            finalWidth = Math.round(image.width * ratio);
            finalHeight = Math.round(image.height * ratio);
          } else if (targetWidth > 0) {
            const ratio = targetWidth / image.width;
            finalWidth = targetWidth;
            finalHeight = Math.round(image.height * ratio);
          } else if (targetHeight > 0) {
            const ratio = targetHeight / image.height;
            finalHeight = targetHeight;
            finalWidth = Math.round(image.width * ratio);
          }
          break;
        case 'crop':
          if (targetWidth > 0 && targetHeight > 0) {
            finalWidth = targetWidth;
            finalHeight = targetHeight;
          }
          break;
      }
      
      onProgress?.(30);
      
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      
      if (!ctx) {
        reject(new Error('无法获取 Canvas 上下文'));
        return;
      }
      
      canvas.width = finalWidth;
      canvas.height = finalHeight;
      
      if (resizeMode === 'crop' && targetWidth > 0 && targetHeight > 0) {
        const sourceRatio = image.width / image.height;
        const targetRatio = targetWidth / targetHeight;
        
        let sourceWidth = image.width;
        let sourceHeight = image.height;
        let sourceX = 0;
        let sourceY = 0;
        
        if (sourceRatio > targetRatio) {
          sourceWidth = image.height * targetRatio;
          sourceX = (image.width - sourceWidth) / 2;
        } else {
          sourceHeight = image.width / targetRatio;
          sourceY = (image.height - sourceHeight) / 2;
        }
        
        ctx.drawImage(
          image,
          sourceX, sourceY, sourceWidth, sourceHeight,
          0, 0, finalWidth, finalHeight
        );
      } else {
        ctx.drawImage(image, 0, 0, finalWidth, finalHeight);
      }
      
      onProgress?.(60);
      
      const mimeType = getMimeType(format);
      const qualityValue = format === 'png' ? undefined : quality;
      
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('图片压缩失败'));
            return;
          }
          
          onProgress?.(90);
          
          const url = URL.createObjectURL(blob);
          resolve({
            url,
            size: blob.size,
            width: finalWidth,
            height: finalHeight,
          });
        },
        mimeType,
        qualityValue
      );
    } catch (error) {
      reject(error);
    }
  });
};

const getMimeType = (format: ImageFormat): string => {
  switch (format) {
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    default:
      return 'image/jpeg';
  }
};

export const loadImage = (url: string): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片加载失败'));
    img.src = url;
  });
};

export const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

export const getFileExtension = (filename: string): string => {
  const parts = filename.split('.');
  return parts.length > 1 ? parts[parts.length - 1].toLowerCase() : '';
};

export const getFilenameWithoutExtension = (filename: string): string => {
  const lastDotIndex = filename.lastIndexOf('.');
  return lastDotIndex !== -1 ? filename.substring(0, lastDotIndex) : filename;
};
