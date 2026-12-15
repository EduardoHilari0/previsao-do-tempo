/* Ícones do tempo desenhados à mão em SVG, com animações leves em CSS. */
(function () {
  'use strict';

  const NUVEM = 'M19 47h28a11 11 0 0 0 1.2-21.9A15 15 0 0 0 19.6 22 12.5 12.5 0 0 0 19 47z';

  const sol = (cx = 32, cy = 32, r = 11) => {
    let raios = '';
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const x1 = cx + Math.cos(a) * (r + 5), y1 = cy + Math.sin(a) * (r + 5);
      const x2 = cx + Math.cos(a) * (r + 10), y2 = cy + Math.sin(a) * (r + 10);
      raios += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
    }
    return `<g class="ic-sol" style="transform-origin:${cx}px ${cy}px">
      <g class="ic-raios">${raios}</g>
      <circle cx="${cx}" cy="${cy}" r="${r}" class="ic-sol-disco"/></g>`;
  };

  const lua = (tx = 0, ty = 0, s = 1) =>
    `<g class="ic-lua" transform="translate(${tx} ${ty}) scale(${s})">
      <path d="M40 14a18 18 0 1 0 12 30A20 20 0 0 1 40 14z" class="ic-lua-disco"/>
      <circle cx="49" cy="18" r="1.4" class="ic-estrela"/><circle cx="56" cy="28" r="1" class="ic-estrela e2"/></g>`;

  const nuvem = (classe = 'ic-nuvem', tx = 0, ty = 0, s = 1) =>
    `<path d="${NUVEM}" class="${classe}" transform="translate(${tx} ${ty}) scale(${s})"/>`;

  const gotas = (n = 3, classe = 'ic-gota') => {
    let g = '';
    const xs = [22, 32, 42, 27, 37];
    for (let i = 0; i < n; i++) {
      g += `<line x1="${xs[i]}" y1="51" x2="${xs[i] - 3}" y2="59" class="${classe}" style="animation-delay:${(i * 0.27).toFixed(2)}s"/>`;
    }
    return g;
  };

  const flocos = () => [22, 32, 42].map((x, i) =>
    `<circle cx="${x}" cy="54" r="2.3" class="ic-floco" style="animation-delay:${i * 0.4}s"/>`).join('');

  const raio = '<path d="M34 40 26 52h7l-3 10 10-14h-7l3-8z" class="ic-raio"/>';

  const nevoa = '<g class="ic-nevoa"><line x1="14" y1="52" x2="50" y2="52"/><line x1="20" y1="58" x2="46" y2="58"/></g>';

  const desenhos = {
    'limpo-dia': () => sol(32, 32, 12),
    'limpo-noite': () => lua(-4, 2, 1.05),
    'parcial-dia': () => sol(23, 23, 9) + nuvem('ic-nuvem', 4, 6, 0.92),
    'parcial-noite': () => lua(-12, -6, 0.8) + nuvem('ic-nuvem', 4, 6, 0.92),
    'nublado': () => nuvem('ic-nuvem ic-nuvem-tras', 8, -6, 0.8) + nuvem('ic-nuvem', 0, 2),
    'nevoa': () => nuvem('ic-nuvem ic-nuvem-fraca', 0, -6) + nevoa,
    'garoa': () => nuvem('ic-nuvem', 0, -4) + gotas(2, 'ic-gota ic-gota-fina'),
    'chuva': () => nuvem('ic-nuvem ic-nuvem-chuva', 0, -4) + gotas(3),
    'chuva-forte': () => nuvem('ic-nuvem ic-nuvem-escura', 0, -4) + gotas(5),
    'neve': () => nuvem('ic-nuvem', 0, -4) + flocos(),
    'tempestade': () => nuvem('ic-nuvem ic-nuvem-escura', 0, -6) + raio,
  };

  /** Devolve o HTML de um ícone SVG. */
  function icone(tipo, rotulo = '') {
    const desenho = (desenhos[tipo] || desenhos.nublado)();
    const acess = rotulo ? `role="img" aria-label="${rotulo}"` : 'aria-hidden="true"';
    return `<svg class="ic ic-${tipo}" viewBox="0 0 64 64" ${acess}>${desenho}</svg>`;
  }

  window.Icones = { icone };
})();
