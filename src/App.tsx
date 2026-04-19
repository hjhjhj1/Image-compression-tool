import React, { useState, useCallback, useRef, useEffect } from 'react';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { ProcessedImage, CompressionSettings, ImageFormat, ResizeMode } from './types';
import { compressImage, loadImage, formatFileSize, getFilenameWithoutExtension } from './utils/imageProcessor';

const defaultSettings: CompressionSettings = {
  format: 'jpeg',
  quality: 0.8,
  resizeMode: 'scale',
  scale: 1,
  targetWidth: 800,
  targetHeight: 600,
};

const App: React.FC = () => {
  const [images, setImages] = useState<ProcessedImage[]>([]);
  const [settings, setSettings] = useState<CompressionSettings>(defaultSettings);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessingAll, setIsProcessingAll] = useState(false);
  const [overallProgress, setOverallProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const processImage = useCallback(async (imageId: string, currentSettings: CompressionSettings) => {
    const image = images.find(img => img.id === imageId);
    if (!image || image.isProcessing) return;

    setImages(prev => prev.map(img => 
      img.id === imageId ? { ...img, isProcessing: true, progress: 0, error: null } : img
    ));

    try {
      const loadedImage = await loadImage(image.originalUrl);
      
      const result = await compressImage(loadedImage, {
        format: currentSettings.format,
        quality: currentSettings.quality,
        resizeMode: currentSettings.resizeMode,
        scale: currentSettings.scale,
        targetWidth: currentSettings.targetWidth,
        targetHeight: currentSettings.targetHeight,
      }, (progress) => {
        setImages(prev => prev.map(img => 
          img.id === imageId ? { ...img, progress } : img
        ));
      });

      setImages(prev => prev.map(img => 
        img.id === imageId ? {
          ...img,
          processedUrl: result.url,
          processedSize: result.size,
          processedWidth: result.width,
          processedHeight: result.height,
          format: currentSettings.format,
          quality: currentSettings.quality,
          resizeMode: currentSettings.resizeMode,
          scale: currentSettings.scale,
          targetWidth: currentSettings.targetWidth,
          targetHeight: currentSettings.targetHeight,
          progress: 100,
          isProcessing: false,
          isProcessed: true,
        } : img
      ));
    } catch (error) {
      setImages(prev => prev.map(img => 
        img.id === imageId ? { 
          ...img, 
          isProcessing: false, 
          error: error instanceof Error ? error.message : '处理失败' 
        } : img
      ));
    }
  }, [images]);

  const processAllImages = useCallback(async () => {
    const imagesToProcess = images.filter(img => !img.isProcessed || img.error);
    if (imagesToProcess.length === 0) return;

    setIsProcessingAll(true);
    setOverallProgress(0);

    for (let i = 0; i < imagesToProcess.length; i++) {
      await processImage(imagesToProcess[i].id, settings);
      setOverallProgress(((i + 1) / imagesToProcess.length) * 100);
    }

    setIsProcessingAll(false);
  }, [images, settings, processImage]);

  const handleFiles = useCallback((files: FileList | File[]) => {
    const fileArray = Array.from(files);
    const imageFiles = fileArray.filter(file => file.type.startsWith('image/'));

    const newImages: ProcessedImage[] = imageFiles.map(file => ({
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      originalFile: file,
      originalUrl: URL.createObjectURL(file),
      originalSize: file.size,
      originalWidth: 0,
      originalHeight: 0,
      processedUrl: null,
      processedSize: null,
      processedWidth: null,
      processedHeight: null,
      format: settings.format,
      quality: settings.quality,
      resizeMode: settings.resizeMode,
      scale: settings.scale,
      targetWidth: settings.targetWidth,
      targetHeight: settings.targetHeight,
      progress: 0,
      isProcessing: false,
      isProcessed: false,
      error: null,
    }));

    setImages(prev => [...prev, ...newImages]);

    newImages.forEach(async (img) => {
      try {
        const loadedImage = await loadImage(img.originalUrl);
        setImages(prev => prev.map(i => 
          i.id === img.id ? { 
            ...i, 
            originalWidth: loadedImage.width, 
            originalHeight: loadedImage.height 
          } : i
        ));
      } catch (error) {
        console.error('Failed to load image:', error);
      }
    });
  }, [settings]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  }, [handleFiles]);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      handleFiles(e.target.files);
    }
  }, [handleFiles]);

  const removeImage = useCallback((id: string) => {
    setImages(prev => {
      const img = prev.find(i => i.id === id);
      if (img) {
        URL.revokeObjectURL(img.originalUrl);
        if (img.processedUrl) {
          URL.revokeObjectURL(img.processedUrl);
        }
      }
      return prev.filter(i => i.id !== id);
    });
  }, []);

  const downloadSingle = useCallback((image: ProcessedImage) => {
    if (!image.processedUrl) return;
    
    const filename = `${getFilenameWithoutExtension(image.originalFile.name)}.${image.format}`;
    saveAs(image.processedUrl, filename);
  }, []);

  const downloadAll = useCallback(async () => {
    const processedImages = images.filter(img => img.isProcessed && img.processedUrl);
    if (processedImages.length === 0) return;

    if (processedImages.length === 1) {
      downloadSingle(processedImages[0]);
      return;
    }

    const zip = new JSZip();
    
    for (const img of processedImages) {
      const response = await fetch(img.processedUrl!);
      const blob = await response.blob();
      const filename = `${getFilenameWithoutExtension(img.originalFile.name)}.${img.format}`;
      zip.file(filename, blob);
    }

    const content = await zip.generateAsync({ type: 'blob' });
    saveAs(content, 'compressed-images.zip');
  }, [images, downloadSingle]);

  const updateSetting = useCallback(<K extends keyof CompressionSettings>(
    key: K, 
    value: CompressionSettings[K]
  ) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  }, []);

  const processedCount = images.filter(img => img.isProcessed).length;
  const totalSize = images.reduce((sum, img) => sum + img.originalSize, 0);
  const processedSize = images.reduce((sum, img) => sum + (img.processedSize || 0), 0);
  const savings = totalSize > 0 ? ((totalSize - processedSize) / totalSize * 100).toFixed(1) : '0';

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-7xl mx-auto">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-800 mb-2">图片压缩工具</h1>
          <p className="text-gray-600">纯前端处理，不上传服务器，保护您的隐私</p>
        </div>

        <div
          className={`border-2 border-dashed rounded-2xl p-12 text-center mb-8 transition-all ${
            isDragging 
              ? 'border-blue-500 bg-blue-50' 
              : 'border-gray-300 bg-white hover:border-blue-400'
          }`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => {
            if (fileInputRef.current) {
              fileInputRef.current.value = '';
              fileInputRef.current.click();
            }
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*"
            onChange={handleFileSelect}
            className="hidden"
          />
          <div className="flex flex-col items-center">
            <svg
              className={`w-16 h-16 mb-4 ${isDragging ? 'text-blue-500' : 'text-gray-400'}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
              />
            </svg>
            <p className="text-lg font-medium text-gray-700 mb-1">
              {isDragging ? '松开鼠标上传图片' : '拖拽图片到这里'}
            </p>
            <p className="text-gray-500 text-sm">或者点击选择文件（支持多选）</p>
            <p className="text-gray-400 text-xs mt-2">支持 JPEG、PNG、WebP 格式</p>
          </div>
        </div>

        {images.length > 0 && (
          <div className="bg-white rounded-2xl shadow-sm p-6 mb-8">
            <h2 className="text-xl font-semibold text-gray-800 mb-4">压缩设置</h2>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  输出格式
                </label>
                <select
                  value={settings.format}
                  onChange={(e) => updateSetting('format', e.target.value as ImageFormat)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="jpeg">JPEG</option>
                  <option value="png">PNG</option>
                  <option value="webp">WebP</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  压缩质量: {(settings.quality * 100).toFixed(0)}%
                </label>
                <input
                  type="range"
                  min="0.1"
                  max="1"
                  step="0.1"
                  value={settings.quality}
                  onChange={(e) => updateSetting('quality', parseFloat(e.target.value))}
                  className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  缩放模式
                </label>
                <select
                  value={settings.resizeMode}
                  onChange={(e) => updateSetting('resizeMode', e.target.value as ResizeMode)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="scale">按比例缩放</option>
                  <option value="fixed">固定宽高</option>
                  <option value="crop">裁剪</option>
                </select>
              </div>

              {settings.resizeMode === 'scale' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    缩放比例: {(settings.scale * 100).toFixed(0)}%
                  </label>
                  <input
                    type="range"
                    min="0.1"
                    max="2"
                    step="0.1"
                    value={settings.scale}
                    onChange={(e) => updateSetting('scale', parseFloat(e.target.value))}
                    className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                  />
                </div>
              )}

              {settings.resizeMode !== 'scale' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      目标宽度 (px)
                    </label>
                    <input
                      type="number"
                      value={settings.targetWidth}
                      onChange={(e) => updateSetting('targetWidth', parseInt(e.target.value) || 0)}
                      min="1"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      目标高度 (px)
                    </label>
                    <input
                      type="number"
                      value={settings.targetHeight}
                      onChange={(e) => updateSetting('targetHeight', parseInt(e.target.value) || 0)}
                      min="1"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="mt-6 flex flex-wrap gap-4">
              <button
                onClick={processAllImages}
                disabled={isProcessingAll || images.every(img => img.isProcessed && !img.error)}
                className={`px-6 py-3 rounded-lg font-medium transition-colors ${
                  isProcessingAll 
                    ? 'bg-gray-400 cursor-not-allowed text-white' 
                    : 'bg-blue-600 hover:bg-blue-700 text-white'
                }`}
              >
                {isProcessingAll ? '处理中...' : '开始处理'}
              </button>
              
              {processedCount > 0 && (
                <button
                  onClick={downloadAll}
                  className="px-6 py-3 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium transition-colors"
                >
                  {processedCount === 1 ? '下载图片' : `打包下载 ${processedCount} 张`}
                </button>
              )}

              <button
                onClick={() => setImages([])}
                className="px-6 py-3 bg-red-500 hover:bg-red-600 text-white rounded-lg font-medium transition-colors"
              >
                清空所有
              </button>
            </div>

            {isProcessingAll && (
              <div className="mt-4">
                <div className="flex justify-between text-sm text-gray-600 mb-1">
                  <span>总体进度</span>
                  <span>{overallProgress.toFixed(0)}%</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-3">
                  <div
                    className="bg-blue-600 h-3 rounded-full transition-all duration-300"
                    style={{ width: `${overallProgress}%` }}
                  />
                </div>
              </div>
            )}

            {processedCount > 0 && (
              <div className="mt-4 p-4 bg-gray-50 rounded-lg">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
                  <div>
                    <p className="text-sm text-gray-500">处理数量</p>
                    <p className="text-xl font-semibold text-gray-800">{processedCount}/{images.length}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">原图大小</p>
                    <p className="text-xl font-semibold text-gray-800">{formatFileSize(totalSize)}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">压缩后大小</p>
                    <p className="text-xl font-semibold text-gray-800">{formatFileSize(processedSize)}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">节省空间</p>
                    <p className="text-xl font-semibold text-green-600">{savings}%</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {images.length > 0 && (
          <div className="space-y-6">
            <h2 className="text-xl font-semibold text-gray-800">图片列表</h2>
            
            {images.map((image) => (
              <div key={image.id} className="bg-white rounded-2xl shadow-sm overflow-hidden">
                <div className="flex items-center justify-between p-4 border-b border-gray-100">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-gray-100 rounded-lg overflow-hidden flex-shrink-0">
                      <img
                        src={image.originalUrl}
                        alt={image.originalFile.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div>
                      <p className="font-medium text-gray-800 truncate max-w-xs">
                        {image.originalFile.name}
                      </p>
                      <p className="text-sm text-gray-500">
                        原图: {formatFileSize(image.originalSize)}
                        {image.originalWidth > 0 && ` (${image.originalWidth}x${image.originalHeight})`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {image.isProcessed && image.processedSize && (
                      <span className="px-3 py-1 bg-green-100 text-green-700 rounded-full text-sm font-medium">
                        节省 {(((image.originalSize - image.processedSize) / image.originalSize) * 100).toFixed(1)}%
                      </span>
                    )}
                    {image.error && (
                      <span className="px-3 py-1 bg-red-100 text-red-700 rounded-full text-sm font-medium">
                        处理失败
                      </span>
                    )}
                    <button
                      onClick={() => removeImage(image.id)}
                      className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                </div>

                {image.isProcessing && (
                  <div className="p-4">
                    <div className="flex justify-between text-sm text-gray-600 mb-1">
                      <span>处理进度</span>
                      <span>{image.progress.toFixed(0)}%</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                        style={{ width: `${image.progress}%` }}
                      />
                    </div>
                  </div>
                )}

                {!image.isProcessing && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4">
                    <div>
                      <p className="text-sm font-medium text-gray-700 mb-2">原图</p>
                      <div className="relative bg-gray-100 rounded-lg overflow-hidden" style={{ paddingTop: '60%' }}>
                        <img
                          src={image.originalUrl}
                          alt="原图"
                          className="absolute top-0 left-0 w-full h-full object-contain"
                        />
                      </div>
                      <p className="text-xs text-gray-500 mt-1">
                        {formatFileSize(image.originalSize)}
                        {image.originalWidth > 0 && ` | ${image.originalWidth}x${image.originalHeight}`}
                      </p>
                    </div>

                    <div>
                      <p className="text-sm font-medium text-gray-700 mb-2">
                        {image.isProcessed ? '压缩后' : '等待处理'}
                      </p>
                      {image.isProcessed && image.processedUrl ? (
                        <>
                          <div className="relative bg-gray-100 rounded-lg overflow-hidden" style={{ paddingTop: '60%' }}>
                            <img
                              src={image.processedUrl}
                              alt="压缩后"
                              className="absolute top-0 left-0 w-full h-full object-contain"
                            />
                          </div>
                          <div className="flex items-center justify-between mt-1">
                            <p className="text-xs text-gray-500">
                              {image.processedSize && formatFileSize(image.processedSize)}
                              {image.processedWidth && ` | ${image.processedWidth}x${image.processedHeight}`}
                              {` | ${image.format.toUpperCase()}`}
                            </p>
                            <button
                              onClick={() => downloadSingle(image)}
                              className="text-xs text-blue-600 hover:text-blue-800 font-medium"
                            >
                              下载
                            </button>
                          </div>
                        </>
                      ) : (
                        <div 
                          className="bg-gray-100 rounded-lg flex items-center justify-center text-gray-400"
                          style={{ height: '180px' }}
                        >
                          <span>点击"开始处理"进行压缩</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {!image.isProcessing && !image.isProcessed && !image.error && (
                  <div className="px-4 pb-4">
                    <button
                      onClick={() => processImage(image.id, settings)}
                      className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
                    >
                      处理此图片
                    </button>
                  </div>
                )}

                {image.error && (
                  <div className="px-4 pb-4">
                    <p className="text-sm text-red-600 mb-2">{image.error}</p>
                    <button
                      onClick={() => processImage(image.id, settings)}
                      className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
                    >
                      重试
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {images.length === 0 && (
          <div className="text-center py-20">
            <svg className="w-24 h-24 mx-auto text-gray-300 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <p className="text-gray-500 text-lg">暂无图片，请上传图片开始使用</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default App;
