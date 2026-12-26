import { type ReactNode, useEffect, useRef } from 'react';

export function Janela({ titulo, fechar, children }: { titulo: string; fechar: () => void; children: ReactNode }) {
  const d = useRef<HTMLDialogElement>(null);
  useEffect(() => { d.current!.showModal(); }, []);
  return (<dialog ref={d} className="janela" aria-label={titulo} onClose={fechar} onClick={e => { if (e.target === d.current) d.current!.close(); }}><div><h3>{titulo}</h3>{children}<button type="button" className="link" onClick={() => d.current!.close()}>Fechar</button></div></dialog>);
}
