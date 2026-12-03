import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Lightbulb,
  Pause,
  Play,
  Power,
  Radio,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  DEFAULT_APPS,
  GENRE_LABELS,
  THEMES,
  WALLPAPER_CATEGORIES,
} from './data/defaults';
import { useFlixState } from './hooks/useFlixState';
import type {
  AddonRow,
  CatalogTitle,
  NavTab,
  RadioStation,
  SmartDevice,
  TvApp,
  WallpaperMedia,
  WeatherReport,
} from './types/flix';
import { BackgroundStage } from './components/BackgroundStage';
import { TopBar } from './components/TopBar';
import { AppsDock } from './components/AppsDock';
import { Billboard } from './components/Billboard';
import { PosterRow } from './components/PosterRow';
import { LiveTvView } from './components/LiveTvView';
import { SaimoVodView } from './components/SaimoVodView';
import { RadioView } from './components/RadioView';
import { SportsView } from './components/SportsView';
import { NewsView } from './components/NewsView';
import { SmartHomeView } from './components/SmartHomeView';
import { AllAppsView } from './components/AllAppsView';
import { TitleDetailModal } from './components/TitleDetailModal';
import { SearchModal } from './components/SearchModal';
import { SettingsDrawer, type SettingsSectionId } from './components/SettingsDrawer';
import { QuickModals, type QuickModalKind } from './components/QuickModals';
import { moveSpatialFocus } from './utils/tvDpadNav';

function rowKey(row: AddonRow): string {
  return `${row.manifest}|${row.type}|${row.catalogId}`;
}

export default function App() {
  const {
    state,
    activeProfile,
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
  } = useFlixState();

  const { settings } = state;
  const theme = THEMES[settings.theme] || THEMES.cinema;

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [vodProvider, setVodProvider] = useState<'saimo' | 'cinemeta'>('saimo');
  const [onlyIptvCatalog, setOnlyIptvCatalog] = useState(false);
  const [selectedAppId, setSelectedAppId] = useState<string | null>(
    state.favouriteIds[0] || DEFAULT_APPS[0].id
  );

  // Live API states
  const [weather, setWeather] = useState<WeatherReport | null>(null);
  const [wallpapers, setWallpapers] = useState<WallpaperMedia[]>([]);
  const [wallIdx, setWallIdx] = useState(0);
  const [catalogMap, setCatalogMap] = useState<Record<string, CatalogTitle[]>>({});
  const [catalogLoading, setCatalogLoading] = useState<Record<string, boolean>>({});

  // Smart Home state
  const [smartDevices, setSmartDevices] = useState<SmartDevice[]>([]);
  const [smartBusyId, setSmartBusyId] = useState<string | null>(null);

  // Background Radio Player state
  const [radioStation, setRadioStation] = useState<RadioStation | null>(null);
  const [radioPlaying, setRadioPlaying] = useState(false);
  const [radioMuted, setRadioMuted] = useState(false);
  const [radioUseProxy, setRadioUseProxy] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // GitHub Auto-Update banner state
  const [availableUpdate, setAvailableUpdate] = useState<{
    tag: string;
    releaseUrl: string;
    apkUrl?: string | null;
  } | null>(null);

  // Backdrop & Trailer preview states
  const [focusedTitle, setFocusedTitle] = useState<CatalogTitle | null>(null);
  const [trailerYtId, setTrailerYtId] = useState<string | null>(null);
  const trailerTimerRef = useRef<number | null>(null);
  const trailerCacheRef = useRef<Map<string, string | null>>(new Map());

  // Overlays & Modals
  const [detailTitle, setDetailTitle] = useState<CatalogTitle | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSectionId>('home');
  const [quickModal, setQuickModal] = useState<QuickModalKind>(null);
  const [launchBannerApp, setLaunchBannerApp] = useState<TvApp | null>(null);
  const [isIdleScenery, setIsIdleScenery] = useState(false);

  // Ensure activeTab stays valid if user turns off Movies/Shows or TV tabs
  useEffect(() => {
    if (!settings.typeTabs && (activeTab === 'movies' || activeTab === 'shows')) {
      setActiveTab('home');
    }
    if (!settings.liveTv && activeTab === 'tv') {
      setActiveTab('home');
    }
  }, [settings.typeTabs, settings.liveTv, activeTab]);

  // Background & periodic auto-check for updates from own GitHub repository
  useEffect(() => {
    let active = true;
    const runCheck = () => {
      const bridgeRepo = window.AndroidTvBridge?.getGithubRepo?.() || '';
      const qs = bridgeRepo ? `?repo=${encodeURIComponent(bridgeRepo)}` : '';
      fetch(`/api/update/check${qs}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (
            active &&
            data?.updateAvailable &&
            data?.latest?.tag &&
            typeof data?.latest?.releaseUrl === 'string' &&
            data.latest.releaseUrl.startsWith('https://github.com/')
          ) {
            setAvailableUpdate({
              tag: data.latest.tag,
              releaseUrl: data.latest.releaseUrl,
              apkUrl: data.latest.apkUrl || null,
            });
          }
        })
        .catch(() => {});
    };
    runCheck();
    const timer = window.setInterval(runCheck, 30 * 60 * 1000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  // Smart Home devices loader
  const refreshSmartDevices = useCallback(async () => {
    try {
      const res = await fetch('/api/tuya/devices');
      const data = await res.json();
      if (Array.isArray(data?.devices)) {
        setSmartDevices(data.devices);
      }
    } catch {
      // Ignore if Tuya not connected yet
    }
  }, []);

  useEffect(() => {
    refreshSmartDevices();
  }, [refreshSmartDevices]);

  const handleToggleSmartDevice = useCallback(
    async (device: SmartDevice) => {
      setSmartBusyId(device.id);
      const nextOn = !device.isOn;
      setSmartDevices((prev) =>
        prev.map((d) => (d.id === device.id ? { ...d, isOn: nextOn } : d))
      );
      try {
        await fetch(`/api/tuya/devices/${encodeURIComponent(device.id)}/commands`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            commands: [{ code: device.switchCode || 'switch_1', value: nextOn }],
          }),
        });
      } finally {
        setSmartBusyId(null);
      }
    },
    []
  );

  const handleSetSmartBrightness = useCallback(
    async (device: SmartDevice, percent: number) => {
      const clamped = Math.max(1, Math.min(100, Math.round(percent)));
      const value = Math.round((clamped / 100) * 1000);
      setSmartDevices((prev) =>
        prev.map((d) => (d.id === device.id ? { ...d, brightness: clamped } : d))
      );
      await fetch(`/api/tuya/devices/${encodeURIComponent(device.id)}/commands`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          commands: [{ code: 'bright_value_v2', value }],
        }),
      }).catch(() => {});
    },
    []
  );

  const handleBulkSmartPower = useCallback(
    async (power: boolean, categories?: string[]) => {
      await fetch('/api/tuya/devices/bulk-power', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ power, categories }),
      }).catch(() => {});
      await refreshSmartDevices();
    },
    [refreshSmartDevices]
  );

  // Background Radio Audio Controller
  const handlePlayStation = useCallback(
    (station: RadioStation) => {
      if (radioStation?.id === station.id) {
        const audio = audioRef.current;
        if (!audio) return;
        if (radioPlaying) {
          audio.pause();
          setRadioPlaying(false);
        } else {
          audio.play().then(() => setRadioPlaying(true)).catch(() => {});
        }
        return;
      }
      setRadioUseProxy(false);
      setRadioStation(station);
      setRadioPlaying(true);
    },
    [radioStation, radioPlaying]
  );

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = radioMuted;
  }, [radioMuted]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !radioStation) return;
    const src = radioUseProxy
      ? `/api/stream?url=${encodeURIComponent(radioStation.streamUrl)}`
      : radioStation.streamUrl;
    audio.src = src;
    audio.load();
    audio
      .play()
      .then(() => setRadioPlaying(true))
      .catch(() => {
        if (!radioUseProxy) {
          setRadioUseProxy(true);
        } else {
          setRadioPlaying(false);
        }
      });
  }, [radioStation, radioUseProxy]);

  // 1. Fetch Weather from Open-Meteo proxy
  useEffect(() => {
    if (!settings.weather) return;
    let active = true;
    const params = new URLSearchParams();
    if (settings.weatherCity) params.set('city', settings.weatherCity);
    if (settings.weatherLat != null && settings.weatherLon != null) {
      params.set('lat', String(settings.weatherLat));
      params.set('lon', String(settings.weatherLon));
    }
    fetch(`/api/weather?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: WeatherReport | null) => {
        if (active && data && typeof data.temperature === 'number') {
          setWeather(data);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [settings.weather, settings.weatherCity, settings.weatherLat, settings.weatherLon]);

  // 2. Fetch Wallpaper / Aerial Video feed
  const currentWallCategory = useMemo(
    () =>
      WALLPAPER_CATEGORIES.find((w) => w.id === settings.wallpaper) ||
      WALLPAPER_CATEGORIES[0],
    [settings.wallpaper]
  );

  useEffect(() => {
    if (currentWallCategory.kind === 'plain') {
      setWallpapers([]);
      setWallIdx(0);
      return;
    }

    let active = true;
    const isVideo = currentWallCategory.kind === 'video';
    const endpoint = isVideo
      ? `/api/wallpapers/videos?kind=${encodeURIComponent(currentWallCategory.id)}`
      : `/api/wallpapers/photos?kind=${encodeURIComponent(currentWallCategory.id)}`;

    fetch(endpoint)
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((data) => {
        if (!active) return;
        const items: WallpaperMedia[] = (data?.items || []).map((item: any) => ({
          url: item.url,
          title: item.title || currentWallCategory.label,
          isVideo,
        }));
        setWallpapers(items);
        setWallIdx(0);
      })
      .catch(() => {
        if (active) setWallpapers([]);
      });

    return () => {
      active = false;
    };
  }, [currentWallCategory]);

  // Rotate wallpaper every 60s when shuffle is enabled
  useEffect(() => {
    if (!settings.shuffle || wallpapers.length <= 1) return;
    const intervalMs = currentWallCategory.kind === 'video' ? 45_000 : 60_000;
    const id = window.setInterval(() => {
      setWallIdx((prev) => (prev + 1) % wallpapers.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [settings.shuffle, wallpapers.length, currentWallCategory.kind]);

  const handleNextWallpaper = useCallback(() => {
    if (wallpapers.length > 1) {
      setWallIdx((prev) => (prev + 1) % wallpapers.length);
    }
  }, [wallpapers.length]);

  // 3. Fetch enabled Stremio / Cinemeta Catalog rows
  const enabledRows = useMemo(
    () => state.addonRows.filter((r) => r.enabled),
    [state.addonRows]
  );

  useEffect(() => {
    let active = true;

    enabledRows.forEach((row) => {
      const key = rowKey(row);
      const base = row.manifest.replace(/\/manifest\.json$/i, '').replace(/\/+$/, '');
      const params = new URLSearchParams({
        base,
        type: row.type,
        catalogId: row.catalogId,
      });
      if (row.supportsGenre && settings.genre !== 'all') {
        params.set('genre', settings.genre);
      }
      if (row.extra) {
        params.set('extra', row.extra);
      }

      setCatalogLoading((prev) => ({ ...prev, [key]: true }));
      fetch(`/api/catalog?${params.toString()}`)
        .then((r) => (r.ok ? r.json() : { titles: [] }))
        .then((data) => {
          if (!active) return;
          const titles: CatalogTitle[] = data?.titles || [];
          setCatalogMap((prev) => ({ ...prev, [key]: titles }));
          if (row.type === 'series' && titles.length > 0) {
            seedContinueWatchingIfEmpty(titles);
          }
        })
        .catch(() => {
          if (active) setCatalogMap((prev) => ({ ...prev, [key]: [] }));
        })
        .finally(() => {
          if (active) setCatalogLoading((prev) => ({ ...prev, [key]: false }));
        });
    });

    return () => {
      active = false;
    };
  }, [enabledRows, settings.genre, seedContinueWatchingIfEmpty]);

  // 4. Trailer countdown when resting on a focused poster
  useEffect(() => {
    if (trailerTimerRef.current) {
      window.clearTimeout(trailerTimerRef.current);
      trailerTimerRef.current = null;
    }
    setTrailerYtId(null);

    if (
      !settings.trailers ||
      !focusedTitle ||
      activeTab !== 'home' ||
      detailTitle ||
      settingsOpen ||
      searchOpen ||
      isIdleScenery
    ) {
      return;
    }

    const target = focusedTitle;
    const delayMs = Math.max(1, settings.trailerDelay) * 1000;

    trailerTimerRef.current = window.setTimeout(async () => {
      const cacheKey = `${target.type}:${target.id}`;
      if (trailerCacheRef.current.has(cacheKey)) {
        const cachedId = trailerCacheRef.current.get(cacheKey) || null;
        setTrailerYtId(cachedId);
        return;
      }
      try {
        const params = new URLSearchParams({
          type: target.type,
          id: target.id,
          ...(target.addonBase ? { addonBase: target.addonBase } : {}),
        });
        const res = await fetch(`/api/meta?${params.toString()}`);
        if (!res.ok) return;
        const meta = await res.json();
        const ytId = meta?.trailerYtId || null;
        trailerCacheRef.current.set(cacheKey, ytId);
        setTrailerYtId(ytId);
      } catch {
        // Silent fail on trailer fetch
      }
    }, delayMs);

    return () => {
      if (trailerTimerRef.current) {
        window.clearTimeout(trailerTimerRef.current);
      }
    };
  }, [
    focusedTitle,
    settings.trailers,
    settings.trailerDelay,
    activeTab,
    detailTitle,
    settingsOpen,
    searchOpen,
    isIdleScenery,
  ]);

  // 5. Idle Scenery Mode timer
  useEffect(() => {
    if (settings.idle === 'off' || detailTitle || settingsOpen || searchOpen || quickModal) {
      return;
    }
    const timeoutMs = Number(settings.idle) * 1000;
    if (!timeoutMs || Number.isNaN(timeoutMs)) return;

    let timer = window.setTimeout(() => setIsIdleScenery(true), timeoutMs);

    const resetIdle = () => {
      setIsIdleScenery(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIsIdleScenery(true), timeoutMs);
    };

    window.addEventListener('mousemove', resetIdle);
    window.addEventListener('keydown', resetIdle);
    window.addEventListener('wheel', resetIdle);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('mousemove', resetIdle);
      window.removeEventListener('keydown', resetIdle);
      window.removeEventListener('wheel', resetIdle);
    };
  }, [settings.idle, detailTitle, settingsOpen, searchOpen, quickModal]);

  // 6. Global TV / Keyboard Shortcuts (1-9)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isIdleScenery) {
        setIsIdleScenery(false);
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === 'Escape' || (e.key === 'Backspace' && !typing)) {
        if (detailTitle) setDetailTitle(null);
        else if (searchOpen) setSearchOpen(false);
        else if (settingsOpen) setSettingsOpen(false);
        else if (quickModal) setQuickModal(null);
        else if (launchBannerApp) setLaunchBannerApp(null);
        else if (activeTab !== 'home') setActiveTab('home');
        return;
      }
      if (typing) return;

      if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        if (moveSpatialFocus(e.key)) {
          e.preventDefault();
        }
        return;
      }

      if (e.key === '/') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key.toLowerCase() === 's') {
        setSettingsSection('home');
        setSettingsOpen(true);
      } else if (e.key.toLowerCase() === 'f') {
        setIsIdleScenery(true);
      } else if (e.key === '1') {
        setActiveTab('home');
      } else if (e.key === '2' && settings.typeTabs) {
        setActiveTab('movies');
      } else if (e.key === '3' && settings.typeTabs) {
        setActiveTab('shows');
      } else if (e.key === '4' && settings.liveTv) {
        setActiveTab('tv');
      } else if (e.key === '5') {
        setActiveTab('radio');
      } else if (e.key === '6') {
        setActiveTab('sports');
      } else if (e.key === '7') {
        setActiveTab('news');
      } else if (e.key === '8') {
        setActiveTab('smart');
      } else if (e.key === '9') {
        setActiveTab('apps');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isIdleScenery,
    detailTitle,
    searchOpen,
    settingsOpen,
    quickModal,
    launchBannerApp,
    settings.typeTabs,
    settings.liveTv,
  ]);

  // Derived app lists & catalog lists
  const favouriteApps = useMemo(() => {
    const map = new Map(DEFAULT_APPS.map((a) => [a.id, a]));
    const pinned = state.favouriteIds
      .map((id) => map.get(id))
      .filter((a): a is TvApp => Boolean(a));
    return pinned.length > 0 ? pinned : DEFAULT_APPS.slice(0, 5);
  }, [state.favouriteIds]);

  const pinnedSmartDevices = useMemo(() => {
    const pinSet = new Set(state.pinnedSmartDeviceIds);
    return smartDevices.filter((d) => pinSet.has(d.id));
  }, [smartDevices, state.pinnedSmartDeviceIds]);

  const hiddenSet = useMemo(() => new Set(state.hiddenTitleIds), [state.hiddenTitleIds]);

  const getFilteredTitles = useCallback(
    (row: AddonRow, applyIptvFilter = false) => {
      const list = catalogMap[rowKey(row)] || [];
      const visible = list.filter((t) => !hiddenSet.has(t.id));
      if (applyIptvFilter && onlyIptvCatalog) {
        return visible.filter((t) => Boolean(t.iptvMatch?.found));
      }
      return visible;
    },
    [catalogMap, hiddenSet, onlyIptvCatalog]
  );

  const visibleRowsForTab = useMemo(() => {
    if (activeTab === 'movies') return enabledRows.filter((r) => r.type === 'movie');
    if (activeTab === 'shows') return enabledRows.filter((r) => r.type === 'series');
    return enabledRows;
  }, [activeTab, enabledRows]);

  const iptvMatchStats = useMemo(() => {
    let total = 0;
    let matched = 0;
    for (const row of visibleRowsForTab) {
      const list = (catalogMap[rowKey(row)] || []).filter((t) => !hiddenSet.has(t.id));
      total += list.length;
      matched += list.filter((t) => Boolean(t.iptvMatch?.found)).length;
    }
    return { total, matched };
  }, [visibleRowsForTab, catalogMap, hiddenSet]);

  const billboardTitles = useMemo(() => {
    const primary = visibleRowsForTab[0];
    const items = primary ? getFilteredTitles(primary) : [];
    const withArt = items.filter((t) => t.backdrop || t.poster);
    return withArt.slice(0, 6);
  }, [visibleRowsForTab, getFilteredTitles]);

  const topTenSourceRow = useMemo(() => {
    if (settings.topTen === 'off') return null;
    return (
      visibleRowsForTab.find((r) => r.type === 'movie') || visibleRowsForTab[0] || null
    );
  }, [settings.topTen, visibleRowsForTab]);

  const topTenTitles = useMemo(() => {
    if (!topTenSourceRow) return [];
    return getFilteredTitles(topTenSourceRow).slice(0, 10);
  }, [topTenSourceRow, getFilteredTitles]);

  const continueWatchingList = useMemo(() => {
    if (!settings.continueWatching || !state.nuvioSignedIn) return [];
    return state.continueWatching.filter((t) => {
      if (hiddenSet.has(t.id)) return false;
      if (activeTab === 'movies') return t.type === 'movie';
      if (activeTab === 'shows') return t.type === 'series';
      return true;
    });
  }, [
    settings.continueWatching,
    state.nuvioSignedIn,
    state.continueWatching,
    hiddenSet,
    activeTab,
  ]);

  // Handlers
  const handleLaunchApp = useCallback((app: TvApp) => {
    if (app.url === '#tab-tv') {
      setActiveTab('tv');
      return;
    }
    if (app.url === '#tab-movies') {
      setActiveTab('movies');
      return;
    }
    if (app.url === '#search') {
      setSearchOpen(true);
      return;
    }
    if (app.id === 'spotify') {
      setActiveTab('radio');
      return;
    }
    setLaunchBannerApp(app);
  }, []);

  const handlePlayTitle = useCallback(
    (title: CatalogTitle) => {
      recordContinueWatching(title);
      setDetailTitle(title);
    },
    [recordContinueWatching]
  );

  const handleSelectTab = useCallback((tab: NavTab) => {
    setActiveTab(tab);
    setFocusedTitle(null);
    setTrailerYtId(null);
  }, []);

  const openSettingsAt = useCallback((sec: SettingsSectionId) => {
    setSettingsSection(sec);
    setSettingsOpen(true);
  }, []);

  const activeWallpaper = wallpapers[wallIdx] || null;
  const activeBackdropUrl =
    settings.backdrop && focusedTitle && activeTab === 'home'
      ? focusedTitle.backdrop || focusedTitle.poster
      : null;

  const isBackdropActive =
    settings.backdrop && Boolean(focusedTitle) && activeTab === 'home';

  return (
    <div className="relative h-screen w-screen overflow-hidden flex flex-col text-white select-none">
      {/* Hidden persistent audio element for background Radio playback */}
      <audio
        ref={audioRef}
        onError={() => {
          if (radioStation && !radioUseProxy) {
            setRadioUseProxy(true);
          } else {
            setRadioPlaying(false);
          }
        }}
      />

      {/* Live Background: Bing Photo / Aerial Video / Backdrop Preview / YouTube Trailer */}
      <BackgroundStage
        wallpaper={activeWallpaper}
        fallbackThumb={currentWallCategory.thumb}
        isPlain={currentWallCategory.kind === 'plain'}
        dim={settings.dim}
        backdropUrl={activeBackdropUrl}
        backdropActive={isBackdropActive}
        trailerYtId={trailerYtId}
        trailerSound={settings.trailerSound}
        isIdleScenery={isIdleScenery}
        showSceneName={settings.sceneName}
        onExitIdle={() => setIsIdleScenery(false)}
      />

      {/* Main UI Shell (fades cleanly to opacity 0 during Idle Scenery Mode) */}
      <div
        className={`relative z-10 flex-1 flex flex-col min-h-0 transition-opacity duration-700 ${
          isIdleScenery ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        {/* Top Bar: Clock, Greeting, Date, SunArc, Nav Pill, Weather Chip */}
        <TopBar
          settings={settings}
          theme={theme}
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          onOpenSearch={() => setSearchOpen(true)}
          onOpenProfiles={() => setQuickModal('profiles')}
          onOpenWeatherCity={() => openSettingsAt('clock')}
          onTriggerScenery={() => setIsIdleScenery(true)}
          profile={activeProfile}
          weather={weather}
        />

        {/* GitHub Auto-Update Notice Banner (only shown if a newer release is detected) */}
        {availableUpdate && (
          <div className="mx-7 lg:mx-11 mb-2 px-4 py-2 rounded-2xl bg-sky-500/20 border border-sky-400/35 backdrop-blur-md flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-sky-300 shrink-0" />
              <span className="text-white font-medium truncate">
                Nova atualização disponível no GitHub: <strong>{availableUpdate.tag}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {availableUpdate.apkUrl && window.AndroidTvBridge?.isAndroidTv?.() ? (
                <button
                  type="button"
                  onClick={() =>
                    window.AndroidTvBridge?.downloadAndInstallApk?.(availableUpdate.apkUrl!)
                  }
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-400 text-[#080C12] font-semibold hover:bg-emerald-300"
                >
                  Instalar APK {availableUpdate.tag}
                </button>
              ) : (
                <a
                  href={availableUpdate.releaseUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-[#080C12] font-semibold hover:bg-white/90"
                >
                  Ver release
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              <button
                type="button"
                onClick={() => openSettingsAt('about')}
                className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-medium"
              >
                Atualizar
              </button>
              <button
                type="button"
                onClick={() => setAvailableUpdate(null)}
                className="p-1 rounded-full hover:bg-white/15 text-white/70 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* LIVE TV (KPlayer Split-Screen + Saimo 408+ Channels + EPG XMLTV) */}
        {activeTab === 'tv' && (
          <LiveTvView
            hiddenIds={state.hiddenChannelIds}
            theme={theme}
            onHideChannel={hideChannel}
          />
        )}

        {/* RADIO ONLINE */}
        {activeTab === 'radio' && (
          <RadioView
            theme={theme}
            currentStation={radioStation}
            isPlaying={radioPlaying}
            favoriteIds={state.favoriteRadioIds}
            onPlayStation={handlePlayStation}
            onToggleFavorite={toggleFavoriteRadio}
          />
        )}

        {/* SPORTS / FOOTBALL LIVE SCOREBOARD */}
        {activeTab === 'sports' && (
          <SportsView
            theme={theme}
            favoriteTeam={state.favoriteTeam}
            onSetFavoriteTeam={setFavoriteTeam}
          />
        )}

        {/* NEWS RSS */}
        {activeTab === 'news' && <NewsView theme={theme} />}

        {/* SMART HOME (TUYA / SMART LIFE QR + LAN) */}
        {activeTab === 'smart' && (
          <SmartHomeView
            theme={theme}
            devices={smartDevices}
            pinnedDeviceIds={state.pinnedSmartDeviceIds}
            onRefreshDevices={refreshSmartDevices}
            onToggleDevice={handleToggleSmartDevice}
            onSetBrightness={handleSetSmartBrightness}
            onTogglePin={togglePinnedSmartDevice}
            onBulkPower={handleBulkSmartPower}
          />
        )}

        {/* ALL APPS */}
        {activeTab === 'apps' && (
          <AllAppsView
            apps={DEFAULT_APPS}
            favouriteIds={state.favouriteIds}
            settings={settings}
            theme={theme}
            onLaunchApp={handleLaunchApp}
            onToggleFavourite={toggleFavouriteApp}
          />
        )}

        {/* MOVIES & SHOWS: Dual Saimo VOD (Dub/Leg) + Cinemeta/Stremio Switcher */}
        {(activeTab === 'movies' || activeTab === 'shows') && (
          <div className="flex-1 flex flex-col min-h-0">
            <div className="px-7 lg:px-11 pt-2 pb-1 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="inline-flex items-center p-1 rounded-full bg-white/10 border border-white/12 backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => setVodProvider('saimo')}
                  className={`px-3.5 py-1 rounded-full text-xs font-semibold transition ${
                    vodProvider === 'saimo'
                      ? 'bg-white text-[#080C12]'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  Catálogo IPTV (Dub/Leg)
                </button>
                <button
                  type="button"
                  onClick={() => setVodProvider('cinemeta')}
                  className={`px-3.5 py-1 rounded-full text-xs font-semibold transition ${
                    vodProvider === 'cinemeta'
                      ? 'bg-white text-[#080C12]'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  API Filmes/Séries & Addons
                </button>
              </div>

              {vodProvider === 'cinemeta' && (
                <button
                  type="button"
                  onClick={() => setOnlyIptvCatalog((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${
                    onlyIptvCatalog
                      ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                      : 'bg-white/10 border-white/15 text-white/80 hover:bg-white/18 hover:text-white'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    Somente disponíveis no IPTV
                    {iptvMatchStats.total > 0
                      ? ` (${iptvMatchStats.matched}/${iptvMatchStats.total})`
                      : ''}
                  </span>
                </button>
              )}
            </div>

            {vodProvider === 'saimo' ? (
              <SaimoVodView
                mode={activeTab === 'movies' ? 'filmes' : 'series'}
                theme={theme}
              />
            ) : (
              <main className="flex-1 overflow-y-auto no-scrollbar pb-20">
                {settings.suggestions && continueWatchingList.length > 0 && (
                  <PosterRow
                    title="Continuar assistindo"
                    titles={continueWatchingList}
                    variant="continue"
                    settings={settings}
                    theme={theme}
                    onSelectTitle={setDetailTitle}
                    onPlayTitle={handlePlayTitle}
                    onFocusTitle={setFocusedTitle}
                    onHideTitle={hideTitle}
                    onRemoveContinue={removeContinueWatching}
                  />
                )}
                {settings.suggestions &&
                  visibleRowsForTab.map((row) => {
                    const key = rowKey(row);
                    const genrePt = GENRE_LABELS[settings.genre] || settings.genre;
                    return (
                      <PosterRow
                        key={key}
                        title={row.title}
                        subtitle={
                          settings.genre !== 'all' && row.supportsGenre
                            ? `${row.addonName} · ${genrePt}`
                            : row.addonName !== 'Cinemeta'
                            ? row.addonName
                            : undefined
                        }
                        titles={getFilteredTitles(row, true)}
                        loading={Boolean(catalogLoading[key])}
                        variant="standard"
                        settings={settings}
                        theme={theme}
                        onSelectTitle={setDetailTitle}
                        onPlayTitle={handlePlayTitle}
                        onFocusTitle={setFocusedTitle}
                        onHideTitle={hideTitle}
                      />
                    );
                  })}
              </main>
            )}
          </div>
        )}

        {/* HOME SCREEN */}
        {activeTab === 'home' && (
          <main className="flex-1 overflow-y-auto no-scrollbar pb-20">
            <div onMouseEnter={() => setFocusedTitle(null)}>
              <AppsDock
                apps={favouriteApps}
                settings={settings}
                theme={theme}
                selectedAppId={selectedAppId}
                onSelectApp={setSelectedAppId}
                onLaunchApp={handleLaunchApp}
                onMoveFavourite={moveFavouriteApp}
                onUnpinFavourite={toggleFavouriteApp}
                onOpenAllApps={() => setActiveTab('apps')}
                onOpenInputs={() => setQuickModal('inputs')}
                onOpenNetwork={() => setQuickModal('network')}
                onOpenFlixSettings={() => openSettingsAt('home')}
                onOpenSystemInfo={() => setQuickModal('system')}
              />

              {/* Pinned Smart Home Quick Controls on Home */}
              {pinnedSmartDevices.length > 0 && (
                <section className="px-7 lg:px-11 pt-2 pb-1">
                  <div className="flex items-center justify-between mb-2 px-1">
                    <p className="text-[11px] font-medium tracking-[0.14em] text-white/65 uppercase flex items-center gap-1.5">
                      <Lightbulb className="w-3.5 h-3.5 text-amber-300" />
                      Casa Inteligente
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('smart')}
                      className="text-[11px] text-sky-300 hover:underline"
                    >
                      Escolher botões
                    </button>
                  </div>
                  <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
                    {pinnedSmartDevices.map((dev) => (
                      <button
                        key={dev.id}
                        type="button"
                        disabled={smartBusyId === dev.id}
                        onClick={() => handleToggleSmartDevice(dev)}
                        className={`shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl border text-xs font-semibold transition ${
                          dev.isOn
                            ? 'bg-amber-400/20 border-amber-300/45 text-amber-100 shadow-[0_0_16px_rgba(251,191,36,0.2)]'
                            : 'bg-white/8 hover:bg-white/15 border-white/12 text-white/80'
                        }`}
                      >
                        <Power
                          className={`w-3.5 h-3.5 ${
                            dev.isOn ? 'text-amber-300' : 'text-white/50'
                          }`}
                        />
                        <span>{dev.name}</span>
                        <span className="text-[10px] opacity-70">
                          {dev.isOn ? 'Ligado' : 'Desligado'}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {settings.allAppsRow && (
                <section className="px-7 lg:px-11 pt-3 pb-1">
                  <p className="text-[11px] font-medium tracking-[0.14em] text-white/65 uppercase mb-2 px-1">
                    Todos os apps
                  </p>
                  <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-2">
                    {DEFAULT_APPS.map((app) => (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() => handleLaunchApp(app)}
                        className="shrink-0 px-3.5 py-2 rounded-xl bg-white/8 hover:bg-white/18 border border-white/10 text-xs font-medium text-white transition"
                      >
                        {app.name}
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* Featured Carousel (Billboard) on Home */}
            {settings.suggestions && settings.billboard && (
              <Billboard
                titles={billboardTitles}
                theme={theme}
                onPlay={handlePlayTitle}
                onMoreInfo={setDetailTitle}
                onFocusTitle={(t) => setFocusedTitle(t)}
              />
            )}

            {/* Continue Watching Row */}
            {settings.suggestions && continueWatchingList.length > 0 && (
              <PosterRow
                title="Continuar assistindo"
                titles={continueWatchingList}
                variant="continue"
                settings={settings}
                theme={theme}
                onSelectTitle={setDetailTitle}
                onPlayTitle={handlePlayTitle}
                onFocusTitle={setFocusedTitle}
                onHideTitle={hideTitle}
                onRemoveContinue={removeContinueWatching}
              />
            )}

            {/* Top 10 Numbered Row */}
            {settings.suggestions && settings.topTen !== 'off' && topTenSourceRow && (
              <PosterRow
                title={`Top 10 · ${topTenSourceRow.title}`}
                subtitle={
                  settings.genre !== 'all'
                    ? GENRE_LABELS[settings.genre] || settings.genre
                    : undefined
                }
                titles={topTenTitles}
                loading={Boolean(catalogLoading[rowKey(topTenSourceRow)])}
                variant="top10"
                settings={settings}
                theme={theme}
                onSelectTitle={setDetailTitle}
                onPlayTitle={handlePlayTitle}
                onFocusTitle={setFocusedTitle}
                onHideTitle={hideTitle}
              />
            )}

            {/* Stremio / Cinemeta Addon Catalogue Rows */}
            {settings.suggestions &&
              visibleRowsForTab.map((row) => {
                const key = rowKey(row);
                const genrePt = GENRE_LABELS[settings.genre] || settings.genre;
                return (
                  <PosterRow
                    key={key}
                    title={row.title}
                    subtitle={
                      settings.genre !== 'all' && row.supportsGenre
                        ? `${row.addonName} · ${genrePt}`
                        : row.addonName !== 'Cinemeta'
                        ? row.addonName
                        : undefined
                    }
                    titles={getFilteredTitles(row)}
                    loading={Boolean(catalogLoading[key])}
                    variant="standard"
                    settings={settings}
                    theme={theme}
                    onSelectTitle={setDetailTitle}
                    onPlayTitle={handlePlayTitle}
                    onFocusTitle={setFocusedTitle}
                    onHideTitle={hideTitle}
                  />
                );
              })}

            {!settings.suggestions && (
              <div className="px-7 lg:px-11 pt-12 text-center">
                <p className="text-sm text-white/60">
                  As fileiras de filmes e séries estão ocultas. Reative a qualquer momento em Configurações → Filmes e séries.
                </p>
              </div>
            )}
          </main>
        )}
      </div>

      {/* Persistent Floating Radio Mini-Player */}
      {radioStation && !isIdleScenery && (
        <div
          className="fixed bottom-4 right-5 z-40 flex items-center gap-3 px-4 py-2.5 rounded-2xl border border-white/15 backdrop-blur-xl shadow-2xl max-w-sm"
          style={{ backgroundColor: 'rgba(12, 18, 28, 0.92)' }}
        >
          <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center shrink-0 overflow-hidden">
            {radioStation.favicon ? (
              <img src={radioStation.favicon} alt="" className="w-full h-full object-cover" />
            ) : (
              <Radio className="w-4 h-4 text-sky-300" />
            )}
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('radio')}
            className="min-w-0 flex-1 text-left"
          >
            <p className="text-xs font-semibold text-white truncate">{radioStation.name}</p>
            <p className="text-[10px] text-sky-300">
              {radioPlaying ? 'Tocando ao vivo' : 'Pausado'}
            </p>
          </button>
          <button
            type="button"
            onClick={() => handlePlayStation(radioStation)}
            className="w-8 h-8 rounded-full bg-white text-[#080C12] flex items-center justify-center hover:bg-white/90 shrink-0"
            title={radioPlaying ? 'Pausar' : 'Tocar'}
          >
            {radioPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setRadioMuted((m) => !m)}
            className="p-1.5 rounded-full hover:bg-white/12 text-white/75 hover:text-white shrink-0"
            title={radioMuted ? 'Ativar som' : 'Mudo'}
          >
            {radioMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              audioRef.current?.pause();
              setRadioPlaying(false);
              setRadioStation(null);
            }}
            className="p-1.5 rounded-full hover:bg-white/12 text-white/60 hover:text-white shrink-0"
            title="Fechar rádio"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* App Launch Floating Card (safe inside iframe without window.open) */}
      {launchBannerApp && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-4 px-5 py-3.5 rounded-2xl bg-[#101724]/95 border border-white/18 backdrop-blur-xl shadow-2xl max-w-md w-[calc(100%-2rem)]">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white">Abrir {launchBannerApp.name}</p>
            <p className="text-xs text-white/60 truncate">{launchBannerApp.description}</p>
          </div>
          <a
            href={launchBannerApp.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setLaunchBannerApp(null)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white text-[#080C12] text-xs font-semibold hover:bg-white/90 shrink-0"
          >
            Abrir
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            type="button"
            onClick={() => setLaunchBannerApp(null)}
            className="p-1.5 rounded-full hover:bg-white/12 text-white/70 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Title Detail & Trailer / Episodes Modal */}
      {detailTitle && (
        <TitleDetailModal
          title={detailTitle}
          theme={theme}
          onClose={() => setDetailTitle(null)}
          onPlay={recordContinueWatching}
          onHide={hideTitle}
        />
      )}

      {/* Live Cinemeta & Apps Search Modal */}
      {searchOpen && (
        <SearchModal
          apps={DEFAULT_APPS}
          onClose={() => setSearchOpen(false)}
          onSelectTitle={setDetailTitle}
          onLaunchApp={handleLaunchApp}
        />
      )}

      {/* Slide-over Searchable Settings Drawer */}
      {settingsOpen && (
        <SettingsDrawer
          initialSection={settingsSection}
          settings={settings}
          addonRows={state.addonRows}
          hiddenTitleCount={state.hiddenTitleIds.length}
          hiddenChannelCount={state.hiddenChannelIds.length}
          nuvioSignedIn={state.nuvioSignedIn}
          nuvioEmail={state.nuvioEmail}
          m3uUrl={state.m3uUrl}
          onClose={() => setSettingsOpen(false)}
          onUpdateSetting={updateSetting}
          onSetWeatherPlace={setWeatherPlace}
          onSetAddonRows={setAddonRows}
          onUnhideAllTitles={unhideAllTitles}
          onUnhideAllChannels={unhideAllChannels}
          onSetNuvioAccount={setNuvioAccount}
          onSetCustomPlaylist={setCustomPlaylist}
          onNextWallpaper={handleNextWallpaper}
          onExportBackup={exportBackupJson}
          onImportBackup={importBackupJson}
          onResetAll={resetAll}
        />
      )}

      {/* Quick Modals (Profiles, TV Inputs, Network, System Shortcuts) */}
      <QuickModals
        activeModal={quickModal}
        profiles={state.profiles}
        activeProfileId={state.activeProfileId}
        onSelectProfile={selectProfile}
        onUpdateAvatar={updateProfileAvatar}
        onClose={() => setQuickModal(null)}
      />
    </div>
  );
}
