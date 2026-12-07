// Turns the customer's photo into what the engine needs: a 480x640 portrait, grayscale.
// Same preparation as the Phase 0 phone page (tools/bench-web/live.html) and apps/bench/import_clip.py.

export const TARGET_WIDTH = 480;
export const TARGET_HEIGHT = 640;

/**
 * Landscape photos are turned to portrait first (in-plane rotation does not matter to the engine and
 * keeps more of the photo), then the largest centred 3:4 area is used.
 * Returns the rotation and the crop size, in the photo's (rotated) pixels.
 */
export function targetCrop(width: number, height: number) {
  const rotate = width > height;
  const [w, h] = rotate ? [height, width] : [width, height];
  const s = Math.min(w / 3, h / 4);
  return { rotate, cropWidth: 3 * s, cropHeight: 4 * s };
}

/**
 * Where the whole photo lies in target space (photo-crop centred at the origin, 1 unit tall: pose.ts).
 * width/height are the photo's own size, upright; rotation turns content upright on a landscape photo,
 * which prepareTarget turned 90° clockwise. Put content in a group with rotation.z = rotation.
 */
export function photoInTarget(width: number, height: number) {
  const { rotate, cropHeight } = targetCrop(width, height);
  return { width: width / cropHeight, height: height / cropHeight, rotation: rotate ? -Math.PI / 2 : 0 };
}

export interface PreparedTarget {
  /** Grayscale 480x640 PNG (object URL) for ImageTracker. Revoke when the tracker is gone. */
  luminanceUrl: string;
  /** Colour 480x640 version, e.g. for a preview. */
  color: HTMLCanvasElement;
  rotated: boolean;
  /** The whole photo in target space (photoInTarget). */
  photo: ReturnType<typeof photoInTarget>;
}

export async function prepareTarget(photo: Blob | ImageBitmap): Promise<PreparedTarget> {
  const bmp = photo instanceof Blob ? await createImageBitmap(photo, { imageOrientation: 'from-image' }) : photo;
  const { rotate, cropWidth } = targetCrop(bmp.width, bmp.height);
  const color = document.createElement('canvas');
  color.width = TARGET_WIDTH; color.height = TARGET_HEIGHT;
  const c = color.getContext('2d', { willReadFrequently: true })!;
  c.translate(TARGET_WIDTH / 2, TARGET_HEIGHT / 2);
  if (rotate) c.rotate(Math.PI / 2);
  const k = TARGET_WIDTH / cropWidth;
  c.scale(k, k);
  c.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);

  const gray = document.createElement('canvas');
  gray.width = TARGET_WIDTH; gray.height = TARGET_HEIGHT;
  const px = c.getImageData(0, 0, TARGET_WIDTH, TARGET_HEIGHT);
  for (let i = 0; i < px.data.length; i += 4) {
    const y = 0.299 * px.data[i] + 0.587 * px.data[i + 1] + 0.114 * px.data[i + 2];
    px.data[i] = px.data[i + 1] = px.data[i + 2] = y;
  }
  gray.getContext('2d')!.putImageData(px, 0, 0);
  const blob = await new Promise<Blob | null>((ok) => gray.toBlob(ok, 'image/png'));
  if (!blob) throw new Error('could not encode the target image');
  return { luminanceUrl: URL.createObjectURL(blob), color, rotated: rotate, photo: photoInTarget(bmp.width, bmp.height) };
}
