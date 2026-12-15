/* Dados: chamadas à API Open-Meteo e tradução dos códigos do tempo para português. */
(function () {
  'use strict';

  const API = {
    previsao: 'https://api.open-meteo.com/v1/forecast',
    geocodificacao: 'https://geocoding-api.open-meteo.com/v1/search',
    ar: 'https://air-quality-api.open-meteo.com/v1/air-quality',
    reverso: 'https://api.bigdatacloud.net/data/reverse-geocode-client',
  };

  // Códigos WMO usados pela Open-Meteo → texto em português + ícone + tema do fundo
  const CODIGOS = {
    0: ['Céu limpo', 'limpo', 'limpo'],
    1: ['Predominantemente limpo', 'parcial', 'limpo'],
    2: ['Parcialmente nublado', 'parcial', 'nublado'],
    3: ['Nublado', 'nublado', 'nublado'],
    45: ['Neblina', 'nevoa', 'nevoa'],
    48: ['Neblina com geada', 'nevoa', 'nevoa'],
    51: ['Garoa fraca', 'garoa', 'chuva'],
    53: ['Garoa', 'garoa', 'chuva'],
    55: ['Garoa forte', 'garoa', 'chuva'],
    56: ['Garoa congelante', 'garoa', 'chuva'],
    57: ['Garoa congelante forte', 'garoa', 'chuva'],
    61: ['Chuva fraca', 'chuva', 'chuva'],
    63: ['Chuva', 'chuva', 'chuva'],
    65: ['Chuva forte', 'chuva-forte', 'chuva'],
    66: ['Chuva congelante', 'chuva', 'chuva'],
    67: ['Chuva congelante forte', 'chuva-forte', 'chuva'],
    71: ['Neve fraca', 'neve', 'neve'],
    73: ['Neve', 'neve', 'neve'],
    75: ['Neve forte', 'neve', 'neve'],
    77: ['Grãos de neve', 'neve', 'neve'],
    80: ['Pancadas de chuva fracas', 'chuva', 'chuva'],
    81: ['Pancadas de chuva', 'chuva', 'chuva'],
    82: ['Pancadas de chuva fortes', 'chuva-forte', 'chuva'],
    85: ['Pancadas de neve', 'neve', 'neve'],
    86: ['Pancadas de neve fortes', 'neve', 'neve'],
    95: ['Trovoada', 'tempestade', 'tempestade'],
    96: ['Trovoada com granizo', 'tempestade', 'tempestade'],
    99: ['Trovoada com granizo forte', 'tempestade', 'tempestade'],
  };

  /** Descreve um código do tempo: texto, ícone e tema do fundo (dia/noite). */
  function descrever(codigo, ehDia = true) {
    const [texto, icone, tema] = CODIGOS[codigo] || ['Tempo indefinido', 'nublado', 'nublado'];
    let ic = icone;
    if (icone === 'limpo' || icone === 'parcial') ic = `${icone}-${ehDia ? 'dia' : 'noite'}`;
    let textoFinal = texto;
    if (!ehDia && codigo <= 1) textoFinal = codigo === 0 ? 'Noite limpa' : 'Noite predominantemente limpa';
    return { texto: textoFinal, icone: ic, tema: `${tema}-${ehDia ? 'dia' : 'noite'}` };
  }

  async function buscarJSON(url, ms = 12000) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      if (!r.ok) throw new Error(`Erro ${r.status} ao falar com o servidor do tempo.`);
      return await r.json();
    } finally {
      clearTimeout(t);
    }
  }

  /** Busca cidades pelo nome (autocompletar). */
  async function buscarCidades(nome) {
    const url = `${API.geocodificacao}?name=${encodeURIComponent(nome)}&count=7&language=pt&format=json`;
    const dados = await buscarJSON(url, 8000);
    return (dados.results || []).map((c) => ({
      id: c.id,
      nome: c.name,
      regiao: [c.admin1, c.country].filter(Boolean).join(', '),
      pais: c.country_code,
      lat: c.latitude,
      lon: c.longitude,
    }));
  }

  /** Descobre o nome do lugar a partir das coordenadas (para "minha localização"). */
  async function nomeDoLugar(lat, lon) {
    try {
      const d = await buscarJSON(`${API.reverso}?latitude=${lat}&longitude=${lon}&localityLanguage=pt`, 6000);
      const nome = d.city || d.locality || d.principalSubdivision;
      if (!nome) return null;
      return { nome, regiao: [d.principalSubdivision !== nome ? d.principalSubdivision : '', d.countryName].filter(Boolean).join(', ') };
    } catch {
      return null;
    }
  }

  /** Previsão completa: agora, 48 horas e 8 dias. */
  async function previsao(lat, lon) {
    const p = new URLSearchParams({
      latitude: lat, longitude: lon, timezone: 'auto', forecast_days: '8',
      current: [
        'temperature_2m', 'relative_humidity_2m', 'apparent_temperature', 'is_day', 'precipitation',
        'weather_code', 'cloud_cover', 'pressure_msl', 'wind_speed_10m', 'wind_direction_10m',
        'wind_gusts_10m', 'visibility', 'uv_index', 'dew_point_2m',
      ].join(','),
      hourly: ['temperature_2m', 'precipitation_probability', 'precipitation', 'weather_code', 'is_day', 'wind_speed_10m'].join(','),
      daily: [
        'weather_code', 'temperature_2m_max', 'temperature_2m_min', 'sunrise', 'sunset', 'uv_index_max',
        'precipitation_probability_max', 'precipitation_sum', 'wind_speed_10m_max', 'wind_direction_10m_dominant',
      ].join(','),
    });
    return buscarJSON(`${API.previsao}?${p}`);
  }

  /** Qualidade do ar (não é essencial: se falhar, o app segue sem ela). */
  async function qualidadeDoAr(lat, lon) {
    try {
      const d = await buscarJSON(`${API.ar}?latitude=${lat}&longitude=${lon}&current=us_aqi,pm2_5,pm10&timezone=auto`, 8000);
      return d.current || null;
    } catch {
      return null;
    }
  }

  // ---------- Textos e classificações ----------

  function nivelUV(uv) {
    if (uv < 3) return { texto: 'Baixo', cor: '#4cc38a' };
    if (uv < 6) return { texto: 'Moderado', cor: '#f5c542' };
    if (uv < 8) return { texto: 'Alto', cor: '#f59342' };
    if (uv < 11) return { texto: 'Muito alto', cor: '#ef5a5a' };
    return { texto: 'Extremo', cor: '#a35bd6' };
  }

  function nivelAr(aqi) {
    if (aqi <= 50) return { texto: 'Boa', cor: '#4cc38a', dica: 'Ótimo para atividades ao ar livre.' };
    if (aqi <= 100) return { texto: 'Moderada', cor: '#f5c542', dica: 'Pessoas sensíveis devem evitar esforço prolongado.' };
    if (aqi <= 150) return { texto: 'Ruim p/ sensíveis', cor: '#f59342', dica: 'Crianças, idosos e asmáticos: reduzam o esforço ao ar livre.' };
    if (aqi <= 200) return { texto: 'Ruim', cor: '#ef5a5a', dica: 'Evite exercícios ao ar livre.' };
    if (aqi <= 300) return { texto: 'Muito ruim', cor: '#a35bd6', dica: 'Fique em ambientes fechados se puder.' };
    return { texto: 'Péssima', cor: '#8a3b52', dica: 'Alerta de saúde: evite sair.' };
  }

  const PONTOS = ['N', 'NNE', 'NE', 'ENE', 'L', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];
  const NOMES_PONTOS = { N: 'norte', L: 'leste', S: 'sul', O: 'oeste', NE: 'nordeste', SE: 'sudeste', SO: 'sudoeste', NO: 'noroeste' };
  function direcaoVento(graus) {
    const sigla = PONTOS[Math.round(graus / 22.5) % 16];
    return { sigla, nome: NOMES_PONTOS[sigla] || sigla };
  }

  function escalaBeaufort(kmh) {
    const limites = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118];
    const nomes = ['Calmo', 'Aragem', 'Brisa leve', 'Brisa fraca', 'Brisa moderada', 'Brisa forte', 'Vento fresco',
      'Vento forte', 'Ventania', 'Ventania forte', 'Tempestade', 'Tempestade violenta', 'Furacão'];
    const i = limites.findIndex((l) => kmh < l);
    return nomes[i === -1 ? 12 : i];
  }

  /** Uma dica curta e útil, escolhida pelo que mais importa agora. */
  function dicaDoDia({ atual, hoje, proximas }) {
    const chuvaLogo = proximas.slice(0, 6).find((h) => h.chance >= 60);
    if ([95, 96, 99].includes(atual.weather_code)) return '⚡ Trovoada agora. Fique longe de áreas abertas e de árvores isoladas.';
    if (atual.precipitation > 0 || [61, 63, 65, 80, 81, 82].includes(atual.weather_code)) return '☔ Está chovendo. Guarda-chuva na mão e cuidado com o chão escorregadio.';
    if (chuvaLogo) return `☔ Chance de chuva de ${chuvaLogo.chance}% por volta das ${chuvaLogo.hora}. Vale levar o guarda-chuva.`;
    if (atual.is_day && hoje.uvMax >= 8) return `🧴 Índice UV ${nivelUV(hoje.uvMax).texto.toLowerCase()} hoje (${Math.round(hoje.uvMax)}). Protetor solar, boné e água.`;
    if (atual.apparent_temperature >= 32) return '🥤 Calor forte. Beba bastante água e procure sombra nas horas mais quentes.';
    if (atual.apparent_temperature <= 12) return '🧣 Friozinho! Um agasalho vai fazer diferença hoje.';
    if (hoje.max - hoje.min >= 12) return `🧥 Grande variação hoje: de ${hoje.minTxt} a ${hoje.maxTxt}. Vista-se em camadas.`;
    if (atual.wind_speed_10m >= 35) return '🌬️ Vento forte. Atenção com objetos soltos e guarda-chuvas.';
    if (atual.relative_humidity_2m <= 30) return '💧 Ar seco. Hidrate-se e evite exercícios intensos à tarde.';
    if (atual.weather_code <= 1 && atual.is_day) return '😎 Dia bonito! Ótimo para ficar ao ar livre.';
    if (!atual.is_day && atual.weather_code <= 1) return '🌙 Céu limpo esta noite. Boa hora para olhar as estrelas.';
    return '👍 Tempo tranquilo, sem surpresas previstas para as próximas horas.';
  }

  window.Clima = {
    buscarCidades, nomeDoLugar, previsao, qualidadeDoAr,
    descrever, nivelUV, nivelAr, direcaoVento, escalaBeaufort, dicaDoDia,
  };
})();
