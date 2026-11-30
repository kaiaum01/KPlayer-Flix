import React, { useEffect, useMemo, useState } from 'react';
import { Search, Droplets, Wind, Sparkles } from 'lucide-react';
import type {
  FlixSettings,
  NavTab,
  ThemeTokens,
  UserProfile,
  WeatherReport,
} from '../types/flix';

interface TopBarProps {
  settings: FlixSettings;
  theme: ThemeTokens;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenSearch: () => void;
  onOpenProfiles: () => void;
  onOpenWeatherCity: () => void;
  onTriggerScenery: () => void;
  profile: UserProfile;
  weather: WeatherReport | null;
}

function formatTemp(celsius: number, units: 'c' | 'f'): string {
  const val = units === 'f' ? Math.round((celsius * 9) / 5 + 32) : Math.round(celsius);
  return `${val}°`;
}

function getGreeting(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  if (hour >= 17 && hour < 22) return 'Good evening';
  return 'Good night';
}

const SunArc: React.FC<{ sunrise: string | null; sunset: string | null }> = ({
  sunrise,
  sunset,
}) => {
  const arcData = useMemo(() => {
    if (!sunrise || !sunset) return null;
    const rise = new Date(sunrise);
    const set = new Date(sunset);
    if (isNaN(rise.getTime()) || isNaN(set.getTime())) return null;

    const now = new Date();
    const toMins = (d: Date) => d.getHours() * 60 + d.getMinutes();
    const rMin = toMins(rise);
    const sMin = toMins(set);
    const nMin = toMins(now);
    const span = Math.max(1, sMin - rMin);
    const fraction = Math.min(1, Math.max(0, (nMin - rMin) / span));
    const daytime = nMin >= rMin && nMin <= sMin;

    // Cubic bezier matching SunArcView.kt (width=124, height=34)
    const w = 124;
    const pad = 6;
    const bottom = 22;
    const p0 = { x: pad, y: bottom };
    const p1 = { x: w * 0.25, y: 2 };
    const p2 = { x: w * 0.75, y: 2 };
    const p3 = { x: w - pad, y: bottom };

    const t = fraction;
    const mt = 1 - t;
    const x =
      mt * mt * mt * p0.x +
      3 * mt * mt * t * p1.x +
      3 * mt * t * t * p2.x +
      t * t * t * p3.x;
    const y =
      mt * mt * mt * p0.y +
      3 * mt * mt * t * p1.y +
      3 * mt * t * t * p2.y +
      t * t * t * p3.y;

    const fmt = (d: Date) =>
      `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

    return {
      d: `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${p3.x} ${p3.y}`,
      x,
      y,
      daytime,
      riseLabel: fmt(rise),
      setLabel: fmt(set),
    };
  }, [sunrise, sunset]);

  if (!arcData) return null;

  const dotColor = arcData.daytime ? '#FFD27A' : '#CFE3FF';

  return (
    <div className="hidden xl:flex flex-col justify-center ml-2 opacity-90" title="Today's sunrise & sunset">
      <svg width="124" height="34" viewBox="0 0 124 34" className="overflow-visible">
        <defs>
          <radialGradient id="sunGlow">
            <stop offset="0%" stopColor={dotColor} stopOpacity="0.65" />
            <stop offset="100%" stopColor={dotColor} stopOpacity="0" />
          </radialGradient>
        </defs>
        <line x1="0" y1="22" x2="124" y2="22" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
        <path
          d={arcData.d}
          fill="none"
          stroke="rgba(255,255,255,0.34)"
          strokeWidth="1.2"
          strokeDasharray="3 4"
        />
        <circle cx={arcData.x} cy={arcData.y} r="10" fill="url(#sunGlow)" />
        <circle cx={arcData.x} cy={arcData.y} r="3.4" fill={dotColor} />
        <text x="0" y="33" fill="rgba(255,255,255,0.75)" fontSize="8.5" fontWeight="500">
          ↑ {arcData.riseLabel}
        </text>
        <text
          x="124"
          y="33"
          textAnchor="end"
          fill="rgba(255,255,255,0.75)"
          fontSize="8.5"
          fontWeight="500"
        >
          {arcData.setLabel} ↓
        </text>
      </svg>
    </div>
  );
};

export const TopBar: React.FC<TopBarProps> = ({
  settings,
  theme,
  activeTab,
  onSelectTab,
  onOpenSearch,
  onOpenProfiles,
  onOpenWeatherCity,
  onTriggerScenery,
  profile,
  weather,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [forecastOpen, setForecastOpen] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000 * 15);
    return () => clearInterval(id);
  }, []);

  const rawHour = now.getHours();
  const is12h = settings.clockFormat === '12';
  const displayHour = is12h ? rawHour % 12 || 12 : rawHour;
  const hoursStr = is12h ? String(displayHour) : String(displayHour).padStart(2, '0');
  const minsStr = String(now.getMinutes()).padStart(2, '0');
  const ampm = is12h ? (rawHour >= 12 ? 'PM' : 'AM') : '';

  const dateLine = useMemo(() => {
    const weekday = now.toLocaleDateString('en-US', { weekday: 'long' }).toUpperCase();
    const day = now.getDate();
    const month = now.toLocaleDateString('en-US', { month: 'long' }).toUpperCase();
    return `${weekday}  ·  ${day} ${month}`;
  }, [now]);

  const greeting = getGreeting(rawHour);

  const hourWeight = settings.clockStyle === 'thin' ? 'font-extralight' : 'font-medium';
  const minWeight = settings.clockStyle === 'bold' ? 'font-medium' : 'font-extralight';
  const minGradient =
    settings.clockStyle === 'bold'
      ? 'linear-gradient(180deg, #FFFFFF 0%, #FFD8A8 100%)'
      : 'linear-gradient(180deg, #FFFFFF 0%, #A9DCFF 100%)';

  const tabs: Array<{ id: NavTab; label: string }> = [
    { id: 'home', label: 'Home' },
    ...(settings.typeTabs
      ? [
          { id: 'movies' as NavTab, label: 'Filmes' },
          { id: 'shows' as NavTab, label: 'Séries' },
        ]
      : []),
    ...(settings.liveTv ? [{ id: 'tv' as NavTab, label: 'TV' }] : []),
    { id: 'radio', label: 'Rádio' },
    { id: 'sports', label: 'Esportes' },
    { id: 'news', label: 'Notícias' },
    { id: 'smart', label: 'Smart' },
    { id: 'apps', label: 'Apps' },
  ];

  const compactHeader = activeTab !== 'home';

  return (
    <header className="relative z-30 flex items-center justify-between gap-3 px-6 lg:px-10 pt-4 pb-2 shrink-0">
      {/* Left: Clock + Greeting + Date + Sun Arc (shown cleanly on Home, compact on sub-tabs) */}
      <div
        className={`flex items-center gap-4 min-w-0 transition-opacity duration-300 ${
          compactHeader ? 'opacity-0 pointer-events-none lg:opacity-85 lg:pointer-events-auto' : 'opacity-100'
        }`}
      >
        <div
          className="flex items-baseline leading-none tracking-tight select-none cursor-pointer"
          onClick={onTriggerScenery}
          title="Click to enter Scenery Mode"
        >
          <span className={`text-[36px] lg:text-[42px] text-white drop-shadow ${hourWeight}`}>
            {hoursStr}
          </span>
          <span className="text-[32px] lg:text-[38px] text-white/70 mx-0.5 font-extralight -translate-y-0.5">
            :
          </span>
          <span
            key={minsStr}
            className={`text-[36px] lg:text-[42px] bg-clip-text text-transparent digit-roll ${minWeight}`}
            style={{ backgroundImage: minGradient }}
          >
            {minsStr}
          </span>
          {ampm && (
            <span className="text-xs font-medium text-white/60 ml-1.5 uppercase">{ampm}</span>
          )}
        </div>

        {(settings.greeting || settings.date) && (
          <div className="hidden sm:flex items-center gap-3.5">
            <div className="w-[1px] h-9 bg-white/20" />
            <div className="flex flex-col justify-center">
              {settings.greeting && (
                <span className="text-[15px] lg:text-[17px] font-medium text-white leading-tight drop-shadow-sm">
                  {greeting}
                </span>
              )}
              {settings.date && (
                <span className="text-[10px] lg:text-[11px] font-medium tracking-[0.14em] text-white/75 mt-0.5">
                  {dateLine}
                </span>
              )}
            </div>
          </div>
        )}

        {settings.sunArc && weather && !compactHeader && (
          <SunArc sunrise={weather.sunrise} sunset={weather.sunset} />
        )}
      </div>

      {/* Center: Floating Glass Navigation Pill */}
      <nav
        aria-label="Primary sections"
        className="flex items-center gap-0.5 px-1.5 py-1 backdrop-blur-md transition-all duration-300 max-w-full overflow-x-auto no-scrollbar"
        style={{
          backgroundColor: 'rgba(0, 0, 0, 0.38)',
          border: `1px solid ${theme.panelBorder}`,
          borderRadius: '9999px',
        }}
      >
        {/* Profile Avatar */}
        <button
          type="button"
          onClick={onOpenProfiles}
          title={`Profile: ${profile.name}`}
          className="w-8 h-8 rounded-full overflow-hidden border border-white/25 hover:border-white focus:outline-none focus:ring-2 focus:ring-[#5AA9FF] transition-transform hover:scale-105 mr-0.5 shrink-0"
        >
          <img src={profile.avatar} alt={profile.name} className="w-full h-full object-cover" />
        </button>

        {/* Search Button */}
        <button
          type="button"
          onClick={onOpenSearch}
          title="Search titles & apps (/)"
          className="w-8 h-8 rounded-full flex items-center justify-center text-white/85 hover:text-white hover:bg-white/15 focus:outline-none focus:ring-2 focus:ring-[#5AA9FF] transition shrink-0"
        >
          <Search className="w-4 h-4" />
        </button>

        {/* Nav Tabs */}
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`h-8 px-3 rounded-full text-[12.5px] font-medium whitespace-nowrap transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[#5AA9FF] shrink-0 ${
                isActive
                  ? 'bg-white text-[#080C12] shadow-sm font-semibold'
                  : 'text-white/85 hover:text-white hover:bg-white/15'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Right: Weather Chip + Scenery Quick Trigger */}
      <div className="flex items-center gap-2.5 justify-end relative shrink-0">
        {settings.weather && weather ? (
          <div
            className="relative"
            onMouseEnter={() => settings.forecast && setForecastOpen(true)}
            onMouseLeave={() => setForecastOpen(false)}
          >
            <button
              type="button"
              onClick={() =>
                settings.forecast ? setForecastOpen((v) => !v) : onOpenWeatherCity()
              }
              className="flex items-center gap-2.5 px-3.5 py-1.5 backdrop-blur-md transition hover:bg-white/15 focus:outline-none focus:ring-2 focus:ring-[#5AA9FF]"
              style={{
                backgroundColor: 'rgba(8, 12, 18, 0.42)',
                border: `1px solid ${theme.panelBorder}`,
                borderRadius: '22px',
              }}
            >
              <span className="text-xl leading-none" role="img" aria-label={weather.condition}>
                {weather.icon}
              </span>
              <span className="text-[19px] font-medium text-white leading-none tabular-nums">
                {formatTemp(weather.temperature, settings.units)}
              </span>
              <div className="hidden md:flex flex-col items-start text-left leading-tight pl-0.5">
                <span className="text-[11px] font-medium text-white">{weather.condition}</span>
                <span className="text-[10px] text-white/70 max-w-[110px] truncate">
                  {weather.place}
                </span>
              </div>
            </button>

            {/* Expandable Forecast Card (up to 7 days) */}
            {forecastOpen && settings.forecast && (
              <div
                className="absolute right-0 mt-2 w-80 p-4 rounded-2xl backdrop-blur-xl shadow-2xl z-50 border border-white/15"
                style={{ backgroundColor: 'rgba(12, 18, 26, 0.94)' }}
              >
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <p className="text-sm font-semibold text-white">{weather.place}</p>
                    <p className="text-xs text-white/65">
                      Sensação {formatTemp(weather.feelsLike, settings.units)} · {weather.condition}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setForecastOpen(false);
                      onOpenWeatherCity();
                    }}
                    className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white/90 transition"
                  >
                    Trocar cidade
                  </button>
                </div>

                <div className="flex items-center gap-4 text-[11px] text-white/70 pb-3 mb-3 border-b border-white/10">
                  <span className="flex items-center gap-1">
                    <Droplets className="w-3.5 h-3.5 text-sky-300" />
                    {weather.humidity}% umidade
                  </span>
                  <span className="flex items-center gap-1">
                    <Wind className="w-3.5 h-3.5 text-sky-200" />
                    {weather.windKmh} km/h
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {weather.days.slice(0, 6).map((d) => (
                    <div
                      key={d.name}
                      className="flex flex-col items-center py-2 px-1.5 rounded-xl bg-white/5"
                    >
                      <span className="text-[11px] font-medium text-white/75 capitalize">{d.name}</span>
                      <span className="text-lg my-0.5">{d.icon}</span>
                      <div className="text-xs font-medium text-white tabular-nums">
                        {formatTemp(d.high, settings.units)}{' '}
                        <span className="text-white/50">{formatTemp(d.low, settings.units)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={onTriggerScenery}
            title="Scenery Mode"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs text-white/80 hover:text-white bg-black/35 border border-white/15 backdrop-blur-md transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Scenery</span>
          </button>
        )}
      </div>
    </header>
  );
};
