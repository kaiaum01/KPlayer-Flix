export type ThemeId = 'cinema' | 'glass' | 'midnight' | 'minimal';
export type IconShape = 'circle' | 'squircle' | 'rounded' | 'banner';
export type SizeOption = 'small' | 'medium' | 'large';
export type LabelsOption = 'always' | 'focus' | 'never';
export type MotionOption = 'spring' | 'smooth' | 'none';
export type ClockStyle = 'duo' | 'thin' | 'bold';
export type ClockFormat = 'system' | '12' | '24';
export type DimLevel = 'low' | 'medium' | 'high';
export type IdleTimer = 'off' | '30' | '60' | '120' | '300';
export type TopTenMode = 'mine' | 'world' | 'off';
export type UnitsOption = 'c' | 'f';
export type NavTab =
  | 'home'
  | 'movies'
  | 'shows'
  | 'tv'
  | 'radio'
  | 'sports'
  | 'news'
  | 'smart'
  | 'apps';

export interface ThemeTokens {
  id: ThemeId;
  label: string;
  accent: string;
  focus: string;
  panelBg: string;
  panelBorder: string;
  radiusPx: number;
  billboardRadiusPx: number;
}

export interface FlixSettings {
  theme: ThemeId;
  homeFocus: 'apps' | 'watching';
  iconShape: IconShape;
  iconSize: SizeOption;
  labels: LabelsOption;
  glow: boolean;
  motion: MotionOption;
  clockStyle: ClockStyle;
  clockFormat: ClockFormat;
  greeting: boolean;
  date: boolean;
  sunArc: boolean;
  weather: boolean;
  forecast: boolean;
  units: UnitsOption;
  weatherCity: string;
  weatherLat: number | null;
  weatherLon: number | null;
  wallpaper: string;
  shuffle: boolean;
  dim: DimLevel;
  sceneName: boolean;
  idle: IdleTimer;
  allAppsRow: boolean;
  allAppsTile: boolean;
  suggestions: boolean;
  liveTv: boolean;
  billboard: boolean;
  continueWatching: boolean;
  genre: string;
  ratingBadge: boolean;
  typeTabs: boolean;
  posterSize: SizeOption;
  backdrop: boolean;
  topTen: TopTenMode;
  trailers: boolean;
  trailerDelay: number;
  trailerSound: boolean;
}

export interface AddonRow {
  manifest: string;
  addonName: string;
  type: 'movie' | 'series' | string;
  catalogId: string;
  title: string;
  enabled: boolean;
  supportsGenre: boolean;
  extra: string;
}

export interface IptvMatchInfo {
  found: boolean;
  title: string;
  type: 'movie' | 'series';
  letter: string;
  year: string | null;
  poster: string | null;
  source: 'saimo' | 'm3u';
  streamUrl?: string;
}

export interface CatalogTitle {
  id: string;
  type: 'movie' | 'series' | string;
  name: string;
  originalName?: string;
  poster: string | null;
  backdrop: string | null;
  logo: string | null;
  year: string | null;
  rating: string | null;
  runtime: string | null;
  genres: string[];
  description: string | null;
  addonBase?: string;
  iptvMatch?: IptvMatchInfo | null;
  progress?: number;
  episodeLabel?: string;
  season?: number;
  episode?: number;
  minutesLeft?: number;
  recentlyAdded?: boolean;
}

export interface TitleMetaDetail {
  id: string;
  type: string;
  name: string | null;
  originalName?: string | null;
  description: string | null;
  year: string | null;
  rating: string | null;
  runtime: string | null;
  genres: string[];
  cast: string[];
  director: string[];
  country: string | null;
  awards: string | null;
  trailerYtId: string | null;
  videos: Array<{
    id: string;
    title: string;
    season: number;
    episode: number;
    thumbnail: string | null;
    overview: string | null;
    released: string | null;
  }>;
}

export interface TvApp {
  id: string;
  name: string;
  category: 'Streaming' | 'Live TV' | 'Media' | 'Music' | 'Games' | 'Utility';
  color: string;
  bgGradient: string;
  shortMark: string;
  url: string;
  description: string;
}

export interface WeatherDay {
  name: string;
  icon: string;
  high: number;
  low: number;
}

export interface WeatherReport {
  icon: string;
  temperature: number;
  feelsLike: number;
  condition: string;
  humidity: number;
  windKmh: number;
  place: string;
  days: WeatherDay[];
  sunrise: string | null;
  sunset: string | null;
}

export interface WallpaperCategory {
  id: string;
  label: string;
  kind: 'photo' | 'video' | 'plain';
  thumb: string;
  group: 'Photos' | 'Aerial Videos' | 'Minimal';
}

export interface WallpaperMedia {
  url: string;
  title: string;
  isVideo: boolean;
}

export interface LiveChannel {
  id: string;
  number: number;
  name: string;
  shortCode: string;
  group: string;
  accentColor: string;
  nowTitle: string;
  nextTitle: string;
  startOffsetMin: number;
  durationMin: number;
  description: string;
  previewImage: string;
  streamUrl?: string;
  logo?: string | null;
}

export interface UserProfile {
  id: string;
  name: string;
  avatar: string;
  email?: string;
}

export interface SaimoChannelSource {
  url: string;
  quality?: string;
  label?: string;
  referer?: string;
  userAgent?: string;
}

export interface SaimoChannelItem {
  id: string;
  number: number;
  name: string;
  category: string;
  logo: string | null;
  sources: SaimoChannelSource[];
  tvgId?: string;
  userList?: string;
}

export interface EpgNowNext {
  now: { title: string; desc: string; start: number; stop: number } | null;
  next: { title: string; desc: string; start: number; stop: number } | null;
  loaded: boolean;
}

export interface SaimoVodItem {
  id: string;
  type: 'movie' | 'series';
  title: string;
  letter: string;
  year: string | null;
  poster: string | null;
  shard?: number;
  episodeCount?: number;
  sources?: { dub: string[]; leg: string[] };
}

export interface SaimoEpisode {
  season: number;
  episode: number;
  dub: string[];
  leg: string[];
}

export interface RadioStation {
  id: string;
  name: string;
  streamUrl: string;
  favicon: string | null;
  country: string;
  tags: string[];
  bitrate: number;
  votes: number;
}

export interface FootballMatch {
  id: string;
  leagueSlug: string;
  leagueName: string;
  region: 'br' | 'eu';
  date: string;
  state: 'in' | 'pre' | 'post' | string;
  statusText: string;
  venue: string | null;
  home: { name: string; shortName: string; logo: string | null; score: string };
  away: { name: string; shortName: string; logo: string | null; score: string };
}

export interface NewsArticle {
  id: string;
  title: string;
  summary: string;
  link: string;
  image: string | null;
  pubDate: string;
  source: string;
}

export interface SmartDevice {
  id: string;
  name: string;
  category: string;
  categoryLabel: string;
  online: boolean;
  icon: string | null;
  isOn: boolean;
  switchCode: string;
  brightness?: number;
  source: 'qr' | 'openapi' | 'lan';
  ip?: string;
}
