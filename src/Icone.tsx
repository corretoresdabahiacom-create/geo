/** Ícones de traço próprio. Cada traço é um <path>, para poder se desenhar quando a seção abre. */
const T = {
  busca: ['M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13', 'M15.5 15.5 21 21'], leitura: ['M6 3h9l4 4v14H6z', 'M9 11h7M9 15h7'], arvore: ['M12 21v-8', 'M12 13H6V8M12 13h6V8', 'M6 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M18 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5'],
  cidadania: ['M5 3h14v18H5z', 'M12 7a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7', 'M9 17.5h6'], fontes: ['M4 20h16M5 9h14L12 4z', 'M7 9v11M12 9v11M17 9v11'], conta: ['M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8', 'M4 21c0-4.5 3.5-7 8-7s8 2.500 8 7'], config: ['M4 7h16M4 17h16', 'M9 4.500v5M15 14.500v5'],
  mais: ['M12 5v14', 'M5 12h14'], dica: ['M9 17h6M10 20.500h4', 'M9 17c0-3-3-4-3-8a6 6 0 1 1 12 0c0 4-3 5-3 8'], subir: ['M6 15l6-6 6 6'], ir: ['M5 12h14', 'M13 6l6 6-6 6']
} as const;
export type NomeIcone = keyof typeof T;
export const Icone = ({ nome }: { nome: NomeIcone }) => <svg className="icone" viewBox="0 0 24 24" aria-hidden="true">{T[nome].map(d => <path key={d} d={d} pathLength={1} />)}</svg>;
