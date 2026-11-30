import React, { useEffect, useMemo, useState } from 'react';
import { EyeOff, Play, Radio, Tv2 } from 'lucide-react';
import type { LiveChannel, ThemeTokens } from '../types/flix';

interface LiveTvViewProps {
  channels: LiveChannel[];
  recentIds: string[];
  hiddenIds: string[];
  theme: ThemeTokens;
  onFocusChannel: (channel: LiveChannel) => void;
  onWatchChannel: (channel: LiveChannel) => void;
  onHideChannel: (channelId: string) => void;
  onOpenPlaylistSettings: () => void;
}

function formatClockRange(startOffsetMin: number, durationMin: number) {
  const now = new Date();
  const start = new Date(now.getTime() - startOffsetMin * 60_000);
  const end = new Date(start.getTime() + durationMin * 60_000);
  const fmt = (d: Date) =>
    d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  const minsLeft = Math.max(1, Math.round((end.getTime() - now.getTime()) / 60_000));
  const pct = Math.min(96, Math.max(6, Math.round((startOffsetMin / Math.max(1, durationMin)) * 100)));
  return {
    range: `${fmt(start)} – ${fmt(end)}`,
    nextTime: fmt(end),
    minsLeft,
    pct,
  };
}

export const LiveTvView: React.FC<LiveTvViewProps> = ({
  channels,
  recentIds,
  hiddenIds,
  theme,
  onFocusChannel,
  onWatchChannel,
  onHideChannel,
  onOpenPlaylistSettings,
}) => {
  const visibleChannels = useMemo(
    () => channels.filter((c) => !hiddenIds.includes(c.id)),
    [channels, hiddenIds]
  );

  const [focusedId, setFocusedId] = useState<string>(
    visibleChannels[0]?.id || ''
  );
  const [contextCh, setContextCh] = useState<LiveChannel | null>(null);
  const [watchingCh, setWatchingCh] = useState<LiveChannel | null>(null);

  const activeChannel =
    visibleChannels.find((c) => c.id === focusedId) || visibleChannels[0] || null;

  useEffect(() => {
    if (activeChannel) onFocusChannel(activeChannel);
  }, [activeChannel, onFocusChannel]);

  const grouped = useMemo(() => {
    const groups: Array<{ title: string; items: LiveChannel[] }> = [];
    const recents = recentIds
      .map((id) => visibleChannels.find((c) => c.id === id))
      .filter((c): c is LiveChannel => Boolean(c));

    if (recents.length > 0) {
      groups.push({ title: 'Recently watched', items: recents });
    }

    const byGroup = new Map<string, LiveChannel[]>();
    for (const ch of visibleChannels) {
      const list = byGroup.get(ch.group) || [];
      list.push(ch);
      byGroup.set(ch.group, list);
    }

    for (const [groupName, items] of byGroup.entries()) {
      groups.push({ title: groupName, items });
    }
    return groups;
  }, [visibleChannels, recentIds]);

  const epg = activeChannel
    ? formatClockRange(activeChannel.startOffsetMin, activeChannel.durationMin)
    : null;

  return (
    <div className="flex-1 overflow-y-auto no-scrollbar pb-14">
      {/* Top Hero: LIVE badge + Channel info + Now & Next progress bar (matching tv.webp) */}
      {activeChannel && epg && (
        <section className="px-7 lg:px-11 pt-4 pb-6">
          <div className="flex items-center gap-3 mb-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#E50914] text-white text-[11px] font-bold tracking-wider uppercase shadow">
              <Radio className="w-3 h-3 animate-pulse" />
              LIVE
            </span>
            <span className="text-xs font-medium text-white/85">
              CH {activeChannel.number} · {activeChannel.group} · {activeChannel.name}
            </span>
          </div>

          <h1 className="text-2xl lg:text-4xl font-bold text-white tracking-tight mb-2.5 drop-shadow">
            {activeChannel.nowTitle}
          </h1>

          <div className="flex flex-wrap items-center gap-4 text-xs lg:text-[13px] text-white/85 mb-2.5">
            <span className="tabular-nums font-medium">
              {epg.range} · {epg.minsLeft}m left
            </span>
            <div className="w-44 lg:w-56 h-[4px] rounded-full bg-white/25 overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{ width: `${epg.pct}%`, backgroundColor: theme.accent }}
              />
            </div>
            <span className="text-white/70">
              Next <span className="text-white/95 font-medium">{epg.nextTime}</span>{' '}
              {activeChannel.nextTitle}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs lg:text-sm text-white/65 max-w-2xl">
              {activeChannel.description}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onWatchChannel(activeChannel);
                  setWatchingCh(activeChannel);
                }}
                className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg bg-white text-[#080C12] font-semibold text-xs hover:bg-white/90 transition"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Watch now
              </button>
              <button
                type="button"
                onClick={onOpenPlaylistSettings}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white/12 hover:bg-white/22 text-white/90 text-xs font-medium border border-white/12 transition"
              >
                <Tv2 className="w-3.5 h-3.5" />
                M3U Playlist
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Channel Group Rows */}
      <div className="space-y-6">
        {grouped.map((group) => (
          <section key={group.title} className="px-7 lg:px-11">
            <h2 className="text-[15px] lg:text-[17px] font-semibold text-white mb-2.5">
              {group.title}
            </h2>
            <div className="flex items-start gap-4 overflow-x-auto no-scrollbar py-1.5">
              {group.items.map((ch) => {
                const isSelected = activeChannel?.id === ch.id;
                const progress = formatClockRange(ch.startOffsetMin, ch.durationMin).pct;

                return (
                  <div key={`${group.title}-${ch.id}`} className="shrink-0 w-[220px] lg:w-[244px]">
                    <button
                      type="button"
                      onMouseEnter={() => setFocusedId(ch.id)}
                      onFocus={() => setFocusedId(ch.id)}
                      onClick={() => {
                        onWatchChannel(ch);
                        setWatchingCh(ch);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setContextCh(ch);
                      }}
                      className={`relative w-full h-[126px] lg:h-[138px] rounded-xl overflow-hidden text-left transition-all duration-200 focus:outline-none ${
                        isSelected ? 'scale-[1.03]' : 'hover:scale-[1.02]'
                      }`}
                      style={{
                        background: `linear-gradient(155deg, ${ch.accentColor}44 0%, #101622 65%, #090D14 100%)`,
                        boxShadow: isSelected
                          ? '0 0 0 2.5px #FFFFFF, 0 12px 28px rgba(0,0,0,0.65)'
                          : '0 6px 18px rgba(0,0,0,0.45)',
                      }}
                    >
                      {/* Channel Logo or Clean Monogram */}
                      <div className="absolute inset-0 flex items-center justify-center pb-5">
                        {ch.logo ? (
                          <img
                            src={ch.logo}
                            alt={ch.name}
                            className="max-h-14 max-w-[120px] object-contain"
                          />
                        ) : (
                          <span className="text-3xl font-black tracking-tight text-white/90 drop-shadow">
                            {ch.shortCode}
                          </span>
                        )}
                      </div>

                      {/* Bottom Bar with Current Program & Progress */}
                      <div className="absolute bottom-0 inset-x-0 px-3 pb-2.5 pt-6 bg-gradient-to-t from-black/90 via-black/55 to-transparent">
                        <p className="text-[11px] font-medium text-white truncate">
                          {ch.nowTitle}
                        </p>
                      </div>

                      <div className="absolute bottom-0 inset-x-0 h-[3px] bg-white/20">
                        <div
                          className="h-full"
                          style={{ width: `${progress}%`, backgroundColor: theme.accent }}
                        />
                      </div>
                    </button>

                    <p
                      className={`mt-1.5 text-xs font-medium truncate ${
                        isSelected ? 'text-white' : 'text-white/75'
                      }`}
                    >
                      {ch.name}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {/* Live Watch Overlay Modal */}
      {watchingCh && (
        <div
          className="fixed inset-0 z-50 bg-black/92 backdrop-blur-md flex flex-col justify-between p-6 lg:p-10"
          onClick={() => setWatchingCh(null)}
        >
          <div className="flex items-center justify-between" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3">
              <span className="px-2.5 py-0.5 rounded bg-[#E50914] text-white text-xs font-bold uppercase">
                LIVE
              </span>
              <span className="text-lg font-semibold text-white">
                CH {watchingCh.number} · {watchingCh.name}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setWatchingCh(null)}
              className="px-4 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-medium transition"
            >
              Close (Esc)
            </button>
          </div>

          <div
            className="relative flex-1 my-5 rounded-2xl overflow-hidden border border-white/15 bg-black flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            {watchingCh.streamUrl ? (
              <video
                src={watchingCh.streamUrl}
                controls
                autoPlay
                className="w-full h-full object-contain"
              />
            ) : (
              <>
                <img
                  src={watchingCh.previewImage}
                  alt={watchingCh.name}
                  className="w-full h-full object-cover opacity-55"
                />
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-black/35">
                  <div
                    className="w-20 h-20 rounded-2xl flex items-center justify-center text-3xl font-black text-white shadow-2xl mb-4"
                    style={{ backgroundColor: watchingCh.accentColor }}
                  >
                    {watchingCh.shortCode}
                  </div>
                  <h3 className="text-2xl font-bold text-white mb-1">{watchingCh.nowTitle}</h3>
                  <p className="text-sm text-white/75 max-w-md mb-4">
                    {watchingCh.description}
                  </p>
                  <p className="text-xs text-white/55">
                    Add your own HTTPS M3U playlist in Settings → Live TV to stream live IPTV channels directly.
                  </p>
                </div>
              </>
            )}
          </div>

          <div className="flex items-center justify-between text-xs text-white/65">
            <span>Now: {watchingCh.nowTitle}</span>
            <span>Up next: {watchingCh.nextTitle}</span>
          </div>
        </div>
      )}

      {/* Channel Context Menu (Hold OK / Right-click to hide) */}
      {contextCh && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm"
          onClick={() => setContextCh(null)}
        >
          <div
            className="w-72 rounded-2xl p-3 border border-white/15 shadow-2xl"
            style={{ backgroundColor: 'rgba(14, 20, 28, 0.96)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-3 py-2 border-b border-white/10 mb-1.5">
              <p className="text-sm font-semibold text-white">{contextCh.name}</p>
              <p className="text-[11px] text-white/60">CH {contextCh.number} · {contextCh.group}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                onWatchChannel(contextCh);
                setWatchingCh(contextCh);
                setContextCh(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-white hover:bg-white/12 transition"
            >
              <Play className="w-4 h-4 text-white/75" />
              Watch channel
            </button>
            <button
              type="button"
              onClick={() => {
                onHideChannel(contextCh.id);
                setContextCh(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-rose-300 hover:bg-rose-500/15 transition"
            >
              <EyeOff className="w-4 h-4" />
              Hide channel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
