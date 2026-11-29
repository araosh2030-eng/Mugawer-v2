/**
 * Client-side photo reader & compressor so uploaded images stay crisp,
 * fast, and well within the backend base64 validation limit.
 */
export function readAndCompressImage(file: File, maxDim = 900, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const SAMPLE_STORE_PHOTOS = [
  {
    id: 'blender',
    src: '/assets/store/blender.jpg',
    labelAr: 'أجهزة مطبخ',
    labelEn: 'Kitchen Appliance',
  },
  {
    id: 'desk',
    src: '/assets/store/desk.jpg',
    labelAr: 'أثاث ومكتب',
    labelEn: 'Wooden Desk',
  },
  {
    id: 'bicycle',
    src: '/assets/store/bicycle.jpg',
    labelAr: 'دراجة',
    labelEn: 'City Bicycle',
  },
  {
    id: 'monitor',
    src: '/assets/store/monitor.jpg',
    labelAr: 'شاشة إلكترونية',
    labelEn: 'LED Monitor',
  },
] as const;
