import { Titular } from './Privacidade';
import { RESPONSAVEL, VERSAO_TEXTOS } from './responsavel';

const Quem = () => { const l = ([['Responsável', RESPONSAVEL.nome], ['CNPJ ou CPF', RESPONSAVEL.documento], ['Endereço', RESPONSAVEL.endereco], ['E-mail', RESPONSAVEL.email], ['Encarregado de dados', RESPONSAVEL.encarregado]] as const).filter(([, v]) => v);
  return l.length ? <ul>{l.map(([k, v]) => <li key={k}>{k}: {v}</li>)}</ul> : <p className="err">A identificação do responsável pelo site ainda não foi preenchida. Até lá, use o formulário abaixo para falar sobre seus dados.</p>; };

/** Descreve só o que o sistema faz de verdade. Mudou o sistema, mude aqui e em docs/LGPD.md. */
export function Legal() {
  return (<section className="legal">
    <h2>Privacidade e termos</h2><p className="nota">Versão de {VERSAO_TEXTOS}.</p><Quem />
    <Titular />
    <details open><summary>Política de privacidade</summary>
      <h3>O que fica só com você</h3><p>Árvore, fotos das pessoas e de documentos, transcrições e investigações ficam no seu navegador. Não temos acesso a elas. Quem usa o mesmo navegador tem: em computador compartilhado, apague tudo ao terminar, em Conta.</p>
      <h3>O que sai do seu aparelho</h3>
      <ul><li><b>Nomes, datas e lugares da busca:</b> vão ao nosso servidor (na Árvore, a busca pelos falecidos começa sozinha; a de quem pode estar vivo, nunca), que consulta as fontes listadas em Fontes. Servem para responder à sua busca (execução do serviço que você pediu). Não ficam gravados com você: guardamos só contagem, tempo e erros de cada fonte. A resposta de cada fonte pode ficar até um dia na memória temporária da rede da Cloudflare.</li>
        <li><b>Foto de documento, perguntas e análises por IA:</b> são processadas pela Cloudflare Workers AI e não são guardadas por nós. Na análise vão os registros achados, com nomes, datas e lugares. Na prova da ligação, quem pode estar vivo não é enviado. Na análise dos sobrenomes, de quem pode estar vivo vão só o parentesco e os sobrenomes.</li>
        <li><b>Outras IAs:</b> só quem administra o site pode usar ChatGPT, Gemini, Mistral, Groq, DeepSeek, Grok, OpenRouter e Claude, com chaves próprias. Nesse uso, a foto e os registros vão às empresas cuja chave estiver ligada, em vários países, e valem as regras de cada uma. O que os visitantes enviam nunca vai para elas.</li>
        <li><b>Lugares do mapa:</b> vão ao serviço Open-Meteo.</li>
        <li><b>Endereço IP:</b> é usado na hora para limitar abusos e para a conexão funcionar. Nas tentativas de entrar no painel de administração guardamos por 180 dias um código derivado do IP, não o IP.</li>
        <li><b>Imagens de resultados:</b> são carregadas do site de origem, como o Internet Archive, que recebe o seu IP.</li></ul>
      <h3>Sua conta</h3><p>O site pede uma conta para abrir. Guardamos no Firebase, do Google, seu e-mail, a senha e, se você tiver cadastrado, a chave do autenticador, protegidas pelo próprio Firebase, datas de acesso, suas organizações e o papel de cada membro. Membros de uma organização veem o e-mail uns dos outros. A base é a execução do contrato. Os dados ficam até você excluir a conta, o que se faz no botão vermelho do rodapé, na hora. Ao criar ou trocar a senha, 5 caracteres de um resumo dela são enviados ao serviço Have I Been Pwned para saber se já vazou. A senha nunca sai do aparelho para esse serviço.</p>
      <h3>Pessoas que aparecem nos resultados</h3><p>Mostramos registros históricos já públicos em arquivos e bibliotecas, com a fonte. A base é o legítimo interesse na pesquisa histórica e familiar. Escondemos quem pode estar vivo: quem nasceu há menos de 110 anos sem óbito conhecido, ou quem a Wikipédia informa estar vivo. Páginas e documentos sem data de nascimento podem escapar a esse filtro. Se você ou um parente aparece e não quer, faça um pedido acima.</p>
      <h3>Com quem compartilhamos</h3><p>Cloudflare (hospedagem, banco de medidas e IA), Google Firebase (contas), as fontes consultadas e, só no uso de quem administra, as IAs com chave ligada. Eles podem processar dados fora do Brasil. Não vendemos dados, não há publicidade nem ferramenta de análise de visitas.</p>
      <h3>Seus direitos</h3><p>Saber, acessar, corrigir, apagar, bloquear, portar, opor-se e revogar. Em Conta você baixa e apaga seus dados sozinho. Para o resto, use o formulário acima: há protocolo e prazo de 15 dias. O e-mail e o texto do pedido ficam guardados para comprovar o atendimento. Você também pode reclamar à ANPD.</p>
      <h3>Segurança e incidentes</h3><p>Usamos conexão cifrada, isolamento entre organizações, limites de uso e uma segunda senha na administração. Nenhum sistema é infalível. Se um incidente puder causar risco relevante, avisaremos você e a ANPD no prazo legal.</p>
      <h3>Menores de idade</h3><p>O site não é voltado a crianças e adolescentes, e a conta é só para maiores de 18 anos. Não envie documentos de menores.</p></details>
    <details><summary>Termos de uso</summary>
      <h3>O serviço</h3><p>Ferramenta gratuita de pesquisa genealógica: consulta fontes públicas, transcreve documentos e analisa registros por IA e organiza a árvore. Não há cobrança, assinatura nem renovação. Se um dia houver plano pago, preço, prazo, cancelamento e arrependimento serão informados antes.</p>
      <h3>O que esperar dos resultados</h3><p>As fontes podem errar, e a IA também. Pontos e correspondências ordenam pistas, não provam parentesco. A análise de cidadania não é parecer jurídico. Confira o documento original antes de decidir ou pagar por algo.</p>
      <h3>Seu uso</h3><p>Use para pesquisa legítima. Não é permitido vigiar, expor ou assediar pessoas vivas, enviar documento alheio sem autorização, tentar acessar dados de outros, burlar limites ou coletar resultados em massa. Respeite as regras de cada acervo ao reutilizar imagens e textos.</p>
      <h3>Conta</h3><p>Guarde sua senha e avise se perceber uso indevido. Você pode excluir a conta quando quiser. Podemos suspender conta que viole estes termos, com aviso e motivo, salvo urgência de segurança, e você pode contestar.</p>
      <h3>Seu conteúdo</h3><p>A árvore e os documentos são seus. O programa, o visual e os textos do site pertencem ao responsável ou a quem os licenciou.</p>
      <h3>Nossas obrigações</h3><p>Trabalhamos para manter o site no ar e seguro, mas ele depende de fontes de terceiros e pode parar. Mantenha cópia da sua árvore. Nada aqui afasta direitos que a lei garante ao consumidor nem a nossa responsabilidade quando a lei a prevê.</p>
      <h3>Mudanças e foro</h3><p>Mudanças relevantes serão avisadas nesta página com nova data. Vale a lei brasileira, e o consumidor pode propor ação onde mora.</p></details>
    <details><summary>Política de cookies</summary>
      <p>Não usamos cookies de análise nem de publicidade. Por isso não há aviso pedindo escolha: não existe nada opcional para aceitar ou recusar.</p>
      <ul><li><b>Armazenamento do navegador:</b> guarda sua árvore, documentos e preferências, como o estilo e o modo claro ou escuro, até você apagar. Necessário.</li>
        <li><b>Sessão da conta:</b> guardada pelo Firebase no navegador, por até 30 dias. Só para quem entra na conta. Necessário.</li>
        <li><b>__Host-painel:</b> cookie de uma hora, só para quem administra o site. Necessário.</li></ul>
      <p>Se um dia houver algo opcional, ele começará desligado e só funcionará depois do seu sim.</p></details>
  </section>);
}
