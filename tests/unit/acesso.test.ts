import { expect, test } from 'vitest';
// @ts-expect-error script em JavaScript, sem tipos
import { enderecoTotp, mostrar } from '../../scripts/pagina-acesso.mjs';

test('a página do QR Code só abre no endereço sorteado, não fica em cache e fecha', async () => {
  const totp = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', { url, fim } = await mostrar('senha-de-teste', totp);
  expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/[\w-]{32}$/); expect(enderecoTotp(totp)).toBe(`otpauth://totp/GeneaBrasil%3APainel?secret=${totp}&issuer=GeneaBrasil`);
  expect((await fetch(new URL('/', url))).status).toBe(404);
  const r = await fetch(url), t = await r.text(); expect(r.headers.get('cache-control')).toBe('no-store'); expect(t).toContain('<svg'); expect(t).toContain('data-copiar="senha-de-teste"');
  await fetch(url, { method: 'POST' }); await fim; await expect(fetch(url)).rejects.toThrow();
});
