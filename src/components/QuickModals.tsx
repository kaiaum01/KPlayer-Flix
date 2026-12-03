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
  { id: 'flix', label: 'Tela Inicial Flix Launcher', detail: 'Ativo · 4K HDR 60Hz' },
  { id: 'hdmi1', label: 'HDMI 1 · Videogame', detail: 'VRR · Modo Jogo pronto' },
  { id: 'hdmi2', label: 'HDMI 2 · Soundbar (eARC)', detail: 'Passagem Dolby Atmos' },
  { id: 'hdmi3', label: 'HDMI 3 · Apple TV / TV Box', detail: 'Em espera' },
  { id: 'cast', label: 'Receptor Google Cast', detail: 'Pronto na rede local' },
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
        {/* QUEM ESTÁ ASSISTINDO / PERFIS */}
        {activeModal === 'profiles' && (
          <div>
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="text-lg font-semibold text-white">Quem está assistindo?</h2>
                <p className="text-xs text-white/55">Escolha um perfil ou personalize seu avatar</p>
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
                  Trocar avatar de {activeProfile.name}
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
                      <img src={src} alt="Opção de avatar" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setEditingAvatars(false)}
                  className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/18 text-xs font-medium text-white"
                >
                  Voltar aos perfis
                </button>
              </div>
            )}
          </div>
        )}

        {/* ENTRADAS DA TV */}
        {activeModal === 'inputs' && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <Tv className="w-5 h-5 text-sky-300" />
                <h2 className="text-lg font-semibold text-white">Entradas da TV</h2>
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

        {/* REDE */}
        {activeModal === 'network' && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <Wifi className="w-5 h-5 text-emerald-300" />
                <h2 className="text-lg font-semibold text-white">Rede</h2>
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
                  <p className="font-semibold text-white">Conexão</p>
                  <p className="text-xs text-white/60 mt-0.5">
                    {typeof navigator !== 'undefined' && navigator.onLine
                      ? 'Online · Conectado ao catálogo IPTV, Cinemeta, Clima e Vídeos Aéreos'
                      : 'Offline · Exibindo conteúdo em cache'}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-semibold">
                  {typeof navigator !== 'undefined' && navigator.onLine ? 'Online' : 'Offline'}
                </span>
              </div>
              <div className="p-4 rounded-2xl bg-white/6 border border-white/10 text-xs text-white/70 space-y-1">
                <p className="font-semibold text-white text-sm mb-1">Privacidade</p>
                <p>O Flix Launcher não tem anúncios, rastreamento nem telemetria.</p>
                <p>As requisições vão apenas para os serviços ativos: IPTV, Cinemeta/addons, Open-Meteo, papéis de parede e trailers do YouTube.</p>
              </div>
            </div>
          </div>
        )}

        {/* ATALHOS DO CONTROLE E TECLADO */}
        {activeModal === 'system' && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <Keyboard className="w-5 h-5 text-sky-300" />
                <h2 className="text-lg font-semibold text-white">Atalhos do Controle e Teclado</h2>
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
                ['1 – 9', 'Alternar abas (Início, Filmes, Séries, TV, Rádio, Esportes, Notícias, Casa Smart, Apps)'],
                ['/', 'Busca global de filmes, séries e apps'],
                ['S', 'Abrir Configurações do Flix Launcher'],
                ['F', 'Entrar no Modo Paisagem (Descanso de tela)'],
                ['Botão direito', 'Opções extras em apps, pôsteres ou canais'],
                ['Esc / Voltar', 'Fechar janelas ou sair do Modo Paisagem'],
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
              <span>Flix Launcher v0.0.2 · 100% PT-BR com verificação no catálogo IPTV e auto-update GitHub.</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
