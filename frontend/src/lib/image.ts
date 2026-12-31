/** 写真とスタンプの処理。すべてブラウザの中で行い、元のファイルはどこにも送らない・残さない */

const MAX_EDGE = 1600;
const MAX_BYTES = 30 * 1024 * 1024;
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export class UnusableFileError extends Error {}

export function toJpeg(canvas: HTMLCanvasElement): string {
  return canvas.toDataURL('image/jpeg', 0.85);
}

export function createCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const context = canvas.getContext('2d');
  if (!context) throw new UnusableFileError('canvas');
  // 透明な部分が JPEG で黒くならないようにする
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, context };
}

/**
 * 画像を描き直す。画素だけが残り、位置情報・撮影日時・機種名などは失われる。
 */
export async function sanitizeImage(file: Blob): Promise<string> {
  if (!ALLOWED.includes(file.type) || file.size > MAX_BYTES) throw new UnusableFileError(file.type);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new UnusableFileError('decode');
  }
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const { canvas, context } = createCanvas(bitmap.width * scale, bitmap.height * scale);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return toJpeg(canvas);
}

export interface Stamp {
  /** 画像の幅・高さに対する割合（0〜1） */
  x: number;
  y: number;
  /** 画像の幅に対する半径の割合 */
  radius: number;
}

/** スタンプを画像に焼き付ける。後からはがせない */
export async function burnStamps(dataUrl: string, stamps: Stamp[]): Promise<string> {
  const image = new Image();
  image.src = dataUrl;
  await image.decode();
  const { canvas, context } = createCanvas(image.naturalWidth, image.naturalHeight);
  context.drawImage(image, 0, 0);
  for (const stamp of stamps) {
    const x = stamp.x * canvas.width;
    const y = stamp.y * canvas.height;
    const r = stamp.radius * canvas.width;
    const circle = (cx: number, cy: number, radius: number, color: string) => {
      context.fillStyle = color;
      context.beginPath();
      context.arc(cx, cy, radius, 0, Math.PI * 2);
      context.fill();
    };
    circle(x, y, r, '#FFD23F');
    circle(x - r * 0.35, y - r * 0.2, r * 0.1, '#17324D');
    circle(x + r * 0.35, y - r * 0.2, r * 0.1, '#17324D');
    context.strokeStyle = '#17324D';
    context.lineWidth = r * 0.1;
    context.lineCap = 'round';
    context.beginPath();
    context.arc(x, y + r * 0.05, r * 0.5, Math.PI * 0.15, Math.PI * 0.85);
    context.stroke();
  }
  return toJpeg(canvas);
}
