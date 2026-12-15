# ☀️ Céu Aberto · Previsão do tempo

Aplicativo web de previsão do tempo, em português, feito com **HTML, CSS e JavaScript puros** (sem frameworks e sem chave de API).

![Prévia do Céu Aberto](docs/previa.png)

## O que ele faz

- **Agora:** temperatura, sensação térmica, máxima e mínima, e uma **dica do dia** (guarda-chuva, protetor solar, agasalho…).
- **Próximas 24 horas:** ícones, chance de chuva e uma **curva de temperatura** colorida, com o horário do nascer e do pôr do sol no meio das horas.
- **Próximos 7 dias:** barras de mínima e máxima na mesma escala da semana; toque num dia para ver chuva, vento, UV e horários do sol.
- **Detalhes:** umidade e ponto de orvalho, vento com bússola, índice UV, qualidade do ar, chuva, pressão, visibilidade e o caminho do sol no céu.
- **Busca de cidades** com sugestões (setas do teclado + Enter) e **minha localização** (GPS).
- **Favoritos**, troca **°C / °F**, link compartilhável (a cidade vai na URL).
- **Fundo animado** que muda com o tempo: sol, noite estrelada, nuvens, chuva, neve e relâmpagos.
- **Funciona sem internet** com a última previsão salva, e pode ser **instalado** no celular (PWA).
- Acessível: navegação por teclado, leitores de tela e respeito a quem prefere menos animação.

Atalhos: `/` buscar · `L` minha localização · `U` trocar °C/°F.

## Funciona em qualquer sistema

Roda no navegador, então funciona em **Windows, macOS, Linux, Android e iPhone/iPad**, no Chrome, Edge, Firefox, Safari e Opera.

- **Instalar como app:** no Android/Chrome/Edge, menu → *Instalar app*. No iPhone/iPad (Safari), botão Compartilhar → *Adicionar à Tela de Início*. No computador, ícone de instalar na barra de endereço.
- Ícones PNG para iPhone e Android, telas com "notch", datas lidas do mesmo jeito em todos os navegadores e sem depender de emojis de bandeira (que não aparecem no Windows).

## Como abrir

Basta abrir o `index.html` no navegador. Para a localização e o modo offline funcionarem 100%, sirva a pasta por HTTP:

```bash
python -m http.server 8000
# depois acesse http://localhost:8000
```

## Estrutura

```
index.html            página
css/style.css         visual (temas por tipo de tempo, responsivo)
js/clima.js           API Open-Meteo + tradução dos códigos do tempo
js/icones.js          ícones SVG animados
js/ceu.js             fundo animado em canvas
js/app.js             interface: busca, favoritos, hora a hora, 7 dias, detalhes
sw.js                 service worker (offline)
manifest.webmanifest  instalação como app
```

## Créditos

Dados meteorológicos: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0). Nome do lugar pela localização: [BigDataCloud](https://www.bigdatacloud.com/).
