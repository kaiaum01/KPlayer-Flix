# Changelog

Todas as alterações relevantes do **Flix Launcher** serão documentadas neste arquivo.

## [v0.0.1] — Release Inicial

### Adicionado
- **Launcher Cinematográfico**: 4 temas (`Cinema`, `Glass`, `Midnight`, `Minimal`), papéis de parede Bing Archive e vídeos aéreos Apple TV / Fire TV, relógio Duo/Thin/Bold com arco solar e modo paisagem.
- **TV ao Vivo (IPTV + EPG)**: 408+ canais Saimo com player HLS em tela dividida (`hls.js`), guia EPG XMLTV em segundo plano, suporte a listas M3U por URL/upload e proxy de streaming seguro.
- **Filmes & Séries**: integração dupla com catálogo Saimo VOD (Destaques, Animes, Doramas, Kids, Novelas, Gêneros, índice A–Z, Dublado/Legendado e temporadas/episódios) e catálogos Cinemeta/Stremio.
- **Casa Inteligente (Tuya / Smart Life)**: login via QR Code, varredura LAN UDP, controle de brilho/energia, Modo Cinema / Desligar Tudo e botões rápidos fixáveis na tela inicial.
- **Rádio Online**: diretório Radio-Browser com filtros por país/gênero, favoritas, URLs personalizadas e mini-player persistente em segundo plano.
- **Esportes & Notícias**: placar ao vivo via ESPN Soccer API com filtro de time favorito e detalhes da partida; leitor RSS de notícias (G1, GE, BBC Brasil) com suporte opcional a NewsData.io.
- **Clima 7 dias**: detecção automática de localização e previsão Open-Meteo estendida.
- **Atualização Automática via GitHub**: verificação de novas releases pela API do GitHub e `updates/latest.json`, workflows automatizados de release (`.github/workflows/release.yml`), CI/verificação contínua e Dependabot.
