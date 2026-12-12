/* ============================================================
   Escolha da voz de narração (botão 🔊 da barra de acessibilidade).
   A narração usa as vozes do próprio aparelho (speechSynthesis), de
   graça. Para um tom de narrador solene, escolhe a melhor voz em
   português do Brasil que o aparelho tiver — natural e masculina
   primeiro — e fala um pouco mais devagar e mais grave.
   A mesma regra está no site (src/lib/voz.ts) e no blog.
   Testado em tests/voz.test.js.
   ============================================================ */
(function (raiz) {
  'use strict';

  var RITMO = 0.9;
  var TOM = 0.85;
  var MASCULINAS = /antonio|donato|fabio|humberto|julio|nicolau|valerio|felipe|daniel|duarte|cristiano/i;

  function pontuar(voz) {
    var lang = String(voz.lang || '').toLowerCase().replace('_', '-');
    var nome = String(voz.name || '');
    if (lang.indexOf('pt') !== 0) return -1;
    var p = lang === 'pt-br' ? 100 : 50;
    if (/natural|online|neural/i.test(nome)) p += 40;
    if (/google/i.test(nome)) p += 15;
    if (MASCULINAS.test(nome)) p += 20;
    return p;
  }

  function escolherVoz(vozes) {
    var melhor = null, melhorPontos = -1;
    (vozes || []).forEach(function (v) {
      var p = pontuar(v);
      if (p > melhorPontos) { melhor = v; melhorPontos = p; }
    });
    return melhorPontos < 0 ? null : melhor;
  }

  // Aplica voz, ritmo e tom numa fala (no navegador).
  function prepararFala(fala) {
    fala.lang = 'pt-BR';
    fala.rate = RITMO;
    fala.pitch = TOM;
    var synth = typeof window !== 'undefined' && window.speechSynthesis;
    var voz = synth ? escolherVoz(synth.getVoices()) : null;
    if (voz) { fala.voice = voz; fala.lang = voz.lang; }
    return fala;
  }

  // Algumas vozes chegam depois do carregamento: pede a lista cedo.
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    window.speechSynthesis.getVoices();
  }

  var api = { RITMO: RITMO, TOM: TOM, escolherVoz: escolherVoz, prepararFala: prepararFala };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Voz = api;
})(typeof window !== 'undefined' ? window : this);
