import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Trophy, RefreshCw, Star, X, Loader2, MapPin, Shield } from 'lucide-react';
import type { FootballMatch, ThemeTokens } from '../types/flix';

interface SportsViewProps {
  theme: ThemeTokens;
  favoriteTeam: string;
  onSetFavoriteTeam: (team: string) => void;
}

interface MatchDetail {
  venue: string | null;
  attendance: number | null;
  officials: string[];
  keyEvents: Array<{
    clock: string;
    type: string;
    text: string;
    team: string;
    scoringPlay: boolean;
  }>;
  boxTeams: Array<{
    name: string;
    logo: string | null;
    stats: Array<{ label: string; value: string }>;
  }>;
}

export const SportsView: React.FC<SportsViewProps> = ({
  theme,
  favoriteTeam,
  onSetFavoriteTeam,
}) => {
  const [region, setRegion] = useState<'all' | 'br' | 'eu'>('all');
  const [onlyFav, setOnlyFav] = useState(false);
  const [matches, setMatches] = useState<FootballMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [favInput, setFavInput] = useState(favoriteTeam);

  const [selectedMatch, setSelectedMatch] = useState<FootballMatch | null>(null);
  const [detail, setDetail] = useState<MatchDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadMatches = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/football?region=${region}`);
      const data = await res.json();
      setMatches(data?.matches || []);
    } catch {
      setMatches([]);
    } finally {
      setLoading(false);
    }
  }, [region]);

  useEffect(() => {
    loadMatches();
    const id = window.setInterval(loadMatches, 90_000);
    return () => window.clearInterval(id);
  }, [loadMatches]);

  const openMatchDetails = async (m: FootballMatch) => {
    setSelectedMatch(m);
    setDetail(null);
    setDetailLoading(true);
    try {
      const res = await fetch(
        `/api/football/match?league=${encodeURIComponent(m.leagueSlug)}&eventId=${encodeURIComponent(m.id)}`
      );
      if (res.ok) setDetail(await res.json());
    } catch {
      // Handled gracefully
    } finally {
      setDetailLoading(false);
    }
  };

  const filtered = useMemo(() => {
    if (!onlyFav || !favoriteTeam.trim()) return matches;
    const needle = favoriteTeam.trim().toLowerCase();
    return matches.filter(
      (m) =>
        m.home.name.toLowerCase().includes(needle) ||
        m.away.name.toLowerCase().includes(needle)
    );
  }, [matches, onlyFav, favoriteTeam]);

  const groupedByLeague = useMemo(() => {
    const map = new Map<string, FootballMatch[]>();
    for (const m of filtered) {
      const arr = map.get(m.leagueName) || [];
      arr.push(m);
      map.set(m.leagueName, arr);
    }
    return Array.from(map.entries());
  }, [filtered]);

  return (
    <div className="flex-1 overflow-y-auto no-scrollbar px-7 lg:px-11 pt-3 pb-20">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <Trophy className="w-6 h-6 text-amber-400" />
            Placar da Bola
          </h1>
          <p className="text-xs text-white/60 mt-0.5">
            Placar ao vivo ESPN · Brasil, América do Sul e Europa
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-black/45 p-1 rounded-full border border-white/12 text-xs">
            {(
              [
                ['all', 'Todas'],
                ['br', 'Brasil & Sul-América'],
                ['eu', 'Europa'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setRegion(id)}
                className={`px-3 py-1 rounded-full font-medium transition ${
                  region === id
                    ? 'bg-white text-[#080C12] font-semibold'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSetFavoriteTeam(favInput.trim());
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="text"
              value={favInput}
              onChange={(e) => setFavInput(e.target.value)}
              onBlur={() => onSetFavoriteTeam(favInput.trim())}
              placeholder="Time favorito..."
              className="w-36 px-3 py-1.5 rounded-full bg-black/45 border border-white/15 text-xs text-white placeholder-white/45 focus:outline-none focus:ring-2 focus:ring-[#5AA9FF]"
            />
            {favoriteTeam && (
              <button
                type="button"
                onClick={() => setOnlyFav((v) => !v)}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                  onlyFav
                    ? 'bg-amber-400 text-black border-amber-400 font-semibold'
                    : 'bg-black/45 text-amber-300 border-amber-400/30 hover:bg-amber-400/15'
                }`}
              >
                <Star className="w-3.5 h-3.5 fill-current" />
                {favoriteTeam}
              </button>
            )}
          </form>

          <button
            type="button"
            onClick={loadMatches}
            title="Atualizar placar"
            className="p-2 rounded-full bg-black/45 border border-white/15 text-white/80 hover:bg-white/15 transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Matches by League */}
      {loading && matches.length === 0 ? (
        <div className="py-16 flex items-center justify-center gap-2 text-sm text-white/60">
          <Loader2 className="w-5 h-5 animate-spin text-amber-400" />
          Carregando rodadas ao vivo...
        </div>
      ) : groupedByLeague.length === 0 ? (
        <div className="py-16 text-center text-sm text-white/55">
          Nenhuma partida encontrada para este filtro hoje.
        </div>
      ) : (
        <div className="space-y-6">
          {groupedByLeague.map(([leagueName, leagueMatches]) => (
            <section key={leagueName}>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-white/75 mb-3">
                {leagueName}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {leagueMatches.map((m) => {
                  const isLive = m.state === 'in';
                  const isFavMatch =
                    Boolean(favoriteTeam) &&
                    (m.home.name.toLowerCase().includes(favoriteTeam.toLowerCase()) ||
                      m.away.name.toLowerCase().includes(favoriteTeam.toLowerCase()));
                  const kickoff = m.date
                    ? new Date(m.date).toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '';

                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => openMatchDetails(m)}
                      className={`w-full text-left p-4 rounded-2xl border backdrop-blur-md transition hover:scale-[1.01] hover:bg-white/12 focus:outline-none focus:ring-2 focus:ring-[#5AA9FF] ${
                        isFavMatch ? 'ring-1 ring-amber-400/50' : ''
                      }`}
                      style={{
                        backgroundColor: theme.panelBg,
                        borderColor: theme.panelBorder,
                      }}
                    >
                      <div className="flex items-center justify-between text-[11px] mb-3">
                        <span
                          className={`inline-flex items-center gap-1.5 font-semibold ${
                            isLive
                              ? 'text-rose-400'
                              : m.state === 'post'
                              ? 'text-white/55'
                              : 'text-sky-300'
                          }`}
                        >
                          {isLive && (
                            <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                          )}
                          {m.statusText || kickoff}
                        </span>
                        {m.venue && (
                          <span className="text-white/45 truncate max-w-[160px]">{m.venue}</span>
                        )}
                      </div>

                      <div className="space-y-2">
                        {[m.home, m.away].map((team, i) => (
                          <div key={i} className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              {team.logo ? (
                                <img
                                  src={team.logo}
                                  alt=""
                                  className="w-6 h-6 object-contain shrink-0"
                                />
                              ) : (
                                <Shield className="w-5 h-5 text-white/35 shrink-0" />
                              )}
                              <span className="text-sm font-semibold text-white truncate">
                                {team.name}
                              </span>
                            </div>
                            <span className="text-lg font-bold text-white tabular-nums">
                              {m.state === 'pre' ? '–' : team.score}
                            </span>
                          </div>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Match Details Modal */}
      {selectedMatch && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
          onClick={() => setSelectedMatch(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[86vh] overflow-y-auto no-scrollbar rounded-3xl p-6 border border-white/15 bg-[#0B1018] shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                {selectedMatch.leagueName} · {selectedMatch.statusText}
              </span>
              <button
                type="button"
                onClick={() => setSelectedMatch(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Score Banner */}
            <div className="grid grid-cols-3 items-center text-center py-4 px-3 rounded-2xl bg-white/5 border border-white/10">
              <div className="flex flex-col items-center gap-1.5">
                {selectedMatch.home.logo && (
                  <img src={selectedMatch.home.logo} alt="" className="w-12 h-12 object-contain" />
                )}
                <p className="text-sm font-semibold text-white">{selectedMatch.home.name}</p>
              </div>
              <div className="text-3xl sm:text-4xl font-black text-white tabular-nums">
                {selectedMatch.state === 'pre'
                  ? 'VS'
                  : `${selectedMatch.home.score} – ${selectedMatch.away.score}`}
              </div>
              <div className="flex flex-col items-center gap-1.5">
                {selectedMatch.away.logo && (
                  <img src={selectedMatch.away.logo} alt="" className="w-12 h-12 object-contain" />
                )}
                <p className="text-sm font-semibold text-white">{selectedMatch.away.name}</p>
              </div>
            </div>

            {detailLoading ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-white/60">
                <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                Buscando estatísticas e lances...
              </div>
            ) : (
              <>
                {(detail?.venue || detail?.officials?.length) && (
                  <div className="flex flex-wrap items-center gap-4 text-xs text-white/65">
                    {detail.venue && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-sky-300" />
                        {detail.venue}
                      </span>
                    )}
                    {detail.officials.length > 0 && (
                      <span>Árbitro: {detail.officials[0]}</span>
                    )}
                  </div>
                )}

                {detail?.keyEvents && detail.keyEvents.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-white/60">
                      Principais Lances
                    </h3>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto no-scrollbar">
                      {detail.keyEvents.map((ev, idx) => (
                        <div
                          key={idx}
                          className={`flex items-start gap-3 px-3 py-2 rounded-xl text-xs ${
                            ev.scoringPlay
                              ? 'bg-emerald-500/15 border border-emerald-400/25 text-emerald-100'
                              : 'bg-white/5 text-white/80'
                          }`}
                        >
                          <span className="font-mono font-bold text-white shrink-0 w-10">
                            {ev.clock}
                          </span>
                          <span className="flex-1">{ev.text || ev.type}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {detail?.boxTeams && detail.boxTeams.length === 2 && detail.boxTeams[0].stats.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-white/60">
                      Estatísticas
                    </h3>
                    <div className="space-y-1.5">
                      {detail.boxTeams[0].stats.map((st, idx) => {
                        const awayVal = detail.boxTeams[1].stats[idx]?.value ?? '—';
                        return (
                          <div
                            key={st.label}
                            className="grid grid-cols-3 items-center px-3 py-1.5 rounded-lg bg-white/5 text-xs"
                          >
                            <span className="font-semibold text-white tabular-nums">{st.value}</span>
                            <span className="text-center text-white/55">{st.label}</span>
                            <span className="text-right font-semibold text-white tabular-nums">
                              {awayVal}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
