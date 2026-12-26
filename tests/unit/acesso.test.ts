import { expect, test } from 'vitest';
import { lerCodigo } from '../../src/Codigo';
// @ts-expect-error script em JavaScript, sem tipos
import { mostrar } from '../../scripts/pagina-acesso.mjs';

test('a página da senha só abre no endereço sorteado, não fica em cache e fecha', async () => {
  const { url, fim } = await mostrar('senha-de-teste');
  expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/[\w-]{32}$/);
  expect((await fetch(new URL('/', url))).status).toBe(404);
  const r = await fetch(url), t = await r.text(); expect(r.headers.get('cache-control')).toBe('no-store'); expect(t).toContain('data-copiar="senha-de-teste"');
  await fetch(url, { method: 'POST' }); await fim; await expect(fetch(url)).rejects.toThrow();
});

test('colar reconhece o código e não confunde a chave com ele', () => {
  for (const t of ['123456', ' 123 456 ', 'Seu código é 123-456.']) expect(lerCodigo(t)).toEqual({ codigo: '123456', aviso: '' });
  for (const t of ['GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 'ABCD 4J7F JXV2 MUFC 7QEE JCBV', 'otpauth://totp/x?secret=ABC']) { const r = lerCodigo(t); expect(r.codigo).toBe(''); expect(r.aviso).toMatch(/copiou a chave/); }
  for (const t of ['', '1234', '12345678', 'texto']) expect(lerCodigo(t).codigo).toBe('');
});
