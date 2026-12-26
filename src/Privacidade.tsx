import { useState } from 'react';
import { apagarTudo } from './cache';

export function Privacidade() {
  const [m, setM] = useState('');
  return (<section><h2>Seus dados</h2>
    <ul><li>Árvore, documentos, transcrições e investigações ficam só neste navegador, sem prazo, até você apagar. Limpar os dados do navegador também apaga.</li>
      <li>Nomes pesquisados são enviados às fontes consultadas. O site registra só a contagem, o tempo e os erros de cada fonte, nunca o que foi buscado.</li>
      <li>Fotos de documentos vão à IA para leitura e não são guardadas no servidor.</li>
      <li>Resultados sobre quem pode estar vivo são ocultados, e as cópias para compartilhar omitem essas pessoas.</li>
      <li>Para corrigir ou excluir um dado mostrado aqui, corrija na sua árvore; dados públicos são corrigidos na fonte indicada em cada resultado.</li></ul>
    <button onClick={() => { if (confirm('Apagar deste navegador a árvore, os documentos, o histórico e as investigações? Não dá para desfazer.')) apagarTudo().then(() => location.reload(), () => setM('Não foi possível apagar. Limpe os dados do site nas configurações do navegador.')); }}>Apagar tudo deste navegador</button><p role="status">{m}</p></section>);
}
