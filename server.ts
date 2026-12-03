import { execFile } from 'child_process';
import dns from 'dns/promises';
import express from 'express';
import fs from 'fs';
import net from 'net';
import path from 'path';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);
import {
  deepMatchInIptvCatalog,
  getSaimoChannels,
  getSeriesEpisodes,
  getVodIndex,
  getVodMoviesByLetter,
  getVodSeriesByLetter,
  lookupEpg,
  matchTitleInVodIndex,
  parseM3uContent,
  resolveMovieSources,
  type SaimoChannel,
} from './server/saimoService.ts';
import {
  bulkPowerDevices,
  getDeviceSpec,
  getTuyaStatus,
  listTuyaDevices,
  logoutSmartLifeQr,
  pollSmartLifeQr,
  scanTuyaLan,
  sendDeviceCommands,
  startSmartLifeQr,
} from './server/tuyaService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '4mb' }));

// Simple in-memory TTL cache
const cache = new Map<string, { expires: number; data: unknown }>();

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expires) {
    cache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached(key: string, data: unknown, ttlMs: number): void {
  cache.set(key, { expires: Date.now() + ttlMs, data });
}

// --- SSRF protection helpers ---
function isPrivateIp(ip: string): boolean {
  const normalized = ip.replace(/^::ffff:/i, '');
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    if (parts.length !== 4) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(normalized)) {
    const lower = normalized.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) return true;
    return false;
  }
  return true;
}

function isSafeExternalUrl(raw: string, allowHttp = false): boolean {
  try {
    const parsed = new URL(raw);
    if (allowHttp) {
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    } else if (parsed.protocol !== 'https:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.endsWith('.invalid')
    ) {
      return false;
    }
    if (net.isIP(host)) {
      return !isPrivateIp(host);
    }
    return true;
  } catch {
    return false;
  }
}

async function assertPublicHost(rawUrl: string, allowHttp = false): Promise<URL> {
  if (!isSafeExternalUrl(rawUrl, allowHttp)) {
    throw new Error('Blocked URL');
  }
  const parsed = new URL(rawUrl);
  const host = parsed.hostname;
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error('Blocked private IP');
    return parsed;
  }
  const records = await dns.lookup(host, { all: true }).catch(() => []);
  if (records.length === 0) throw new Error('Host could not be resolved');
  for (const r of records) {
    if (isPrivateIp(r.address)) throw new Error('Blocked private address');
  }
  return parsed;
}

async function fetchJson(url: string, timeoutMs = 9000): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'FlixLauncher-KPlayer/1.0',
        Accept: 'application/json',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchText(url: string, timeoutMs = 10000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'FlixLauncher-KPlayer/1.0' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function cleanText(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return trimmed && trimmed.toLowerCase() !== 'null' ? trimmed : null;
}

function stripHtml(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const GENRE_PT_MAP: Record<string, string> = {
  action: 'Ação',
  adventure: 'Aventura',
  animation: 'Animação',
  biography: 'Biografia',
  comedy: 'Comédia',
  crime: 'Crime',
  documentary: 'Documentário',
  drama: 'Drama',
  family: 'Família',
  fantasy: 'Fantasia',
  'film-noir': 'Noir',
  history: 'História',
  horror: 'Terror',
  music: 'Música',
  musical: 'Musical',
  mystery: 'Mistério',
  romance: 'Romance',
  'sci-fi': 'Ficção Científica',
  'science fiction': 'Ficção Científica',
  short: 'Curta',
  sport: 'Esporte',
  sports: 'Esporte',
  thriller: 'Suspense',
  war: 'Guerra',
  western: 'Faroeste',
  'reality-tv': 'Reality',
  'talk-show': 'Talk Show',
  'game-show': 'Game Show',
  news: 'Notícias',
};

function translateGenrePt(genre: string): string {
  const key = genre.trim().toLowerCase();
  return GENRE_PT_MAP[key] || genre;
}

const ptTitleCache = new Map<string, { title: string | null; expires: number }>();

async function resolvePtBrTitlesBatch(imdbIds: string[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const now = Date.now();
  const toQuery: string[] = [];

  for (const rawId of imdbIds) {
    if (!/^tt\d{5,10}$/.test(rawId)) continue;
    const hit = ptTitleCache.get(rawId);
    if (hit && now < hit.expires) {
      if (hit.title) result.set(rawId, hit.title);
    } else if (!toQuery.includes(rawId)) {
      toQuery.push(rawId);
    }
  }

  if (toQuery.length === 0) return result;

  const batch = toQuery.slice(0, 40);
  const values = batch.map((id) => `"${id}"`).join(' ');
  const sparql = `
SELECT ?imdb ?ptLabel ?ptWiki WHERE {
  VALUES ?imdb { ${values} }
  ?item wdt:P345 ?imdb .
  OPTIONAL { ?item rdfs:label ?ptLabel FILTER(LANG(?ptLabel) = "pt-br" || LANG(?ptLabel) = "pt") }
  OPTIONAL { ?article schema:about ?item ; schema:isPartOf <https://pt.wikipedia.org/> ; schema:name ?ptWiki . }
}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3800);
  try {
    const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/sparql-results+json',
        'User-Agent': 'FlixLauncher-KPlayer/0.0.2 (PT-BR Catalog Resolver)',
      },
    });
    if (res.ok) {
      const data: any = await res.json();
      const rows = Array.isArray(data?.results?.bindings) ? data.results.bindings : [];
      const found = new Map<string, string>();
      for (const row of rows) {
        const imdb = row?.imdb?.value;
        if (!imdb || found.has(imdb)) continue;
        const label = row?.ptLabel?.value || row?.ptWiki?.value || '';
        const cleaned = label.replace(/\s*\([^)]*(?:filme|série|minissérie|telenovela|anime|desenho|programa|\d{4})[^)]*\)\s*$/i, '').trim();
        if (cleaned) found.set(imdb, cleaned);
      }
      const ttl = 7 * 24 * 60 * 60 * 1000;
      for (const id of batch) {
        const pt = found.get(id) || null;
        ptTitleCache.set(id, { title: pt, expires: now + ttl });
        if (pt) result.set(id, pt);
      }
    }
  } catch {
    // Graceful fallback if Wikidata is slow
  } finally {
    clearTimeout(timer);
  }
  return result;
}

function parseMeta(m: any, addonBase: string) {
  const id = cleanText(m.imdb_id) || cleanText(m.id);
  if (!id) return null;
  const artBase = id.startsWith('tt') ? 'https://images.metahub.space' : null;
  const rawGenres = Array.isArray(m.genres) ? m.genres : Array.isArray(m.genre) ? m.genre : [];
  const genres = rawGenres.map((g: unknown) => translateGenrePt(String(g))).filter(Boolean);
  const yearRaw = cleanText(m.releaseInfo) || cleanText(m.year);
  const year = yearRaw ? yearRaw.slice(0, 4) : null;
  const originalName = cleanText(m.name) || 'Sem título';

  return {
    id,
    type: cleanText(m.type) || 'movie',
    name: originalName,
    originalName,
    poster: cleanText(m.poster) || (artBase ? `${artBase}/poster/medium/${id}/img` : null),
    backdrop: cleanText(m.background) || (artBase ? `${artBase}/background/medium/${id}/img` : null),
    logo: cleanText(m.logo) || (artBase ? `${artBase}/logo/medium/${id}/img` : null),
    year,
    rating: cleanText(m.imdbRating),
    runtime: cleanText(m.runtime),
    genres,
    description: cleanText(m.description),
    addonBase,
  };
}

// ============================================================================
// 1. FLIX LAUNCHER — STREMIO / CINEMETA CATALOGS & META (PT-BR + IPTV MATCH)
// ============================================================================
app.get('/api/catalog', async (req, res) => {
  try {
    const base = String(req.query.base || 'https://v3-cinemeta.strem.io').replace(/\/+$/, '');
    const type = String(req.query.type || 'movie');
    const catalogId = String(req.query.catalogId || 'top');
    const genre = req.query.genre ? String(req.query.genre) : '';
    const search = req.query.search ? String(req.query.search) : '';
    const extra = req.query.extra ? String(req.query.extra) : '';

    await assertPublicHost(base, false);

    const extraParts: string[] = [];
    if (search) extraParts.push(`search=${encodeURIComponent(search)}`);
    else if (genre && genre !== 'all') extraParts.push(`genre=${encodeURIComponent(genre)}`);
    if (extra) extraParts.push(extra);

    const catalogPath = `${base}/catalog/${encodeURIComponent(type)}/${encodeURIComponent(catalogId)}`;
    const url = extraParts.length > 0 ? `${catalogPath}/${extraParts.join('&')}.json` : `${catalogPath}.json`;

    const cacheKey = `catalog-pt:${url}`;
    const cachedTitles = getCached<any[]>(cacheKey);
    let titles: any[] = cachedTitles ?? [];
    let fromCache = Boolean(cachedTitles);

    if (!cachedTitles) {
      const data = await fetchJson(url, 10000);
      const metas = Array.isArray(data?.metas) ? data.metas : [];
      const parsed = metas.map((m: any) => parseMeta(m, base)).filter(Boolean).slice(0, 40);

      const [ptMap] = await Promise.all([
        resolvePtBrTitlesBatch(parsed.map((t: any) => t.id)),
        getVodIndex().catch(() => null),
      ]);

      titles = parsed.map((t: any) => {
        const ptName = ptMap.get(t.id);
        return ptName ? { ...t, name: ptName } : t;
      });

      setCached(cacheKey, titles, 6 * 60 * 60 * 1000);
      fromCache = false;
    }

    // Cross-check every title against IPTV catalog (Saimo VOD + user M3U playlists)
    const vodIdx = await getVodIndex().catch(() => null);
    const userChs = userPlaylists.flatMap((p) => p.channels);
    const enriched = titles.map((t: any) => {
      if (!vodIdx && userChs.length === 0) return t;
      const targetType: 'movie' | 'series' = t.type === 'series' ? 'series' : 'movie';
      const candidates = [t.name, t.originalName].filter(Boolean);
      const hit = matchTitleInVodIndex(vodIdx, candidates, targetType, t.year, userChs);
      return {
        ...t,
        iptvMatch: hit ? { found: true, ...hit } : null,
      };
    });

    res.json({ titles: enriched, cached: fromCache });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Falha ao carregar catálogo', titles: [] });
  }
});

app.get('/api/iptv/match', async (req, res) => {
  try {
    const title = String(req.query.title || '').trim();
    const originalTitle = String(req.query.originalTitle || '').trim();
    const imdbId = String(req.query.imdbId || '').trim();
    const type: 'movie' | 'series' = String(req.query.type || 'movie') === 'series' ? 'series' : 'movie';
    const year = req.query.year ? String(req.query.year).trim() : null;

    let ptTitle: string | null = null;
    if (/^tt\d{5,10}$/.test(imdbId)) {
      const ptMap = await resolvePtBrTitlesBatch([imdbId]);
      ptTitle = ptMap.get(imdbId) || null;
    }

    const candidates = Array.from(
      new Set([ptTitle || '', title, originalTitle].map((s) => s.trim()).filter(Boolean))
    );
    if (candidates.length === 0) {
      return res.json({ found: false, match: null, ptTitle });
    }

    const userChs = userPlaylists.flatMap((p) => p.channels);
    const deep = await deepMatchInIptvCatalog({
      candidates,
      type,
      year,
      userChannels: userChs,
    });

    res.json({ ...deep, ptTitle });
  } catch (err: any) {
    res.status(500).json({ found: false, match: null, error: err?.message || 'Falha ao verificar catálogo IPTV' });
  }
});

app.get('/api/addon/manifest', async (req, res) => {
  try {
    let rawUrl = String(req.query.url || '').trim();
    if (!rawUrl) return res.status(400).json({ error: 'URL do addon não informada' });
    rawUrl = rawUrl.replace(/^stremio:\/\//i, 'https://');
    if (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
      rawUrl = `https://${rawUrl}`;
    }
    if (!rawUrl.endsWith('manifest.json')) {
      rawUrl = `${rawUrl.replace(/\/+$/, '')}/manifest.json`;
    }

    await assertPublicHost(rawUrl, false);

    const manifest = await fetchJson(rawUrl, 9000);
    const name = cleanText(manifest?.name) || 'Addon';
    const catalogs = Array.isArray(manifest?.catalogs) ? manifest.catalogs : [];
    const rows: any[] = [];
    const seen = new Set<string>();

    for (const c of catalogs) {
      const extras = Array.isArray(c.extra) ? c.extra : [];
      let needsInput = false;
      let supportsGenre = false;
      for (const e of extras) {
        if (e?.name === 'genre') supportsGenre = true;
        else if (e?.name !== 'skip' && e?.isRequired) needsInput = true;
      }
      if (Array.isArray(c.extraRequired) && c.extraRequired.some((r: string) => r !== 'genre')) {
        needsInput = true;
      }
      if (needsInput || !c.id) continue;

      const type = cleanText(c.type) || 'movie';
      const key = `${rawUrl}|${type}|${c.id}`;
      if (seen.has(key)) continue;
      seen.add(key);

      rows.push({
        manifest: rawUrl,
        addonName: name,
        type,
        catalogId: String(c.id),
        title: cleanText(c.name) || `${name} ${type === 'series' ? 'Séries' : 'Filmes'}`,
        enabled: true,
        supportsGenre,
        extra: '',
      });
    }

    res.json({ name, manifestUrl: rawUrl, rows });
  } catch (err: any) {
    res.status(400).json({ error: `Não foi possível ler esse addon (${err?.message || 'erro de rede'})` });
  }
});

app.get('/api/meta', async (req, res) => {
  try {
    const type = String(req.query.type || 'movie');
    const id = String(req.query.id || '');
    const addonBase = req.query.addonBase ? String(req.query.addonBase) : 'https://v3-cinemeta.strem.io';
    if (!id) return res.status(400).json({ error: 'ID ausente' });

    const base = id.startsWith('tt') ? 'https://v3-cinemeta.strem.io' : addonBase.replace(/\/+$/, '');
    await assertPublicHost(base, false);

    const cacheKey = `meta-pt:${base}:${type}:${id}`;
    const cached = getCached<any>(cacheKey);
    if (cached) return res.json(cached);

    const url = `${base}/meta/${encodeURIComponent(type)}/${encodeURIComponent(id)}.json`;
    const [data, ptMap] = await Promise.all([
      fetchJson(url, 8000),
      id.startsWith('tt') ? resolvePtBrTitlesBatch([id]) : Promise.resolve(new Map<string, string>()),
    ]);
    const meta = data?.meta || {};

    const ytRegex = /^[A-Za-z0-9_-]{11}$/;
    const rawYt = meta?.trailerStreams?.[0]?.ytId || meta?.trailers?.[0]?.source || null;
    const trailerYtId = typeof rawYt === 'string' && ytRegex.test(rawYt) ? rawYt : null;

    const videos = Array.isArray(meta?.videos)
      ? meta.videos.slice(0, 60).map((v: any) => ({
          id: String(v.id || ''),
          title: cleanText(v.title) || cleanText(v.name) || `Episódio ${v.episode || ''}`,
          season: Number(v.season ?? 1),
          episode: Number(v.episode ?? v.number ?? 1),
          thumbnail: cleanText(v.thumbnail),
          overview: cleanText(v.overview),
          released: cleanText(v.released),
        }))
      : [];

    const originalName = cleanText(meta.name);
    const ptName = ptMap.get(id) || originalName;

    const result = {
      id,
      type,
      name: ptName,
      originalName,
      description: cleanText(meta.description),
      year: cleanText(meta.releaseInfo)?.slice(0, 4) || cleanText(meta.year),
      rating: cleanText(meta.imdbRating),
      runtime: cleanText(meta.runtime),
      genres: Array.isArray(meta.genres) ? meta.genres.map((g: unknown) => translateGenrePt(String(g))) : [],
      cast: Array.isArray(meta.cast) ? meta.cast.slice(0, 8) : [],
      director: Array.isArray(meta.director) ? meta.director : [],
      country: cleanText(meta.country),
      awards: cleanText(meta.awards),
      trailerYtId,
      videos,
    };

    setCached(cacheKey, result, 7 * 24 * 60 * 60 * 1000);
    res.json(result);
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Falha ao carregar metadados' });
  }
});

// ============================================================================
// 2. KPLAYER TV — IPTV CANAIS, FILMES & SÉRIES SAIMO, EPG XMLTV & STREAM PROXY
// ============================================================================
interface UserPlaylist {
  id: string;
  kind: 'url' | 'file';
  name: string;
  target: string;
  channels: SaimoChannel[];
}

const userPlaylists: UserPlaylist[] = [];

app.get('/api/iptv/categories', async (req, res) => {
  try {
    const source = String(req.query.source || 'canais').toLowerCase();
    const refresh = req.query.refresh === '1';

    if (source === 'canais') {
      const channels = await getSaimoChannels(refresh);
      const userChs = userPlaylists.flatMap((p) => p.channels);
      const all = [...userChs, ...channels];
      const counts = new Map<string, number>();
      for (const ch of all) {
        counts.set(ch.category, (counts.get(ch.category) || 0) + 1);
      }
      const categories = [
        { id: 'all', label: 'Todos os canais', count: all.length },
        ...Array.from(counts.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([name, count]) => ({ id: `grp:${name}`, label: name, count })),
      ];
      return res.json({
        source,
        categories,
        userPlaylists: userPlaylists.map((p) => ({
          id: p.id,
          kind: p.kind,
          name: p.name,
          target: p.target,
          count: p.channels.length,
        })),
      });
    }

    if (source === 'filmes' || source === 'series') {
      const idx = await getVodIndex(refresh);
      const targetType = source === 'series' ? 'series' : 'movie';
      const shelves = idx.shelves
        .map((s) => ({
          id: s.id,
          label: s.title,
          count: s.items.filter((i) => i.type === targetType).length,
        }))
        .filter((s) => s.count > 0);

      const specialLabels: Record<string, string> = {
        anime: 'Animes',
        dorama: 'Doramas',
        kids: 'Infantil / Kids',
        novela: 'Novelas',
      };
      const specials = Array.from(idx.specialCats.entries())
        .map(([k, list]) => ({
          id: `cat:${k}`,
          label: specialLabels[k] || k,
          count: list.filter((x) => x.type === targetType).length,
        }))
        .filter((x) => x.count > 0);

      const genres = Array.from(idx.genres.entries())
        .map(([g, list]) => ({
          id: `gen:${g}`,
          label: g,
          count: list.filter((x) => x.type === targetType).length,
        }))
        .filter((x) => x.count > 10)
        .sort((a, b) => b.count - a.count)
        .slice(0, 18);

      const letters = idx.letters.map((l) => ({
        id: `az:${l.letter}`,
        label: l.letter,
        count: targetType === 'series' ? l.series : l.movies,
      }));

      return res.json({ source, shelves, specials, genres, letters });
    }

    res.json({ source, categories: [] });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Erro ao carregar categorias IPTV' });
  }
});

app.get('/api/iptv/items', async (req, res) => {
  try {
    const source = String(req.query.source || 'canais').toLowerCase();
    const category = String(req.query.category || 'all');
    const q = String(req.query.q || '').trim().toLowerCase();
    const refresh = req.query.refresh === '1';

    if (source === 'canais') {
      const saimo = await getSaimoChannels(refresh);
      const userChs = userPlaylists.flatMap((p) => p.channels);
      let list = [...userChs, ...saimo];
      if (category.startsWith('grp:')) {
        const grp = category.slice(4);
        list = list.filter((c) => c.category === grp);
      }
      if (q) {
        list = list.filter(
          (c) =>
            c.name.toLowerCase().includes(q) || c.category.toLowerCase().includes(q)
        );
      }
      return res.json({ items: list.slice(0, 450), total: list.length });
    }

    if (source === 'filmes' || source === 'series') {
      const idx = await getVodIndex(refresh);
      const targetType = source === 'series' ? 'series' : 'movie';

      if (category.startsWith('shelf:')) {
        const shelf = idx.shelves.find((s) => s.id === category);
        let items = (shelf?.items || []).filter((i) => i.type === targetType);
        if (q) items = items.filter((i) => i.title.toLowerCase().includes(q));
        return res.json({ items: items.slice(0, 120), total: items.length });
      }

      if (category.startsWith('cat:')) {
        const key = category.slice(4).toLowerCase();
        let list = (idx.specialCats.get(key) || []).filter((x) => x.type === targetType);
        if (q) list = list.filter((x) => x.title.toLowerCase().includes(q));
        const items = list.slice(0, 120).map((x) => {
          const letter = x.title.trim()[0]?.toUpperCase() || '#';
          const yMatch = x.title.match(/\((\d{4})\)\s*$/);
          return {
            id: `saimo-${targetType}-${encodeURIComponent(x.title)}`,
            type: targetType,
            title: x.title,
            letter: /^[A-Z]$/.test(letter) ? letter : '#',
            year: yMatch ? yMatch[1] : null,
            poster: idx.posterByKey.get(`${targetType}:${x.title.toLowerCase()}`) || null,
          };
        });
        return res.json({ items, total: list.length });
      }

      if (category.startsWith('gen:')) {
        const gen = category.slice(4);
        let list = (idx.genres.get(gen) || []).filter((x) => x.type === targetType);
        if (q) list = list.filter((x) => x.title.toLowerCase().includes(q));
        const items = list.slice(0, 120).map((x) => {
          const letter = x.title.trim()[0]?.toUpperCase() || '#';
          const yMatch = x.title.match(/\((\d{4})\)\s*$/);
          return {
            id: `saimo-${targetType}-${encodeURIComponent(x.title)}`,
            type: targetType,
            title: x.title,
            letter: /^[A-Z]$/.test(letter) ? letter : '#',
            year: yMatch ? yMatch[1] : null,
            poster: idx.posterByKey.get(`${targetType}:${x.title.toLowerCase()}`) || null,
          };
        });
        return res.json({ items, total: list.length });
      }

      if (category.startsWith('az:')) {
        const letter = category.slice(3);
        let items =
          targetType === 'series'
            ? await getVodSeriesByLetter(letter)
            : await getVodMoviesByLetter(letter);
        if (q) items = items.filter((i) => i.title.toLowerCase().includes(q));
        return res.json({ items: items.slice(0, 160), total: items.length });
      }

      // Default: merge highlights shelves for this type
      const seen = new Set<string>();
      const merged: any[] = [];
      for (const s of idx.shelves) {
        for (const item of s.items) {
          if (item.type !== targetType) continue;
          if (q && !item.title.toLowerCase().includes(q)) continue;
          if (!seen.has(item.title)) {
            seen.add(item.title);
            merged.push(item);
          }
        }
      }
      return res.json({ items: merged.slice(0, 120), total: merged.length });
    }

    res.json({ items: [], total: 0 });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Erro ao carregar itens IPTV', items: [] });
  }
});

app.get('/api/iptv/epg', (req, res) => {
  const channel = String(req.query.channel || '');
  const tvgId = req.query.tvgId ? String(req.query.tvgId) : undefined;
  res.json(lookupEpg(channel, tvgId));
});

app.get('/api/iptv/resolve', async (req, res) => {
  try {
    const title = String(req.query.title || '').trim();
    const letter = req.query.letter ? String(req.query.letter) : undefined;
    if (!title) return res.status(400).json({ error: 'Missing title' });
    const sources = await resolveMovieSources(title, letter);
    res.json({ title, sources });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Erro ao resolver fontes do filme' });
  }
});

app.get('/api/iptv/episodes', async (req, res) => {
  try {
    const title = String(req.query.title || '').trim();
    const letter = req.query.letter ? String(req.query.letter) : undefined;
    const shard = req.query.shard !== undefined ? Number(req.query.shard) : undefined;
    if (!title) return res.status(400).json({ error: 'Missing title' });
    const episodes = await getSeriesEpisodes(title, letter, shard);
    res.json({ title, episodes });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Erro ao carregar episódios' });
  }
});

app.post('/api/iptv/user/url', async (req, res) => {
  try {
    const name = String(req.body?.name || 'Minha Lista').trim().slice(0, 60);
    const url = String(req.body?.url || '').trim();
    await assertPublicHost(url, true);
    const content = await fetchText(url, 12000);
    const channels = parseM3uContent(content, name);
    if (channels.length === 0) {
      return res.status(400).json({ error: 'Nenhum canal encontrado na lista M3U' });
    }
    const id = `url-${Date.now()}`;
    userPlaylists.push({ id, kind: 'url', name, target: url, channels });
    res.json({ id, name, count: channels.length });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Não foi possível importar a URL M3U' });
  }
});

app.post('/api/iptv/user/upload', (req, res) => {
  try {
    const filename = String(req.body?.filename || 'lista.m3u').trim().slice(0, 80);
    const content = String(req.body?.content || '');
    if (!content || content.length > 3 * 1024 * 1024) {
      return res.status(400).json({ error: 'Conteúdo M3U inválido ou grande demais (máx 3MB)' });
    }
    const label = filename.replace(/\.(m3u8?|txt)$/i, '') || 'Lista Local';
    const channels = parseM3uContent(content, label);
    if (channels.length === 0) {
      return res.status(400).json({ error: 'Nenhum canal válido encontrado no arquivo' });
    }
    const id = `file-${Date.now()}`;
    userPlaylists.push({ id, kind: 'file', name: label, target: filename, channels });
    res.json({ id, name: label, count: channels.length });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erro ao processar arquivo M3U' });
  }
});

app.delete('/api/iptv/user', (req, res) => {
  const id = String(req.body?.id || '');
  const target = String(req.body?.target || '');
  const before = userPlaylists.length;
  for (let i = userPlaylists.length - 1; i >= 0; i--) {
    if ((id && userPlaylists[i].id === id) || (target && userPlaylists[i].target === target)) {
      userPlaylists.splice(i, 1);
    }
  }
  res.json({ removed: before - userPlaylists.length });
});

// Safe Streaming Proxy (/api/stream) with SSRF guard + HLS .m3u8 relative URL rewriting
app.get('/api/stream', async (req, res) => {
  try {
    const rawUrl = String(req.query.url || '').trim();
    const referer = req.query.referer ? String(req.query.referer).trim() : '';
    const ua = req.query.ua ? String(req.query.ua).trim() : '';

    const parsedTarget = await assertPublicHost(rawUrl, true);
    const headers: Record<string, string> = {
      'User-Agent':
        ua && ua.length < 220
          ? ua
          : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
    };
    if (referer && isSafeExternalUrl(referer, true)) {
      headers['Referer'] = referer;
      try {
        headers['Origin'] = new URL(referer).origin;
      } catch {}
    }
    if (req.headers.range) {
      headers['Range'] = String(req.headers.range);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let upstream: Response;
    try {
      upstream = await fetch(parsedTarget.toString(), {
        headers,
        redirect: 'manual',
        signal: controller.signal,
      });
      // Follow at most 3 safe redirects
      let hops = 0;
      let currentUrl = parsedTarget;
      while (upstream.status >= 300 && upstream.status < 400 && hops < 3) {
        const loc = upstream.headers.get('location');
        if (!loc) break;
        const nextUrl = new URL(loc, currentUrl).toString();
        currentUrl = await assertPublicHost(nextUrl, true);
        upstream = await fetch(currentUrl.toString(), {
          headers,
          redirect: 'manual',
          signal: controller.signal,
        });
        hops += 1;
      }
    } finally {
      clearTimeout(timer);
    }

    if (!upstream.ok && upstream.status !== 206) {
      return res.status(upstream.status).json({ error: `Upstream returned ${upstream.status}` });
    }

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    const isHls =
      contentType.includes('mpegurl') ||
      contentType.includes('m3u') ||
      parsedTarget.pathname.toLowerCase().includes('.m3u8');

    if (isHls) {
      const text = await upstream.text();
      const baseHref = upstream.url || parsedTarget.toString();
      const extraQs =
        (referer ? `&referer=${encodeURIComponent(referer)}` : '') +
        (ua ? `&ua=${encodeURIComponent(ua)}` : '');

      const rewritten = text
        .split(/\r?\n/)
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed) return line;
          if (trimmed.startsWith('#')) {
            return line.replace(/URI="([^"]+)"/gi, (_m, uri) => {
              try {
                const abs = new URL(uri, baseHref).toString();
                return `URI="/api/stream?url=${encodeURIComponent(abs)}${extraQs}"`;
              } catch {
                return `URI="${uri}"`;
              }
            });
          }
          try {
            const abs = new URL(trimmed, baseHref).toString();
            return `/api/stream?url=${encodeURIComponent(abs)}${extraQs}`;
          } catch {
            return line;
          }
        })
        .join('\n');

      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      return res.status(200).send(rewritten);
    }

    res.status(upstream.status);
    res.setHeader('Content-Type', contentType);
    const contentLength = upstream.headers.get('content-length');
    const contentRange = upstream.headers.get('content-range');
    const acceptRanges = upstream.headers.get('accept-ranges');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    if (contentRange) res.setHeader('Content-Range', contentRange);
    if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);

    if (upstream.body) {
      const nodeStream = Readable.fromWeb(upstream.body as any);
      req.on('close', () => nodeStream.destroy());
      nodeStream.on('error', () => res.end());
      nodeStream.pipe(res);
    } else {
      res.end();
    }
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Stream proxy error' });
  }
});

// ============================================================================
// 3. KPLAYER TV — SMART HOME (TUYA / SMART LIFE QR + OPENAPI + LAN)
// ============================================================================
app.get('/api/tuya/status', (_req, res) => {
  res.json(getTuyaStatus());
});

app.post('/api/tuya/qr/start', async (req, res) => {
  try {
    const userCode = typeof req.body?.userCode === 'string' ? req.body.userCode : '';
    const appSchema = req.body?.appSchema === 'tuyaSmart' ? 'tuyaSmart' : 'smartlife';
    const result = await startSmartLifeQr(userCode, appSchema);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Falha ao iniciar QR Smart Life' });
  }
});

app.post('/api/tuya/qr/poll', async (req, res) => {
  try {
    const token = typeof req.body?.token === 'string' ? req.body.token : undefined;
    const result = await pollSmartLifeQr(token);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Erro ao consultar login QR' });
  }
});

app.post('/api/tuya/qr/logout', (_req, res) => {
  logoutSmartLifeQr();
  res.json({ ok: true });
});

app.get('/api/tuya/devices', async (_req, res) => {
  try {
    const devices = await listTuyaDevices();
    res.json({ devices, status: getTuyaStatus() });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Erro ao listar dispositivos', devices: [] });
  }
});

app.post('/api/tuya/scan', async (_req, res) => {
  try {
    const found = await scanTuyaLan(2400);
    res.json({ found, count: found.length });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Falha na varredura LAN', found: [] });
  }
});

app.get('/api/tuya/devices/:id/spec', async (req, res) => {
  try {
    const spec = await getDeviceSpec(req.params.id);
    res.json(spec);
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Erro ao obter spec' });
  }
});

app.post('/api/tuya/devices/:id/commands', async (req, res) => {
  try {
    const commands = Array.isArray(req.body?.commands) ? req.body.commands : [];
    const result = await sendDeviceCommands(req.params.id, commands);
    if (!result.ok) return res.status(400).json(result);
    res.json(result);
  } catch (err: any) {
    res.status(502).json({ ok: false, error: err?.message || 'Falha ao enviar comando' });
  }
});

app.post('/api/tuya/devices/bulk-power', async (req, res) => {
  try {
    const power = Boolean(req.body?.power);
    const categories = Array.isArray(req.body?.categories)
      ? req.body.categories.map(String)
      : undefined;
    const result = await bulkPowerDevices(power, categories);
    res.json(result);
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Falha no comando em lote' });
  }
});

// ============================================================================
// 4. KPLAYER TV — RÁDIO ONLINE (RADIO-BROWSER)
// ============================================================================
const RADIO_HOSTS = [
  'https://de1.api.radio-browser.info',
  'https://nl1.api.radio-browser.info',
  'https://fr1.api.radio-browser.info',
  'https://at1.api.radio-browser.info',
];

const FALLBACK_RADIOS = [
  {
    id: 'somafm-groove',
    name: 'SomaFM — Groove Salad',
    streamUrl: 'https://ice1.somafm.com/groovesalad-128-mp3',
    favicon: null,
    country: 'US',
    tags: ['ambient', 'chillout', 'lo-fi'],
    bitrate: 128,
    votes: 900,
  },
  {
    id: 'somafm-defcon',
    name: 'SomaFM — DEF CON Radio',
    streamUrl: 'https://ice1.somafm.com/defcon-128-mp3',
    favicon: null,
    country: 'US',
    tags: ['electronic', 'cyber', 'beats'],
    bitrate: 128,
    votes: 650,
  },
  {
    id: 'zeno-lofi',
    name: 'Lo-Fi Beats 24/7',
    streamUrl: 'https://stream.zeno.fm/f3wvbbqmdg8uv',
    favicon: null,
    country: 'BR',
    tags: ['lo-fi', 'study', 'chill'],
    bitrate: 128,
    votes: 520,
  },
];

app.get('/api/radio', async (req, res) => {
  try {
    const tag = String(req.query.tag || '').trim();
    const country = String(req.query.country || 'BR').trim().toUpperCase();
    const q = String(req.query.q || '').trim();
    const limit = Math.min(80, Math.max(10, Number(req.query.limit) || 48));

    const cacheKey = `radio:${country}:${tag}:${q}:${limit}`;
    const cached = getCached<any[]>(cacheKey);
    if (cached) return res.json({ stations: cached });

    const params = new URLSearchParams({
      hidebroken: 'true',
      order: 'clickcount',
      reverse: 'true',
      limit: String(limit),
    });
    if (country && country !== 'ALL') params.set('countrycode', country);
    if (tag) params.set('tag', tag);
    if (q) params.set('name', q);

    let rawList: any[] | null = null;
    for (const host of RADIO_HOSTS) {
      try {
        const data = await fetchJson(`${host}/json/stations/search?${params.toString()}`, 6500);
        if (Array.isArray(data) && data.length > 0) {
          rawList = data;
          break;
        }
      } catch {
        // Try next mirror
      }
    }

    const stations = rawList
      ? rawList
          .filter((s) => typeof s.url_resolved === 'string' && /^https?:\/\//i.test(s.url_resolved))
          .map((s) => ({
            id: String(s.stationuuid || s.url_resolved),
            name: String(s.name || 'Rádio').trim(),
            streamUrl: String(s.url_resolved),
            favicon:
              typeof s.favicon === 'string' && /^https?:\/\//i.test(s.favicon) ? s.favicon : null,
            country: String(s.countrycode || country || ''),
            tags: String(s.tags || '')
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean)
              .slice(0, 4),
            bitrate: Number(s.bitrate) || 0,
            votes: Number(s.clickcount || s.votes) || 0,
          }))
      : FALLBACK_RADIOS;

    setCached(cacheKey, stations, 10 * 60 * 1000);
    res.json({ stations });
  } catch {
    res.json({ stations: FALLBACK_RADIOS });
  }
});

// ============================================================================
// 5. KPLAYER TV — FUTEBOL / ESPORTES (ESPN PUBLIC SOCCER API)
// ============================================================================
const SOCCER_LEAGUES: Array<{ slug: string; name: string; region: 'br' | 'eu' }> = [
  { slug: 'bra.1', name: 'Brasileirão Série A', region: 'br' },
  { slug: 'bra.2', name: 'Brasileirão Série B', region: 'br' },
  { slug: 'bra.copa_do_brasil', name: 'Copa do Brasil', region: 'br' },
  { slug: 'conmebol.libertadores', name: 'Libertadores', region: 'br' },
  { slug: 'conmebol.sudamericana', name: 'Sul-Americana', region: 'br' },
  { slug: 'uefa.champions', name: 'Champions League', region: 'eu' },
  { slug: 'eng.1', name: 'Premier League', region: 'eu' },
  { slug: 'esp.1', name: 'LaLiga', region: 'eu' },
  { slug: 'ita.1', name: 'Serie A Itália', region: 'eu' },
  { slug: 'ger.1', name: 'Bundesliga', region: 'eu' },
];

app.get('/api/football', async (req, res) => {
  try {
    const region = String(req.query.region || 'all').toLowerCase();
    const date = String(req.query.date || '').replace(/[^0-9]/g, '').slice(0, 8);
    const cacheKey = `football:${region}:${date || 'today'}`;
    const cached = getCached<any>(cacheKey);
    if (cached) return res.json(cached);

    const selected = SOCCER_LEAGUES.filter((l) => region === 'all' || l.region === region);

    const batches = await Promise.all(
      selected.map(async (league) => {
        try {
          const qs = date ? `?dates=${date}` : '';
          const json = await fetchJson(
            `https://site.api.espn.com/apis/site/v2/sports/soccer/${league.slug}/scoreboard${qs}`,
            7000
          );
          const events: any[] = Array.isArray(json?.events) ? json.events : [];
          return events.map((ev) => {
            const comp = ev.competitions?.[0];
            const competitors: any[] = comp?.competitors || [];
            const home = competitors.find((c) => c.homeAway === 'home') || competitors[0];
            const away = competitors.find((c) => c.homeAway === 'away') || competitors[1];
            const statusType = comp?.status?.type || ev.status?.type || {};
            return {
              id: String(ev.id),
              leagueSlug: league.slug,
              leagueName: league.name,
              region: league.region,
              date: ev.date,
              state: String(statusType.state || 'pre'), // in | pre | post
              statusText: String(statusType.shortDetail || statusType.description || ''),
              venue: comp?.venue?.fullName || null,
              home: {
                name: home?.team?.displayName || home?.team?.shortDisplayName || 'Casa',
                shortName: home?.team?.shortDisplayName || 'CAS',
                logo: home?.team?.logo || null,
                score: home?.score ?? '0',
              },
              away: {
                name: away?.team?.displayName || away?.team?.shortDisplayName || 'Visitante',
                shortName: away?.team?.shortDisplayName || 'VIS',
                logo: away?.team?.logo || null,
                score: away?.score ?? '0',
              },
            };
          });
        } catch {
          return [];
        }
      })
    );

    const matches = batches.flat().sort((a, b) => {
      const rank = (s: string) => (s === 'in' ? 0 : s === 'pre' ? 1 : 2);
      const rDiff = rank(a.state) - rank(b.state);
      if (rDiff !== 0) return rDiff;
      return Date.parse(a.date || '') - Date.parse(b.date || '');
    });

    const payload = { matches, updatedAt: new Date().toISOString() };
    setCached(cacheKey, payload, 90 * 1000);
    res.json(payload);
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Placar indisponível', matches: [] });
  }
});

app.get('/api/football/match', async (req, res) => {
  try {
    const league = String(req.query.league || 'bra.1').replace(/[^a-z0-9._-]/gi, '');
    const eventId = String(req.query.eventId || '').replace(/[^0-9]/g, '');
    if (!eventId) return res.status(400).json({ error: 'Missing eventId' });

    const data = await fetchJson(
      `https://site.api.espn.com/apis/site/v2/sports/soccer/${league}/summary?event=${eventId}`,
      8000
    );

    const headerComp = data?.header?.competitions?.[0];
    const venue = data?.gameInfo?.venue?.fullName || headerComp?.venue?.fullName || null;
    const attendance = data?.gameInfo?.attendance || null;
    const officials = Array.isArray(data?.gameInfo?.officials)
      ? data.gameInfo.officials.map((o: any) => o.displayName).filter(Boolean)
      : [];

    const keyEvents = Array.isArray(data?.keyEvents)
      ? data.keyEvents.map((e: any) => ({
          clock: e.clock?.displayValue || '',
          type: e.type?.text || '',
          text: e.text || e.shortText || '',
          team: e.team?.displayName || '',
          scoringPlay: Boolean(e.scoringPlay),
        }))
      : [];

    const boxTeams = Array.isArray(data?.boxscore?.teams)
      ? data.boxscore.teams.map((t: any) => ({
          name: t.team?.displayName || '',
          logo: t.team?.logo || null,
          stats: Array.isArray(t.statistics)
            ? t.statistics.slice(0, 8).map((s: any) => ({
                label: s.label || s.name || '',
                value: String(s.displayValue ?? ''),
              }))
            : [],
        }))
      : [];

    res.json({ venue, attendance, officials, keyEvents, boxTeams });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Detalhes da partida indisponíveis' });
  }
});

// ============================================================================
// 6. KPLAYER TV — NOTÍCIAS AUTOMÁTICAS (G1, GE, BBC BRASIL, TECNOLOGIA & GOOGLE NEWS)
// ============================================================================
const RSS_FEEDS: Record<string, Array<{ source: string; url: string }>> = {
  geral: [
    { source: 'G1', url: 'https://g1.globo.com/rss/g1/' },
    { source: 'BBC Brasil', url: 'https://feeds.bbci.co.uk/portuguese/rss.xml' },
    { source: 'Google News', url: 'https://news.google.com/rss?hl=pt-BR&gl=BR&ceid=BR:pt-419' },
  ],
  brasil: [
    { source: 'G1 Brasil', url: 'https://g1.globo.com/rss/g1/brasil/' },
    {
      source: 'Google News BR',
      url: 'https://news.google.com/rss/headlines/section/topic/NATION?hl=pt-BR&gl=BR&ceid=BR:pt-419',
    },
  ],
  mundo: [
    { source: 'G1 Mundo', url: 'https://g1.globo.com/rss/g1/mundo/' },
    { source: 'BBC Brasil', url: 'https://feeds.bbci.co.uk/portuguese/rss.xml' },
  ],
  esportes: [
    { source: 'GE Esportes', url: 'https://ge.globo.com/rss/ge/' },
    {
      source: 'Google Esportes',
      url: 'https://news.google.com/rss/headlines/section/topic/SPORTS?hl=pt-BR&gl=BR&ceid=BR:pt-419',
    },
  ],
  tecnologia: [
    { source: 'G1 Tecnologia', url: 'https://g1.globo.com/rss/g1/tecnologia/' },
    {
      source: 'Google Tech',
      url: 'https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=pt-BR&gl=BR&ceid=BR:pt-419',
    },
  ],
  entretenimento: [
    { source: 'G1 Pop & Arte', url: 'https://g1.globo.com/rss/g1/pop-arte/' },
    {
      source: 'Google Entretenimento',
      url: 'https://news.google.com/rss/headlines/section/topic/ENTERTAINMENT?hl=pt-BR&gl=BR&ceid=BR:pt-419',
    },
  ],
};

function parseRssItems(xml: string, source: string) {
  const items: Array<{
    id: string;
    title: string;
    summary: string;
    link: string;
    image: string | null;
    pubDate: string;
    source: string;
  }> = [];

  const itemRx = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let m: RegExpExecArray | null;
  while ((m = itemRx.exec(xml)) !== null) {
    const block = m[1];
    const titleM = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const linkM = block.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
    const descM = block.match(/<description[^>]*>([\s\S]*?)<\/description>/i);
    const pubM = block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i);
    const mediaM =
      block.match(/<media:content[^>]+url="([^"]+)"/i) ||
      block.match(/<media:thumbnail[^>]+url="([^"]+)"/i) ||
      block.match(/<enclosure[^>]+url="([^"]+)"/i) ||
      block.match(/<img[^>]+src="([^"]+)"/i);

    const title = titleM ? stripHtml(titleM[1]) : '';
    const link = linkM ? stripHtml(linkM[1]) : '';
    if (!title || !/^https?:\/\//i.test(link)) continue;

    const imgCandidate = mediaM ? mediaM[1] : null;
    const image = imgCandidate && /^https?:\/\//i.test(imgCandidate) ? imgCandidate : null;

    items.push({
      id: `${source}-${items.length}-${link.slice(-20)}`,
      title,
      summary: descM ? stripHtml(descM[1]).slice(0, 220) : '',
      link,
      image,
      pubDate: pubM ? stripHtml(pubM[1]) : '',
      source,
    });
    if (items.length >= 16) break;
  }
  return items;
}

app.get('/api/news', async (req, res) => {
  try {
    const category = String(req.query.category || 'geral').toLowerCase();
    const cacheKey = `news:${category}`;
    const cached = getCached<any[]>(cacheKey);
    if (cached) return res.json({ articles: cached, mode: 'automatic' });

    const feeds = RSS_FEEDS[category] || RSS_FEEDS.geral;
    const results = await Promise.all(
      feeds.map(async (f) => {
        try {
          const xml = await fetchText(f.url, 8000);
          return parseRssItems(xml, f.source);
        } catch {
          return [];
        }
      })
    );

    const seenTitles = new Set<string>();
    const articles = results
      .flat()
      .filter((a) => {
        const key = a.title.toLowerCase().slice(0, 60);
        if (seenTitles.has(key)) return false;
        seenTitles.add(key);
        return true;
      })
      .slice(0, 30);

    setCached(cacheKey, articles, 10 * 60 * 1000);
    res.json({ articles, mode: 'automatic' });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Notícias indisponíveis', articles: [] });
  }
});

// ============================================================================
// 7. WEATHER (OPEN-METEO 7-DAY + HOURLY + SUNRISE/SUNSET) & GEOLOCATION
// ============================================================================
function wmoIcon(code: number): string {
  if (code === 0) return '☀️';
  if (code === 1 || code === 2) return '⛅';
  if (code === 3) return '☁️';
  if (code === 45 || code === 48) return '🌫️';
  if ([51, 53, 55, 56, 57, 80].includes(code)) return '🌦️';
  if ([61, 63, 65, 66, 67, 81, 82].includes(code)) return '🌧️';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return '🌨️';
  if ([95, 96, 99].includes(code)) return '⛈️';
  return '🌤️';
}

function wmoText(code: number): string {
  if (code === 0) return 'Céu limpo';
  if (code === 1) return 'Quase limpo';
  if (code === 2) return 'Parcialmente nublado';
  if (code === 3) return 'Nublado';
  if (code === 45 || code === 48) return 'Neblina';
  if ([51, 53, 55, 56, 57].includes(code)) return 'Garoa';
  if ([61, 63, 66, 80, 81].includes(code)) return 'Chuva';
  if ([65, 67, 82].includes(code)) return 'Chuva forte';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'Neve';
  if ([95, 96, 99].includes(code)) return 'Tempestade';
  return 'Tempo bom';
}

app.get('/api/location', async (_req, res) => {
  try {
    const ip = await fetchJson('https://ipwho.is/', 5000);
    res.json({
      city: ip?.city || 'São Paulo',
      region: ip?.region || '',
      country: ip?.country || 'Brasil',
      lat: typeof ip?.latitude === 'number' ? ip.latitude : -23.5505,
      lon: typeof ip?.longitude === 'number' ? ip.longitude : -46.6333,
    });
  } catch {
    res.json({ city: 'São Paulo', region: 'SP', country: 'Brasil', lat: -23.5505, lon: -46.6333 });
  }
});

app.get('/api/weather', async (req, res) => {
  try {
    const city = String(req.query.city || req.query.name || '').trim();
    const latQ = req.query.lat ? Number(req.query.lat) : NaN;
    const lonQ = req.query.lon ? Number(req.query.lon) : NaN;

    const cacheKey = `weather7:${city}:${isNaN(latQ) ? '' : latQ.toFixed(2)}:${isNaN(lonQ) ? '' : lonQ.toFixed(2)}`;
    const cached = getCached<any>(cacheKey);
    if (cached) return res.json(cached);

    let lat = latQ;
    let lon = lonQ;
    let place = city;

    if (isNaN(lat) || isNaN(lon)) {
      if (city) {
        const geo = await fetchJson(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=pt`,
          6000
        );
        const hit = geo?.results?.[0];
        if (!hit) return res.status(404).json({ error: 'Cidade não encontrada' });
        lat = hit.latitude;
        lon = hit.longitude;
        place = hit.name || city;
      } else {
        try {
          const ip = await fetchJson('https://ipwho.is/', 5000);
          if (typeof ip?.latitude === 'number' && typeof ip?.longitude === 'number') {
            lat = ip.latitude;
            lon = ip.longitude;
            place = ip.city || 'Local';
          }
        } catch {}
        if (isNaN(lat) || isNaN(lon)) {
          lat = -23.5505;
          lon = -46.6333;
          place = 'São Paulo';
        }
      }
    }

    const forecastUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&timezone=auto&forecast_days=7`;

    const data = await fetchJson(forecastUrl, 7000);
    const now = data.current;
    const daily = data.daily;
    const dates: string[] = daily.time || [];

    const days = dates.map((d: string, i: number) => {
      const dt = new Date(`${d}T12:00:00`);
      const name = i === 0 ? 'Hoje' : dt.toLocaleDateString('pt-BR', { weekday: 'short' });
      return {
        name,
        icon: wmoIcon(daily.weather_code[i]),
        high: Math.round(daily.temperature_2m_max[i]),
        low: Math.round(daily.temperature_2m_min[i]),
        rainChance: daily.precipitation_probability_max?.[i] ?? 0,
      };
    });

    const code = Number(now.weather_code ?? 0);
    const report = {
      icon: wmoIcon(code),
      temperature: Math.round(Number(now.temperature_2m)),
      feelsLike: Math.round(Number(now.apparent_temperature)),
      condition: wmoText(code),
      humidity: Math.round(Number(now.relative_humidity_2m)),
      windKmh: Math.round(Number(now.wind_speed_10m)),
      place: place || 'Local',
      days,
      sunrise: daily.sunrise?.[0] || null,
      sunset: daily.sunset?.[0] || null,
    };

    setCached(cacheKey, report, 30 * 60 * 1000);
    res.json(report);
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Weather unavailable' });
  }
});

app.get('/api/weather/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) return res.json({ places: [] });
    const data = await fetchJson(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=pt`,
      6000
    );
    const places = (data?.results || []).map((o: any) => ({
      name: o.name,
      area: [o.admin1, o.country].filter(Boolean).join(', '),
      lat: o.latitude,
      lon: o.longitude,
    }));
    res.json({ places });
  } catch {
    res.json({ places: [] });
  }
});

// ============================================================================
// 8. WALLPAPERS (BING ARCHIVE + AERIAL VIEWS) & AUTO-UPDATE CHECK
// ============================================================================
const NATURE_RX =
  /national park|mountain|lake|falls|waterfall|forest|valley|glacier|fjord|river|canyon|desert|dune|beach|coast|island|cliff|meadow|aurora|northern lights|volcano|lagoon|bay|reef|alps|peak|wilderness|nature reserve|gorge|sunset|sunrise|hills/i;
const BUILT_UP_RX =
  /city|cathedral|church|library|museum|palace|castle|temple|street|bridge|tower|skyline|downtown|market|festival|station/i;
const PHOTO_THEMES: Record<string, RegExp> = {
  wildlife:
    /\b(bear|fox|owl|eagle|penguin|whale|dolphin|elephant|lion|tiger|leopard|deer|wolf|bird|puffin|seal|otter|giraffe|zebra|monkey|gorilla|koala|panda|turtle|flamingo|horse|butterfl|squirrel|lynx|bison|moose|heron|crane|kingfisher|hummingbird|octopus|shark|jellyfish|frog|reindeer|lemur|hippo|rhino)/i,
  beaches: /\b(beach|coast|island|lagoon|cove|shore|seaside|atoll)/i,
  winter: /\b(snow|winter|ice|frozen|glacier|frost|igloo)/i,
  deserts: /\b(desert|dune|canyon|mesa|sahara|badlands)/i,
  flowers: /\b(flower|bloom|blossom|tulip|lavender|cherry|poppy|wildflower|sunflower)/i,
  night: /\b(night|aurora|northern lights|milky way|stars|starry|moon|galaxy|eclipse)/i,
  castles: /\b(castle|palace|cathedral|temple|abbey|fortress|mosque|monastery|chateau)/i,
};

let bingArchiveByKind: Record<string, Array<{ url: string; title: string }>> | null = null;
let bingArchiveFetchedAt = 0;

async function ensureBingArchive() {
  const week = 7 * 24 * 3600 * 1000;
  if (bingArchiveByKind && Date.now() - bingArchiveFetchedAt < week) return bingArchiveByKind;
  const items = await fetchJson('https://bing.npanuhin.me/US/en.json', 15000);
  const buckets: Record<string, Array<{ url: string; title: string }>> = {
    nature: [], cities: [], wildlife: [], beaches: [], winter: [],
    deserts: [], flowers: [], night: [], castles: [],
  };
  if (Array.isArray(items)) {
    for (const item of items) {
      const title = cleanText(item.title);
      const rawUrl = cleanText(item.bing_url) || cleanText(item.url);
      if (!title || !rawUrl) continue;
      const url = rawUrl.replace('_UHD.jpg', '_1920x1080.jpg');
      const entry = { url, title };
      if (BUILT_UP_RX.test(title)) buckets.cities.push(entry);
      else if (NATURE_RX.test(title)) buckets.nature.push(entry);
      for (const [k, rx] of Object.entries(PHOTO_THEMES)) {
        if (rx.test(title)) buckets[k].push(entry);
      }
    }
  }
  bingArchiveByKind = buckets;
  bingArchiveFetchedAt = Date.now();
  return buckets;
}

app.get('/api/wallpapers/photos', async (req, res) => {
  try {
    const kind = String(req.query.kind || 'nature');
    const buckets = await ensureBingArchive();
    const list = buckets[kind] || buckets.nature || [];
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    res.json({ items: copy.slice(0, 30) });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Wallpaper archive unavailable', items: [] });
  }
});

const AERIAL_BASE = 'https://raw.githubusercontent.com/theothernt/AerialViews/master/app/src/main/res/raw/';
const AERIAL_SOURCES: Array<[string, string]> = [
  ['tvos26', 'url-1080-H264'],
  ['comm1', 'url-1080-H264'],
  ['fireos8', 'url-1080-SDR'],
];
const SCENES = new Set(['nature', 'countryside', 'sea', 'beach', 'city', 'space', 'patterns', 'fire']);
const V_WILDLIFE = /wildlife|baboon|elephant|savannah|flamingo|seal|sea lion|dolphin|whale|shark|ray|jellies|fish|lion|giraffe|zebra|bird|animal/i;
const V_SNOW = /aurora|ice|iceland|greenland|antarctic|himalaya|glacier|snow|winter|frozen|lofoten/i;
const V_DESERT = /desert|dune|canyon|sahara|liwa|monument valley|butte|sossus|dust/i;
const V_COAST = /beach|coast|cliff|bay|island|turquoise|mangrove/i;
const V_NIGHT = /night|galaxy|stars|aurora|time-lapse|earth meets sky/i;

type AerialClip = { kind: string; url: string; title: string };
let aerialClips: AerialClip[] = [];
let aerialFetchedAt = 0;

function matchesVideoKind(clip: AerialClip, kind: string): boolean {
  const s = clip.kind;
  const t = clip.title;
  switch (kind) {
    case 'all': case 'video': return true;
    case 'nature': case 'v_nature': return s === 'nature' || s === 'countryside';
    case 'sea': case 'v_sea': return s === 'sea' || s === 'beach';
    case 'city': case 'v_city': return s === 'city';
    case 'space': case 'v_space': return s === 'space';
    case 'art': case 'v_art': return s === 'patterns' || s === 'fire';
    case 'underwater': case 'v_underwater': return s === 'sea';
    case 'beaches': case 'v_beaches': return s === 'beach' || (s === 'nature' && V_COAST.test(t));
    case 'wildlife': case 'v_wildlife': return (s === 'nature' || s === 'sea') && V_WILDLIFE.test(t);
    case 'snow': case 'v_snow': return (s === 'nature' || s === 'space') && V_SNOW.test(t);
    case 'deserts': case 'v_deserts': return s === 'nature' && V_DESERT.test(t);
    case 'nightsky': case 'v_nightsky': return (s === 'space' || s === 'nature') && V_NIGHT.test(t);
    case 'fireplace': case 'v_fireplace': return s === 'fire';
    case 'calm': case 'v_calm': return s === 'patterns';
    default: return true;
  }
}

async function ensureAerialClips(): Promise<AerialClip[]> {
  const week = 7 * 24 * 3600 * 1000;
  if (aerialClips.length > 0 && Date.now() - aerialFetchedAt < week) return aerialClips;
  const found: AerialClip[] = [];
  for (const [name, key] of AERIAL_SOURCES) {
    try {
      const json = await fetchJson(`${AERIAL_BASE}${name}.json`, 12000);
      const assets = Array.isArray(json?.assets) ? json.assets : [];
      for (const a of assets) {
        const url = cleanText(a[key]);
        const scene = cleanText(a.scene);
        if (!url || !scene || !SCENES.has(scene) || !url.startsWith('https://')) continue;
        const title = cleanText(a.accessibilityLabel) || cleanText(a.title) || 'Aerial View';
        found.push({ kind: scene, url, title });
      }
    } catch {}
  }
  if (found.length > 0) {
    aerialClips = found;
    aerialFetchedAt = Date.now();
  }
  return aerialClips;
}

app.get('/api/wallpapers/videos', async (req, res) => {
  try {
    const kind = String(req.query.kind || 'video');
    const all = await ensureAerialClips();
    const filtered = all.filter((c) => matchesVideoKind(c, kind));
    const list = filtered.length > 0 ? filtered : all;
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    res.json({ items: copy.slice(0, 25) });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Aerial feed unavailable', items: [] });
  }
});

// ============================================================================
// 9. OWN-REPOSITORY GITHUB AUTO-UPDATE & ANDROID TV APK RELEASE ENGINE
// ============================================================================
const GITHUB_REPO_RX = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
const UPDATE_CONFIG_FILE = path.resolve(__dirname, '.update-config.json');

function readCurrentVersion(): string {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8'));
    return String(pkg.version || '0.0.2').replace(/^v/i, '');
  } catch {
    return '0.0.2';
  }
}

function readLocalManifest(): { repo?: string; commit?: string; version?: string } {
  try {
    return JSON.parse(fs.readFileSync(path.resolve(__dirname, 'updates/latest.json'), 'utf8'));
  } catch {
    return {};
  }
}

function readSavedUpdateRepo(): string | null {
  try {
    if (!fs.existsSync(UPDATE_CONFIG_FILE)) return null;
    const cfg = JSON.parse(fs.readFileSync(UPDATE_CONFIG_FILE, 'utf8'));
    if (typeof cfg?.repo === 'string' && GITHUB_REPO_RX.test(cfg.repo.trim())) {
      return cfg.repo.trim();
    }
  } catch {}
  return null;
}

function saveUpdateRepo(repo: string): void {
  fs.writeFileSync(UPDATE_CONFIG_FILE, JSON.stringify({ repo }, null, 2), 'utf8');
}

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

async function detectGitRemoteRepo(): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync('git', ['remote', 'get-url', 'origin'], {
      cwd: __dirname,
      timeout: 3000,
    });
    const url = stdout.trim();
    const match = url.match(/github\.com[:/]([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?$/i);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

async function detectLocalCommit(): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync('git', ['rev-parse', '--short=12', 'HEAD'], {
      cwd: __dirname,
      timeout: 3000,
    });
    return stdout.trim() || null;
  } catch {
    const manifest = readLocalManifest();
    return manifest.commit || null;
  }
}

async function resolveUpdateRepo(requested?: string): Promise<string | null> {
  if (requested && GITHUB_REPO_RX.test(requested.trim())) {
    return requested.trim();
  }
  const saved = readSavedUpdateRepo();
  if (saved) return saved;
  const envRepo = process.env.GITHUB_REPO?.trim();
  if (envRepo && GITHUB_REPO_RX.test(envRepo)) return envRepo;
  const detected = await detectGitRemoteRepo();
  if (detected && GITHUB_REPO_RX.test(detected)) return detected;
  const manifestRepo = readLocalManifest().repo?.trim();
  if (manifestRepo && GITHUB_REPO_RX.test(manifestRepo)) return manifestRepo;
  return null;
}

app.get('/api/update/status', async (_req, res) => {
  const currentVersion = readCurrentVersion();
  const currentCommit = await detectLocalCommit();
  const repo = await resolveUpdateRepo();
  const gitRemote = await detectGitRemoteRepo();
  const selfUpdateEnabled =
    process.env.DISABLE_SELF_UPDATE !== 'true' && Boolean(gitRemote);

  res.json({
    currentVersion,
    currentCommit,
    tag: `v${currentVersion}`,
    repo: repo || '',
    gitConnected: Boolean(gitRemote),
    selfUpdateEnabled,
  });
});

app.post('/api/update/repo', (req, res) => {
  const raw = typeof req.body?.repo === 'string' ? req.body.repo.trim() : '';
  const cleaned = raw
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '');
  if (!GITHUB_REPO_RX.test(cleaned)) {
    return res.status(400).json({
      ok: false,
      error: 'Informe o repositório no formato usuario/repositorio (ex: seunome/flix-launcher).',
    });
  }
  try {
    saveUpdateRepo(cleaned);
    res.json({ ok: true, repo: cleaned });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || 'Não foi possível salvar o repositório.' });
  }
});

app.get('/api/update/check', async (req, res) => {
  const currentVersion = readCurrentVersion();
  const currentCommit = await detectLocalCommit();
  const requestedRepo = typeof req.query.repo === 'string' ? req.query.repo : undefined;
  const repo = await resolveUpdateRepo(requestedRepo);
  const checkedAt = new Date().toISOString();

  if (!repo) {
    return res.json({
      currentVersion,
      currentTag: `v${currentVersion}`,
      currentCommit,
      repo: '',
      checkedAt,
      updateAvailable: false,
      upToDate: true,
      latest: null,
      needsRepoSetup: true,
    });
  }

  try {
    let releaseData: {
      version: string;
      tag: string;
      commit: string | null;
      name: string;
      notes: string;
      publishedAt: string | null;
      releaseUrl: string;
      downloadUrl: string | null;
      apkUrl: string | null;
      source: 'github-releases' | 'manifest' | 'branch';
    } | null = null;

    // 1. Primary: Official GitHub Releases API (checks web tarball + Android TV .apk)
    try {
      const gh = await fetchJson(
        `https://api.github.com/repos/${repo}/releases/latest`,
        6500
      );
      if (gh && typeof gh.tag_name === 'string') {
        const cleanVer = gh.tag_name.replace(/^v/i, '');
        const assets: any[] = Array.isArray(gh.assets) ? gh.assets : [];
        const apkAsset = assets.find(
          (a) =>
            typeof a?.browser_download_url === 'string' &&
            String(a?.name || '').toLowerCase().endsWith('.apk')
        );
        const tarAsset = assets.find(
          (a) =>
            typeof a?.browser_download_url === 'string' &&
            String(a?.name || '').toLowerCase().endsWith('.tar.gz')
        );
        releaseData = {
          version: cleanVer,
          tag: gh.tag_name,
          commit: null,
          name: cleanText(gh.name) || gh.tag_name,
          notes: cleanText(gh.body) || 'Nova versão disponível no seu repositório GitHub.',
          publishedAt: cleanText(gh.published_at),
          releaseUrl:
            typeof gh.html_url === 'string' && gh.html_url.startsWith('https://github.com/')
              ? gh.html_url
              : `https://github.com/${repo}/releases`,
          downloadUrl:
            tarAsset?.browser_download_url?.startsWith('https://github.com/')
              ? tarAsset.browser_download_url
              : null,
          apkUrl:
            apkAsset?.browser_download_url?.startsWith('https://github.com/')
              ? apkAsset.browser_download_url
              : null,
          source: 'github-releases',
        };
      }
    } catch {
      // Fallback to updates/latest.json
    }

    // 2. Complement / fallback: updates/latest.json in main branch (tracks version + commit + APK)
    const manifest = await fetchJson(
      `https://raw.githubusercontent.com/${repo}/main/updates/latest.json`,
      6000
    ).catch(() => null);

    if (manifest && typeof manifest.version === 'string') {
      const cleanVer = manifest.version.replace(/^v/i, '');
      const manifestApk =
        typeof manifest.apkUrl === 'string' && manifest.apkUrl.startsWith('https://github.com/')
          ? manifest.apkUrl
          : null;
      if (!releaseData) {
        releaseData = {
          version: cleanVer,
          tag: cleanText(manifest.tag) || `v${cleanVer}`,
          commit: cleanText(manifest.commit),
          name: cleanText(manifest.name) || `v${cleanVer}`,
          notes: cleanText(manifest.notes) || '',
          publishedAt: cleanText(manifest.publishedAt),
          releaseUrl:
            typeof manifest.releaseUrl === 'string' &&
            manifest.releaseUrl.startsWith('https://github.com/')
              ? manifest.releaseUrl
              : `https://github.com/${repo}/releases`,
          downloadUrl:
            typeof manifest.downloadUrl === 'string' &&
            manifest.downloadUrl.startsWith('https://github.com/')
              ? manifest.downloadUrl
              : null,
          apkUrl: manifestApk,
          source: 'manifest',
        };
      } else {
        if (!releaseData.commit && manifest.commit) releaseData.commit = cleanText(manifest.commit);
        if (!releaseData.apkUrl && manifestApk) releaseData.apkUrl = manifestApk;
      }
    }

    // 3. Also check latest commit on main so even same-version hotfixes notify the app
    const mainCommit = await fetchJson(
      `https://api.github.com/repos/${repo}/commits/main`,
      5000
    ).catch(() => null);
    const remoteSha = typeof mainCommit?.sha === 'string' ? mainCommit.sha.slice(0, 12) : null;
    if (releaseData && remoteSha && !releaseData.commit) {
      releaseData.commit = remoteSha;
    }

    const newerVersion = Boolean(
      releaseData && compareSemver(releaseData.version, currentVersion) > 0
    );
    const newerCommit = Boolean(
      remoteSha && currentCommit && remoteSha !== currentCommit && !newerVersion
    );
    const updateAvailable = newerVersion || newerCommit;

    res.json({
      currentVersion,
      currentTag: `v${currentVersion}`,
      currentCommit,
      remoteCommit: remoteSha,
      repo,
      checkedAt,
      updateAvailable,
      upToDate: !updateAvailable,
      latest: releaseData,
    });
  } catch (err: any) {
    res.json({
      currentVersion,
      currentTag: `v${currentVersion}`,
      currentCommit,
      repo,
      checkedAt,
      updateAvailable: false,
      upToDate: true,
      latest: null,
      error: err?.message || 'Não foi possível consultar o GitHub agora.',
    });
  }
});

app.post('/api/update/apply', async (_req, res) => {
  if (process.env.DISABLE_SELF_UPDATE === 'true') {
    return res.status(403).json({
      ok: false,
      error: 'Auto-atualização local desativada pela configuração DISABLE_SELF_UPDATE=true.',
    });
  }
  const gitRemote = await detectGitRemoteRepo();
  if (!gitRemote) {
    return res.status(400).json({
      ok: false,
      error:
        'Nenhum repositório remoto origin configurado neste servidor. Vincule seu repositório GitHub com git remote add origin <url>.',
    });
  }
  try {
    await execFileAsync('git', ['fetch', '--tags', 'origin'], {
      cwd: __dirname,
      timeout: 30000,
    });
    const { stdout: pullOut } = await execFileAsync(
      'git',
      ['pull', '--ff-only', 'origin', 'main'],
      { cwd: __dirname, timeout: 60000 }
    );
    await execFileAsync('npm', ['install', '--no-audit', '--no-fund'], {
      cwd: __dirname,
      timeout: 120000,
    });
    await execFileAsync('npm', ['run', 'build'], {
      cwd: __dirname,
      timeout: 120000,
    });
    res.json({
      ok: true,
      newVersion: readCurrentVersion(),
      output: pullOut.trim() || 'Repositório sincronizado e build atualizado.',
    });
  } catch (err: any) {
    res.status(500).json({
      ok: false,
      error: err?.message || 'Falha ao sincronizar atualização do GitHub.',
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Flix Launcher + KPlayer TV running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
