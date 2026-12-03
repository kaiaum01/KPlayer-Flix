import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Search,
  Home,
  Film,
  Tv,
  Clock,
  Image as ImageIcon,
  Info,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Download,
  Upload,
  RotateCcw,
  RefreshCw,
  MapPin,
  Check,
  Loader2,
  GitBranch,
  ExternalLink,
  CloudDownload,
} from 'lucide-react';
import {
  GENRES,
  GENRE_LABELS,
  THEMES,
  WALLPAPER_CATEGORIES,
  WALLPAPER_GROUP_LABELS,
} from '../data/defaults';
import type {
  AddonRow,
  FlixSettings,
  LiveChannel,
  ThemeId,
} from '../types/flix';

export type SettingsSectionId =
  | 'home'
  | 'movies'
  | 'tv'
  | 'clock'
  | 'wallpaper'
  | 'about';

interface SettingsDrawerProps {
  initialSection?: SettingsSectionId;
  settings: FlixSettings;
  addonRows: AddonRow[];
  hiddenTitleCount: number;
  hiddenChannelCount: number;
  nuvioSignedIn: boolean;
  nuvioEmail: string;
  m3uUrl: string;
  onClose: () => void;
  onUpdateSetting: <K extends keyof FlixSettings>(key: K, value: FlixSettings[K]) => void;
  onSetWeatherPlace: (city: string, lat: number | null, lon: number | null) => void;
  onSetAddonRows: (updater: (rows: AddonRow[]) => AddonRow[]) => void;
  onUnhideAllTitles: () => void;
  onUnhideAllChannels: () => void;
  onSetNuvioAccount: (signedIn: boolean, email: string) => void;
  onSetCustomPlaylist: (url: string, channels: LiveChannel[]) => void;
  onNextWallpaper: () => void;
  onExportBackup: () => string;
  onImportBackup: (raw: string) => { ok: boolean; error?: string };
  onResetAll: () => void;
}

const SECTIONS: Array<{ id: SettingsSectionId; label: string; icon: React.ReactNode }> = [
  { id: 'home', label: 'Tela inicial', icon: <Home className="w-4 h-4" /> },
  { id: 'movies', label: 'Filmes e séries', icon: <Film className="w-4 h-4" /> },
  { id: 'tv', label: 'TV ao vivo', icon: <Tv className="w-4 h-4" /> },
  { id: 'clock', label: 'Relógio e clima', icon: <Clock className="w-4 h-4" /> },
  { id: 'wallpaper', label: 'Papel de parede', icon: <ImageIcon className="w-4 h-4" /> },
  { id: 'about', label: 'Sobre e backup', icon: <Info className="w-4 h-4" /> },
];

const SECTION_LABEL_MAP: Record<SettingsSectionId, string> = {
  home: 'Tela inicial',
  movies: 'Filmes e séries',
  tv: 'TV ao vivo',
  clock: 'Relógio e clima',
  wallpaper: 'Papel de parede',
  about: 'Sobre e backup',
};

const SEARCH_INDEX: Array<{ keywords: string; label: string; section: SettingsSectionId }> = [
  { keywords: 'tema theme cinema vidro glass meia-noite midnight minimal cores', label: 'Tema', section: 'home' },
  { keywords: 'formato icone icon shape circulo squircle arredondado banner', label: 'Formato dos ícones', section: 'home' },
  { keywords: 'tamanho icone icon size pequeno medio grande', label: 'Tamanho dos ícones', section: 'home' },
  { keywords: 'nomes apps labels oculto', label: 'Nomes dos aplicativos', section: 'home' },
  { keywords: 'brilho cor glow aura anel', label: 'Brilho colorido', section: 'home' },
  { keywords: 'animacao foco motion elastica suave', label: 'Animação de foco', section: 'home' },
  { keywords: 'todos os apps bloco fileira all apps', label: 'Atalho e fileira de todos os apps', section: 'home' },
  { keywords: 'conta nuvio login perfil continuar assistindo', label: 'Conta Nuvio', section: 'movies' },
  { keywords: 'addon stremio cinemeta fileiras catalogo manifest', label: 'Addons e fileiras', section: 'movies' },
  { keywords: 'destaque carrossel billboard banner rotativo', label: 'Carrossel de destaques', section: 'movies' },
  { keywords: 'continuar assistindo continue watching progresso', label: 'Continuar assistindo', section: 'movies' },
  { keywords: 'top 10 fileira numerada populares', label: 'Fileira Top 10', section: 'movies' },
  { keywords: 'genero filtro acao comedia drama ficcao', label: 'Filtro de gênero', section: 'movies' },
  { keywords: 'nota imdb avaliacao cartaz poster', label: 'Nota IMDb nos cartazes', section: 'movies' },
  { keywords: 'trailer som atraso reproducao youtube', label: 'Trailers (ativar, atraso e som)', section: 'movies' },
  { keywords: 'fundo previa tamanho cartaz titulos ocultos', label: 'Fundo e tamanho dos cartazes', section: 'movies' },
  { keywords: 'tv ao vivo iptv lista m3u canais', label: 'TV ao vivo e lista M3U', section: 'tv' },
  { keywords: 'relogio estilo formato 12 24 horas', label: 'Estilo e formato do relógio', section: 'clock' },
  { keywords: 'saudacao data nascer por do sol arco solar', label: 'Saudação, data e arco solar', section: 'clock' },
  { keywords: 'clima tempo cidade previsao celsius fahrenheit', label: 'Clima e seleção de cidade', section: 'clock' },
  { keywords: 'papel de parede fundo video aereo foto bing natureza cidade espaco lareira', label: 'Fotos de fundo e vídeos aéreos', section: 'wallpaper' },
  { keywords: 'alternar escurecimento nome cena paisagem inatividade', label: 'Alternância, escurecimento e Modo Paisagem', section: 'wallpaper' },
  { keywords: 'backup restaurar exportar importar json redefinir versao apk github update', label: 'Backup, restauração e atualizações', section: 'about' },
];

const ToggleRow: React.FC<{
  label: string;
  summary?: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}> = ({ label, summary, checked, onChange }) => (
  <button
    type="button"
    onClick={() => onChange(!checked)}
    className="w-full flex items-center justify-between gap-4 px-3.5 py-2.5 rounded-xl hover:bg-white/8 transition text-left"
  >
    <div className="min-w-0">
      <p className="text-sm font-medium text-white">{label}</p>
      {summary && <p className="text-[11px] text-white/55 mt-0.5">{summary}</p>}
    </div>
    <div
      className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
        checked ? 'bg-sky-400' : 'bg-white/20'
      }`}
    >
      <div
        className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </div>
  </button>
);

const ChoiceRow: React.FC<{
  label: string;
  summary?: string;
  value: string;
  options: Array<{ id: string; label: string }>;
  onChange: (id: string) => void;
}> = ({ label, summary, value, options, onChange }) => (
  <div className="px-3.5 py-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06]">
    <p className="text-sm font-medium text-white">{label}</p>
    {summary && <p className="text-[11px] text-white/55 mt-0.5">{summary}</p>}
    <div className="flex flex-wrap gap-1.5 mt-2.5">
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition ${
              active
                ? 'bg-white text-[#080C12] font-semibold'
                : 'bg-white/10 text-white/80 hover:bg-white/18'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  </div>
);

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  initialSection = 'home',
  settings,
  addonRows,
  hiddenTitleCount,
  hiddenChannelCount,
  nuvioSignedIn,
  nuvioEmail,
  m3uUrl,
  onClose,
  onUpdateSetting,
  onSetWeatherPlace,
  onSetAddonRows,
  onUnhideAllTitles,
  onUnhideAllChannels,
  onSetNuvioAccount,
  onSetCustomPlaylist,
  onNextWallpaper,
  onExportBackup,
  onImportBackup,
  onResetAll,
}) => {
  const [section, setSection] = useState<SettingsSectionId>(initialSection);
  const [search, setSearch] = useState('');

  // Addon form
  const [addonUrl, setAddonUrl] = useState('');
  const [addonBusy, setAddonBusy] = useState(false);
  const [addonMessage, setAddonMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // Weather city search
  const [cityQuery, setCityQuery] = useState(settings.weatherCity);
  const [cityResults, setCityResults] = useState<
    Array<{ name: string; area: string; lat: number; lon: number }>
  >([]);
  const [citySearching, setCitySearching] = useState(false);

  // M3U form
  const [playlistInput, setPlaylistInput] = useState(m3uUrl);
  const [m3uBusy, setM3uBusy] = useState(false);
  const [m3uStatus, setM3uStatus] = useState<string | null>(null);

  // Nuvio email
  const [emailInput, setEmailInput] = useState(nuvioEmail);

  // Backup feedback
  const [backupFeedback, setBackupFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // GitHub Auto-Update state (own repository + Android TV APK)
  const [updateRepo, setUpdateRepo] = useState('');
  const [currentTag, setCurrentTag] = useState('v0.0.2');
  const [selfUpdateEnabled, setSelfUpdateEnabled] = useState(false);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateSavingRepo, setUpdateSavingRepo] = useState(false);
  const [updateApplying, setUpdateApplying] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<{
    updateAvailable: boolean;
    checkedAt: string;
    needsRepoSetup?: boolean;
    latest: {
      version: string;
      tag: string;
      name: string;
      notes: string;
      publishedAt: string | null;
      releaseUrl: string;
      apkUrl?: string | null;
      source: string;
    } | null;
    error?: string;
  } | null>(null);
  const [updateFeedback, setUpdateFeedback] = useState<string | null>(null);
  const isAndroidTv = typeof window !== 'undefined' && Boolean(window.AndroidTvBridge?.isAndroidTv?.());

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (section !== 'about') return;
    let cancelled = false;
    fetch('/api/update/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const bridgeRepo = window.AndroidTvBridge?.getGithubRepo?.() || '';
        setUpdateRepo(data.repo || bridgeRepo || '');
        if (data.tag) setCurrentTag(data.tag);
        setSelfUpdateEnabled(Boolean(data.selfUpdateEnabled));
      })
      .catch(() => {
        const bridgeRepo = window.AndroidTvBridge?.getGithubRepo?.() || '';
        if (!cancelled && bridgeRepo) setUpdateRepo(bridgeRepo);
      });
    return () => {
      cancelled = true;
    };
  }, [section]);

  useEffect(() => {
    const q = cityQuery.trim();
    if (q.length < 2 || q === settings.weatherCity) {
      setCityResults([]);
      return;
    }
    let cancelled = false;
    setCitySearching(true);
    const id = setTimeout(() => {
      fetch(`/api/weather/search?q=${encodeURIComponent(q)}`)
        .then((r) => r.json())
        .then((data) => {
          if (!cancelled) setCityResults(data?.places || []);
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setCitySearching(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [cityQuery, settings.weatherCity]);

  const searchHits = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return SEARCH_INDEX.filter(
      (entry) => entry.label.toLowerCase().includes(q) || entry.keywords.includes(q)
    );
  }, [search]);

  const handleAddAddon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addonUrl.trim()) return;
    setAddonBusy(true);
    setAddonMessage(null);
    try {
      const res = await fetch(`/api/addon/manifest?url=${encodeURIComponent(addonUrl.trim())}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Não foi possível carregar o addon');
      const incoming: AddonRow[] = data.rows || [];
      if (incoming.length === 0) {
        setAddonMessage({
          ok: false,
          text: `${data.name || 'Addon'} não possui catálogos compatíveis para exibir.`,
        });
      } else {
        let addedCount = 0;
        onSetAddonRows((prev) => {
          const existingKeys = new Set(prev.map((r) => `${r.manifest}|${r.type}|${r.catalogId}`));
          const fresh = incoming.filter(
            (r) => !existingKeys.has(`${r.manifest}|${r.type}|${r.catalogId}`)
          );
          addedCount = fresh.length;
          if (fresh.length === 0) return prev;
          const prepared =
            fresh.length > 6 ? fresh.map((r) => ({ ...r, enabled: false })) : fresh;
          return [...prev, ...prepared];
        });
        setAddonUrl('');
        setAddonMessage({
          ok: true,
          text:
            addedCount > 0
              ? `${addedCount} fileira${addedCount === 1 ? '' : 's'} adicionada${addedCount === 1 ? '' : 's'} de ${data.name}.`
              : `As fileiras de ${data.name} já foram adicionadas.`,
        });
      }
    } catch (err: any) {
      setAddonMessage({ ok: false, text: err?.message || 'Falha ao ler o manifesto do addon' });
    } finally {
      setAddonBusy(false);
    }
  };

  const handleLoadM3u = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = playlistInput.trim();
    if (!url) {
      onSetCustomPlaylist('', []);
      setM3uStatus('Lista personalizada removida. Usando canais Saimo integrados.');
      return;
    }
    setM3uBusy(true);
    setM3uStatus(null);
    try {
      const res = await fetch('/api/iptv/user/url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Lista M3U', url }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Falha ao carregar lista M3U');
      onSetCustomPlaylist(url, []);
      setM3uStatus(`Importados ${data.count} canais para a aba TV ao Vivo!`);
    } catch (err: any) {
      setM3uStatus(err?.message || 'Não foi possível carregar a lista M3U');
    } finally {
      setM3uBusy(false);
    }
  };

  const handleSaveRepo = async () => {
    const trimmed = updateRepo.trim();
    if (!trimmed) return;
    setUpdateSavingRepo(true);
    setUpdateFeedback(null);
    try {
      const res = await fetch('/api/update/repo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repo: trimmed }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setUpdateFeedback(data?.error || 'Formato inválido. Use usuario/repositorio.');
      } else {
        setUpdateRepo(data.repo);
        window.AndroidTvBridge?.setGithubRepo?.(data.repo);
        setUpdateFeedback(`Repositório próprio salvo: ${data.repo}`);
      }
    } catch {
      window.AndroidTvBridge?.setGithubRepo?.(trimmed);
      setUpdateFeedback('Repositório salvo no dispositivo.');
    } finally {
      setUpdateSavingRepo(false);
    }
  };

  const handleCheckUpdates = async () => {
    setUpdateChecking(true);
    setUpdateFeedback(null);
    try {
      const clean = updateRepo.trim();
      const qs = clean ? `?repo=${encodeURIComponent(clean)}` : '';
      const res = await fetch(`/api/update/check${qs}`);
      const data = await res.json();
      if (data.currentTag) setCurrentTag(data.currentTag);
      if (data.repo) setUpdateRepo(data.repo);
      setUpdateInfo({
        updateAvailable: Boolean(data.updateAvailable),
        checkedAt: data.checkedAt || new Date().toISOString(),
        needsRepoSetup: Boolean(data.needsRepoSetup),
        latest: data.latest || null,
        error: data.error,
      });
    } catch {
      setUpdateFeedback('Erro de conexão ao consultar o GitHub.');
    } finally {
      setUpdateChecking(false);
    }
  };

  const handleApplyUpdate = async () => {
    setUpdateApplying(true);
    setUpdateFeedback(null);
    try {
      const res = await fetch('/api/update/apply', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setUpdateFeedback(data?.error || 'Não foi possível aplicar a atualização.');
      } else {
        setUpdateFeedback(`Atualizado com sucesso para v${data.newVersion}! Reinicie o servidor para aplicar.`);
      }
    } catch {
      setUpdateFeedback('Falha de rede ao solicitar atualização local.');
    } finally {
      setUpdateApplying(false);
    }
  };

  const handleDownloadBackup = () => {
    const json = onExportBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `flix-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupFeedback('Backup baixado em formato JSON.');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = onImportBackup(String(reader.result || ''));
      setBackupFeedback(
        result.ok ? 'Configurações restauradas do backup!' : result.error || 'Falha ao importar backup'
      );
    };
    reader.readAsText(file);
  };

  const moveRow = (idx: number, delta: -1 | 1) => {
    onSetAddonRows((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-sm"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-[680px] h-full flex flex-col border-l border-white/15 shadow-2xl overflow-hidden"
        style={{
          background: 'linear-gradient(135deg, rgba(14,20,28,0.96) 0%, rgba(18,26,36,0.98) 100%)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header + Instant Search */}
        <div className="px-6 pt-5 pb-4 border-b border-white/10 shrink-0">
          <div className="flex items-center justify-between mb-3.5">
            <div className="flex items-center gap-2.5">
              <img src="/flix-assets/ic_launcher.png" alt="" className="w-7 h-7 rounded-lg" />
              <div>
                <h2 className="text-lg font-semibold text-white leading-tight">Configurações do Flix</h2>
                <p className="text-[11px] text-white/55">Todas as alterações são aplicadas na hora</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-white/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder='Buscar configurações — ex: "trailer", "relógio", "brilho", "clima"...'
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/8 border border-white/12 text-sm text-white placeholder-white/45 focus:outline-none focus:ring-2 focus:ring-[#5AA9FF]"
            />
          </div>

          {/* Search Jump Results */}
          {searchHits.length > 0 && (
            <div className="mt-2 p-1.5 rounded-xl bg-[#0A0F17] border border-white/15 space-y-0.5 max-h-40 overflow-y-auto">
              {searchHits.map((hit) => (
                <button
                  key={`${hit.section}-${hit.label}`}
                  type="button"
                  onClick={() => {
                    setSection(hit.section);
                    setSearch('');
                  }}
                  className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs text-white hover:bg-white/12 transition"
                >
                  <span className="font-medium">{hit.label}</span>
                  <span className="text-white/50">{SECTION_LABEL_MAP[hit.section]}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Body: Left Rail Sections + Right Settings Content */}
        <div className="flex-1 flex min-h-0">
          {/* Left Rail */}
          <nav className="w-40 sm:w-44 shrink-0 border-r border-white/10 p-3 space-y-1 overflow-y-auto no-scrollbar">
            {SECTIONS.map((s) => {
              const active = section === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSection(s.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium transition text-left ${
                    active
                      ? 'bg-white text-[#080C12] font-semibold shadow-sm'
                      : 'text-white/75 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {s.icon}
                  <span>{s.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Pane */}
          <div className="flex-1 p-5 overflow-y-auto no-scrollbar space-y-3">
            {/* HOME SCREEN */}
            {section === 'home' && (
              <>
                <ChoiceRow
                  label="Tema"
                  summary="Cores e cantos da tela inicial"
                  value={settings.theme}
                  options={(Object.keys(THEMES) as ThemeId[]).map((id) => ({
                    id,
                    label: THEMES[id].label,
                  }))}
                  onChange={(id) => onUpdateSetting('theme', id as ThemeId)}
                />
                <ChoiceRow
                  label="Formato dos ícones"
                  summary="Como os ícones dos aplicativos são exibidos"
                  value={settings.iconShape}
                  options={[
                    { id: 'circle', label: 'Circular' },
                    { id: 'squircle', label: 'Squircle' },
                    { id: 'rounded', label: 'Quadrado arredondado' },
                    { id: 'banner', label: 'Banner largo' },
                  ]}
                  onChange={(id) => onUpdateSetting('iconShape', id as FlixSettings['iconShape'])}
                />
                <ChoiceRow
                  label="Tamanho dos ícones"
                  value={settings.iconSize}
                  options={[
                    { id: 'small', label: 'Pequeno' },
                    { id: 'medium', label: 'Médio' },
                    { id: 'large', label: 'Grande' },
                  ]}
                  onChange={(id) => onUpdateSetting('iconSize', id as FlixSettings['iconSize'])}
                />
                <ChoiceRow
                  label="Nomes dos aplicativos"
                  value={settings.labels}
                  options={[
                    { id: 'always', label: 'Sempre' },
                    { id: 'focus', label: 'Ao selecionar' },
                    { id: 'never', label: 'Oculto' },
                  ]}
                  onChange={(id) => onUpdateSetting('labels', id as FlixSettings['labels'])}
                />
                <ToggleRow
                  label="Brilho colorido"
                  summary="Os aplicativos selecionados brilham na cor do próprio ícone"
                  checked={settings.glow}
                  onChange={(v) => onUpdateSetting('glow', v)}
                />
                <ChoiceRow
                  label="Animação de foco"
                  value={settings.motion}
                  options={[
                    { id: 'spring', label: 'Elástica' },
                    { id: 'smooth', label: 'Suave' },
                    { id: 'none', label: 'Desativada' },
                  ]}
                  onChange={(id) => onUpdateSetting('motion', id as FlixSettings['motion'])}
                />
                <ToggleRow
                  label="Atalho de todos os apps"
                  summary="Botão ao final dos favoritos que abre todos os aplicativos"
                  checked={settings.allAppsTile}
                  onChange={(v) => onUpdateSetting('allAppsTile', v)}
                />
                <ToggleRow
                  label="Fileira de todos os apps"
                  summary="Exibe todos os aplicativos diretamente na tela inicial abaixo da barra"
                  checked={settings.allAppsRow}
                  onChange={(v) => onUpdateSetting('allAppsRow', v)}
                />
              </>
            )}

            {/* MOVIES & SHOWS */}
            {section === 'movies' && (
              <>
                {/* Nuvio Account Card */}
                <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-white">Conta Nuvio</p>
                      <p className="text-[11px] text-white/55">
                        {nuvioSignedIn
                          ? `Conectado como ${nuvioEmail || 'usuário Nuvio'} · Continuar assistindo ativo`
                          : 'Entre para sincronizar a fileira Continuar assistindo'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSetNuvioAccount(!nuvioSignedIn, emailInput)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                        nuvioSignedIn
                          ? 'bg-white/12 text-white hover:bg-rose-500/25 hover:text-rose-200'
                          : 'bg-white text-[#080C12]'
                      }`}
                    >
                      {nuvioSignedIn ? 'Sair' : 'Entrar'}
                    </button>
                  </div>
                  {!nuvioSignedIn && (
                    <input
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="voce@nuvio.tv"
                      className="w-full px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-xs text-white focus:outline-none focus:ring-1 focus:ring-sky-400"
                    />
                  )}
                </div>

                {/* Add Stremio Addon */}
                <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10 space-y-2.5">
                  <div>
                    <p className="text-sm font-semibold text-white">Addons Stremio e Fileiras</p>
                    <p className="text-[11px] text-white/55">
                      Cole qualquer URL <code className="text-white/80">manifest.json</code> compatível com Stremio para adicionar fileiras de catálogo (cruzadas automaticamente com o IPTV).
                    </p>
                  </div>
                  <form onSubmit={handleAddAddon} className="flex gap-2">
                    <input
                      type="text"
                      value={addonUrl}
                      onChange={(e) => setAddonUrl(e.target.value)}
                      placeholder="https://v3-cinemeta.strem.io/manifest.json"
                      className="flex-1 px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-xs text-white placeholder-white/40 focus:outline-none focus:ring-1 focus:ring-sky-400"
                    />
                    <button
                      type="submit"
                      disabled={addonBusy}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white text-[#080C12] text-xs font-semibold hover:bg-white/90 disabled:opacity-60"
                    >
                      {addonBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                      Adicionar
                    </button>
                  </form>
                  {addonMessage && (
                    <p
                      className={`text-[11px] ${
                        addonMessage.ok ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {addonMessage.text}
                    </p>
                  )}

                  {/* Rows List */}
                  <div className="space-y-1.5 pt-1">
                    {addonRows.map((row, idx) => (
                      <div
                        key={`${row.manifest}|${row.type}|${row.catalogId}`}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-black/30 border border-white/8"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onSetAddonRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, enabled: !r.enabled } : r))
                            )
                          }
                          className="flex items-center gap-2 min-w-0 flex-1 text-left"
                        >
                          <span
                            className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                              row.enabled
                                ? 'bg-sky-400 border-sky-400 text-black'
                                : 'border-white/30 text-transparent'
                            }`}
                          >
                            <Check className="w-3 h-3" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-white truncate">{row.title}</p>
                            <p className="text-[10px] text-white/45 truncate">
                              {row.addonName} · {row.type === 'series' ? 'Séries' : 'Filmes'}
                            </p>
                          </div>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => moveRow(idx, -1)}
                            disabled={idx === 0}
                            className="p-1 rounded hover:bg-white/10 text-white/60 disabled:opacity-25"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveRow(idx, 1)}
                            disabled={idx === addonRows.length - 1}
                            className="p-1 rounded hover:bg-white/10 text-white/60 disabled:opacity-25"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onSetAddonRows((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1 rounded hover:bg-rose-500/20 text-white/50 hover:text-rose-300"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <ToggleRow
                  label="Fileiras de filmes e séries"
                  summary="Exibe as fileiras de catálogo na tela inicial"
                  checked={settings.suggestions}
                  onChange={(v) => onUpdateSetting('suggestions', v)}
                />
                <ToggleRow
                  label="Carrossel de destaques"
                  summary="Cartazes grandes rotativos acima das fileiras"
                  checked={settings.billboard}
                  onChange={(v) => onUpdateSetting('billboard', v)}
                />
                <ToggleRow
                  label="Continuar assistindo"
                  summary="Barras de progresso sincronizadas da sua conta"
                  checked={settings.continueWatching}
                  onChange={(v) => onUpdateSetting('continueWatching', v)}
                />
                <ChoiceRow
                  label="Fileira Top 10"
                  summary="Lista numerada dos dez títulos mais populares"
                  value={settings.topTen}
                  options={[
                    { id: 'mine', label: 'Da minha primeira fileira' },
                    { id: 'world', label: 'Mundial' },
                    { id: 'off', label: 'Desativada' },
                  ]}
                  onChange={(id) => onUpdateSetting('topTen', id as FlixSettings['topTen'])}
                />
                <ChoiceRow
                  label="Filtro de gênero"
                  summary="Filtra as fileiras cujo addon suporta gêneros"
                  value={settings.genre}
                  options={GENRES.map((g) => ({
                    id: g,
                    label: GENRE_LABELS[g] || g,
                  }))}
                  onChange={(id) => onUpdateSetting('genre', id)}
                />
                <ToggleRow
                  label="Nota nos cartazes"
                  summary="Mostra o selo amarelo de avaliação do IMDb"
                  checked={settings.ratingBadge}
                  onChange={(v) => onUpdateSetting('ratingBadge', v)}
                />
                <ToggleRow
                  label="Abas Filmes e Séries"
                  summary="Exibe abas separadas de Filmes e Séries na barra superior"
                  checked={settings.typeTabs}
                  onChange={(v) => onUpdateSetting('typeTabs', v)}
                />
                <ChoiceRow
                  label="Tamanho dos cartazes"
                  value={settings.posterSize}
                  options={[
                    { id: 'small', label: 'Pequeno' },
                    { id: 'medium', label: 'Médio' },
                    { id: 'large', label: 'Grande' },
                  ]}
                  onChange={(id) =>
                    onUpdateSetting('posterSize', id as FlixSettings['posterSize'])
                  }
                />
                <ToggleRow
                  label="Prévia do plano de fundo"
                  summary="Mostra a arte do título selecionado atrás das fileiras"
                  checked={settings.backdrop}
                  onChange={(v) => onUpdateSetting('backdrop', v)}
                />
                <ToggleRow
                  label="Reproduzir trailers"
                  summary="Reproduz o trailer ao fundo quando um cartaz fica selecionado"
                  checked={settings.trailers}
                  onChange={(v) => onUpdateSetting('trailers', v)}
                />
                <ChoiceRow
                  label="Iniciar trailer após"
                  value={String(settings.trailerDelay)}
                  options={[
                    { id: '1', label: '1s' },
                    { id: '2', label: '2s' },
                    { id: '3', label: '3s' },
                    { id: '5', label: '5s' },
                    { id: '8', label: '8s' },
                  ]}
                  onChange={(id) => onUpdateSetting('trailerDelay', Number(id))}
                />
                <ToggleRow
                  label="Som do trailer"
                  summary="Desativado mantém os trailers de fundo no mudo"
                  checked={settings.trailerSound}
                  onChange={(v) => onUpdateSetting('trailerSound', v)}
                />
                {hiddenTitleCount > 0 && (
                  <button
                    type="button"
                    onClick={onUnhideAllTitles}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-medium text-white text-left transition"
                  >
                    Restaurar {hiddenTitleCount} título{hiddenTitleCount === 1 ? '' : 's'} oculto{hiddenTitleCount === 1 ? '' : 's'}
                  </button>
                )}
              </>
            )}

            {/* LIVE TV */}
            {section === 'tv' && (
              <>
                <ToggleRow
                  label="Aba TV ao vivo"
                  summary="Mostra o guia de TV ao vivo com grade EPG e barras de progresso"
                  checked={settings.liveTv}
                  onChange={(v) => onUpdateSetting('liveTv', v)}
                />
                <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10 space-y-2.5">
                  <div>
                    <p className="text-sm font-semibold text-white">Lista IPTV M3U</p>
                    <p className="text-[11px] text-white/55">
                      Carregue canais e VOD de qualquer URL pública <code className="text-white/80">.m3u</code> ou{' '}
                      <code className="text-white/80">.m3u8</code>, ou deixe em branco para usar os canais integrados.
                    </p>
                  </div>
                  <form onSubmit={handleLoadM3u} className="space-y-2">
                    <input
                      type="text"
                      value={playlistInput}
                      onChange={(e) => setPlaylistInput(e.target.value)}
                      placeholder="https://exemplo.com/lista.m3u"
                      className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-xs text-white placeholder-white/40 focus:outline-none focus:ring-1 focus:ring-sky-400"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={m3uBusy}
                        className="px-3.5 py-1.5 rounded-lg bg-white text-[#080C12] text-xs font-semibold hover:bg-white/90 disabled:opacity-50"
                      >
                        {m3uBusy ? 'Carregando...' : 'Carregar lista'}
                      </button>
                      {m3uUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setPlaylistInput('');
                            onSetCustomPlaylist('', []);
                            setM3uStatus('Canais integrados restaurados.');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/18 text-xs text-white"
                        >
                          Usar padrão
                        </button>
                      )}
                    </div>
                  </form>
                  {m3uStatus && <p className="text-[11px] text-sky-300">{m3uStatus}</p>}
                </div>

                {hiddenChannelCount > 0 && (
                  <button
                    type="button"
                    onClick={onUnhideAllChannels}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-medium text-white text-left transition"
                  >
                    Restaurar {hiddenChannelCount} cana{hiddenChannelCount === 1 ? 'l' : 'is'} oculto{hiddenChannelCount === 1 ? '' : 's'}
                  </button>
                )}
              </>
            )}

            {/* CLOCK & WEATHER */}
            {section === 'clock' && (
              <>
                <ChoiceRow
                  label="Estilo do relógio"
                  value={settings.clockStyle}
                  options={[
                    { id: 'duo', label: 'Duo' },
                    { id: 'thin', label: 'Fino' },
                    { id: 'bold', label: 'Negrito' },
                  ]}
                  onChange={(id) =>
                    onUpdateSetting('clockStyle', id as FlixSettings['clockStyle'])
                  }
                />
                <ChoiceRow
                  label="Formato da hora"
                  value={settings.clockFormat}
                  options={[
                    { id: 'system', label: 'Sistema (24h)' },
                    { id: '12', label: '12 horas' },
                    { id: '24', label: '24 horas' },
                  ]}
                  onChange={(id) =>
                    onUpdateSetting('clockFormat', id as FlixSettings['clockFormat'])
                  }
                />
                <ToggleRow
                  label="Saudação"
                  checked={settings.greeting}
                  onChange={(v) => onUpdateSetting('greeting', v)}
                />
                <ToggleRow
                  label="Data"
                  checked={settings.date}
                  onChange={(v) => onUpdateSetting('date', v)}
                />
                <ToggleRow
                  label="Arco do nascer e pôr do sol"
                  summary="Curva solar ao vivo ao lado do relógio"
                  checked={settings.sunArc}
                  onChange={(v) => onUpdateSetting('sunArc', v)}
                />
                <ToggleRow
                  label="Clima"
                  summary="Indicador no canto superior direito via Open-Meteo"
                  checked={settings.weather}
                  onChange={(v) => onUpdateSetting('weather', v)}
                />
                <ToggleRow
                  label="Previsão estendida"
                  summary="Passe o mouse ou clique no clima para expandir"
                  checked={settings.forecast}
                  onChange={(v) => onUpdateSetting('forecast', v)}
                />
                <ChoiceRow
                  label="Unidade de temperatura"
                  value={settings.units}
                  options={[
                    { id: 'c', label: 'Celsius (°C)' },
                    { id: 'f', label: 'Fahrenheit (°F)' },
                  ]}
                  onChange={(id) => onUpdateSetting('units', id as FlixSettings['units'])}
                />

                {/* City Picker */}
                <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-white flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-sky-300" />
                      Cidade do clima
                    </p>
                    {settings.weatherCity && (
                      <button
                        type="button"
                        onClick={() => {
                          setCityQuery('');
                          onSetWeatherPlace('', null, null);
                        }}
                        className="text-[11px] text-sky-300 hover:underline"
                      >
                        Detectar automaticamente
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={cityQuery}
                    onChange={(e) => setCityQuery(e.target.value)}
                    placeholder="Digite o nome de uma cidade (vazio para detectar automaticamente)..."
                    className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/15 text-xs text-white placeholder-white/40 focus:outline-none focus:ring-1 focus:ring-sky-400"
                  />
                  {citySearching && (
                    <p className="text-[11px] text-white/50">Buscando cidades...</p>
                  )}
                  {cityResults.length > 0 && (
                    <div className="space-y-1 pt-1">
                      {cityResults.map((p) => (
                        <button
                          key={`${p.name}-${p.lat}-${p.lon}`}
                          type="button"
                          onClick={() => {
                            setCityQuery(p.name);
                            setCityResults([]);
                            onSetWeatherPlace(p.name, p.lat, p.lon);
                          }}
                          className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/16 text-xs text-white transition text-left"
                        >
                          <span className="font-medium">{p.name}</span>
                          <span className="text-white/55 truncate ml-2">{p.area}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* WALLPAPER */}
            {section === 'wallpaper' && (
              <>
                <div className="flex items-center justify-between px-1 pb-1">
                  <div>
                    <p className="text-sm font-semibold text-white">Plano de fundo</p>
                    <p className="text-[11px] text-white/55">
                      Acervo de fotos Bing e vídeos aéreos Apple TV / Fire TV
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onNextWallpaper}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/22 text-xs font-medium text-white transition"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Próxima cena
                  </button>
                </div>

                {(['Photos', 'Aerial Videos', 'Minimal'] as const).map((group) => (
                  <div key={group} className="space-y-2 pt-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-white/50 px-1">
                      {WALLPAPER_GROUP_LABELS[group] || group}
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {WALLPAPER_CATEGORIES.filter((w) => w.group === group).map((cat) => {
                        const selected = settings.wallpaper === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => onUpdateSetting('wallpaper', cat.id)}
                            className={`relative h-20 rounded-xl overflow-hidden text-left transition ${
                              selected
                                ? 'ring-2 ring-white shadow-lg scale-[1.02]'
                                : 'opacity-85 hover:opacity-100 border border-white/10'
                            }`}
                          >
                            <img
                              src={cat.thumb}
                              alt={cat.label}
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent flex items-end p-2">
                              <span className="text-[11px] font-medium text-white leading-tight">
                                {cat.label}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}

                <div className="pt-2 space-y-2.5">
                  <ToggleRow
                    label="Alternar cenas automaticamente"
                    checked={settings.shuffle}
                    onChange={(v) => onUpdateSetting('shuffle', v)}
                  />
                  <ChoiceRow
                    label="Escurecimento do fundo"
                    value={settings.dim}
                    options={[
                      { id: 'low', label: 'Baixo' },
                      { id: 'medium', label: 'Médio' },
                      { id: 'high', label: 'Alto' },
                    ]}
                    onChange={(id) => onUpdateSetting('dim', id as FlixSettings['dim'])}
                  />
                  <ToggleRow
                    label="Nome da cena"
                    summary="Exibe o nome do local no canto durante o Modo Paisagem"
                    checked={settings.sceneName}
                    onChange={(v) => onUpdateSetting('sceneName', v)}
                  />
                  <ChoiceRow
                    label="Ativar Modo Paisagem após"
                    value={settings.idle}
                    options={[
                      { id: 'off', label: 'Nunca' },
                      { id: '30', label: '30s' },
                      { id: '60', label: '1 min' },
                      { id: '120', label: '2 min' },
                      { id: '300', label: '5 min' },
                    ]}
                    onChange={(id) => onUpdateSetting('idle', id as FlixSettings['idle'])}
                  />
                </div>
              </>
            )}

            {/* ABOUT & BACKUP */}
            {section === 'about' && (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-3.5">
                  <div className="flex items-center gap-3.5">
                    <img src="/flix-assets/ic_launcher.png" alt="Flix Launcher" className="w-12 h-12 rounded-2xl" />
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-white">Flix Launcher</h3>
                        <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 text-[10px] font-semibold border border-sky-400/25">
                          {currentTag}
                        </span>
                      </div>
                      <p className="text-xs text-white/60 mt-0.5">
                        Release {currentTag} · KPlayer TV + Flix Web · Zero anúncios
                      </p>
                    </div>
                  </div>
                </div>

                {/* GitHub Auto-Update Card (Own Repository + Android TV APK) */}
                <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <GitBranch className="w-4 h-4 text-sky-400" />
                      <p className="text-sm font-semibold text-white">Auto-Update do Próprio Repositório</p>
                    </div>
                    <span className="text-[10px] text-white/50 font-mono">{currentTag}</span>
                  </div>
                  <p className="text-[11px] text-white/55">
                    Detecta automaticamente novas releases, APKs de Android TV e commits na branch <code className="text-white/80">main</code> do seu repositório GitHub.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={updateRepo}
                      onChange={(e) => setUpdateRepo(e.target.value)}
                      placeholder="seu-usuario/seu-repositorio"
                      className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg bg-black/40 border border-white/15 text-xs text-white placeholder-white/40 focus:outline-none focus:ring-1 focus:ring-sky-400 font-mono"
                    />
                    <button
                      type="button"
                      onClick={handleSaveRepo}
                      disabled={updateSavingRepo || !updateRepo.trim()}
                      className="px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/22 text-white text-xs font-medium disabled:opacity-50 shrink-0"
                    >
                      {updateSavingRepo ? 'Salvando...' : 'Salvar repo'}
                    </button>
                    <button
                      type="button"
                      onClick={handleCheckUpdates}
                      disabled={updateChecking}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white text-[#080C12] text-xs font-semibold hover:bg-white/90 disabled:opacity-60 shrink-0"
                    >
                      {updateChecking ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      Verificar
                    </button>
                  </div>

                  {updateInfo && (
                    <div className="p-3 rounded-xl bg-black/35 border border-white/10 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-semibold ${
                            updateInfo.needsRepoSetup
                              ? 'text-sky-300'
                              : updateInfo.updateAvailable
                              ? 'text-amber-300'
                              : 'text-emerald-300'
                          }`}
                        >
                          {updateInfo.needsRepoSetup
                            ? 'Informe seu usuario/repositorio acima e clique em Salvar repo'
                            : updateInfo.updateAvailable
                            ? `Nova atualização disponível: ${updateInfo.latest?.tag || 'novo commit'}`
                            : `Você está na versão mais recente (${currentTag})`}
                        </span>
                        {updateInfo.latest?.releaseUrl && (
                          <a
                            href={updateInfo.latest.releaseUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-sky-300 hover:underline shrink-0"
                          >
                            Ver no GitHub
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                      {updateInfo.latest?.notes && (
                        <p className="text-[11px] text-white/65 line-clamp-3 whitespace-pre-line">
                          {updateInfo.latest.notes}
                        </p>
                      )}
                      {updateInfo.latest?.apkUrl && (
                        <div className="pt-1 flex flex-wrap gap-2">
                          {isAndroidTv ? (
                            <button
                              type="button"
                              onClick={() =>
                                window.AndroidTvBridge?.downloadAndInstallApk?.(
                                  updateInfo.latest!.apkUrl!
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-[#080C12] text-xs font-semibold hover:bg-emerald-400"
                            >
                              <CloudDownload className="w-3.5 h-3.5" />
                              Instalar APK no Android TV
                            </button>
                          ) : (
                            <a
                              href={updateInfo.latest.apkUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 text-xs font-semibold hover:bg-emerald-500/30"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Baixar APK Android TV ({updateInfo.latest.tag})
                            </a>
                          )}
                        </div>
                      )}
                      {updateInfo.error && (
                        <p className="text-[11px] text-rose-300">{updateInfo.error}</p>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {selfUpdateEnabled && (
                      <button
                        type="button"
                        onClick={handleApplyUpdate}
                        disabled={updateApplying}
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/30 text-sky-200 text-xs font-semibold transition disabled:opacity-50"
                      >
                        {updateApplying ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CloudDownload className="w-3.5 h-3.5" />
                        )}
                        Atualizar do GitHub agora
                      </button>
                    )}

                    {isAndroidTv && (
                      <button
                        type="button"
                        onClick={() => window.AndroidTvBridge?.openHomeLauncherSettings?.()}
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/20 text-white text-xs font-medium transition"
                      >
                        <Tv className="w-3.5 h-3.5" />
                        Definir como Launcher Padrão da TV
                      </button>
                    )}
                  </div>
                  {updateFeedback && (
                    <p className="text-[11px] text-sky-300">{updateFeedback}</p>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3">
                  <div>
                    <p className="text-sm font-semibold text-white">Backup e Restauração</p>
                    <p className="text-[11px] text-white/55 mt-0.5">
                      Salve todas as configurações, ordem dos aplicativos favoritos e fileiras de addons em um arquivo JSON ou restaure um backup anterior.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadBackup}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-[#080C12] text-xs font-semibold hover:bg-white/90 transition"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Fazer backup
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/12 hover:bg-white/20 text-white text-xs font-medium transition"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Restaurar backup
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={handleImportFile}
                    />
                  </div>
                  {backupFeedback && (
                    <p className="text-xs text-emerald-300">{backupFeedback}</p>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2 text-xs text-white/70">
                  <p className="font-semibold text-white">Fontes de Dados Integradas</p>
                  <p>• Catálogo IPTV & TV ao Vivo (408+ canais, Filmes/Séries Dub/Leg, EPG XMLTV)</p>
                  <p>• API Filmes/Séries (Cinemeta & Addons) com verificação automática no catálogo IPTV</p>
                  <p>• Tuya / Smart Life (QR Code e LAN UDP) para Casa Inteligente</p>
                  <p>• Radio-Browser, ESPN Futebol ao Vivo, RSS G1/GE/BBC e Open-Meteo 7 dias</p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onResetAll();
                    setBackupFeedback('Todas as configurações foram restauradas para o padrão.');
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 text-xs font-medium border border-rose-400/25 transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Redefinir todas as configurações
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};
