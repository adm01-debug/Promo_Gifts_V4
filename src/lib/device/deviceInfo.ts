/**
 * Coleta do dispositivo no navegador, compartilhada entre o hook
 * useDeviceDetection e os guards pós-login (Auth.tsx). Extraído do hook
 * para que o login por e-mail/senha também registre o dispositivo —
 * antes só o callback SSO chamava detect-new-device, e user_known_devices
 * ficou vazia.
 */
export interface DeviceInfo {
  fingerprint: string;
  userAgent: string;
  browserName: string;
  osName: string;
  deviceType: string;
}

/** `deviceMemory` e Chrome-only: a interface evita o cast em `navigator`. */
interface NavigatorComMemoria extends Navigator {
  deviceMemory?: number;
}

function generateDeviceFingerprint(): string {
  const navigatorComMemoria: NavigatorComMemoria = navigator;
  const components = [
    navigator.userAgent,
    navigator.language,
    navigator.platform,
    screen.width,
    screen.height,
    screen.colorDepth,
    new Date().getTimezoneOffset(),
    navigator.hardwareConcurrency || 'unknown',
    navigatorComMemoria.deviceMemory || 'unknown',
  ];

  const fingerprint = components.join('|');

  // Simple hash function
  let hash = 0;
  for (let i = 0; i < fingerprint.length; i++) {
    const char = fingerprint.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash &= hash;
  }

  return Math.abs(hash).toString(36);
}

function getBrowserName(): string {
  const ua = navigator.userAgent;
  if (ua.includes('Firefox')) return 'Firefox';
  if (ua.includes('Edg')) return 'Edge';
  if (ua.includes('Chrome')) return 'Chrome';
  if (ua.includes('Safari')) return 'Safari';
  if (ua.includes('Opera') || ua.includes('OPR')) return 'Opera';
  return 'Unknown';
}

function getOSName(): string {
  const ua = navigator.userAgent;
  if (ua.includes('Windows')) return 'Windows';
  if (ua.includes('Mac')) return 'macOS';
  if (ua.includes('Linux')) return 'Linux';
  if (ua.includes('Android')) return 'Android';
  if (ua.includes('iOS') || ua.includes('iPhone') || ua.includes('iPad')) return 'iOS';
  return 'Unknown';
}

function getDeviceType(): string {
  const ua = navigator.userAgent;
  if (/Mobi|Android/i.test(ua)) {
    if (/Tablet|iPad/i.test(ua)) return 'Tablet';
    return 'Mobile';
  }
  return 'Desktop';
}

export function getDeviceInfo(): DeviceInfo {
  return {
    fingerprint: generateDeviceFingerprint(),
    userAgent: navigator.userAgent,
    browserName: getBrowserName(),
    osName: getOSName(),
    deviceType: getDeviceType(),
  };
}
