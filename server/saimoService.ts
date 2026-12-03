import zlib from 'zlib';

export interface SaimoSource {
  url: string;
  quality?: string;
  label?: string;
  referer?: string;
  userAgent?: string;
}

export interface SaimoChannel {
  id: string;
  number: number;
  name: string;
  category: string;
  logo: string | null;
  sources: SaimoSource[];
  tvgId?: string;
  userList?: string;
}

export interface VodShelf {
  id: string;
  title: string;
  items: VodItem[];
}

export interface VodItem {
  id: string;
  type: 'movie' | 'series';
  title: string;
  letter: string;
  year: string | null;
  poster: string | null;
  categories?: string[];
  genres?: string[];
  shard?: number;
  episodeCount?: number;
  sources?: {
    dub: string[];
    leg: string[];
  };
}

export interface VodEpisode {
  season: number;
  episode: number;
  dub: string[];
  leg: string[];
}

export interface EpgProgram {
  title: string;
  desc: string;
  start: number;
  stop: number;
}

const SAIMO_CHANNELS_URL = 'https://canais-saimo.pages.dev/catalogo.txt';
const SAIMO_VOD_BASE = 'https://filmes-saimo.pages.dev';
const TMDB_POSTER_PREFIX = 'https://image.tmdb.org/t/p/w342';
const EPG_URLS = [
  'https://epgshare01.online/epgshare01/epg_ripper_BR1.xml.gz',
];

async function fetchTextSafe(url: string, timeoutMs = 12000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'KPlayerTV-Flix/1.0' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function normalizeKey(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(hd|fhd|uhd|4k|sd|tv|br|brasil|h265|hevc)\b/g, '')
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

function inferCategory(name: string): string {
  const lower = name.toLowerCase();
  if (/espn|sportv|premiere|combate|band sports|fox sports|caze|sport|futebol|nba|ufc/.test(lower)) {
    return 'Esportes';
  }
  if (/globo|sbt|record|band|rede ?tv|cultura|futura/.test(lower)) {
    return 'Abertos';
  }
  if (/news|cnn|jovem pan|bbc|bloomberg|noticia|jornal/.test(lower)) {
    return 'Notícias';
  }
  if (/hbo|telecine|megapix|tnt|space|amc|cinemax|paramount|universal|warner|axn|sony|star|fx|syfy|filme/.test(lower)) {
    return 'Filmes e Séries';
  }
  if (/cartoon|disney|nick|gloob|discovery kids|boomerang|toon|infantil|kids|baby/.test(lower)) {
    return 'Infantil';
  }
  if (/discovery|history|nat geo|national geographic|animal planet|doc|ciencia|hgtv/.test(lower)) {
    return 'Documentários';
  }
  return 'Variedades';
}

// --- 1. Saimo Live TV Channels ---
let channelsCache: { data: SaimoChannel[]; expires: number } | null = null;

export async function getSaimoChannels(forceRefresh = false): Promise<SaimoChannel[]> {
  if (!forceRefresh && channelsCache && Date.now() < channelsCache.expires) {
    return channelsCache.data;
  }

  try {
    const text = await fetchTextSafe(SAIMO_CHANNELS_URL, 12000);
    const lines = text.split(/\r?\n/);
    const channels: SaimoChannel[] = [];
    let current: SaimoChannel | null = null;
    let lastSource: SaimoSource | null = null;
    let num = 0;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const colonIdx = line.indexOf(':');
      if (colonIdx <= 0) continue;
      const key = line.slice(0, colonIdx).trim().toLowerCase();
      const val = line.slice(colonIdx + 1).trim();
      if (!val) continue;

      if (key === 'canal') {
        if (current && current.sources.length > 0) {
          channels.push(current);
        }
        num += 1;
        current = {
          id: `saimo-ch-${num}`,
          number: num,
          name: val,
          category: inferCategory(val),
          logo: null,
          sources: [],
        };
        lastSource = null;
      } else if (current) {
        if (key === 'categoria') {
          current.category = val;
        } else if (key === 'logo') {
          if (/^https?:\/\//i.test(val)) current.logo = val;
        } else if (key === 'fonte') {
          if (/^https?:\/\//i.test(val)) {
            lastSource = { url: val };
            current.sources.push(lastSource);
          }
        } else if (key === 'qualidade' && lastSource) {
          lastSource.quality = val;
        } else if (key === 'nome' && lastSource) {
          lastSource.label = val;
        } else if (key === 'referer' && lastSource) {
          lastSource.referer = val;
        } else if (key === 'agente' && lastSource) {
          lastSource.userAgent = val;
        }
      }
    }

    if (current && current.sources.length > 0) {
      channels.push(current);
    }

    if (channels.length > 0) {
      channelsCache = { data: channels, expires: Date.now() + 30 * 60 * 1000 };
      return channels;
    }
  } catch {
    // Fallback below if Saimo unreachable
  }

  // Open public HLS fallback
  const fallback: SaimoChannel[] = [
    {
      id: 'pub-nasa',
      number: 1,
      name: 'NASA TV UHD',
      category: 'Documentários',
      logo: null,
      sources: [
        {
          url: 'https://ntv1.akamaized.net/hls/live/2014075/NASA-NTV1-HLS/master.m3u8',
          quality: 'FHD',
          label: 'HLS Oficial',
        },
      ],
    },
    {
      id: 'pub-mux',
      number: 2,
      name: 'KPlayer Demo Stream',
      category: 'Variedades',
      logo: null,
      sources: [
        {
          url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
          quality: 'HD',
          label: 'Mux HLS',
        },
      ],
    },
  ];
  return fallback;
}

export function parseM3uContent(content: string, listName: string): SaimoChannel[] {
  const lines = content.split(/\r?\n/);
  const channels: SaimoChannel[] = [];
  let current: Partial<SaimoChannel> | null = null;
  let num = 900;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF')) {
      const nameMatch = line.match(/,(.+)$/);
      const logoMatch = line.match(/tvg-logo="([^"]+)"/i);
      const groupMatch = line.match(/group-title="([^"]+)"/i);
      const tvgIdMatch = line.match(/tvg-id="([^"]+)"/i);
      num += 1;
      current = {
        id: `usr-${listName}-${num}`,
        number: num,
        name: nameMatch ? nameMatch[1].trim() : `Canal ${num}`,
        category: groupMatch ? groupMatch[1].trim() : listName,
        logo: logoMatch && /^https?:\/\//i.test(logoMatch[1]) ? logoMatch[1] : null,
        tvgId: tvgIdMatch ? tvgIdMatch[1].trim() : undefined,
        userList: listName,
      };
    } else if (!line.startsWith('#') && current && /^https?:\/\//i.test(line)) {
      channels.push({
        id: current.id!,
        number: current.number!,
        name: current.name!,
        category: current.category || listName,
        logo: current.logo || null,
        tvgId: current.tvgId,
        userList: listName,
        sources: [{ url: line, label: listName }],
      });
      current = null;
      if (channels.length >= 250) break;
    }
  }
  return channels;
}

// --- 2. Saimo VOD Movies & Series ---
export interface VodMatchEntry {
  title: string;
  type: 'movie' | 'series';
  letter: string;
  year: string | null;
  poster: string | null;
  source: 'saimo' | 'm3u';
  streamUrl?: string;
}

interface VodIndexState {
  bases: Map<string, string>;
  letters: Array<{ letter: string; movies: number; series: number }>;
  shelves: VodShelf[];
  posterByKey: Map<string, string>;
  specialCats: Map<string, Array<{ type: 'movie' | 'series'; title: string }>>;
  genres: Map<string, Array<{ type: 'movie' | 'series'; title: string }>>;
  movieLookup: Map<string, VodMatchEntry[]>;
  seriesLookup: Map<string, VodMatchEntry[]>;
  expires: number;
}

let vodIndexCache: VodIndexState | null = null;
const letterMoviesCache = new Map<string, { items: VodItem[]; expires: number }>();
const letterSeriesCache = new Map<string, { items: VodItem[]; expires: number }>();
const shardEpisodesCache = new Map<string, { map: Map<string, VodEpisode[]>; expires: number }>();

function letterSlug(letter: string): string {
  const up = letter.trim().toUpperCase();
  if (!up || up === '#' || !/^[A-Z]$/.test(up)) return 'num';
  return up;
}

function firstLetterOf(title: string): string {
  const clean = title
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  const ch = clean[0] || '#';
  return /^[A-Z]$/.test(ch) ? ch : '#';
}

function resolveVodUrls(rawList: string, bases: Map<string, string>): string[] {
  if (!rawList) return [];
  const results: string[] = [];
  for (const token of rawList.split(',')) {
    const part = token.trim();
    if (!part) continue;
    if (/^https?:\/\//i.test(part)) {
      if (!part.includes('desativado.invalid')) results.push(part);
    } else {
      const m = part.match(/^(\d+):(.+)$/);
      if (m) {
        const base = bases.get(m[1]);
        if (base && !base.includes('desativado.invalid')) {
          const suffix = m[2];
          const full = base.endsWith('/') ? `${base}${suffix}` : `${base}/${suffix}`;
          results.push(full);
        }
      }
    }
  }
  return results;
}

export async function getVodIndex(forceRefresh = false): Promise<VodIndexState> {
  if (!forceRefresh && vodIndexCache && Date.now() < vodIndexCache.expires) {
    return vodIndexCache;
  }

  const [indiceTxt, destaquesTxt, categoriasTxt, generosTxt] = await Promise.all([
    fetchTextSafe(`${SAIMO_VOD_BASE}/indice.txt`, 10000).catch(() => ''),
    fetchTextSafe(`${SAIMO_VOD_BASE}/destaques.txt`, 10000).catch(() => ''),
    fetchTextSafe(`${SAIMO_VOD_BASE}/categorias.txt`, 12000).catch(() => ''),
    fetchTextSafe(`${SAIMO_VOD_BASE}/generos.txt`, 12000).catch(() => ''),
  ]);

  const bases = new Map<string, string>();
  const letters: Array<{ letter: string; movies: number; series: number }> = [];

  for (const raw of indiceTxt.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('base:')) {
      const m = line.match(/^base:\s*(\d+)\s+(\S+)/);
      if (m && !m[2].includes('desativado.invalid')) {
        bases.set(m[1], m[2]);
      }
    } else if (line.includes('\t')) {
      const cols = line.split('\t');
      if (cols.length >= 3) {
        letters.push({
          letter: cols[0].trim(),
          movies: Number(cols[1]) || 0,
          series: Number(cols[2]) || 0,
        });
      }
    }
  }

  let posterPrefix = TMDB_POSTER_PREFIX;
  const shelves: VodShelf[] = [];
  const posterByKey = new Map<string, string>();
  let currentShelf: VodShelf | null = null;

  for (const raw of destaquesTxt.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('capa:')) {
      posterPrefix = line.slice(5).trim() || TMDB_POSTER_PREFIX;
      continue;
    }
    const cols = line.split('\t');
    if (cols[0] === 'fila' && cols[1]) {
      currentShelf = {
        id: `shelf:${cols[1].trim()}`,
        title: cols[1].trim(),
        items: [],
      };
      shelves.push(currentShelf);
      continue;
    }
    if ((cols[0] === 'f' || cols[0] === 's') && cols[1] && currentShelf) {
      const type = cols[0] === 's' ? 'series' : 'movie';
      const title = cols[1].trim();
      const letter = (cols[2] || firstLetterOf(title)).trim();
      const year = cols[3]?.trim() || null;
      const posterPath = cols[4]?.trim() || '';
      const poster = posterPath
        ? posterPath.startsWith('http')
          ? posterPath
          : `${posterPrefix}${posterPath}`
        : null;
      if (poster) posterByKey.set(`${type}:${title.toLowerCase()}`, poster);
      currentShelf.items.push({
        id: `saimo-${type}-${letter}-${encodeURIComponent(title)}`,
        type,
        title,
        letter,
        year,
        poster,
      });
    }
  }

  const specialCats = new Map<string, Array<{ type: 'movie' | 'series'; title: string }>>();
  for (const raw of categoriasTxt.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const cols = line.split('\t');
    if ((cols[0] === 'f' || cols[0] === 's') && cols[1] && cols[2]) {
      const type = cols[0] === 's' ? 'series' : 'movie';
      const title = cols[1].trim();
      for (const c of cols[2].split(',')) {
        const cat = c.trim().toLowerCase();
        if (!cat) continue;
        const arr = specialCats.get(cat) || [];
        arr.push({ type, title });
        specialCats.set(cat, arr);
      }
    }
  }

  const genres = new Map<string, Array<{ type: 'movie' | 'series'; title: string }>>();
  for (const raw of generosTxt.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const cols = line.split('\t');
    if ((cols[0] === 'f' || cols[0] === 's') && cols[1] && cols[2]) {
      const type = cols[0] === 's' ? 'series' : 'movie';
      const title = cols[1].trim();
      for (const g of cols[2].split(',')) {
        const genre = g.trim();
        if (!genre) continue;
        const arr = genres.get(genre) || [];
        arr.push({ type, title });
        genres.set(genre, arr);
      }
    }
  }

  const movieLookup = new Map<string, VodMatchEntry[]>();
  const seriesLookup = new Map<string, VodMatchEntry[]>();
  const seenEntries = new Set<string>();

  const registerVodEntry = (
    type: 'movie' | 'series',
    title: string,
    letterHint?: string,
    yearHint?: string | null,
    posterHint?: string | null
  ) => {
    const clean = title.trim();
    if (!clean) return;
    const dedupeKey = `${type}:${clean.toLowerCase()}`;
    if (seenEntries.has(dedupeKey)) return;
    seenEntries.add(dedupeKey);

    const yearMatch = clean.match(/\((\d{4})\)\s*$/);
    const year = yearHint || (yearMatch ? yearMatch[1] : null);
    const letter = letterHint || firstLetterOf(clean);
    const poster = posterHint ?? posterByKey.get(`${type}:${clean.toLowerCase()}`) ?? null;
    const entry: VodMatchEntry = {
      title: clean,
      type,
      letter,
      year,
      poster,
      source: 'saimo',
    };
    const norm = normalizeVodTitle(clean);
    if (!norm) return;
    const targetMap = type === 'series' ? seriesLookup : movieLookup;
    const arr = targetMap.get(norm) || [];
    arr.push(entry);
    targetMap.set(norm, arr);
  };

  for (const shelf of shelves) {
    for (const item of shelf.items) {
      registerVodEntry(item.type, item.title, item.letter, item.year, item.poster);
    }
  }
  for (const list of specialCats.values()) {
    for (const item of list) {
      registerVodEntry(item.type, item.title);
    }
  }
  for (const list of genres.values()) {
    for (const item of list) {
      registerVodEntry(item.type, item.title);
    }
  }

  vodIndexCache = {
    bases,
    letters,
    shelves,
    posterByKey,
    specialCats,
    genres,
    movieLookup,
    seriesLookup,
    expires: Date.now() + 60 * 60 * 1000,
  };
  return vodIndexCache;
}

export async function getVodMoviesByLetter(letter: string): Promise<VodItem[]> {
  const slug = letterSlug(letter);
  const cached = letterMoviesCache.get(slug);
  if (cached && Date.now() < cached.expires) return cached.items;

  const idx = await getVodIndex();
  const txt = await fetchTextSafe(`${SAIMO_VOD_BASE}/filmes-${slug}.txt`, 12000);
  const items: VodItem[] = [];

  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const cols = line.split('\t');
    const title = cols[0]?.trim();
    if (!title) continue;
    const dub: string[] = [];
    const leg: string[] = [];
    for (let i = 1; i < cols.length; i++) {
      const col = cols[i];
      if (col.startsWith('dub=')) {
        dub.push(...resolveVodUrls(col.slice(4), idx.bases));
      } else if (col.startsWith('leg=')) {
        leg.push(...resolveVodUrls(col.slice(4), idx.bases));
      }
    }
    const yearMatch = title.match(/\((\d{4})\)\s*$/);
    items.push({
      id: `saimo-movie-${slug}-${encodeURIComponent(title)}`,
      type: 'movie',
      title,
      letter: slug === 'num' ? '#' : slug,
      year: yearMatch ? yearMatch[1] : null,
      poster: idx.posterByKey.get(`movie:${title.toLowerCase()}`) || null,
      sources: { dub, leg },
    });
  }

  letterMoviesCache.set(slug, { items, expires: Date.now() + 30 * 60 * 1000 });
  return items;
}

export async function getVodSeriesByLetter(letter: string): Promise<VodItem[]> {
  const slug = letterSlug(letter);
  const cached = letterSeriesCache.get(slug);
  if (cached && Date.now() < cached.expires) return cached.items;

  const idx = await getVodIndex();
  const txt = await fetchTextSafe(`${SAIMO_VOD_BASE}/series-${slug}.txt`, 12000);
  const items: VodItem[] = [];

  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const cols = line.split('\t');
    const title = cols[0]?.trim();
    if (!title) continue;
    const year = cols[1]?.trim() || null;
    const shard = Number(cols[2]) || 0;
    const episodeCount = Number(cols[3]) || 0;
    items.push({
      id: `saimo-series-${slug}-${encodeURIComponent(title)}`,
      type: 'series',
      title,
      letter: slug === 'num' ? '#' : slug,
      year,
      shard,
      episodeCount,
      poster: idx.posterByKey.get(`series:${title.toLowerCase()}`) || null,
    });
  }

  letterSeriesCache.set(slug, { items, expires: Date.now() + 30 * 60 * 1000 });
  return items;
}

export async function resolveMovieSources(
  title: string,
  letterHint?: string
): Promise<{ dub: string[]; leg: string[] }> {
  const slug = letterHint ? letterSlug(letterHint) : letterSlug(firstLetterOf(title));
  const list = await getVodMoviesByLetter(slug).catch(() => []);
  const target = title.toLowerCase();
  const exact = list.find((m) => m.title.toLowerCase() === target);
  if (exact?.sources) return exact.sources;
  const targetNorm = normalizeVodTitle(title);
  const fuzzy = list.find(
    (m) =>
      m.title.toLowerCase().replace(/\s*\(\d{4}\)$/, '') === target.replace(/\s*\(\d{4}\)$/, '') ||
      normalizeVodTitle(m.title) === targetNorm
  );
  return fuzzy?.sources || { dub: [], leg: [] };
}

export async function getSeriesEpisodes(
  title: string,
  letterHint?: string,
  shardHint?: number
): Promise<VodEpisode[]> {
  const slug = letterHint ? letterSlug(letterHint) : letterSlug(firstLetterOf(title));
  let shard = shardHint;
  const target = title.toLowerCase();
  const targetNorm = normalizeVodTitle(title);

  if (shard == null || Number.isNaN(shard)) {
    const list = await getVodSeriesByLetter(slug).catch(() => []);
    const hit =
      list.find((s) => s.title.toLowerCase() === target) ||
      list.find(
        (s) =>
          s.title.toLowerCase().replace(/\s*\(\d{4}\)$/, '') ===
            target.replace(/\s*\(\d{4}\)$/, '') ||
          normalizeVodTitle(s.title) === targetNorm
      );
    shard = hit?.shard ?? 0;
  }

  const cacheKey = `${slug}-${shard}`;
  let cached = shardEpisodesCache.get(cacheKey);
  if (!cached || Date.now() >= cached.expires) {
    const idx = await getVodIndex();
    const txt = await fetchTextSafe(`${SAIMO_VOD_BASE}/series-${slug}-${shard}.txt`, 15000);
    const map = new Map<string, VodEpisode[]>();
    let currentKey = '';
    let epIndex = new Map<string, VodEpisode>();

    const flush = () => {
      if (currentKey && epIndex.size > 0) {
        const eps = Array.from(epIndex.values()).sort((a, b) =>
          a.season !== b.season ? a.season - b.season : a.episode - b.episode
        );
        map.set(currentKey, eps);
        const normKey = normalizeVodTitle(currentKey);
        if (normKey && !map.has(`norm:${normKey}`)) {
          map.set(`norm:${normKey}`, eps);
        }
      }
    };

    for (const raw of txt.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      if (line.startsWith('@')) {
        flush();
        // Series shard headers use "@Title\tYear" — strip the tab & year!
        currentKey = line.slice(1).split('\t')[0].trim().toLowerCase();
        epIndex = new Map();
        continue;
      }
      if (!currentKey) continue;
      const cols = line.split('\t');
      if (cols.length < 4) continue;
      const season = Number(cols[0]) || 1;
      const episode = Number(cols[1]) || 1;
      const lang = cols[2].trim().toLowerCase();
      const urls = resolveVodUrls(cols[3], idx.bases);
      const k = `${season}:${episode}`;
      const existing = epIndex.get(k) || { season, episode, dub: [], leg: [] };
      if (lang === 'leg') existing.leg.push(...urls);
      else existing.dub.push(...urls);
      epIndex.set(k, existing);
    }
    flush();

    cached = { map, expires: Date.now() + 30 * 60 * 1000 };
    shardEpisodesCache.set(cacheKey, cached);
  }

  const direct = cached.map.get(target);
  if (direct) return direct;
  const byNorm = cached.map.get(`norm:${targetNorm}`);
  if (byNorm) return byNorm;
  const clean = target.replace(/\s*\(\d{4}\)$/, '');
  for (const [k, eps] of cached.map.entries()) {
    if (k.startsWith('norm:')) continue;
    if (k.replace(/\s*\(\d{4}\)$/, '') === clean) return eps;
  }
  return [];
}

export function normalizeVodTitle(raw: string): string {
  return raw
    .replace(/\s*[\(\[]\d{4}[\)\]]\s*$/g, '')
    .replace(/\s*\((?:dublado|legendado|nacional|hd|fhd|4k|uhd|cam|dual)\)/gi, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildTitleVariants(candidates: string[]): string[] {
  const out = new Set<string>();
  for (const raw of candidates) {
    if (!raw || typeof raw !== 'string') continue;
    const norm = normalizeVodTitle(raw);
    if (norm.length >= 2) out.add(norm);
    const noArticle = norm.replace(/^(o|a|os|as|um|uma|the|an|a)\s+/i, '').trim();
    if (noArticle.length >= 3) out.add(noArticle);
    const colonParts = raw.split(/[:–—-]/);
    if (colonParts.length > 1) {
      const mainPart = normalizeVodTitle(colonParts[0]);
      if (mainPart.length >= 4) out.add(mainPart);
    }
  }
  return Array.from(out);
}

function pickBestEntry(entries: VodMatchEntry[], year?: string | null): VodMatchEntry {
  if (!year || entries.length === 1) return entries[0];
  const exactYear = entries.find((e) => e.year === year);
  if (exactYear) return exactYear;
  const targetY = Number(year);
  if (!Number.isNaN(targetY)) {
    const closeYear = entries.find((e) => e.year && Math.abs(Number(e.year) - targetY) <= 1);
    if (closeYear) return closeYear;
  }
  return entries[0];
}

export function matchTitleInVodIndex(
  idx: VodIndexState | null,
  candidates: string[],
  type: 'movie' | 'series',
  year?: string | null,
  userChannels: SaimoChannel[] = []
): VodMatchEntry | null {
  const variants = buildTitleVariants(candidates);
  if (variants.length === 0) return null;

  // 1. Check user-uploaded M3U playlists first
  if (userChannels.length > 0) {
    for (const ch of userChannels) {
      const normCh = normalizeVodTitle(ch.name);
      if (!normCh || normCh.length < 3) continue;
      if (variants.includes(normCh)) {
        return {
          title: ch.name,
          type,
          letter: firstLetterOf(ch.name),
          year: year || null,
          poster: ch.logo,
          source: 'm3u',
          streamUrl: ch.sources[0]?.url,
        };
      }
    }
  }

  if (!idx) return null;

  // 2. Check Saimo VOD in-memory index
  const map = type === 'series' ? idx.seriesLookup : idx.movieLookup;
  for (const v of variants) {
    const hits = map.get(v);
    if (hits && hits.length > 0) {
      return pickBestEntry(hits, year);
    }
  }

  return null;
}

export async function deepMatchInIptvCatalog(params: {
  candidates: string[];
  type: 'movie' | 'series';
  year?: string | null;
  userChannels?: SaimoChannel[];
}): Promise<{
  found: boolean;
  match: VodMatchEntry | null;
  sources?: { dub: string[]; leg: string[] };
  episodes?: VodEpisode[];
}> {
  const idx = await getVodIndex().catch(() => null);
  const cleanCandidates = params.candidates.filter((c) => typeof c === 'string' && c.trim().length > 0);
  if (cleanCandidates.length === 0) return { found: false, match: null };

  let match = matchTitleInVodIndex(
    idx,
    cleanCandidates,
    params.type,
    params.year,
    params.userChannels || []
  );

  // If not in VodIndex, inspect the exact A-Z shard files for each candidate's initial letter
  if (!match) {
    const variants = buildTitleVariants(cleanCandidates);
    const letters = Array.from(new Set(cleanCandidates.map((c) => firstLetterOf(c)))).slice(0, 3);
    for (const letter of letters) {
      const list =
        params.type === 'series'
          ? await getVodSeriesByLetter(letter).catch(() => [])
          : await getVodMoviesByLetter(letter).catch(() => []);
      const matchedItems = list.filter((item) => {
        const norm = normalizeVodTitle(item.title);
        if (variants.includes(norm)) return true;
        if (params.year && item.year === params.year && norm.length >= 4) {
          return variants.some((v) => v.length >= 4 && (norm.includes(v) || v.includes(norm)));
        }
        return false;
      });
      if (matchedItems.length > 0) {
        const best =
          (params.year && matchedItems.find((i) => i.year === params.year)) || matchedItems[0];
        match = {
          title: best.title,
          type: params.type,
          letter: best.letter,
          year: best.year,
          poster: best.poster,
          source: 'saimo',
        };
        if (params.type === 'movie' && best.sources) {
          const hasStreams = best.sources.dub.length > 0 || best.sources.leg.length > 0;
          return { found: hasStreams, match: hasStreams ? match : null, sources: best.sources };
        }
        break;
      }
    }
  }

  if (!match) return { found: false, match: null };

  if (match.source === 'm3u') {
    return {
      found: true,
      match,
      sources: match.streamUrl ? { dub: [match.streamUrl], leg: [] } : { dub: [], leg: [] },
    };
  }

  if (params.type === 'movie') {
    const sources = await resolveMovieSources(match.title, match.letter).catch(() => ({
      dub: [],
      leg: [],
    }));
    const hasStreams = sources.dub.length > 0 || sources.leg.length > 0;
    return { found: hasStreams, match: hasStreams ? match : null, sources };
  }

  const episodes = await getSeriesEpisodes(match.title, match.letter).catch(() => []);
  const hasEps = episodes.length > 0;
  return { found: hasEps, match: hasEps ? match : null, episodes };
}

// --- 3. XMLTV EPG Background Cache ---
const epgPrograms = new Map<string, EpgProgram[]>();
const epgChannelNames = new Map<string, string>(); // normalized display-name -> channel id
let epgLoadedAt = 0;
let epgLoading = false;

function parseXmltvTime(raw: string): number {
  const m = raw.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\s*([+-]\d{4})?/);
  if (!m) return 0;
  const tz = m[7] ? `${m[7].slice(0, 3)}:${m[7].slice(3)}` : 'Z';
  const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${tz}`;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? 0 : t;
}

function decodeXml(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

export function triggerEpgRefresh(): void {
  if (epgLoading || (epgLoadedAt > 0 && Date.now() - epgLoadedAt < 6 * 60 * 60 * 1000)) {
    return;
  }
  epgLoading = true;
  (async () => {
    try {
      for (const url of EPG_URLS) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 18000);
        try {
          const res = await fetch(url, { signal: controller.signal });
          if (!res.ok) continue;
          const buf = Buffer.from(await res.arrayBuffer());
          const xml = zlib.gunzipSync(buf).toString('utf8');

          const chRx = /<channel id="([^"]+)">([\s\S]*?)<\/channel>/g;
          let cm: RegExpExecArray | null;
          while ((cm = chRx.exec(xml)) !== null) {
            const id = cm[1];
            const dn = cm[2].match(/<display-name[^>]*>([^<]+)<\/display-name>/);
            if (dn) {
              epgChannelNames.set(normalizeKey(decodeXml(dn[1])), id);
            }
            epgChannelNames.set(normalizeKey(id), id);
          }

          const now = Date.now();
          const horizon = now + 8 * 60 * 60 * 1000;
          const pastCutoff = now - 2 * 60 * 60 * 1000;
          const prRx =
            /<programme\s+start="([^"]+)"\s+stop="([^"]+)"\s+channel="([^"]+)"[^>]*>([\s\S]*?)<\/programme>/g;
          let pm: RegExpExecArray | null;
          while ((pm = prRx.exec(xml)) !== null) {
            const start = parseXmltvTime(pm[1]);
            const stop = parseXmltvTime(pm[2]);
            if (!start || !stop || stop < pastCutoff || start > horizon) continue;
            const chId = pm[3];
            const body = pm[4];
            const titleM = body.match(/<title[^>]*>([^<]+)<\/title>/);
            const descM = body.match(/<desc[^>]*>([^<]+)<\/desc>/);
            const list = epgPrograms.get(chId) || [];
            list.push({
              title: titleM ? decodeXml(titleM[1]) : 'Programação ao vivo',
              desc: descM ? decodeXml(descM[1]) : '',
              start,
              stop,
            });
            epgPrograms.set(chId, list);
          }
          epgLoadedAt = Date.now();
          break;
        } finally {
          clearTimeout(timer);
        }
      }
    } catch {
      // Keep EPG optional if upstream is slow
    } finally {
      epgLoading = false;
    }
  })();
}

export function lookupEpg(channelName: string, tvgId?: string): {
  now: EpgProgram | null;
  next: EpgProgram | null;
  loaded: boolean;
} {
  triggerEpgRefresh();
  const candidates = [
    tvgId || '',
    epgChannelNames.get(normalizeKey(tvgId || '')) || '',
    epgChannelNames.get(normalizeKey(channelName)) || '',
  ].filter(Boolean);

  let programs: EpgProgram[] | undefined;
  for (const cid of candidates) {
    const found = epgPrograms.get(cid);
    if (found && found.length > 0) {
      programs = found;
      break;
    }
  }

  if (!programs) {
    const norm = normalizeKey(channelName);
    if (norm.length >= 3) {
      for (const [k, cid] of epgChannelNames.entries()) {
        if (k.includes(norm) || norm.includes(k)) {
          const found = epgPrograms.get(cid);
          if (found && found.length > 0) {
            programs = found;
            break;
          }
        }
      }
    }
  }

  if (!programs) return { now: null, next: null, loaded: epgLoadedAt > 0 };

  const nowTs = Date.now();
  const sorted = [...programs].sort((a, b) => a.start - b.start);
  const currentIdx = sorted.findIndex((p) => p.start <= nowTs && p.stop > nowTs);
  if (currentIdx >= 0) {
    return {
      now: sorted[currentIdx],
      next: sorted[currentIdx + 1] || null,
      loaded: true,
    };
  }
  const upcoming = sorted.find((p) => p.start > nowTs) || null;
  return { now: null, next: upcoming, loaded: true };
}
