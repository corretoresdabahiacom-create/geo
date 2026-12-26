// Carregado antes da página para ela já nascer com o estilo escolhido, sem piscar.
(function () {
  var raiz = document.documentElement, escuro = matchMedia('(prefers-color-scheme: dark)');
  function ler() { var t = { estilo: 'pergaminho', modo: 'claro' }; try { t = Object.assign(t, JSON.parse(localStorage.getItem('tema') || '{}')); } catch (e) { /* sem armazenamento, vale o padrão */ } return t; }
  function aplicar() {
    var t = ler(); raiz.dataset.estilo = t.estilo; raiz.dataset.modo = t.modo === 'auto' ? (escuro.matches ? 'escuro' : 'claro') : t.modo;
    var m = document.querySelector('meta[name=theme-color]'), cor = getComputedStyle(raiz).getPropertyValue('--mesa').trim(); if (m && cor) m.content = cor;
  }
  window.tema = { ler: ler, gravar: function (t) { try { localStorage.setItem('tema', JSON.stringify(t)); } catch (e) { /* vale até fechar */ } aplicar(); } };
  aplicar(); escuro.addEventListener('change', aplicar); addEventListener('load', aplicar);
})();
