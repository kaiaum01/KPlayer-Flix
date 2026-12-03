import React, { useState } from 'react';
import {
  Grid2x2,
  LogIn,
  Wifi,
  SlidersHorizontal,
  Settings,
  ArrowLeft,
  ArrowRight,
  PinOff,
  ExternalLink,
} from 'lucide-react';
import type { FlixSettings, ThemeTokens, TvApp } from '../types/flix';
import { APP_CATEGORY_LABELS } from '../data/defaults';
import { AppIconArt } from './AppIconArt';

interface AppsDockProps {
  apps: TvApp[];
  settings: FlixSettings;
  theme: ThemeTokens;
  selectedAppId: string | null;
  onSelectApp: (appId: string) => void;
  onLaunchApp: (app: TvApp) => void;
  onMoveFavourite: (appId: string, delta: -1 | 1) => void;
  onUnpinFavourite: (appId: string) => void;
  onOpenAllApps: () => void;
  onOpenInputs: () => void;
  onOpenNetwork: () => void;
  onOpenFlixSettings: () => void;
  onOpenSystemInfo: () => void;
}

export const AppsDock: React.FC<AppsDockProps> = ({
  apps,
  settings,
  theme,
  selectedAppId,
  onSelectApp,
  onLaunchApp,
  onMoveFavourite,
  onUnpinFavourite,
  onOpenAllApps,
  onOpenInputs,
  onOpenNetwork,
  onOpenFlixSettings,
  onOpenSystemInfo,
}) => {
  const [contextAppId, setContextAppId] = useState<string | null>(null);

  const isBanner = settings.iconShape === 'banner';
  const dimSize =
    settings.iconSize === 'small' ? 56 : settings.iconSize === 'large' ? 76 : 66;
  const tileWidth = isBanner ? Math.round(dimSize * 2.15) : dimSize;
  const tileHeight = dimSize;

  const borderRadius =
    settings.iconShape === 'circle'
      ? '9999px'
      : settings.iconShape === 'squircle'
      ? '26%'
      : settings.iconShape === 'rounded'
      ? '16px'
      : '14px';

  const motionClass =
    settings.motion === 'none'
      ? ''
      : settings.motion === 'smooth'
      ? 'transition-all duration-200 ease-out'
      : 'transition-all duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)]';

  const contextApp = apps.find((a) => a.id === contextAppId) || null;

  return (
    <section className="px-7 lg:px-11 pt-2 pb-1 relative z-20">
      {/* Glass Dock matching glass_dock.xml */}
      <div
        className="w-full flex items-center justify-between gap-4 px-5 py-3 backdrop-blur-md transition-all duration-300"
        style={{
          backgroundColor: theme.panelBg,
          border: `1px solid ${theme.panelBorder}`,
          borderRadius: `${theme.radiusPx}px`,
        }}
      >
        {/* Favourite Apps Row */}
        <div className="flex items-center gap-4 lg:gap-5 overflow-x-auto no-scrollbar py-1.5 px-1">
          {apps.map((app) => {
            const isSelected = selectedAppId === app.id;
            const showLabel =
              settings.labels === 'always' ||
              (settings.labels === 'focus' && isSelected);

            return (
              <div key={app.id} className="relative flex flex-col items-center shrink-0">
                <button
                  type="button"
                  onMouseEnter={() => onSelectApp(app.id)}
                  onFocus={() => onSelectApp(app.id)}
                  onClick={() => onLaunchApp(app)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setContextAppId((prev) => (prev === app.id ? null : app.id));
                  }}
                  title={`${app.name} — Botão direito para opções`}
                  className={`relative flex items-center justify-center overflow-hidden focus:outline-none ${motionClass} ${
                    isSelected && settings.motion !== 'none' ? 'scale-[1.08]' : 'scale-100'
                  }`}
                  style={{
                    width: `${tileWidth}px`,
                    height: `${tileHeight}px`,
                    borderRadius,
                    boxShadow: isSelected
                      ? settings.glow
                        ? `0 0 0 2.5px #FFFFFF, 0 0 26px 4px ${app.color}AA, 0 10px 24px rgba(0,0,0,0.45)`
                        : `0 0 0 2.5px #FFFFFF, 0 10px 22px rgba(0,0,0,0.45)`
                      : '0 6px 16px rgba(0,0,0,0.35)',
                  }}
                >
                  <AppIconArt app={app} wide={isBanner} />
                </button>

                {settings.labels !== 'never' && (
                  <span
                    className={`mt-1.5 text-[11px] font-medium tracking-tight max-w-[90px] truncate transition-opacity duration-150 ${
                      showLabel
                        ? isSelected
                          ? 'text-white opacity-100'
                          : 'text-white/75 opacity-95'
                        : 'opacity-0'
                    }`}
                  >
                    {app.name}
                  </span>
                )}
              </div>
            );
          })}

          {/* All Apps Tile */}
          {settings.allAppsTile && (
            <div className="flex flex-col items-center shrink-0">
              <button
                type="button"
                onMouseEnter={() => onSelectApp('__all_apps__')}
                onFocus={() => onSelectApp('__all_apps__')}
                onClick={onOpenAllApps}
                className={`flex items-center justify-center bg-[#232A36]/80 hover:bg-[#2F3848] border border-white/15 focus:outline-none ${motionClass} ${
                  selectedAppId === '__all_apps__' && settings.motion !== 'none'
                    ? 'scale-[1.08]'
                    : 'scale-100'
                }`}
                style={{
                  width: `${tileWidth}px`,
                  height: `${tileHeight}px`,
                  borderRadius,
                  boxShadow:
                    selectedAppId === '__all_apps__'
                      ? `0 0 0 2.5px #FFFFFF, 0 0 20px ${theme.focus}66`
                      : '0 6px 14px rgba(0,0,0,0.32)',
                }}
              >
                <Grid2x2 className="w-7 h-7 text-white/95" />
                {isBanner && (
                  <span className="ml-2 text-sm font-semibold text-white">Todos os apps</span>
                )}
              </button>
              {settings.labels !== 'never' && (
                <span
                  className={`mt-1.5 text-[11px] font-medium transition-opacity duration-150 ${
                    settings.labels === 'always' || selectedAppId === '__all_apps__'
                      ? 'text-white/80 opacity-100'
                      : 'opacity-0'
                  }`}
                >
                  Todos os apps
                </span>
              )}
            </div>
          )}
        </div>

        {/* Right: 4 Circular Quick Buttons matching activity_main.xml */}
        <div className="hidden md:flex items-center gap-2.5 shrink-0 pl-2">
          <button
            type="button"
            onClick={onOpenInputs}
            title="Entradas da TV (HDMI / Fontes)"
            className="w-10 h-10 rounded-full flex items-center justify-center bg-white/15 hover:bg-white/28 text-white/90 hover:text-white border border-white/15 transition hover:scale-105 focus:outline-none focus:ring-2 focus:ring-[#5AA9FF]"
          >
            <LogIn className="w-[18px] h-[18px]" />
          </button>
          <button
            type="button"
            onClick={onOpenNetwork}
            title="Rede e Controle"
            className="w-10 h-10 rounded-full flex items-center justify-center bg-white/15 hover:bg-white/28 text-white/90 hover:text-white border border-white/15 transition hover:scale-105 focus:outline-none focus:ring-2 focus:ring-[#5AA9FF]"
          >
            <Wifi className="w-[18px] h-[18px]" />
          </button>
          <button
            type="button"
            onClick={onOpenFlixSettings}
            title="Configurações do Flix Launcher (S)"
            className="w-10 h-10 rounded-full flex items-center justify-center bg-white/15 hover:bg-white/28 text-white/90 hover:text-white border border-white/15 transition hover:scale-105 focus:outline-none focus:ring-2 focus:ring-[#5AA9FF]"
          >
            <SlidersHorizontal className="w-[18px] h-[18px]" />
          </button>
          <button
            type="button"
            onClick={onOpenSystemInfo}
            title="Sistema e Atalhos de Teclado"
            className="w-10 h-10 rounded-full flex items-center justify-center bg-white/15 hover:bg-white/28 text-white/90 hover:text-white border border-white/15 transition hover:scale-105 focus:outline-none focus:ring-2 focus:ring-[#5AA9FF]"
          >
            <Settings className="w-[18px] h-[18px]" />
          </button>
        </div>
      </div>

      {/* App Context Menu (Hold OK / Right-click options) */}
      {contextApp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm"
          onClick={() => setContextAppId(null)}
        >
          <div
            className="w-72 rounded-2xl p-3 border border-white/15 shadow-2xl"
            style={{ backgroundColor: 'rgba(14, 20, 28, 0.96)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-3 py-2 border-b border-white/10 mb-1.5">
              <p className="text-sm font-semibold text-white">{contextApp.name}</p>
              <p className="text-[11px] text-white/60">
                {APP_CATEGORY_LABELS[contextApp.category] || contextApp.category} · Opções da barra
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onLaunchApp(contextApp);
                setContextAppId(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-white hover:bg-white/12 transition"
            >
              <ExternalLink className="w-4 h-4 text-white/75" />
              Abrir {contextApp.name}
            </button>
            <button
              type="button"
              onClick={() => onMoveFavourite(contextApp.id, -1)}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-white hover:bg-white/12 transition"
            >
              <ArrowLeft className="w-4 h-4 text-white/75" />
              Mover para a esquerda
            </button>
            <button
              type="button"
              onClick={() => onMoveFavourite(contextApp.id, 1)}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-white hover:bg-white/12 transition"
            >
              <ArrowRight className="w-4 h-4 text-white/75" />
              Mover para a direita
            </button>
            <button
              type="button"
              onClick={() => {
                onUnpinFavourite(contextApp.id);
                setContextAppId(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-rose-300 hover:bg-rose-500/15 transition"
            >
              <PinOff className="w-4 h-4" />
              Remover dos favoritos
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
