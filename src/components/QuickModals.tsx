import React, { useState } from 'react';
import { X, Tv, Wifi, Keyboard, Check, Sparkles } from 'lucide-react';
import { AVATAR_LIST } from '../data/defaults';
import type { UserProfile } from '../types/flix';

export type QuickModalKind = 'profiles' | 'inputs' | 'network' | 'system' | null;

interface QuickModalsProps {
  activeModal: QuickModalKind;
  profiles: UserProfile[];
  activeProfileId: string;
  onSelectProfile: (id: string) => void;
  onUpdateAvatar: (profileId: string, avatar: string) => void;
  onClose: () => void;
}

const INPUT_SOURCES = [
  { id: 'flix', label: 'Flix Launcher Home', detail: 'Active · 4K HDR 60Hz' },
  { id: 'hdmi1', label: 'HDMI 1 · Gaming Console', detail: 'VRR · ALLM Ready' },
  { id: 'hdmi2', label: 'HDMI 2 · Soundbar (eARC)', detail: 'Dolby Atmos Pass-through' },
  { id: 'hdmi3', label: 'HDMI 3 · Apple TV / Shield', detail: 'Standby' },
  { id: 'cast', label: 'Google Cast Receiver', detail: 'Ready on local network' },
];

export const QuickModals: React.FC<QuickModalsProps> = ({
  activeModal,
  profiles,
  activeProfileId,
  onSelectProfile,
  onUpdateAvatar,
  onClose,
}) => {
  const [selectedInput, setSelectedInput] = useState('flix');
  const [editingAvatars, setEditingAvatars] = useState(false);

  if (!activeModal) return null;

  const activeProfile = profiles.find((p) => p.id === activeProfileId) || profiles[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl p-6 border border-white/15 shadow-2xl"
        style={{ backgroundColor: 'rgba(14, 20, 28, 0.96)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* WHO'S WATCHING / PROFILE PICKER */}
        {activeModal === 'profiles' && (
          <div>
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="text-lg font-semibold text-white">Who’s watching?</h2>
                <p className="text-xs text-white/55">Pick a profile or customise your avatar</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!editingAvatars ? (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-5">
                  {profiles.map((p) => {
                    const isCurrent = p.id === activeProfileId;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          onSelectProfile(p.id);
                          onClose();
                        }}
                        className="flex flex-col items-center group focus:outline-none"
                      >
                        <div
                          className={`w-20 h-20 rounded-full overflow-hidden transition-transform group-hover:scale-105 ${
                            isCurrent
                              ? 'ring-2 ring-white shadow-[0_0_20px_rgba(90,169,255,0.55)]'
                              : 'opacity-80 group-hover:opacity-100'
                          }`}
                        >
                          <img src={p.avatar} alt={p.name} className="w-full h-full object-cover" />
                        </div>
                        <span className="mt-2 text-xs font-medium text-white">{p.name}</span>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => setEditingAvatars(true)}
                  className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/18 text-xs font-medium text-white transition"
                >
                  Change avatar for {activeProfile.name}
                </button>
              </>
            ) : (
              <div>
                <div className="grid grid-cols-4 gap-3 mb-4 max-h-64 overflow-y-auto no-scrollbar p-1">
                  {AVATAR_LIST.map((src) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() => {
                        onUpdateAvatar(activeProfile.id, src);
                        setEditingAvatars(false);
                      }}
                      className={`rounded-full overflow-hidden aspect-square transition hover:scale-105 ${
                        activeProfile.avatar === src ? 'ring-2 ring-white' : 'opacity-85 hover:opacity-100'
                      }`}
                    >
                      <img src={src} alt="Avatar choice" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setEditingAvatars(false)}
                  className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/18 text-xs font-medium text-white"
                >
                  Back to profiles
                </button>
              </div>
            )}
          </div>
        )}

        {/* TV INPUTS */}
        {activeModal === 'inputs' && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <Tv className="w-5 h-5 text-sky-300" />
                <h2 className="text-lg font-semibold text-white">Inputs</h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2">
              {INPUT_SOURCES.map((src) => {
                const active = selectedInput === src.id;
                return (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => setSelectedInput(src.id)}
                    className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border transition text-left ${
                      active
                        ? 'bg-white text-[#080C12] border-white'
                        : 'bg-white/5 hover:bg-white/12 text-white border-white/10'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-semibold">{src.label}</p>
                      <p className={`text-[11px] ${active ? 'text-black/65' : 'text-white/55'}`}>
                        {src.detail}
                      </p>
                    </div>
                    {active && <Check className="w-4 h-4" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* NETWORK */}
        {activeModal === 'network' && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <Wifi className="w-5 h-5 text-emerald-300" />
                <h2 className="text-lg font-semibold text-white">Network</h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-sm">
              <div className="p-4 rounded-2xl bg-white/6 border border-white/10 flex items-center justify-between">
                <div>
                  <p className="font-semibold text-white">Connection</p>
                  <p className="text-xs text-white/60 mt-0.5">
                    {typeof navigator !== 'undefined' && navigator.onLine
                      ? 'Online · Connected to Cinemeta, Open-Meteo & Aerial feeds'
                      : 'Offline · Showing cached content'}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-semibold">
                  {typeof navigator !== 'undefined' && navigator.onLine ? 'Online' : 'Offline'}
                </span>
              </div>
              <div className="p-4 rounded-2xl bg-white/6 border border-white/10 text-xs text-white/70 space-y-1">
                <p className="font-semibold text-white text-sm mb-1">Privacy</p>
                <p>Flix Launcher has no ads, no analytics, and no telemetry.</p>
                <p>Requests go only to the services you enable: Cinemeta/addons, Open-Meteo, Bing archive, Aerial Views, and YouTube trailers.</p>
              </div>
            </div>
          </div>
        )}

        {/* SYSTEM & REMOTE SHORTCUTS */}
        {activeModal === 'system' && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <Keyboard className="w-5 h-5 text-sky-300" />
                <h2 className="text-lg font-semibold text-white">Remote & Keyboard Shortcuts</h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {[
                ['1 – 9', 'Alternar abas (Início, Filmes, Séries, TV, Rádio, Esportes, Notícias, Smart, Apps)'],
                ['/', 'Busca global de títulos e apps'],
                ['S', 'Abrir Configurações do Flix Launcher'],
                ['F', 'Entrar no Modo Paisagem (Descanso de tela)'],
                ['Botão direito', 'Opções extras em apps, pôsteres ou canais'],
                ['Esc', 'Fechar janelas ou sair do Modo Paisagem'],
              ].map(([key, desc]) => (
                <div
                  key={key}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white/6 border border-white/8"
                >
                  <span className="text-white/80">{desc}</span>
                  <kbd className="px-2 py-0.5 rounded-md bg-white/15 text-white font-mono text-[11px]">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center gap-2 text-[11px] text-white/50">
              <Sparkles className="w-3.5 h-3.5 text-sky-300" />
              <span>Flix Launcher v0.0.1 · Integrado com recursos KPlayer TV e auto-update GitHub.</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
