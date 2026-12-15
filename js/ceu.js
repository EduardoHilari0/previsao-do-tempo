/* Céu animado no fundo: estrelas, nuvens, chuva, neve e relâmpagos, conforme o tempo. */
(function () {
  'use strict';

  const canvas = document.getElementById('ceu');
  const ctx = canvas.getContext('2d');
  const semMovimento = window.matchMedia('(prefers-reduced-motion: reduce)');
  let L = 0, A = 0, dpr = 1;
  let tema = 'limpo-dia';
  let particulas = [];
  let nuvens = [];
  let estrelas = [];
  let flash = 0;
  let quadro = null;
  let ultimo = 0;

  function redimensionar() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    L = window.innerWidth;
    A = window.innerHeight;
    canvas.width = L * dpr;
    canvas.height = A * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    montar();
  }

  const aleatorio = (a, b) => a + Math.random() * (b - a);

  function montar() {
    const [tipo, periodo] = tema.split('-');
    const area = (L * A) / (1440 * 900);
    particulas = [];
    nuvens = [];
    estrelas = [];

    if (periodo === 'noite' && (tipo === 'limpo' || tipo === 'nublado')) {
      const n = Math.round((tipo === 'limpo' ? 160 : 50) * area);
      for (let i = 0; i < n; i++) {
        estrelas.push({ x: Math.random() * L, y: Math.random() * A * 0.75, r: aleatorio(0.4, 1.5), fase: Math.random() * 6.28, vel: aleatorio(0.5, 2) });
      }
    }

    const qtdNuvens = { limpo: 2, nublado: 7, nevoa: 9, chuva: 7, tempestade: 8, neve: 6 }[tipo] || 3;
    for (let i = 0; i < qtdNuvens; i++) {
      nuvens.push({
        x: Math.random() * L, y: aleatorio(-40, A * 0.45), escala: aleatorio(0.8, 2.2),
        vel: aleatorio(4, 12), alfa: tipo === 'limpo' ? 0.12 : aleatorio(0.10, 0.22),
      });
    }

    if (tipo === 'chuva' || tipo === 'tempestade') {
      const n = Math.round((tipo === 'tempestade' ? 260 : 170) * area);
      for (let i = 0; i < n; i++) particulas.push({ x: Math.random() * L, y: Math.random() * A, c: aleatorio(10, 22), v: aleatorio(650, 1000) });
    } else if (tipo === 'neve') {
      const n = Math.round(140 * area);
      for (let i = 0; i < n; i++) particulas.push({ x: Math.random() * L, y: Math.random() * A, r: aleatorio(1, 3.2), v: aleatorio(25, 70), fase: Math.random() * 6.28 });
    }
  }

  function desenharNuvem(n) {
    ctx.save();
    ctx.translate(n.x, n.y);
    ctx.scale(n.escala, n.escala);
    ctx.fillStyle = `rgba(255,255,255,${n.alfa})`;
    ctx.beginPath();
    ctx.arc(0, 30, 30, 0, Math.PI * 2);
    ctx.arc(38, 18, 40, 0, Math.PI * 2);
    ctx.arc(82, 30, 30, 0, Math.PI * 2);
    ctx.arc(45, 42, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function desenhar(t) {
    const dt = Math.min((t - ultimo) / 1000, 0.05);
    ultimo = t;
    ctx.clearRect(0, 0, L, A);
    const tipo = tema.split('-')[0];

    for (const e of estrelas) {
      const brilho = 0.45 + 0.55 * Math.abs(Math.sin(t / 1000 * e.vel + e.fase));
      ctx.fillStyle = `rgba(255,255,255,${brilho * 0.9})`;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const n of nuvens) {
      n.x += n.vel * dt;
      if (n.x > L + 50) n.x = -200 * n.escala;
      desenharNuvem(n);
    }

    if (tipo === 'chuva' || tipo === 'tempestade') {
      ctx.strokeStyle = 'rgba(200,225,255,0.45)';
      ctx.lineWidth = 1.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (const p of particulas) {
        p.y += p.v * dt;
        p.x += p.v * 0.12 * dt;
        if (p.y > A) { p.y = -p.c; p.x = Math.random() * L; }
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + p.c * 0.12, p.y + p.c);
      }
      ctx.stroke();
    } else if (tipo === 'neve') {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (const p of particulas) {
        p.y += p.v * dt;
        p.x += Math.sin(t / 900 + p.fase) * 0.4;
        if (p.y > A) { p.y = -5; p.x = Math.random() * L; }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (tipo === 'tempestade') {
      if (flash <= 0 && Math.random() < 0.004) flash = 1;
      if (flash > 0) {
        ctx.fillStyle = `rgba(230,235,255,${flash * 0.35})`;
        ctx.fillRect(0, 0, L, A);
        flash -= dt * 2.5;
      }
    }

    quadro = requestAnimationFrame(desenhar);
  }

  function iniciar() {
    cancelAnimationFrame(quadro);
    if (semMovimento.matches || document.hidden) {
      // Sem animação: desenha um quadro parado e pronto.
      ultimo = performance.now();
      desenhar(ultimo);
      cancelAnimationFrame(quadro);
      return;
    }
    ultimo = performance.now();
    quadro = requestAnimationFrame(desenhar);
  }

  function definirTema(novo) {
    if (novo === tema && particulas.length + nuvens.length > 0) return;
    tema = novo;
    montar();
    iniciar();
  }

  window.addEventListener('resize', () => { redimensionar(); iniciar(); });
  document.addEventListener('visibilitychange', iniciar);
  if (semMovimento.addEventListener) semMovimento.addEventListener('change', iniciar);
  else if (semMovimento.addListener) semMovimento.addListener(iniciar); // Safari 13 e anteriores
  redimensionar();
  iniciar();

  window.Ceu = { definirTema };
})();
