import React, { useCallback, useEffect, useState } from 'react';
import {
  Lightbulb,
  Power,
  QrCode,
  Wifi,
  Pin,
  PinOff,
  LogOut,
  Moon,
  RefreshCw,
  Loader2,
  CheckCircle2,
  Sun,
  Smartphone,
} from 'lucide-react';
import type { SmartDevice, ThemeTokens } from '../types/flix';

interface SmartHomeViewProps {
  theme: ThemeTokens;
  devices: SmartDevice[];
  pinnedDeviceIds: string[];
  onRefreshDevices: () => Promise<void>;
  onToggleDevice: (device: SmartDevice) => Promise<void>;
  onSetBrightness: (device: SmartDevice, percent: number) => Promise<void>;
  onTogglePin: (deviceId: string) => void;
  onBulkPower: (power: boolean, categories?: string[]) => Promise<void>;
}

interface TuyaStatus {
  qrConnected: boolean;
  openApiConfigured: boolean;
  region: string;
  lanCount: number;
  uid: string | null;
  appSchema?: string;
}

const USERCODE_KEY = 'flix_tuya_usercode_v1';

export const SmartHomeView: React.FC<SmartHomeViewProps> = ({
  theme,
  devices,
  pinnedDeviceIds,
  onRefreshDevices,
  onToggleDevice,
  onSetBrightness,
  onTogglePin,
  onBulkPower,
}) => {
  const [status, setStatus] = useState<TuyaStatus | null>(null);
  const [appSchema, setAppSchema] = useState<'smartlife' | 'tuyaSmart'>('smartlife');
  const [userCode, setUserCode] = useState(() => {
    try {
      return localStorage.getItem(USERCODE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrToken, setQrToken] = useState<string | null>(null);
  const [qrSecondsLeft, setQrSecondsLeft] = useState(0);
  const [qrBusy, setQrBusy] = useState(false);
  const [scanBusy, setScanBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/tuya/status');
      if (res.ok) setStatus(await res.json());
    } catch {}
  }, []);

  useEffect(() => {
    loadStatus();
    onRefreshDevices();
  }, [loadStatus, onRefreshDevices]);

  // Countdown while QR Code is active
  useEffect(() => {
    if (!qrToken || qrSecondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setQrSecondsLeft((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [qrToken, qrSecondsLeft]);

  // Poll QR confirmation automatically every 2.5s while QR code is displayed
  useEffect(() => {
    if (!qrToken) return;
    const id = window.setInterval(async () => {
      try {
        const res = await fetch('/api/tuya/qr/poll', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: qrToken }),
        });
        const data = await res.json();
        if (data?.authenticated) {
          setQrToken(null);
          setQrDataUrl(null);
          setQrSecondsLeft(0);
          setFeedback({ ok: true, text: 'Conta conectada via QR Code com sucesso!' });
          await loadStatus();
          await onRefreshDevices();
        } else if (data?.expired) {
          setQrToken(null);
          setQrDataUrl(null);
          setQrSecondsLeft(0);
          setFeedback({
            ok: false,
            text: data?.message || 'QR Code expirado. Gere um novo código.',
          });
        }
      } catch {}
    }, 2500);
    return () => window.clearInterval(id);
  }, [qrToken, loadStatus, onRefreshDevices]);

  const handleStartQr = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = userCode.trim();
    if (!trimmed) {
      setFeedback({
        ok: false,
        text: 'Digite o Código de Usuário (User Code) do seu app Smart Life ou Tuya Smart.',
      });
      return;
    }
    try {
      localStorage.setItem(USERCODE_KEY, trimmed);
    } catch {}

    setQrBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/tuya/qr/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userCode: trimmed, appSchema }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Erro ao gerar QR Code');
      setQrDataUrl(data.qrDataUrl);
      setQrToken(data.token);
      setQrSecondsLeft(120);
      setFeedback({
        ok: true,
        text: `QR Code pronto! Abra o app ${appSchema === 'tuyaSmart' ? 'Tuya Smart' : 'Smart Life'} → toque no "+" (canto superior direito) → Escanear.`,
      });
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || 'Não foi possível gerar o QR Code.' });
    } finally {
      setQrBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/tuya/qr/logout', { method: 'POST' });
    setQrDataUrl(null);
    setQrToken(null);
    setQrSecondsLeft(0);
    setFeedback({ ok: true, text: 'Sessão encerrada.' });
    await loadStatus();
    await onRefreshDevices();
  };

  const handleLanScan = async () => {
    setScanBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/tuya/scan', { method: 'POST' });
      const data = await res.json();
      await loadStatus();
      await onRefreshDevices();
      setFeedback({
        ok: true,
        text:
          data?.count > 0
            ? `${data.count} dispositivo(s) encontrado(s) na rede local (UDP 6666/6667).`
            : 'Nenhum broadcast Tuya LAN detectado nesta rede. Use o Login por QR Code acima.',
      });
    } catch {
      setFeedback({ ok: false, text: 'Falha na varredura LAN.' });
    } finally {
      setScanBusy(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto no-scrollbar px-7 lg:px-11 pt-3 pb-20 space-y-6">
      {/* Header & Bulk Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
            <Lightbulb className="w-6 h-6 text-amber-300" />
            Casa Smart (Tuya / Smart Life)
          </h1>
          <p className="text-xs text-white/60 mt-0.5">
            Login direto por QR Code · controle luzes e tomadas ou fixe botões na Tela Inicial
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onBulkPower(false, ['dj', 'dd', 'fwd', 'xdd'])}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-indigo-500/25 hover:bg-indigo-500/35 text-indigo-100 border border-indigo-400/30 text-xs font-semibold transition"
          >
            <Moon className="w-3.5 h-3.5" />
            Modo Cinema (Apagar Luzes)
          </button>

          <button
            type="button"
            onClick={() => onBulkPower(false)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 border border-rose-400/30 text-xs font-semibold transition"
          >
            <Power className="w-3.5 h-3.5" />
            Desligar Tudo
          </button>

          <button
            type="button"
            onClick={handleLanScan}
            disabled={scanBusy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-black/45 hover:bg-white/15 text-white/85 border border-white/15 text-xs font-medium transition"
          >
            <Wifi className={`w-3.5 h-3.5 ${scanBusy ? 'animate-pulse text-sky-400' : ''}`} />
            {scanBusy ? 'Escaneando LAN...' : 'Escanear LAN'}
          </button>

          <button
            type="button"
            onClick={() => onRefreshDevices()}
            className="p-2 rounded-full bg-black/45 hover:bg-white/15 text-white/80 border border-white/15"
            title="Atualizar dispositivos"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs ${
            feedback.ok
              ? 'bg-sky-500/15 border-sky-400/25 text-sky-100'
              : 'bg-rose-500/15 border-rose-400/30 text-rose-100'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Connection Card: Official Smart Life / Tuya Smart QR Code Login */}
      <div
        className="rounded-3xl p-5 border backdrop-blur-md"
        style={{ backgroundColor: theme.panelBg, borderColor: theme.panelBorder }}
      >
        {status?.qrConnected ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-white">
                  Conectado via QR Code ({status.appSchema === 'tuyaSmart' ? 'Tuya Smart' : 'Smart Life'})
                </p>
                <p className="text-xs text-white/55">
                  {devices.length} dispositivo(s) sincronizado(s) · sessão salva automaticamente
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-rose-500/25 text-xs font-medium text-white transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              Desconectar
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
            <div className="md:col-span-7 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <QrCode className="w-5 h-5 text-sky-400" />
                  Entrar por QR Code (sem senha e sem chaves)
                </div>
                <div className="inline-flex p-0.5 rounded-full bg-black/45 border border-white/12 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setAppSchema('smartlife')}
                    className={`px-3 py-1 rounded-full font-semibold transition ${
                      appSchema === 'smartlife' ? 'bg-white text-[#080C12]' : 'text-white/70 hover:text-white'
                    }`}
                  >
                    Smart Life
                  </button>
                  <button
                    type="button"
                    onClick={() => setAppSchema('tuyaSmart')}
                    className={`px-3 py-1 rounded-full font-semibold transition ${
                      appSchema === 'tuyaSmart' ? 'bg-white text-[#080C12]' : 'text-white/70 hover:text-white'
                    }`}
                  >
                    Tuya Smart
                  </button>
                </div>
              </div>

              <ol className="text-xs text-white/70 space-y-1 list-decimal list-inside leading-relaxed">
                <li>
                  No celular, abra o app <strong>{appSchema === 'tuyaSmart' ? 'Tuya Smart' : 'Smart Life'}</strong> → <em>Perfil</em> → <em>Configurações</em> → <em>Conta e Segurança</em> → copie o <strong>Código de Usuário</strong>.
                </li>
                <li>Cole o código abaixo e clique em <strong>Gerar QR Code</strong>.</li>
                <li>
                  Na tela inicial do app, toque no botão <strong>+</strong> → <strong>Escanear</strong> e aponte para o QR Code ao lado.
                </li>
              </ol>

              <form onSubmit={handleStartQr} className="flex flex-wrap gap-2 pt-1">
                <input
                  type="text"
                  value={userCode}
                  onChange={(e) => setUserCode(e.target.value)}
                  placeholder="Código de Usuário (ex: az169...)"
                  className="flex-1 min-w-[200px] px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-xs text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-[#5AA9FF]"
                />
                <button
                  type="submit"
                  disabled={qrBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-[#080C12] text-xs font-semibold hover:bg-white/90 disabled:opacity-50"
                >
                  {qrBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <QrCode className="w-3.5 h-3.5" />
                  )}
                  {qrDataUrl ? 'Gerar novo QR' : 'Gerar QR Code'}
                </button>
              </form>
            </div>

            <div className="md:col-span-5 flex flex-col items-center justify-center">
              {qrDataUrl ? (
                <div className="p-3.5 rounded-2xl bg-white shadow-2xl text-center">
                  <img src={qrDataUrl} alt="QR Code Tuya Smart Life" className="w-48 h-48" />
                  <p className="text-[11px] font-semibold text-[#080C12] mt-2 flex items-center justify-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5 text-sky-600" />
                    Aguardando leitura ({qrSecondsLeft}s)
                  </p>
                </div>
              ) : (
                <div className="w-48 h-48 rounded-2xl border border-dashed border-white/20 flex flex-col items-center justify-center text-center p-4 text-xs text-white/45">
                  <QrCode className="w-9 h-9 mb-2 opacity-45" />
                  O QR Code oficial da Tuya aparecerá aqui
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Devices Grid */}
      {devices.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {devices.map((dev) => {
            const isPinned = pinnedDeviceIds.includes(dev.id);
            return (
              <div
                key={dev.id}
                className={`p-4 rounded-2xl border backdrop-blur-md transition space-y-3 ${
                  dev.isOn ? 'ring-1 ring-amber-300/45' : ''
                }`}
                style={{
                  backgroundColor: dev.isOn ? 'rgba(245, 197, 24, 0.10)' : theme.panelBg,
                  borderColor: dev.isOn ? 'rgba(245, 197, 24, 0.32)' : theme.panelBorder,
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        dev.isOn
                          ? 'bg-amber-400 text-black'
                          : 'bg-white/10 text-white/60'
                      }`}
                    >
                      {dev.icon ? (
                        <img src={dev.icon} alt="" className="w-7 h-7 object-contain" />
                      ) : (
                        <Lightbulb className="w-5 h-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{dev.name}</p>
                      <p className="text-[11px] text-white/55">
                        {dev.categoryLabel} · {dev.online ? 'Online' : 'Offline'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onTogglePin(dev.id)}
                    title={isPinned ? 'Remover da Tela Inicial' : 'Fixar botão na Tela Inicial'}
                    className={`p-1.5 rounded-lg border transition ${
                      isPinned
                        ? 'bg-sky-500/25 border-sky-400/40 text-sky-200'
                        : 'bg-white/8 border-white/12 text-white/60 hover:text-white'
                    }`}
                  >
                    {isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {/* Power Button */}
                <button
                  type="button"
                  onClick={() => onToggleDevice(dev)}
                  className={`w-full py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition ${
                    dev.isOn
                      ? 'bg-amber-400 text-[#080C12] hover:bg-amber-300'
                      : 'bg-white/12 text-white hover:bg-white/22'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                  {dev.isOn ? 'Ligado — Desligar' : 'Desligado — Ligar'}
                </button>

                {/* Brightness Slider for lights */}
                {typeof dev.brightness === 'number' && (
                  <div className="flex items-center gap-2 pt-1">
                    <Sun className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={dev.brightness}
                      onChange={(e) => onSetBrightness(dev, Number(e.target.value))}
                      className="flex-1 accent-amber-400"
                    />
                    <span className="text-[11px] text-white/70 tabular-nums w-8 text-right">
                      {dev.brightness}%
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="py-10 text-center text-xs text-white/50">
          Escaneie o QR Code acima com o app Smart Life ou Tuya Smart para listar e controlar seus dispositivos em tempo real.
        </div>
      )}
    </div>
  );
};
