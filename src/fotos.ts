import { cacheGet, cacheSet } from './cache';

/** Foto por pessoa, fora da árvore: assim o histórico de alterações não guarda trinta cópias de cada imagem. */
export type Fotos = Record<string, string>;
export const moldarFotos = (v: unknown): Fotos => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([, x]) => typeof x === 'string' && x.length < 200000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(x)));
export const lerFotos = async () => moldarFotos(await cacheGet('fotos'));
export const gravarFotos = (f: Fotos) => cacheSet('fotos', f);
/** Quadrado pequeno e sem os dados escondidos da câmera, como o local. Em foto de pé, o corte fica mais perto do rosto. */
export async function reduzirFoto(f: File): Promise<string> {
  const i = await createImageBitmap(f).catch(() => { throw new Error('Não consegui abrir este arquivo. Use uma foto JPG, PNG ou WebP.'); });
  const l = Math.min(i.width, i.height), t = document.createElement('canvas'); t.width = t.height = 360;
  const c = t.getContext('2d')!; c.fillStyle = '#fff'; c.fillRect(0, 0, 360, 360); c.drawImage(i, (i.width - l) / 2, (i.height - l) * .2, l, l, 0, 0, 360, 360); i.close();
  return t.toDataURL('image/jpeg', .85);
}
