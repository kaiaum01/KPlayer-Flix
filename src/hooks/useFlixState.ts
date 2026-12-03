import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_ADDON_ROWS,
  DEFAULT_FAVOURITE_IDS,
  DEFAULT_LIVE_CHANNELS,
  DEFAULT_PROFILES,
  DEFAULT_SETTINGS,
} from '../data/defaults';
import type {
  AddonRow,
  CatalogTitle,
  FlixSettings,
  LiveChannel,
  UserProfile,
} from '../types/flix';

const STORAGE_KEY = 'flix_launcher_state_v1';

export interface PersistedFlixState {
  settings: FlixSettings;
  favouriteIds: string[];
  addonRows: AddonRow[];
  continueWatching: CatalogTitle[];
  hiddenTitleIds: string[];
  hiddenChannelIds: string[];
  recentChannelIds: string[];
  customChannels: LiveChannel[];
  m3uUrl: string;
  profiles: UserProfile[];
  activeProfileId: string;
  nuvioSignedIn: boolean;
  nuvioEmail: string;
  pinnedSmartDeviceIds: string[];
  favoriteRadioIds: string[];
  favoriteTeam: string;
}

const INITIAL_PERSISTED: PersistedFlixState = {
  settings: DEFAULT_SETTINGS,
  favouriteIds: DEFAULT_FAVOURITE_IDS,
  addonRows: DEFAULT_ADDON_ROWS,
  continueWatching: [],
  hiddenTitleIds: [],
  hiddenChannelIds: [],
  recentChannelIds: ['ch-101', 'ch-301'],
  customChannels: [],
  m3uUrl: '',
  profiles: DEFAULT_PROFILES,
  activeProfileId: DEFAULT_PROFILES[0].id,
  nuvioSignedIn: true,
  nuvioEmail: 'livingroom@nuvio.tv',
  pinnedSmartDeviceIds: [],
  favoriteRadioIds: [],
  favoriteTeam: '',
};

const LEGACY_ROW_TITLE_PT: Record<string, string> = {
  'Popular movies': 'Filmes populares',
  'Popular series': 'Séries populares',
  'Featured movies': 'Filmes em destaque',
  'Top rated series': 'Séries mais bem avaliadas',
};

const LEGACY_PROFILE_PT: Record<string, string> = {
  'Living Room': 'Sala de Estar',
  'Movie Night': 'Noite de Cinema',
  Kids: 'Infantil',
  Guest: 'Visitante',
};

function loadState(): PersistedFlixState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_PERSISTED;
    const parsed = JSON.parse(raw);
    const addonRows: AddonRow[] = Array.isArray(parsed.addonRows)
      ? parsed.addonRows.map((r: AddonRow) => ({
          ...r,
          title: LEGACY_ROW_TITLE_PT[r.title] || r.title,
        }))
      : DEFAULT_ADDON_ROWS;
    const profiles: UserProfile[] = Array.isArray(parsed.profiles)
      ? parsed.profiles.map((p: UserProfile) => ({
          ...p,
          name: LEGACY_PROFILE_PT[p.name] || p.name,
        }))
      : DEFAULT_PROFILES;
    return {
      ...INITIAL_PERSISTED,
      ...parsed,
      addonRows,
      profiles,
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
    };
  } catch {
    return INITIAL_PERSISTED;
  }
}

export function useFlixState() {
  const [state, setState] = useState<PersistedFlixState>(loadState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  const updateSetting = useCallback(
    <K extends keyof FlixSettings>(key: K, value: FlixSettings[K]) => {
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, [key]: value },
      }));
    },
    []
  );

  const setWeatherPlace = useCallback((city: string, lat: number | null, lon: number | null) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        weatherCity: city,
        weatherLat: lat,
        weatherLon: lon,
      },
    }));
  }, []);

  const toggleFavouriteApp = useCallback((appId: string) => {
    setState((prev) => {
      const exists = prev.favouriteIds.includes(appId);
      const favouriteIds = exists
        ? prev.favouriteIds.filter((id) => id !== appId)
        : [...prev.favouriteIds, appId];
      return { ...prev, favouriteIds };
    });
  }, []);

  const moveFavouriteApp = useCallback((appId: string, delta: -1 | 1) => {
    setState((prev) => {
      const idx = prev.favouriteIds.indexOf(appId);
      const target = idx + delta;
      if (idx < 0 || target < 0 || target >= prev.favouriteIds.length) return prev;
      const copy = [...prev.favouriteIds];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return { ...prev, favouriteIds: copy };
    });
  }, []);

  const setAddonRows = useCallback((updater: (rows: AddonRow[]) => AddonRow[]) => {
    setState((prev) => ({ ...prev, addonRows: updater(prev.addonRows) }));
  }, []);

  const recordContinueWatching = useCallback((title: CatalogTitle, progress = 0.28) => {
    setState((prev) => {
      const existing = prev.continueWatching.filter((t) => t.id !== title.id);
      const item: CatalogTitle = {
        ...title,
        progress: Math.min(0.95, Math.max(0.05, title.progress ? title.progress + 0.12 : progress)),
        minutesLeft: title.minutesLeft ?? 42,
        recentlyAdded: true,
        episodeLabel:
          title.type === 'series'
            ? title.episodeLabel || `T${title.season ?? 1} · E${title.episode ?? 1}`
            : undefined,
      };
      return { ...prev, continueWatching: [item, ...existing].slice(0, 14) };
    });
  }, []);

  const seedContinueWatchingIfEmpty = useCallback((titles: CatalogTitle[]) => {
    setState((prev) => {
      if (prev.continueWatching.length > 0 || titles.length === 0) return prev;
      const seeded = titles.slice(0, 5).map((t, idx) => ({
        ...t,
        progress: [0.34, 0.62, 0.14, 0.78, 0.45][idx] ?? 0.25,
        minutesLeft: [58, 29, 86, 14, 44][idx] ?? 35,
        recentlyAdded: idx === 0,
        episodeLabel: t.type === 'series' ? `T1 · E${idx + 2}` : undefined,
      }));
      return { ...prev, continueWatching: seeded };
    });
  }, []);

  const removeContinueWatching = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      continueWatching: prev.continueWatching.filter((t) => t.id !== id),
    }));
  }, []);

  const hideTitle = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      hiddenTitleIds: prev.hiddenTitleIds.includes(id)
        ? prev.hiddenTitleIds
        : [...prev.hiddenTitleIds, id],
    }));
  }, []);

  const unhideAllTitles = useCallback(() => {
    setState((prev) => ({ ...prev, hiddenTitleIds: [] }));
  }, []);

  const markChannelWatched = useCallback((channelId: string) => {
    setState((prev) => ({
      ...prev,
      recentChannelIds: [channelId, ...prev.recentChannelIds.filter((c) => c !== channelId)].slice(
        0,
        8
      ),
    }));
  }, []);

  const hideChannel = useCallback((channelId: string) => {
    setState((prev) => ({
      ...prev,
      hiddenChannelIds: prev.hiddenChannelIds.includes(channelId)
        ? prev.hiddenChannelIds
        : [...prev.hiddenChannelIds, channelId],
    }));
  }, []);

  const unhideAllChannels = useCallback(() => {
    setState((prev) => ({ ...prev, hiddenChannelIds: [] }));
  }, []);

  const setCustomPlaylist = useCallback((m3uUrl: string, customChannels: LiveChannel[]) => {
    setState((prev) => ({ ...prev, m3uUrl, customChannels }));
  }, []);

  const selectProfile = useCallback((profileId: string) => {
    setState((prev) => ({ ...prev, activeProfileId: profileId }));
  }, []);

  const updateProfileAvatar = useCallback((profileId: string, avatar: string) => {
    setState((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) => (p.id === profileId ? { ...p, avatar } : p)),
    }));
  }, []);

  const setNuvioAccount = useCallback((signedIn: boolean, email: string) => {
    setState((prev) => ({ ...prev, nuvioSignedIn: signedIn, nuvioEmail: email }));
  }, []);

  const exportBackupJson = useCallback(() => {
    const { nuvioEmail: _omitEmail, ...safeBackup } = state;
    return JSON.stringify(
      {
        app: 'Flix Launcher',
        version: '0.0.2',
        exportedAt: new Date().toISOString(),
        data: safeBackup,
      },
      null,
      2
    );
  }, [state]);

  const importBackupJson = useCallback((raw: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(raw);
      const data = parsed?.data || parsed;
      if (!data?.settings) {
        return { ok: false, error: 'Este arquivo não parece ser um backup válido do Flix Launcher.' };
      }
      setState((prev) => ({
        ...prev,
        ...data,
        settings: { ...DEFAULT_SETTINGS, ...data.settings },
      }));
      return { ok: true };
    } catch {
      return { ok: false, error: 'Não foi possível ler o JSON do backup.' };
    }
  }, []);

  const togglePinnedSmartDevice = useCallback((deviceId: string) => {
    setState((prev) => {
      const exists = prev.pinnedSmartDeviceIds.includes(deviceId);
      const pinnedSmartDeviceIds = exists
        ? prev.pinnedSmartDeviceIds.filter((id) => id !== deviceId)
        : [...prev.pinnedSmartDeviceIds, deviceId];
      return { ...prev, pinnedSmartDeviceIds };
    });
  }, []);

  const toggleFavoriteRadio = useCallback((stationId: string) => {
    setState((prev) => {
      const exists = prev.favoriteRadioIds.includes(stationId);
      const favoriteRadioIds = exists
        ? prev.favoriteRadioIds.filter((id) => id !== stationId)
        : [...prev.favoriteRadioIds, stationId];
      return { ...prev, favoriteRadioIds };
    });
  }, []);

  const setFavoriteTeam = useCallback((team: string) => {
    setState((prev) => ({ ...prev, favoriteTeam: team.trim() }));
  }, []);

  const resetAll = useCallback(() => {
    setState(INITIAL_PERSISTED);
  }, []);

  const activeProfile =
    state.profiles.find((p) => p.id === state.activeProfileId) || state.profiles[0];

  const allLiveChannels =
    state.customChannels.length > 0 ? state.customChannels : DEFAULT_LIVE_CHANNELS;

  return {
    state,
    activeProfile,
    allLiveChannels,
    updateSetting,
    setWeatherPlace,
    toggleFavouriteApp,
    moveFavouriteApp,
    setAddonRows,
    recordContinueWatching,
    seedContinueWatchingIfEmpty,
    removeContinueWatching,
    hideTitle,
    unhideAllTitles,
    markChannelWatched,
    hideChannel,
    unhideAllChannels,
    setCustomPlaylist,
    selectProfile,
    updateProfileAvatar,
    setNuvioAccount,
    togglePinnedSmartDevice,
    toggleFavoriteRadio,
    setFavoriteTeam,
    exportBackupJson,
    importBackupJson,
    resetAll,
  };
}
