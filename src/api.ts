export async function api<T>(rota: string, corpo?: unknown): Promise<T> {
  const r = await fetch(`/api/${rota}`, corpo ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) } : undefined)
    .catch(() => { throw new Error('Sem conexão. Verifique a internet e tente de novo.'); });
  const d = await r.json().catch(() => null);
  if (!r.ok || !d) throw new Error(d?.erro ?? 'O serviço não respondeu. Tente de novo em instantes.');
  return d;
}
