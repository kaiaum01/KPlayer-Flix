import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '1mb' }));

// Simple in-memory TTL cache (mirrors Flix Launcher's 6h catalog / 7d wallpaper caches)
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

async function fetchJson(url: string, timeoutMs = 9000): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'FlixLauncher/1.0',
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
      headers: { 'User-Agent': 'FlixLauncher/1.0' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function isSafeHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function cleanText(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return trimmed && trimmed.toLowerCase() !== 'null' ? trimmed : null;
}

function parseMeta(m: any, addonBase: string) {
  const id = cleanText(m.imdb_id) || cleanText(m.id);
  if (!id) return null;
  const artBase = id.startsWith('tt') ? 'https://images.metahub.space' : null;
  const rawGenres = Array.isArray(m.genres) ? m.genres : Array.isArray(m.genre) ? m.genre : [];
  const genres = rawGenres.map((g: unknown) => String(g)).filter(Boolean);
  const yearRaw = cleanText(m.releaseInfo) || cleanText(m.year);
  const year = yearRaw ? yearRaw.slice(0, 4) : null;

  return {
    id,
    type: cleanText(m.type) || 'movie',
    name: cleanText(m.name) || 'Untitled',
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

// 1. Stremio / Cinemeta Catalog proxy (6h cache)
app.get('/api/catalog', async (req, res) => {
  try {
    const base = String(req.query.base || 'https://v3-cinemeta.strem.io').replace(/\/+$/, '');
    const type = String(req.query.type || 'movie');
    const catalogId = String(req.query.catalogId || 'top');
    const genre = req.query.genre ? String(req.query.genre) : '';
    const search = req.query.search ? String(req.query.search) : '';
    const extra = req.query.extra ? String(req.query.extra) : '';

    if (!isSafeHttpsUrl(base)) {
      return res.status(400).json({ error: 'Invalid addon URL' });
    }

    const extraParts: string[] = [];
    if (search) extraParts.push(`search=${encodeURIComponent(search)}`);
    else if (genre && genre !== 'all') extraParts.push(`genre=${encodeURIComponent(genre)}`);
    if (extra) extraParts.push(extra);

    const catalogPath = `${base}/catalog/${encodeURIComponent(type)}/${encodeURIComponent(catalogId)}`;
    const url = extraParts.length > 0 ? `${catalogPath}/${extraParts.join('&')}.json` : `${catalogPath}.json`;

    const cacheKey = `catalog:${url}`;
    const cached = getCached<any[]>(cacheKey);
    if (cached) {
      return res.json({ titles: cached, cached: true });
    }

    const data = await fetchJson(url, 10000);
    const metas = Array.isArray(data?.metas) ? data.metas : [];
    const titles = metas
      .map((m: any) => parseMeta(m, base))
      .filter(Boolean)
      .slice(0, 40);

    setCached(cacheKey, titles, 6 * 60 * 60 * 1000);
    res.json({ titles, cached: false });
  } catch (err: any) {
    res.status(502).json({ error: err?.message || 'Failed to load catalog', titles: [] });
  }
});

// 2. Stremio Addon Manifest inspection
app.get('/api/addon/manifest', async (req, res) => {
  try {
    let rawUrl = String(req.query.url || '').trim();
    if (!rawUrl) return res.status(400).json({ error: 'Missing addon URL' });
    rawUrl = rawUrl.replace(/^stremio:\/\//i, 'https://');
    if (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
      rawUrl = `https://${rawUrl}`;
    }
    if (!rawUrl.endsWith('manifest.json')) {
      rawUrl = `${rawUrl.replace(/\/+$/, '')}/manifest.json`;
    }

    if (!isSafeHttpsUrl(rawUrl)) {
      return res.status(400).json({ error: 'Addon URLs must use public https://' });
    }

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
        title: cleanText(c.name) || `${name} ${type}`,
        enabled: true,
        supportsGenre,
        extra: '',
      });
    }

    res.json({ name, manifestUrl: rawUrl, rows });
  } catch (err: any) {
    res.status(400).json({ error: `Couldn't read that addon (${err?.message || 'network error'})` });
  }
});

// 3. Title Meta + YouTube Trailer ID lookup (7d cache)
app.get('/api/meta', async (req, res) => {
  try {
    const type = String(req.query.type || 'movie');
    const id = String(req.query.id || '');
    const addonBase = req.query.addonBase ? String(req.query.addonBase) : 'https://v3-cinemeta.strem.io';
    if (!id) return res.status(400).json({ error: 'Missing id' });

    const base = id.startsWith('tt') ? 'https://v3-cinemeta.strem.io' : addonBase.replace(/\/+$/, '');
    if (!isSafeHttpsUrl(base)) return res.status(400).json({ error: 'Invalid addonBase' });

    const cacheKey = `meta:${base}:${type}:${id}`;
    const cached = getCached<any>(cacheKey);
    if (cached) return res.json(cached);

    const url = `${base}/meta/${encodeURIComponent(type)}/${encodeURIComponent(id)}.json`;
    const data = await fetchJson(url, 8000);
    const meta = data?.meta || {};

    const ytRegex = /^[A-Za-z0-9_-]{11}$/;
    const rawYt =
      meta?.trailerStreams?.[0]?.ytId ||
      meta?.trailers?.[0]?.source ||
      null;
    const trailerYtId = typeof rawYt === 'string' && ytRegex.test(rawYt) ? rawYt : null;

    const videos = Array.isArray(meta?.videos)
      ? meta.videos.slice(0, 60).map((v: any) => ({
          id: String(v.id || ''),
          title: cleanText(v.title) || cleanText(v.name) || `Episode ${v.episode || ''}`,
          season: Number(v.season ?? 1),
          episode: Number(v.episode ?? v.number ?? 1),
          thumbnail: cleanText(v.thumbnail),
          overview: cleanText(v.overview),
          released: cleanText(v.released),
        }))
      : [];

    const result = {
      id,
      type,
      name: cleanText(meta.name),
      description: cleanText(meta.description),
      year: cleanText(meta.releaseInfo)?.slice(0, 4) || cleanText(meta.year),
      rating: cleanText(meta.imdbRating),
      runtime: cleanText(meta.runtime),
      genres: Array.isArray(meta.genres) ? meta.genres : [],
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
    res.status(502).json({ error: err?.message || 'Failed to load metadata' });
  }
});

// 4. Weather via Open-Meteo (fast, reliable, no API key) + geocoding search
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
  if (code === 0) return 'Clear';
  if (code === 1) return 'Mostly clear';
  if (code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Fog';
  if ([51, 53, 55, 56, 57].includes(code)) return 'Drizzle';
  if ([61, 63, 66, 80, 81].includes(code)) return 'Rain';
  if ([65, 67, 82].includes(code)) return 'Heavy rain';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'Snow';
  if ([95, 96, 99].includes(code)) return 'Thunderstorm';
  return 'Fair';
}

app.get('/api/weather', async (req, res) => {
  try {
    const city = String(req.query.city || '').trim();
    const latQ = req.query.lat ? Number(req.query.lat) : NaN;
    const lonQ = req.query.lon ? Number(req.query.lon) : NaN;

    const cacheKey = `weather:${city}:${isNaN(latQ) ? '' : latQ.toFixed(2)}:${isNaN(lonQ) ? '' : lonQ.toFixed(2)}`;
    const cached = getCached<any>(cacheKey);
    if (cached) return res.json(cached);

    let lat = latQ;
    let lon = lonQ;
    let place = city;

    if (isNaN(lat) || isNaN(lon)) {
      if (city) {
        const geo = await fetchJson(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`,
          6000
        );
        const hit = geo?.results?.[0];
        if (!hit) return res.status(404).json({ error: 'City not found' });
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
        } catch {
          // Fallback to San Francisco if IP lookup fails inside cloud container
        }
        if (isNaN(lat) || isNaN(lon)) {
          lat = 37.7749;
          lon = -122.4194;
          place = 'San Francisco';
        }
      }
    }

    const forecastUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset&timezone=auto&forecast_days=3`;

    const data = await fetchJson(forecastUrl, 7000);
    const now = data.current;
    const daily = data.daily;
    const dates: string[] = daily.time || [];

    const days = dates.map((d: string, i: number) => {
      const dt = new Date(`${d}T12:00:00`);
      const name = i === 0 ? 'Today' : dt.toLocaleDateString('en-US', { weekday: 'short' });
      return {
        name,
        icon: wmoIcon(daily.weather_code[i]),
        high: Math.round(daily.temperature_2m_max[i]),
        low: Math.round(daily.temperature_2m_min[i]),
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
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6`,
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

// 5. Bing Wallpaper Archive (mirrors WallpaperFeed.kt)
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
  if (bingArchiveByKind && Date.now() - bingArchiveFetchedAt < week) {
    return bingArchiveByKind;
  }
  const items = await fetchJson('https://bing.npanuhin.me/US/en.json', 15000);
  const buckets: Record<string, Array<{ url: string; title: string }>> = {
    nature: [],
    cities: [],
    wildlife: [],
    beaches: [],
    winter: [],
    deserts: [],
    flowers: [],
    night: [],
    castles: [],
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
    // Return a shuffled sample of 30 high-res photos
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

// 6. Aerial Views Videos (mirrors VideoFeed.kt)
const AERIAL_BASE = 'https://raw.githubusercontent.com/theothernt/AerialViews/master/app/src/main/res/raw/';
const AERIAL_SOURCES: Array<[string, string]> = [
  ['tvos26', 'url-1080-H264'],
  ['comm1', 'url-1080-H264'],
  ['fireos8', 'url-1080-SDR'],
];
const SCENES = new Set(['nature', 'countryside', 'sea', 'beach', 'city', 'space', 'patterns', 'fire']);
const V_WILDLIFE =
  /wildlife|baboon|elephant|savannah|flamingo|seal|sea lion|dolphin|whale|shark|ray|jellies|fish|barracuda|mackerel|sardine|jacks|bumphead|lion|giraffe|zebra|bird|animal|friends on|gentle moments/i;
const V_SNOW = /aurora|ice|iceland|greenland|antarctic|himalaya|glacier|snow|winter|frozen|lofoten/i;
const V_DESERT = /desert|dune|canyon|sahara|liwa|monument valley|butte|sossus|dust|carrizo|carizzo/i;
const V_COAST = /beach|coast|cliff|bay|island|turquoise|mangrove/i;
const V_NIGHT = /night|galaxy|stars|aurora|time-lapse|earth meets sky/i;

type AerialClip = { kind: string; url: string; title: string };
let aerialClips: AerialClip[] = [];
let aerialFetchedAt = 0;

function matchesVideoKind(clip: AerialClip, kind: string): boolean {
  const s = clip.kind;
  const t = clip.title;
  switch (kind) {
    case 'all':
    case 'video':
      return true;
    case 'nature':
    case 'v_nature':
      return s === 'nature' || s === 'countryside';
    case 'sea':
    case 'v_sea':
      return s === 'sea' || s === 'beach';
    case 'city':
    case 'v_city':
      return s === 'city';
    case 'space':
    case 'v_space':
      return s === 'space';
    case 'art':
    case 'v_art':
      return s === 'patterns' || s === 'fire';
    case 'underwater':
    case 'v_underwater':
      return s === 'sea';
    case 'beaches':
    case 'v_beaches':
      return s === 'beach' || (s === 'nature' && V_COAST.test(t));
    case 'wildlife':
    case 'v_wildlife':
      return (s === 'nature' || s === 'sea') && V_WILDLIFE.test(t);
    case 'snow':
    case 'v_snow':
      return (s === 'nature' || s === 'space') && V_SNOW.test(t);
    case 'deserts':
    case 'v_deserts':
      return s === 'nature' && V_DESERT.test(t);
    case 'nightsky':
    case 'v_nightsky':
      return (s === 'space' || s === 'nature') && V_NIGHT.test(t);
    case 'fireplace':
    case 'v_fireplace':
      return s === 'fire';
    case 'calm':
    case 'v_calm':
      return s === 'patterns';
    default:
      return true;
  }
}

async function ensureAerialClips(): Promise<AerialClip[]> {
  const week = 7 * 24 * 3600 * 1000;
  if (aerialClips.length > 0 && Date.now() - aerialFetchedAt < week) {
    return aerialClips;
  }
  const found: AerialClip[] = [];
  for (const [name, key] of AERIAL_SOURCES) {
    try {
      const json = await fetchJson(`${AERIAL_BASE}${name}.json`, 12000);
      const assets = Array.isArray(json?.assets) ? json.assets : [];
      for (const a of assets) {
        const url = cleanText(a[key]);
        const scene = cleanText(a.scene);
        if (!url || !scene || !SCENES.has(scene)) continue;
        // Prefer HTTPS URLs that work cleanly in browsers
        if (!url.startsWith('https://')) continue;
        const title = cleanText(a.accessibilityLabel) || cleanText(a.title) || 'Aerial View';
        found.push({ kind: scene, url, title });
      }
    } catch {
      // Skip individual source failure
    }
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

// 7. Optional M3U IPTV Playlist parser
app.get('/api/iptv/m3u', async (req, res) => {
  try {
    const url = String(req.query.url || '').trim();
    if (!isSafeHttpsUrl(url)) {
      return res.status(400).json({ error: 'Playlist URL must be a public https:// URL' });
    }
    const text = await fetchText(url, 10000);
    const lines = text.split(/\r?\n/);
    const channels: any[] = [];
    let current: any = null;
    let num = 100;

    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      if (line.startsWith('#EXTINF')) {
        const nameMatch = line.match(/,(.+)$/);
        const logoMatch = line.match(/tvg-logo="([^"]+)"/i);
        const groupMatch = line.match(/group-title="([^"]+)"/i);
        current = {
          id: `m3u-${++num}`,
          number: num,
          name: nameMatch ? nameMatch[1].trim() : `Channel ${num}`,
          logo: logoMatch ? logoMatch[1] : null,
          group: groupMatch ? groupMatch[1] : 'Live TV',
          nowTitle: 'Live Broadcast',
          nextTitle: 'Up Next',
          description: 'Streaming live from your M3U playlist.',
        };
      } else if (!line.startsWith('#') && current) {
        current.streamUrl = line;
        channels.push(current);
        current = null;
        if (channels.length >= 80) break;
      }
    }
    res.json({ channels });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not load M3U playlist' });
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
    console.log(`Flix Launcher running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
