export type ImageFormat = 'jpeg' | 'png' | 'webp';

export type ResizeMode = 'scale' | 'fixed' | 'crop';

export interface ProcessedImage {
  id: string;
  originalFile: File;
  originalUrl: string;
  originalSize: number;
  originalWidth: number;
  originalHeight: number;
  processedUrl: string | null;
  processedSize: number | null;
  processedWidth: number | null;
  processedHeight: number | null;
  format: ImageFormat;
  quality: number;
  resizeMode: ResizeMode;
  scale: number;
  targetWidth: number;
  targetHeight: number;
  progress: number;
  isProcessing: boolean;
  isProcessed: boolean;
  error: string | null;
}

export interface CompressionSettings {
  format: ImageFormat;
  quality: number;
  resizeMode: ResizeMode;
  scale: number;
  targetWidth: number;
  targetHeight: number;
}
