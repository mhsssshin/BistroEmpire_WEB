// Off-main-thread paint pass (D-008): receives a sprite's RGBA pixels, lights them, sends them back (buffer transferred).
import { paintSprite } from './spritePaint';

interface Job { id: number; w: number; h: number; s: number; buf: ArrayBuffer }

self.onmessage = (e: MessageEvent<Job>) => {
  const { id, w, h, s, buf } = e.data;
  const img = { width: w, height: h, data: new Uint8ClampedArray(buf) } as unknown as ImageData;
  paintSprite(img, s);
  (self as unknown as Worker).postMessage({ id, buf }, [buf]);
};
