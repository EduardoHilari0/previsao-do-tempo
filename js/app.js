/* Céu Aberto · lógica da interface */
(function () {
  'use strict';

  const { icone } = window.Icones;
  const C = window.Clima;
  const $ = (s) => document.querySelector(s);

  const CHAVE = 'ceu-aberto';
  const PADRAO = { nome: 'São Paulo', regiao: 'São Paulo, Brasil', lat: -23.5475, lon: -46.63611 };
  const ATUALIZAR_A_CADA = 15 * 60 * 1000;

  const estado = {
    cidade: null,
    dados: null,
    ar: null,
    unidade: ler('unidade', 'c'),
    favoritos: ler('favoritos', []),
    diaAberto: null,
  };

  // ---------- Armazenamento ----------
  function ler(chave, padrao) {
    try {
      const v = localStorage.getItem(`${CHAVE}:${chave}`);
      return v === null ? padrao : JSON.parse(v);
    } catch { return padrao; }
  }
  function gravar(chave, valor) {
    try { localStorage.setItem(`${CHAVE}:${chave}`, JSON.stringify(valor)); } catch { /* armazenamento cheio ou bloqueado */ }
  }

  // ---------- Formatação ----------
  const escapar = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const converter = (c) => (estado.unidade === 'f' ? c * 9 / 5 + 32 : c);
  const graus = (c) => `${Math.round(converter(c))}°`;
  // Lê "AAAA-MM-DDTHH:MM" como horário local, montando a data à mão:
  // alguns navegadores (Safari antigo) leem essa string como UTC e erram o horário.
  const dataLocal = (iso) => {
    const [a, m, d, h = 0, mi = 0] = iso.split(/[-T:]/).map(Number);
    return new Date(a, m - 1, d, h, mi);
  };
  const hora = (iso) => iso.slice(11, 16);
  const horaCurta = (iso) => `${Number(iso.slice(11, 13))}h`;
  const capitalizar = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  function nomeDoDia(iso, i) {
    if (i === 0) return 'Hoje';
    if (i === 1) return 'Amanhã';
    return capitalizar(dataLocal(iso).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''));
  }

  // Cor de uma temperatura (°C): do azul frio ao vermelho quente.
  const ESCALA = [[-10, [106, 141, 255]], [0, [111, 182, 255]], [10, [95, 212, 196]], [20, [247, 209, 84]], [28, [247, 154, 62]], [36, [239, 79, 79]]];
  function corDaTemp(t) {
    if (t <= ESCALA[0][0]) return `rgb(${ESCALA[0][1]})`;
    for (let i = 1; i < ESCALA.length; i++) {
      const [t1, c1] = ESCALA[i];
      const [t0, c0] = ESCALA[i - 1];
      if (t <= t1) {
        const k = (t - t0) / (t1 - t0);
        return `rgb(${c0.map((v, j) => Math.round(v + (c1[j] - v) * k)).join(',')})`;
      }
    }
    return `rgb(${ESCALA[ESCALA.length - 1][1]})`;
  }

  // ---------- Avisos ----------
  let tempoAviso;
  function avisar(texto, tipo = 'info', ms = 6000) {
    const el = $('#aviso');
    el.textContent = texto;
    el.dataset.tipo = tipo;
    el.hidden = false;
    clearTimeout(tempoAviso);
    if (ms) tempoAviso = setTimeout(() => { el.hidden = true; }, ms);
  }

  // ---------- Carregar previsão ----------
  let pedidoAtual = 0;
  async function carregar(cidade, { silencioso = false } = {}) {
    const pedido = ++pedidoAtual;
    estado.cidade = cidade;
    if (!silencioso) $('#conteudo').setAttribute('aria-busy', 'true');
    document.body.classList.add('carregando');
    atualizarURL(cidade);

    try {
      const [dados, ar] = await Promise.all([C.previsao(cidade.lat, cidade.lon), C.qualidadeDoAr(cidade.lat, cidade.lon)]);
      if (pedido !== pedidoAtual) return; // o usuário já escolheu outra cidade
      estado.dados = dados;
      estado.ar = ar;
      estado.diaAberto = null;
      gravar('ultima', cidade);
      gravar('cache', { cidade, dados, ar, quando: Date.now() });
      renderizar();
    } catch (erro) {
      if (pedido !== pedidoAtual) return;
      const cache = ler('cache', null);
      if (cache && Math.abs(cache.cidade.lat - cidade.lat) < 0.01 && Math.abs(cache.cidade.lon - cidade.lon) < 0.01) {
        estado.dados = cache.dados;
        estado.ar = cache.ar;
        renderizar();
        const quando = new Date(cache.quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        avisar(`Sem conexão. Mostrando a última previsão salva (de ${quando}).`, 'alerta', 0);
      } else {
        avisar(navigator.onLine ? 'Não foi possível carregar a previsão agora. Tente de novo em instantes.' : 'Você está sem internet. Conecte-se para ver a previsão.', 'erro', 0);
        console.error(erro);
      }
    } finally {
      if (pedido === pedidoAtual) {
        $('#conteudo').setAttribute('aria-busy', 'false');
        document.body.classList.remove('carregando');
      }
    }
  }

  function atualizarURL(c) {
    const p = new URLSearchParams({ lat: c.lat.toFixed(4), lon: c.lon.toFixed(4), nome: c.nome });
    if (c.regiao) p.set('regiao', c.regiao);
    history.replaceState(null, '', `${location.pathname}?${p}`);
    document.title = `${c.nome} · Céu Aberto`;
  }

  // ---------- Renderização ----------
  function renderizar() {
    const d = estado.dados;
    if (!d) return;
    const atual = d.current;
    const desc = C.descrever(atual.weather_code, atual.is_day === 1);

    document.body.dataset.theme = desc.tema;
    window.Ceu.definirTema(desc.tema);
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.body).getPropertyValue('--cor-tema').trim() || '#1b4b8f';

    const inicio = indiceAgora();
    const proximas = obterProximas();
    const hoje = {
      max: d.daily.temperature_2m_max[0], min: d.daily.temperature_2m_min[0],
      maxTxt: graus(d.daily.temperature_2m_max[0]), minTxt: graus(d.daily.temperature_2m_min[0]),
      uvMax: d.daily.uv_index_max[0] ?? 0,
    };

    renderizarAgora(atual, desc, hoje, proximas);
    renderizarHoras(proximas);
    renderizarDias();
    renderizarDetalhes(atual, inicio);
    renderizarFavoritos();
  }

  function renderizarAgora(atual, desc, hoje, proximas) {
    const c = estado.cidade;
    $('#cidade-nome').textContent = c.nome;
    const quando = dataLocal(atual.time).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    $('#cidade-sub').innerHTML = `${c.regiao ? `${escapar(c.regiao)} · ` : ''}<span class="sem-quebra">${escapar(quando)}, ${hora(atual.time)}</span>`;
    $('#agora-icone').innerHTML = icone(desc.icone, desc.texto);
    $('#agora-temp').innerHTML = `${Math.round(converter(atual.temperature_2m))}<span class="grau">°${estado.unidade.toUpperCase()}</span>`;
    $('#agora-condicao').textContent = desc.texto;
    $('#agora-minmax').innerHTML =
      `<span title="Máxima de hoje">↑ ${hoje.maxTxt}</span><span title="Mínima de hoje">↓ ${hoje.minTxt}</span><span>Sensação ${graus(atual.apparent_temperature)}</span>`;
    $('#dica').textContent = C.dicaDoDia({ atual, hoje, proximas });
    $('#atualizado').textContent = `Atualizado às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;

    atualizarBotaoFavorito();
  }

  function atualizarBotaoFavorito() {
    const fav = ehFavorito(estado.cidade);
    const btn = $('#btn-favorito');
    btn.setAttribute('aria-pressed', fav);
    btn.setAttribute('aria-label', fav ? 'Remover dos favoritos' : 'Salvar nos favoritos');
    btn.title = btn.getAttribute('aria-label');
  }

  function renderizarHoras(proximas) {
    const d = estado.dados;
    // Marca nascer e pôr do sol entre as horas
    const eventosSol = [];
    d.daily.time.forEach((_, i) => {
      eventosSol.push({ iso: d.daily.sunrise[i], tipo: 'nascer' }, { iso: d.daily.sunset[i], tipo: 'por' });
    });

    let html = '';
    proximas.forEach((h, i) => {
      const desc = C.descrever(h.codigo, h.dia);
      const chance = h.chance >= 10 ? `${h.chance}%` : '';
      html += `<div class="hora" data-i="${i}">
          <span class="hora-rotulo">${i === 0 ? 'Agora' : h.hora}</span>
          ${icone(desc.icone, desc.texto)}
          <span class="hora-temp" style="--y:0">${graus(h.temp)}</span>
          <span class="hora-chuva" ${chance ? '' : 'aria-hidden="true"'}>${chance ? `<svg viewBox="0 0 10 14" aria-hidden="true"><path d="M5 1C3 5 1 7 1 9.5a4 4 0 0 0 8 0C9 7 7 5 5 1z"/></svg>${chance}` : '&nbsp;'}</span>
        </div>`;
      const fim = proximas[i + 1]?.iso;
      if (!fim) return;
      eventosSol.filter((e) => e.iso > h.iso && e.iso < fim).forEach((e) => {
        html += `<div class="hora hora-sol">
            <span class="hora-rotulo">${hora(e.iso)}</span>
            ${icone(e.tipo === 'nascer' ? 'limpo-dia' : 'parcial-noite')}
            <span class="hora-temp hora-evento">${e.tipo === 'nascer' ? 'Nascer do sol' : 'Pôr do sol'}</span>
            <span class="hora-chuva">&nbsp;</span>
          </div>`;
      });
    });
    const el = $('#horas');
    el.innerHTML = `<div class="horas-trilho">${html}<svg class="horas-curva" aria-hidden="true"></svg></div>`;
    el.scrollLeft = 0;

    // Resumo em uma frase
    const maxChance = Math.max(...proximas.map((h) => h.chance));
    const temps = proximas.map((h) => h.temp);
    const pico = proximas[temps.indexOf(Math.max(...temps))];
    const chovendoAgora = estado.dados.current.weather_code >= 51;
    $('#resumo-horas').textContent = chovendoAgora
      ? (proximas.slice(1, 4).every((h) => h.chance < 30) ? 'Chovendo agora, mas deve parar em breve.' : 'Chovendo agora, e a chuva deve continuar.')
      : maxChance >= 40
      ? `Chuva possível nas próximas horas (até ${maxChance}%).`
      : `Sem chuva prevista. Mais quente por volta das ${pico.hora} (${graus(pico.temp)}).`;

    requestAnimationFrame(() => desenharCurva(proximas));
  }

  // Desenha a linha de temperatura passando sobre as colunas das horas.
  function desenharCurva(proximas) {
    const trilho = $('.horas-trilho');
    if (!trilho) return;
    const colunas = [...trilho.querySelectorAll('.hora:not(.hora-sol)')];
    const svg = trilho.querySelector('.horas-curva');
    const largura = trilho.scrollWidth;
    const temps = proximas.map((h) => h.temp);
    const tMin = Math.min(...temps), tMax = Math.max(...temps);
    const amplitude = Math.max(tMax - tMin, 4);
    const alto = 34;

    const pontos = colunas.map((col, i) => {
      const y = alto - ((temps[i] - tMin) / amplitude) * alto;
      col.querySelector('.hora-temp').style.setProperty('--y', `${y.toFixed(1)}px`);
      return [col.offsetLeft + col.offsetWidth / 2, y + 4];
    });
    if (pontos.length < 2) return;

    let caminho = `M${pontos[0][0]},${pontos[0][1]}`;
    for (let i = 1; i < pontos.length; i++) {
      const [x0, y0] = pontos[i - 1];
      const [x1, y1] = pontos[i];
      const mx = (x0 + x1) / 2;
      caminho += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`;
    }
    const topo = colunas[0].querySelector('.hora-temp').offsetTop - 2;
    svg.setAttribute('viewBox', `0 0 ${largura} ${alto + 8}`);
    svg.style.width = `${largura}px`;
    svg.style.height = `${alto + 8}px`;
    svg.style.top = `${topo + 26}px`;

    const paradas = pontos.map(([x], i) => `<stop offset="${(x / largura * 100).toFixed(2)}%" stop-color="${corDaTemp(temps[i])}"/>`).join('');
    svg.innerHTML = `<defs><linearGradient id="grad-curva" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${largura}" y2="0">${paradas}</linearGradient></defs>
      <path d="${caminho}" fill="none" stroke="url(#grad-curva)" stroke-width="3" stroke-linecap="round"/>
      ${pontos.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.2"/>`).join('')}`;
  }

  function renderizarDias() {
    const d = estado.dados.daily;
    const n = d.time.length;
    const semanaMin = Math.min(...d.temperature_2m_min);
    const semanaMax = Math.max(...d.temperature_2m_max);
    const faixa = Math.max(semanaMax - semanaMin, 1);
    const atual = estado.dados.current.temperature_2m;

    let html = '';
    for (let i = 0; i < n; i++) {
      const desc = C.descrever(d.weather_code[i], true);
      const min = d.temperature_2m_min[i], max = d.temperature_2m_max[i];
      const esq = ((min - semanaMin) / faixa) * 100;
      const larg = Math.max(((max - min) / faixa) * 100, 4);
      const chance = d.precipitation_probability_max[i] ?? 0;
      const ponto = i === 0 ? `<i class="ponto-agora" style="left:${(((atual - semanaMin) / faixa) * 100).toFixed(1)}%" title="Agora: ${graus(atual)}"></i>` : '';
      const aberto = estado.diaAberto === i;
      const dir = C.direcaoVento(d.wind_direction_10m_dominant[i] ?? 0);
      const uv = d.uv_index_max[i] ?? 0;
      const dataTxt = dataLocal(d.time[i]).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

      html += `<li class="dia${aberto ? ' aberto' : ''}">
        <button class="dia-linha" type="button" aria-expanded="${aberto}" aria-controls="dia-${i}" data-i="${i}">
          <span class="dia-nome">${nomeDoDia(d.time[i], i)}</span>
          <span class="dia-icone">${icone(desc.icone, desc.texto)}${chance >= 20 ? `<small>${chance}%</small>` : ''}</span>
          <span class="dia-min">${graus(min)}</span>
          <span class="dia-barra"><span class="dia-faixa" style="left:${esq.toFixed(1)}%;width:${larg.toFixed(1)}%;background:linear-gradient(90deg,${corDaTemp(min)},${corDaTemp(max)})"></span>${ponto}</span>
          <span class="dia-max">${graus(max)}</span>
          <svg class="dia-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
        </button>
        <div class="dia-extra" id="dia-${i}" ${aberto ? '' : 'hidden'}>
          <p class="dia-data">${capitalizar(escapar(dataTxt))} · ${escapar(desc.texto)}</p>
          <dl>
            <div><dt>Chuva</dt><dd>${chance}% · ${(d.precipitation_sum[i] ?? 0).toFixed(1).replace('.', ',')} mm</dd></div>
            <div><dt>Vento máx.</dt><dd>${Math.round(d.wind_speed_10m_max[i] ?? 0)} km/h ${dir.sigla}</dd></div>
            <div><dt>UV máx.</dt><dd>${Math.round(uv)} · ${C.nivelUV(uv).texto}</dd></div>
            <div><dt>Sol</dt><dd>↑ ${hora(d.sunrise[i])} · ↓ ${hora(d.sunset[i])}</dd></div>
          </dl>
        </div>
      </li>`;
    }
    $('#dias').innerHTML = html;
  }

  function cartao(titulo, iconeSvg, corpo, extraClasse = '') {
    return `<article class="cartao-vidro detalhe ${extraClasse}">
      <h3><svg viewBox="0 0 24 24" aria-hidden="true">${iconeSvg}</svg>${titulo}</h3>${corpo}</article>`;
  }

  function renderizarDetalhes(atual, inicio) {
    const d = estado.dados;
    const cards = [];

    // Sensação térmica
    const dif = atual.apparent_temperature - atual.temperature_2m;
    const sensTxt = Math.abs(dif) < 1.5 ? 'Parecida com a temperatura real.'
      : dif > 0 ? 'A umidade faz parecer mais quente.' : (atual.wind_speed_10m > 15 ? 'O vento faz parecer mais frio.' : 'Parece mais frio do que está.');
    cards.push(cartao('Sensação térmica', '<path d="M14 14.8V5a2 2 0 1 0-4 0v9.8a4 4 0 1 0 4 0z"/>',
      `<p class="valor">${graus(atual.apparent_temperature)}</p><p class="nota">${sensTxt}</p>`));

    // Umidade
    const orvalho = atual.dew_point_2m;
    cards.push(cartao('Umidade', '<path d="M12 3c-3 4.5-6 7.6-6 11a6 6 0 0 0 12 0c0-3.4-3-6.5-6-11z"/>',
      `<p class="valor">${Math.round(atual.relative_humidity_2m)}%</p>
       <div class="medidor"><i style="width:${atual.relative_humidity_2m}%"></i></div>
       <p class="nota">${orvalho != null ? `Ponto de orvalho: ${graus(orvalho)}.` : ''}</p>`));

    // Vento
    const dir = C.direcaoVento(atual.wind_direction_10m);
    cards.push(cartao('Vento', '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h7"/>',
      `<div class="vento">
        <p class="valor">${Math.round(atual.wind_speed_10m)}<small> km/h</small></p>
        <div class="bussola" aria-hidden="true">
          <span class="pn">N</span><span class="pl">L</span><span class="ps">S</span><span class="po">O</span>
          <svg viewBox="0 0 100 100" style="transform:rotate(${atual.wind_direction_10m + 180}deg)"><path d="M50 14 58 40H42z"/><line x1="50" y1="38" x2="50" y2="84"/></svg>
        </div>
      </div>
      <p class="nota">${C.escalaBeaufort(atual.wind_speed_10m)}, vindo do ${dir.nome}. Rajadas de ${Math.round(atual.wind_gusts_10m)} km/h.</p>`));

    // Índice UV
    const uv = atual.uv_index ?? 0;
    const nUV = C.nivelUV(uv);
    cards.push(cartao('Índice UV', '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
      `<p class="valor">${Math.round(uv)} <small class="selo" style="--c:${nUV.cor}">${nUV.texto}</small></p>
       <div class="medidor medidor-uv"><b style="left:${Math.min(uv / 11, 1) * 100}%"></b></div>
       <p class="nota">Máximo hoje: ${Math.round(d.daily.uv_index_max[0] ?? 0)}. ${uv >= 3 ? 'Use protetor solar.' : 'Sem necessidade de proteção extra agora.'}</p>`));

    // Sol (fica na coluna da esquerda, embaixo do "agora")
    $('#sol').innerHTML = `<h3><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 18a5 5 0 0 0-10 0M12 2v7M4.2 10.2l1.4 1.4M1 18h2M21 18h2M18.4 11.6l1.4-1.4M23 22H1M8 6l4-4 4 4"/></svg>Nascer e pôr do sol</h3>${arcoDoSol(atual)}`;

    // Qualidade do ar
    if (estado.ar && estado.ar.us_aqi != null) {
      const aqi = estado.ar.us_aqi;
      const nAr = C.nivelAr(aqi);
      cards.push(cartao('Qualidade do ar', '<path d="M4 12h10a3 3 0 1 0-3-3M4 16h14a3 3 0 1 1-3 3M4 8h4"/>',
        `<p class="valor">${Math.round(aqi)} <small class="selo" style="--c:${nAr.cor}">${nAr.texto}</small></p>
         <div class="medidor medidor-ar"><b style="left:${Math.min(aqi / 300, 1) * 100}%"></b></div>
         <p class="nota">${nAr.dica}${estado.ar.pm2_5 != null ? ` PM2,5: ${Math.round(estado.ar.pm2_5)} µg/m³.` : ''}</p>`));
    }

    // Chuva
    const chuvaHoje = d.daily.precipitation_sum[0] ?? 0;
    const proxChuva = d.daily.precipitation_probability_max.findIndex((p, i) => i > 0 && p >= 50);
    const prox3h = d.hourly.precipitation.slice(inicio, inicio + 3).reduce((a, b) => a + (b || 0), 0);
    cards.push(cartao('Chuva', '<path d="M16 13V8a4 4 0 0 0-8 0M7 19l-1 2M12 19l-1 2M17 19l-1 2M4 15h16"/>',
      `<p class="valor">${chuvaHoje.toFixed(1).replace('.', ',')}<small> mm hoje</small></p>
       <p class="nota">${prox3h > 0.1 ? `${prox3h.toFixed(1).replace('.', ',')} mm previstos nas próximas 3 horas.` : 'Nada previsto nas próximas 3 horas.'}
       ${proxChuva > 0 ? `<br>Próximo dia chuvoso: ${nomeDoDia(d.daily.time[proxChuva], proxChuva).toLowerCase()}.` : '<br>Semana sem grandes chances de chuva.'}</p>`));

    // Pressão
    const p = atual.pressure_msl;
    const pTxt = p > 1020 ? 'Pressão alta: tende a tempo firme.' : p < 1005 ? 'Pressão baixa: tempo pode mudar.' : 'Pressão dentro do normal.';
    cards.push(cartao('Pressão', '<circle cx="12" cy="12" r="9"/><path d="m12 12 4-4M7 15h.01M12 7h.01"/>',
      `<p class="valor">${Math.round(p)}<small> hPa</small></p><p class="nota">${pTxt}</p>`));

    // Visibilidade
    if (atual.visibility != null) {
      const km = atual.visibility / 1000;
      const vTxt = km >= 10 ? 'Visibilidade excelente.' : km >= 4 ? 'Boa visibilidade.' : km >= 1 ? 'Visibilidade reduzida.' : 'Muito baixa: cuidado ao dirigir.';
      cards.push(cartao('Visibilidade', '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
        `<p class="valor">${km >= 10 ? Math.round(km) : km.toFixed(1).replace('.', ',')}<small> km</small></p><p class="nota">${vTxt}</p>`));
    }

    $('#detalhes').innerHTML = cards.join('');
  }

  function arcoDoSol(atual) {
    const d = estado.dados.daily;
    const nasce = dataLocal(d.sunrise[0]);
    const poe = dataLocal(d.sunset[0]);
    const agora = dataLocal(atual.time);
    const total = poe - nasce;
    const k = Math.min(Math.max((agora - nasce) / total, 0), 1);
    const ang = Math.PI * (1 - k);
    const cx = 150 + Math.cos(ang) * 120, cy = 120 - Math.sin(ang) * 100;
    const duracao = Math.round(total / 60000);
    const ehDia = agora >= nasce && agora <= poe;
    let falta = '';
    if (ehDia) {
      const m = Math.round((poe - agora) / 60000);
      falta = `O sol se põe em ${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}.`;
    } else if (agora < nasce) {
      const m = Math.round((nasce - agora) / 60000);
      falta = `O sol nasce em ${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}.`;
    } else {
      falta = `Amanhã o sol nasce às ${hora(d.sunrise[1])}.`;
    }
    return `<div class="sol">
      <svg viewBox="0 0 300 140" class="sol-arco" aria-hidden="true">
        <defs><linearGradient id="grad-sol" x1="0" x2="1"><stop offset="0" stop-color="#ffb347"/><stop offset=".5" stop-color="#ffe066"/><stop offset="1" stop-color="#ff7e5f"/></linearGradient></defs>
        <line x1="10" y1="120" x2="290" y2="120" class="sol-horizonte"/>
        <path d="M30 120 A120 100 0 0 1 270 120" class="sol-caminho"/>
        ${ehDia ? `<path d="M30 120 A120 100 0 0 1 ${cx.toFixed(1)} ${cy.toFixed(1)}" class="sol-feito"/>` : ''}
        <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="9" class="${ehDia ? 'sol-bola' : 'sol-bola apagado'}"/>
      </svg>
      <div class="sol-horarios">
        <div><span>Nascer</span><strong>${hora(d.sunrise[0])}</strong></div>
        <div class="sol-meio"><span>Duração do dia</span><strong>${Math.floor(duracao / 60)}h ${String(duracao % 60).padStart(2, '0')}min</strong></div>
        <div><span>Pôr</span><strong>${hora(d.sunset[0])}</strong></div>
      </div>
      <p class="nota">${falta}</p>
    </div>`;
  }

  // ---------- Favoritos ----------
  const mesmaCidade = (a, b) => a && b && Math.abs(a.lat - b.lat) < 0.01 && Math.abs(a.lon - b.lon) < 0.01;
  const ehFavorito = (c) => estado.favoritos.some((f) => mesmaCidade(f, c));

  function alternarFavorito() {
    const c = estado.cidade;
    if (!c) return;
    if (ehFavorito(c)) {
      estado.favoritos = estado.favoritos.filter((f) => !mesmaCidade(f, c));
      avisar(`${c.nome} saiu dos favoritos.`, 'info', 2500);
    } else {
      estado.favoritos = [...estado.favoritos, { nome: c.nome, regiao: c.regiao, lat: c.lat, lon: c.lon }].slice(-8);
      avisar(`${c.nome} foi salva nos favoritos ⭐`, 'info', 2500);
    }
    gravar('favoritos', estado.favoritos);
    atualizarBotaoFavorito();
    renderizarFavoritos();
  }

  function renderizarFavoritos() {
    const nav = $('#favoritos');
    if (!estado.favoritos.length) { nav.innerHTML = ''; nav.hidden = true; return; }
    nav.hidden = false;
    nav.innerHTML = estado.favoritos.map((f, i) => `
      <span class="chip${mesmaCidade(f, estado.cidade) ? ' ativo' : ''}">
        <button type="button" data-fav="${i}">${escapar(f.nome)}</button>
        <button type="button" class="chip-x" data-remover="${i}" aria-label="Remover ${escapar(f.nome)} dos favoritos">×</button>
      </span>`).join('');
  }

  // ---------- Busca com sugestões ----------
  const campo = $('#busca-campo');
  const lista = $('#sugestoes');
  let sugestoes = [];
  let selecionada = -1;
  let espera;

  function mostrarSugestoes(itens, mensagem) {
    sugestoes = itens;
    selecionada = itens.length ? 0 : -1;
    if (!itens.length && !mensagem) { fecharSugestoes(); return; }
    lista.innerHTML = itens.length
      ? itens.map((c, i) => `<li role="option" id="sug-${i}" data-i="${i}" aria-selected="${i === selecionada}">
          <span class="sug-bandeira">${bandeira(c.pais)}</span>
          <span><strong>${escapar(c.nome)}</strong><small>${escapar(c.regiao)}</small></span></li>`).join('')
      : `<li class="sug-vazia">${mensagem}</li>`;
    lista.hidden = false;
    campo.setAttribute('aria-expanded', 'true');
    campo.setAttribute('aria-activedescendant', selecionada >= 0 ? `sug-${selecionada}` : '');
  }

  function fecharSugestoes() {
    lista.hidden = true;
    campo.setAttribute('aria-expanded', 'false');
    campo.removeAttribute('aria-activedescendant');
  }

  // Sigla do país num selo (bandeiras em emoji não aparecem no Windows).
  function bandeira(cod) {
    return cod && cod.length === 2 ? escapar(cod.toUpperCase()) : '–';
  }

  function destacar(i) {
    selecionada = i;
    lista.querySelectorAll('li[role="option"]').forEach((li, k) => li.setAttribute('aria-selected', k === i));
    campo.setAttribute('aria-activedescendant', `sug-${i}`);
    lista.querySelector(`#sug-${i}`)?.scrollIntoView({ block: 'nearest' });
  }

  function escolher(c) {
    fecharSugestoes();
    campo.value = '';
    campo.blur();
    carregar({ nome: c.nome, regiao: c.regiao, lat: c.lat, lon: c.lon });
  }

  campo.addEventListener('input', () => {
    clearTimeout(espera);
    const termo = campo.value.trim();
    if (termo.length < 2) { fecharSugestoes(); return; }
    espera = setTimeout(async () => {
      try {
        const res = await C.buscarCidades(termo);
        if (campo.value.trim() !== termo) return;
        mostrarSugestoes(res, `Nenhuma cidade encontrada para “${escapar(termo)}”.`);
      } catch {
        mostrarSugestoes([], 'Não deu para buscar agora. Verifique a internet.');
      }
    }, 250);
  });

  campo.addEventListener('keydown', (e) => {
    if (lista.hidden || !sugestoes.length) {
      if (e.key === 'Escape') { campo.value = ''; campo.blur(); }
      return;
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); destacar((selecionada + 1) % sugestoes.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); destacar((selecionada - 1 + sugestoes.length) % sugestoes.length); }
    else if (e.key === 'Escape') fecharSugestoes();
  });

  $('#busca').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sugestoes[selecionada] && !lista.hidden) { escolher(sugestoes[selecionada]); return; }
    const termo = campo.value.trim();
    if (termo.length < 2) return;
    try {
      const res = await C.buscarCidades(termo);
      if (res.length) escolher(res[0]);
      else mostrarSugestoes([], `Nenhuma cidade encontrada para “${escapar(termo)}”.`);
    } catch { avisar('Não deu para buscar agora. Verifique a internet.', 'erro'); }
  });

  lista.addEventListener('mousedown', (e) => {
    const li = e.target.closest('li[data-i]');
    if (li) { e.preventDefault(); escolher(sugestoes[Number(li.dataset.i)]); }
  });
  campo.addEventListener('blur', () => setTimeout(fecharSugestoes, 120));

  // ---------- Localização ----------
  function usarLocalizacao({ silencioso = false } = {}) {
    return new Promise((resolver) => {
      if (!('geolocation' in navigator)) {
        if (!silencioso) avisar('Seu navegador não permite localização.', 'erro');
        resolver(false); return;
      }
      const btn = $('#btn-local');
      btn.classList.add('girando');
      navigator.geolocation.getCurrentPosition(async (pos) => {
        const { latitude: lat, longitude: lon } = pos.coords;
        const lugar = await C.nomeDoLugar(lat, lon);
        btn.classList.remove('girando');
        await carregar({ nome: lugar?.nome || 'Minha localização', regiao: lugar?.regiao || '', lat, lon });
        resolver(true);
      }, (erro) => {
        btn.classList.remove('girando');
        if (!silencioso) {
          avisar(erro.code === 1
            ? 'Você não liberou a localização. Libere no navegador ou busque a cidade pelo nome.'
            : 'Não consegui descobrir sua localização. Busque a cidade pelo nome.', 'alerta');
        }
        resolver(false);
      }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 10 * 60 * 1000 });
    });
  }

  // ---------- Unidades ----------
  function definirUnidade(u) {
    estado.unidade = u;
    gravar('unidade', u);
    document.querySelectorAll('[data-unidade]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.unidade === u));
    renderizar();
  }

  // ---------- Eventos ----------
  $('#btn-local').addEventListener('click', () => usarLocalizacao());
  $('#btn-favorito').addEventListener('click', alternarFavorito);
  document.querySelectorAll('[data-unidade]').forEach((b) => b.addEventListener('click', () => definirUnidade(b.dataset.unidade)));

  $('#favoritos').addEventListener('click', (e) => {
    const rem = e.target.closest('[data-remover]');
    if (rem) {
      estado.favoritos.splice(Number(rem.dataset.remover), 1);
      gravar('favoritos', estado.favoritos);
      renderizar();
      return;
    }
    const fav = e.target.closest('[data-fav]');
    if (fav) carregar(estado.favoritos[Number(fav.dataset.fav)]);
  });

  $('#dias').addEventListener('click', (e) => {
    const b = e.target.closest('.dia-linha');
    if (!b) return;
    const i = Number(b.dataset.i);
    estado.diaAberto = estado.diaAberto === i ? null : i;
    document.querySelectorAll('.dia').forEach((li, k) => {
      const aberto = k === estado.diaAberto;
      li.classList.toggle('aberto', aberto);
      li.querySelector('.dia-linha').setAttribute('aria-expanded', aberto);
      li.querySelector('.dia-extra').hidden = !aberto;
    });
  });

  // Arrastar a faixa de horas com o mouse
  (() => {
    const el = $('#horas');
    let x0 = null, s0 = 0;
    el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') { x0 = e.clientX; s0 = el.scrollLeft; el.classList.add('arrastando'); } });
    window.addEventListener('pointermove', (e) => { if (x0 !== null) el.scrollLeft = s0 - (e.clientX - x0); });
    window.addEventListener('pointerup', () => { x0 = null; el.classList.remove('arrastando'); });
  })();

  document.addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '/') { e.preventDefault(); campo.focus(); }
    else if (e.key.toLowerCase() === 'l') usarLocalizacao();
    else if (e.key.toLowerCase() === 'u') definirUnidade(estado.unidade === 'c' ? 'f' : 'c');
  });

  let tempoRedim;
  window.addEventListener('resize', () => {
    clearTimeout(tempoRedim);
    tempoRedim = setTimeout(() => estado.dados && desenharCurva(obterProximas()), 150);
  });
  function indiceAgora() {
    const d = estado.dados;
    return Math.max(0, d.hourly.time.indexOf(`${d.current.time.slice(0, 13)}:00`));
  }
  function obterProximas() {
    const d = estado.dados;
    const inicio = indiceAgora();
    return d.hourly.time.slice(inicio, inicio + 24).map((t, k) => ({
      iso: t, hora: horaCurta(t), temp: d.hourly.temperature_2m[inicio + k],
      chance: d.hourly.precipitation_probability[inicio + k] ?? 0, codigo: d.hourly.weather_code[inicio + k], dia: d.hourly.is_day[inicio + k] === 1,
    }));
  }

  // Atualiza sozinho de tempos em tempos
  setInterval(() => { if (!document.hidden && estado.cidade) carregar(estado.cidade, { silencioso: true }); }, ATUALIZAR_A_CADA);
  window.addEventListener('online', () => { $('#aviso').hidden = true; if (estado.cidade) carregar(estado.cidade, { silencioso: true }); });
  window.addEventListener('offline', () => avisar('Você ficou sem internet. A previsão volta a atualizar quando conectar.', 'alerta', 0));

  // ---------- Início ----------
  async function iniciar() {
    document.querySelectorAll('[data-unidade]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.unidade === estado.unidade));
    renderizarFavoritos();

    const p = new URLSearchParams(location.search);
    if (p.has('lat') && p.has('lon')) {
      const lat = Number(p.get('lat')), lon = Number(p.get('lon'));
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        carregar({ nome: p.get('nome') || 'Local escolhido', regiao: p.get('regiao') || '', lat, lon });
        return;
      }
    }
    const ultima = ler('ultima', null);
    if (ultima) { carregar(ultima); return; }
    const ok = await usarLocalizacao({ silencioso: true });
    if (!ok) carregar(PADRAO);
  }

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  iniciar();
})();
