import crypto from 'crypto';
import dgram from 'dgram';
import fs from 'fs';
import path from 'path';
import QRCode from 'qrcode';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SESSION_FILE = path.resolve(__dirname, '..', '.tuya-session.json');

export interface TuyaDevice {
  id: string;
  name: string;
  category: string;
  categoryLabel: string;
  online: boolean;
  icon: string | null;
  isOn: boolean;
  switchCode: string;
  brightness?: number;
  source: 'qr' | 'openapi' | 'lan';
  ip?: string;
  status: Array<{ code: string; value: unknown }>;
}

interface QrSession {
  accessToken: string;
  refreshToken: string;
  uid: string;
  endpoint: string;
  expiresAt: number;
  terminalId: string;
  userCode: string;
  appSchema: string;
}

const CLIENT_ID = 'HA_3y9q4ak7g4ephrvke';
const QR_BASE_HOST = 'https://apigw.iotbing.com';

const REGION_HOSTS: Record<string, { api: string; open: string }> = {
  us: { api: 'https://apigw.tuyaus.com', open: 'https://openapi.tuyaus.com' },
  ue: { api: 'https://apigw-ueaz.tuyaus.com', open: 'https://openapi-ueaz.tuyaus.com' },
  eu: { api: 'https://apigw.tuyaeu.com', open: 'https://openapi.tuyaeu.com' },
  we: { api: 'https://apigw-weaz.tuyaeu.com', open: 'https://openapi-weaz.tuyaeu.com' },
  cn: { api: 'https://apigw.tuyacn.com', open: 'https://openapi.tuyacn.com' },
  in: { api: 'https://apigw.tuyain.com', open: 'https://openapi.tuyain.com' },
};

const CATEGORY_LABELS: Record<string, string> = {
  dj: 'Lâmpada',
  dd: 'Fita LED',
  fwd: 'Luminária',
  xdd: 'Plafon',
  kg: 'Interruptor',
  cz: 'Tomada',
  pc: 'Régua Smart',
  kt: 'Ar-condicionado',
  fs: 'Ventilador',
  wnykq: 'Controle IR',
  cl: 'Cortina',
  sp: 'Câmera',
};

let qrSession: QrSession | null = loadSavedSession();
let pendingQrToken: {
  token: string;
  userCode: string;
  appSchema: string;
  terminalId: string;
  createdAt: number;
} | null = null;
const lanDevices = new Map<string, TuyaDevice>();

function loadSavedSession(): QrSession | null {
  try {
    if (!fs.existsSync(SESSION_FILE)) return null;
    const raw = JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8'));
    if (raw && typeof raw.accessToken === 'string' && typeof raw.endpoint === 'string') {
      return raw as QrSession;
    }
  } catch {
    // Ignore corrupted session file
  }
  return null;
}

function saveSession(session: QrSession | null): void {
  try {
    if (!session) {
      if (fs.existsSync(SESSION_FILE)) fs.unlinkSync(SESSION_FILE);
      return;
    }
    fs.writeFileSync(SESSION_FILE, JSON.stringify(session, null, 2), { mode: 0o600 });
  } catch {
    // Ignore read-only filesystem errors
  }
}

function md5Hex(s: string): string {
  return crypto.createHash('md5').update(s).digest('hex');
}

function sha256Hex(s: string): string {
  return crypto.createHash('sha256').update(s).digest('hex');
}

function hmacSha256Upper(secret: string, payload: string): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex').toUpperCase();
}

function pickSwitchCode(status: Array<{ code: string; value: unknown }>): {
  code: string;
  isOn: boolean;
} {
  const candidates = ['switch_led', 'switch_1', 'switch', 'power', 'switch_all'];
  for (const c of candidates) {
    const hit = status.find((s) => s.code === c && typeof s.value === 'boolean');
    if (hit) return { code: hit.code, isOn: Boolean(hit.value) };
  }
  const anyBool = status.find((s) => s.code.startsWith('switch') && typeof s.value === 'boolean');
  if (anyBool) return { code: anyBool.code, isOn: Boolean(anyBool.value) };
  return { code: 'switch_1', isOn: false };
}

function normalizeDevice(raw: any, source: 'qr' | 'openapi'): TuyaDevice {
  const status: Array<{ code: string; value: unknown }> = Array.isArray(raw.status) ? raw.status : [];
  const sw = pickSwitchCode(status);
  const brightObj = status.find(
    (s) => (s.code === 'bright_value_v2' || s.code === 'bright_value') && typeof s.value === 'number'
  );
  const maxB = brightObj?.code === 'bright_value_v2' ? 1000 : 255;
  const brightness =
    brightObj && typeof brightObj.value === 'number'
      ? Math.round((brightObj.value / maxB) * 100)
      : undefined;
  const category = String(raw.category || 'kg');
  const iconPath = typeof raw.icon === 'string' && raw.icon.trim() ? raw.icon.trim() : null;
  const icon = iconPath
    ? iconPath.startsWith('http')
      ? iconPath
      : `https://images.tuyaus.com/${iconPath.replace(/^\/+/, '')}`
    : null;

  return {
    id: String(raw.id),
    name: String(raw.name || 'Dispositivo Smart'),
    category,
    categoryLabel: CATEGORY_LABELS[category] || 'Dispositivo',
    online: Boolean(raw.online ?? true),
    icon,
    isOn: sw.isOn,
    switchCode: sw.code,
    brightness,
    source,
    status,
  };
}

// --- Smart Life / Tuya Smart QR Code OAuth (Official tuya-device-sharing-sdk / iotbing flow) ---
async function qrLoginFetch(pathWithQuery: string): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(`${QR_BASE_HOST}${pathWithQuery}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'FlixLauncher-KPlayer/0.0.1',
      },
      signal: controller.signal,
    });
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function qrSignedRequest(
  host: string,
  method: string,
  pathWithQuery: string,
  body?: unknown,
  accessToken?: string
): Promise<any> {
  const rid = crypto.randomUUID();
  const t = String(Date.now());
  const secretKey = md5Hex(`${rid}${t}`).slice(0, 16);
  const bodyStr = body ? JSON.stringify(body) : '';
  const contentHash = sha256Hex(bodyStr);

  const [pathname, query] = pathWithQuery.split('?');
  const sortedQuery = query
    ? query
        .split('&')
        .filter(Boolean)
        .sort()
        .join('&')
    : '';
  const canonicalUrl = sortedQuery ? `${pathname}?${sortedQuery}` : pathname;

  const stringToSign = [method.toUpperCase(), contentHash, '', canonicalUrl].join('\n');
  const signPayload = `${CLIENT_ID}${accessToken || ''}${t}${stringToSign}`;
  const sign = hmacSha256Upper(secretKey, signPayload);

  const headers: Record<string, string> = {
    'X-appKey': CLIENT_ID,
    'X-requestId': rid,
    'X-time': t,
    'X-sign': sign,
    'Content-Type': 'application/json',
  };
  if (accessToken) {
    headers['X-token'] = accessToken;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(`${host}${pathWithQuery}`, {
      method,
      headers,
      body: bodyStr || undefined,
      signal: controller.signal,
    });
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function startSmartLifeQr(
  userCode = '',
  appSchema: 'smartlife' | 'tuyaSmart' = 'smartlife'
): Promise<{
  token: string;
  qrUrl: string;
  qrDataUrl: string;
  userCode: string;
  appSchema: string;
}> {
  const cleanCode = userCode.trim();
  if (!cleanCode) {
    throw new Error(
      'Informe o Código de Usuário (User Code) do app Smart Life ou Tuya Smart: Perfil → Configurações → Conta e Segurança → Código de Usuário.'
    );
  }

  const terminalId = crypto.randomUUID();
  const schemasToTry = ['haauthorize', appSchema === 'tuyaSmart' ? 'tuyaSmart' : 'smartlife'];
  let token = '';
  let lastMsg = '';

  for (const schema of schemasToTry) {
    const q = new URLSearchParams({
      clientid: CLIENT_ID,
      usercode: cleanCode,
      schema,
    });
    const data = await qrLoginFetch(`/v1.0/m/life/home-assistant/qrcode/tokens?${q.toString()}`).catch(
      () => null
    );
    if (data?.success && data?.result?.qrcode) {
      token = String(data.result.qrcode);
      break;
    }
    if (data?.msg) lastMsg = String(data.msg);
  }

  if (!token) {
    throw new Error(
      lastMsg ||
        'Não foi possível gerar o QR Code no servidor Tuya/Smart Life. Verifique o Código de Usuário (User Code) e tente novamente.'
    );
  }

  const qrUrl = `tuyaSmart--qrLogin?token=${token}`;
  const qrDataUrl = await QRCode.toDataURL(qrUrl, {
    width: 260,
    margin: 2,
    color: { dark: '#0B1018', light: '#FFFFFF' },
  });

  pendingQrToken = {
    token,
    userCode: cleanCode,
    appSchema,
    terminalId,
    createdAt: Date.now(),
  };

  return { token, qrUrl, qrDataUrl, userCode: cleanCode, appSchema };
}

export async function pollSmartLifeQr(tokenInput?: string): Promise<{
  authenticated: boolean;
  pending: boolean;
  expired?: boolean;
  message?: string;
}> {
  const token = tokenInput || pendingQrToken?.token;
  if (!token) {
    return { authenticated: false, pending: false, expired: true, message: 'Sessão QR expirada' };
  }

  if (pendingQrToken && Date.now() - pendingQrToken.createdAt > 150_000) {
    pendingQrToken = null;
    return {
      authenticated: false,
      pending: false,
      expired: true,
      message: 'QR Code expirado. Clique em Gerar QR Code novamente.',
    };
  }

  const userCode = pendingQrToken?.userCode || '';
  const q = new URLSearchParams({
    clientid: CLIENT_ID,
    ...(userCode ? { usercode: userCode } : {}),
  });

  const data = await qrLoginFetch(
    `/v1.0/m/life/home-assistant/qrcode/tokens/${encodeURIComponent(token)}?${q.toString()}`
  );

  if (data?.success && data?.result?.access_token) {
    const r = data.result;
    qrSession = {
      accessToken: r.access_token,
      refreshToken: r.refresh_token || '',
      uid: r.uid || '',
      endpoint: r.endpoint || REGION_HOSTS.us.api,
      expiresAt: Date.now() + (Number(r.expire_time || 7200) - 120) * 1000,
      terminalId: r.terminal_id || pendingQrToken?.terminalId || crypto.randomUUID(),
      userCode,
      appSchema: pendingQrToken?.appSchema || 'smartlife',
    };
    saveSession(qrSession);
    pendingQrToken = null;
    return { authenticated: true, pending: false };
  }

  return {
    authenticated: false,
    pending: true,
    message: data?.msg || 'Aguardando leitura e confirmação no app Smart Life / Tuya Smart...',
  };
}

export function logoutSmartLifeQr(): void {
  qrSession = null;
  pendingQrToken = null;
  saveSession(null);
}

async function ensureQrAccessToken(): Promise<QrSession | null> {
  if (!qrSession) return null;
  if (Date.now() < qrSession.expiresAt) return qrSession;
  if (!qrSession.refreshToken) return qrSession;

  try {
    const data = await qrSignedRequest(
      qrSession.endpoint,
      'GET',
      `/v1.0/m/token/${encodeURIComponent(qrSession.refreshToken)}`
    );
    if (data?.success && data?.result?.access_token) {
      qrSession.accessToken = data.result.access_token;
      qrSession.refreshToken = data.result.refresh_token || qrSession.refreshToken;
      qrSession.expiresAt =
        Date.now() + (Number(data.result.expire_time || 7200) - 120) * 1000;
      saveSession(qrSession);
    }
  } catch {
    // Keep existing session until next refresh
  }
  return qrSession;
}

// --- Optional Tuya Cloud OpenAPI fallback (only if env vars configured) ---
let openApiToken: { token: string; expiresAt: number } | null = null;

function hasOpenApiEnv(): boolean {
  return Boolean(process.env.TUYA_ACCESS_ID && process.env.TUYA_ACCESS_SECRET);
}

function getOpenApiHost(): string {
  const reg = (process.env.TUYA_REGION || 'us').toLowerCase();
  return (REGION_HOSTS[reg] || REGION_HOSTS.us).open;
}

async function openApiRequest(method: string, pathWithQuery: string, body?: unknown): Promise<any> {
  const accessId = process.env.TUYA_ACCESS_ID || '';
  const secret = process.env.TUYA_ACCESS_SECRET || '';
  const host = getOpenApiHost();

  const getToken = async (): Promise<string> => {
    if (openApiToken && Date.now() < openApiToken.expiresAt) return openApiToken.token;
    const t = String(Date.now());
    const contentHash = sha256Hex('');
    const signStr = `${accessId}${t}GET\n${contentHash}\n\n/v1.0/token?grant_type=1`;
    const sign = hmacSha256Upper(secret, signStr);
    const res = await fetch(`${host}/v1.0/token?grant_type=1`, {
      headers: { client_id: accessId, sign, t, sign_method: 'HMAC-SHA256' },
    });
    const json = await res.json();
    if (!json?.success || !json?.result?.access_token) {
      throw new Error(json?.msg || 'Tuya OpenAPI auth failed');
    }
    openApiToken = {
      token: json.result.access_token,
      expiresAt: Date.now() + (Number(json.result.expire_time || 7200) - 120) * 1000,
    };
    return openApiToken.token;
  };

  const token = await getToken();
  const t = String(Date.now());
  const bodyStr = body ? JSON.stringify(body) : '';
  const contentHash = sha256Hex(bodyStr);
  const signStr = `${accessId}${token}${t}${method.toUpperCase()}\n${contentHash}\n\n${pathWithQuery}`;
  const sign = hmacSha256Upper(secret, signStr);

  const res = await fetch(`${host}${pathWithQuery}`, {
    method,
    headers: {
      client_id: accessId,
      access_token: token,
      sign,
      t,
      sign_method: 'HMAC-SHA256',
      'Content-Type': 'application/json',
    },
    body: bodyStr || undefined,
  });
  return await res.json();
}

// --- Local LAN UDP Scan (ports 6666 / 6667) ---
const TUYA_UDP_KEY = crypto.createHash('md5').update('yGAdlopoPVldABfn').digest();

export async function scanTuyaLan(durationMs = 2500): Promise<TuyaDevice[]> {
  return new Promise((resolve) => {
    const sockets: dgram.Socket[] = [];
    const listenPort = (port: number, encrypted: boolean) => {
      try {
        const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
        sock.on('error', () => {
          try {
            sock.close();
          } catch {}
        });
        sock.on('message', (msg, rinfo) => {
          try {
            let payloadStr = '';
            if (encrypted && msg.length > 28) {
              const enc = msg.subarray(20, msg.length - 8);
              const decipher = crypto.createDecipheriv('aes-128-ecb', TUYA_UDP_KEY, null);
              payloadStr = Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
            } else {
              payloadStr = msg.toString('utf8');
            }
            const jsonStart = payloadStr.indexOf('{');
            const jsonEnd = payloadStr.lastIndexOf('}');
            if (jsonStart >= 0 && jsonEnd > jsonStart) {
              const obj = JSON.parse(payloadStr.slice(jsonStart, jsonEnd + 1));
              const id = String(obj.gwId || obj.id || rinfo.address);
              lanDevices.set(id, {
                id,
                name: `Dispositivo LAN (${rinfo.address})`,
                category: 'kg',
                categoryLabel: 'LAN Tuya',
                online: true,
                icon: null,
                isOn: false,
                switchCode: 'switch_1',
                source: 'lan',
                ip: rinfo.address,
                status: [],
              });
            }
          } catch {
            // Ignore malformed broadcasts
          }
        });
        sock.bind(port);
        sockets.push(sock);
      } catch {
        // Port may be unavailable in restricted containers
      }
    };

    listenPort(6666, false);
    listenPort(6667, true);

    setTimeout(() => {
      for (const s of sockets) {
        try {
          s.close();
        } catch {}
      }
      resolve(Array.from(lanDevices.values()));
    }, durationMs);
  });
}

export function getTuyaStatus() {
  return {
    qrConnected: Boolean(qrSession),
    openApiConfigured: hasOpenApiEnv(),
    region: (process.env.TUYA_REGION || 'us').toLowerCase(),
    lanCount: lanDevices.size,
    uid: qrSession?.uid || process.env.TUYA_UID || null,
    appSchema: qrSession?.appSchema || 'smartlife',
  };
}

export async function listTuyaDevices(): Promise<TuyaDevice[]> {
  const results: TuyaDevice[] = [];
  const seen = new Set<string>();

  // 1. Smart Life / Tuya Smart QR Session
  const session = await ensureQrAccessToken();
  if (session) {
    try {
      const homesRes = await qrSignedRequest(
        session.endpoint,
        'GET',
        '/v1.0/m/life/users/homes',
        undefined,
        session.accessToken
      );
      const homes: any[] = Array.isArray(homesRes?.result) ? homesRes.result : [];
      for (const home of homes) {
        const homeId = home.ownerId || home.homeId;
        if (!homeId) continue;
        const devRes = await qrSignedRequest(
          session.endpoint,
          'GET',
          `/v1.0/m/life/ha/home/devices?homeId=${encodeURIComponent(String(homeId))}`,
          undefined,
          session.accessToken
        );
        const list: any[] = Array.isArray(devRes?.result) ? devRes.result : [];
        for (const d of list) {
          const norm = normalizeDevice(d, 'qr');
          if (!seen.has(norm.id)) {
            seen.add(norm.id);
            results.push(norm);
          }
        }
      }
    } catch {
      // Fall through to OpenAPI / LAN
    }
  }

  // 2. Optional Tuya OpenAPI
  if (results.length === 0 && hasOpenApiEnv() && process.env.TUYA_UID) {
    try {
      const devRes = await openApiRequest(
        'GET',
        `/v1.0/users/${encodeURIComponent(process.env.TUYA_UID)}/devices`
      );
      const list: any[] = Array.isArray(devRes?.result) ? devRes.result : [];
      for (const d of list) {
        const norm = normalizeDevice(d, 'openapi');
        if (!seen.has(norm.id)) {
          seen.add(norm.id);
          results.push(norm);
        }
      }
    } catch {
      // Ignore OpenAPI error
    }
  }

  // 3. Discovered LAN Devices
  for (const d of lanDevices.values()) {
    if (!seen.has(d.id)) {
      seen.add(d.id);
      results.push(d);
    }
  }

  return results;
}

export async function getDeviceSpec(deviceId: string): Promise<any> {
  const session = await ensureQrAccessToken();
  if (session) {
    return qrSignedRequest(
      session.endpoint,
      'GET',
      `/v1.0/m/life/devices/${encodeURIComponent(deviceId)}/specification`,
      undefined,
      session.accessToken
    );
  }
  if (hasOpenApiEnv()) {
    return openApiRequest('GET', `/v1.0/iot-03/devices/${encodeURIComponent(deviceId)}/specification`);
  }
  return { result: { functions: [{ code: 'switch_1', type: 'Boolean' }] } };
}

export async function sendDeviceCommands(
  deviceId: string,
  commands: Array<{ code: string; value: unknown }>
): Promise<{ ok: boolean; result?: unknown; error?: string }> {
  const session = await ensureQrAccessToken();
  if (session) {
    const res = await qrSignedRequest(
      session.endpoint,
      'POST',
      `/v1.0/m/thing/${encodeURIComponent(deviceId)}/shadow/properties/issue`,
      { properties: Object.fromEntries(commands.map((c) => [c.code, c.value])) },
      session.accessToken
    );
    return { ok: Boolean(res?.success), result: res, error: res?.msg };
  }
  if (hasOpenApiEnv()) {
    const res = await openApiRequest(
      'POST',
      `/v1.0/iot-03/devices/${encodeURIComponent(deviceId)}/commands`,
      { commands }
    );
    return { ok: Boolean(res?.success), result: res, error: res?.msg };
  }
  return { ok: false, error: 'Conecte sua conta Smart Life / Tuya Smart via QR Code primeiro.' };
}

export async function bulkPowerDevices(
  power: boolean,
  categories?: string[]
): Promise<{ updated: number; total: number }> {
  const devices = await listTuyaDevices();
  const targets =
    categories && categories.length > 0
      ? devices.filter((d) => categories.includes(d.category))
      : devices;
  let updated = 0;
  for (const dev of targets) {
    const res = await sendDeviceCommands(dev.id, [{ code: dev.switchCode, value: power }]).catch(
      () => ({ ok: false })
    );
    if (res.ok) updated += 1;
  }
  return { updated, total: targets.length };
}
