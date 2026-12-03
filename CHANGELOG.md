# Changelog

Todas as alterações relevantes do **Flix Launcher** serão documentadas neste arquivo.

## [v0.0.2] — PT-BR Completo, Cruzamento Filmes/IPTV e APK Android TV

### Adicionado & Melhorado
- **Interface 100% em Português do Brasil (PT-BR)**: tradução completa da tela inicial, configurações, busca, menus de contexto, gêneros, papéis de parede, perfis, modais e títulos de filmes/séries da API.
- **API de Filmes & Séries integrada ao Catálogo IPTV**: cada filme e série retornado pelo Cinemeta/Stremio é verificado automaticamente no catálogo IPTV (Saimo VOD + listas M3U do usuário), exibindo selo **`IPTV`** / **`Disponível no IPTV`**, filtro **`Somente disponíveis no IPTV`** e reprodução direta (Dublado, Legendado e Episódios) no player interno.
- **APK Android TV v0.0.2**: atualização da versão para `0.0.2` (`versionCode` 2) com auto-update apontando para `kaiaum01/KPlayer-Flix` (`FlixLauncher-TV-v0.0.2.apk`).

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
