import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import {
  DEFAULT_APPS,
  THEMES,
  WALLPAPER_CATEGORIES,
} from './data/defaults';
import { useFlixState } from './hooks/useFlixState';
import type {
  AddonRow,
  CatalogTitle,
  LiveChannel,
  NavTab,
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
import { AllAppsView } from './components/AllAppsView';
import { TitleDetailModal } from './components/TitleDetailModal';
import { SearchModal } from './components/SearchModal';
import { SettingsDrawer, type SettingsSectionId } from './components/SettingsDrawer';
import { QuickModals, type QuickModalKind } from './components/QuickModals';

function rowKey(row: AddonRow): string {
  return `${row.manifest}|${row.type}|${row.catalogId}`;
}

export default function App() {
  const {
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
    exportBackupJson,
    importBackupJson,
    resetAll,
  } = useFlixState();

  const { settings } = state;
  const theme = THEMES[settings.theme] || THEMES.cinema;

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [selectedAppId, setSelectedAppId] = useState<string | null>(
    state.favouriteIds[0] || DEFAULT_APPS[0].id
  );

  // Live API states
  const [weather, setWeather] = useState<WeatherReport | null>(null);
  const [wallpapers, setWallpapers] = useState<WallpaperMedia[]>([]);
  const [wallIdx, setWallIdx] = useState(0);
  const [catalogMap, setCatalogMap] = useState<Record<string, CatalogTitle[]>>({});
  const [catalogLoading, setCatalogLoading] = useState<Record<string, boolean>>({});

  // Backdrop & Trailer preview states
  const [focusedTitle, setFocusedTitle] = useState<CatalogTitle | null>(null);
  const [focusedChannel, setFocusedChannel] = useState<LiveChannel | null>(null);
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
      activeTab === 'apps' ||
      activeTab === 'tv' ||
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

  // 6. Global TV / Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isIdleScenery) {
        setIsIdleScenery(false);
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === 'Escape') {
        if (detailTitle) setDetailTitle(null);
        else if (searchOpen) setSearchOpen(false);
        else if (settingsOpen) setSettingsOpen(false);
        else if (quickModal) setQuickModal(null);
        else if (launchBannerApp) setLaunchBannerApp(null);
        return;
      }
      if (typing) return;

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

  const hiddenSet = useMemo(() => new Set(state.hiddenTitleIds), [state.hiddenTitleIds]);

  const getFilteredTitles = useCallback(
    (row: AddonRow) => {
      const list = catalogMap[rowKey(row)] || [];
      return list.filter((t) => !hiddenSet.has(t.id));
    },
    [catalogMap, hiddenSet]
  );

  const visibleRowsForTab = useMemo(() => {
    if (activeTab === 'movies') return enabledRows.filter((r) => r.type === 'movie');
    if (activeTab === 'shows') return enabledRows.filter((r) => r.type === 'series');
    return enabledRows;
  }, [activeTab, enabledRows]);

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
    activeTab === 'tv'
      ? focusedChannel?.previewImage || null
      : settings.backdrop && focusedTitle
      ? focusedTitle.backdrop || focusedTitle.poster
      : null;

  const isBackdropActive =
    (activeTab === 'tv' && Boolean(focusedChannel)) ||
    (settings.backdrop && Boolean(focusedTitle) && activeTab !== 'apps');

  return (
    <div className="relative h-screen w-screen overflow-hidden flex flex-col text-white select-none">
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

        {/* Tab Content */}
        {activeTab === 'tv' && (
          <LiveTvView
            channels={allLiveChannels}
            recentIds={state.recentChannelIds}
            hiddenIds={state.hiddenChannelIds}
            theme={theme}
            onFocusChannel={setFocusedChannel}
            onWatchChannel={(ch) => markChannelWatched(ch.id)}
            onHideChannel={hideChannel}
            onOpenPlaylistSettings={() => openSettingsAt('tv')}
          />
        )}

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

        {(activeTab === 'home' || activeTab === 'movies' || activeTab === 'shows') && (
          <main className="flex-1 overflow-y-auto no-scrollbar pb-16">
            {/* Home Dock & Optional All Apps Row */}
            {activeTab === 'home' && (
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

                {settings.allAppsRow && (
                  <section className="px-7 lg:px-11 pt-3 pb-1">
                    <p className="text-[11px] font-medium tracking-[0.14em] text-white/65 uppercase mb-2 px-1">
                      All apps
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
            )}

            {/* Featured Carousel (Billboard) on Home */}
            {activeTab === 'home' && settings.suggestions && settings.billboard && (
              <Billboard
                titles={billboardTitles}
                theme={theme}
                onPlay={handlePlayTitle}
                onMoreInfo={setDetailTitle}
                onFocusTitle={(t) => setFocusedTitle(t)}
              />
            )}

            {/* Continue Watching Row (expanding widescreen focused card) */}
            {settings.suggestions && continueWatchingList.length > 0 && (
              <PosterRow
                title="Continue watching"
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
                title={`Top 10 in ${topTenSourceRow.title}`}
                subtitle={settings.genre !== 'all' ? settings.genre : undefined}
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
                return (
                  <PosterRow
                    key={key}
                    title={row.title}
                    subtitle={
                      settings.genre !== 'all' && row.supportsGenre
                        ? `${row.addonName} · ${settings.genre}`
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
                  Movie & show rows are hidden. Re-enable them anytime in Settings → Movies & shows.
                </p>
              </div>
            )}
          </main>
        )}
      </div>

      {/* App Launch Floating Card (safe inside iframe without window.open) */}
      {launchBannerApp && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-4 px-5 py-3.5 rounded-2xl bg-[#101724]/95 border border-white/18 backdrop-blur-xl shadow-2xl max-w-md w-[calc(100%-2rem)]">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white">Open {launchBannerApp.name}</p>
            <p className="text-xs text-white/60 truncate">{launchBannerApp.description}</p>
          </div>
          <a
            href={launchBannerApp.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setLaunchBannerApp(null)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white text-[#080C12] text-xs font-semibold hover:bg-white/90 shrink-0"
          >
            Launch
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
