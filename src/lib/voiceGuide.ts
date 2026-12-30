export type VoiceGuideId = 'voice-1' | 'voice-2' | 'voice-3' | 'voice-4';
export type VoiceGuideScreen = 'amount' | 'qr';

export interface VoiceGuideOption {
  id: VoiceGuideId;
  name: string;
  label: string;
  gender: 'Female' | 'Male';
  tone: string;
}

export const VOICE_GUIDE_OPTIONS: VoiceGuideOption[] = [
  {
    id: 'voice-1',
    name: 'Priya',
    label: 'Awaaz 1 — Priya',
    gender: 'Female',
    tone: 'Soft & Clear Hindi',
  },
  {
    id: 'voice-2',
    name: 'Ananya',
    label: 'Awaaz 2 — Ananya',
    gender: 'Female',
    tone: 'Bright & Friendly Hindi',
  },
  {
    id: 'voice-3',
    name: 'Rahul',
    label: 'Awaaz 3 — Rahul',
    gender: 'Male',
    tone: 'Energetic & Helpful Hindi',
  },
  {
    id: 'voice-4',
    name: 'Vikram',
    label: 'Awaaz 4 — Vikram',
    gender: 'Male',
    tone: 'Calm & Professional Hindi',
  },
];

export const VOICE_GUIDE_SCRIPTS: Record<VoiceGuideScreen, string> = {
  amount:
    'आप जितना पैसा डालना चाहते हैं, यहाँ पर लिखें। जैसे 10, 20, या 100 रुपये डालकर नीचे Generate QR बटन में क्लिक करें।',
  qr:
    'इस QR कोड में किसी भी ऐप से पेमेंट करें — जैसे PhonePe, Google Pay, Paytm, या कोई भी UPI ऐप से। पेमेंट ऑटोमैटिक आपके वॉलेट में ऐड हो जाएगा।',
};

export function normalizeVoiceGuideId(raw: unknown): VoiceGuideId {
  const s = String(raw || '').trim();
  if (s === 'voice-1' || s === 'voice-2' || s === 'voice-3' || s === 'voice-4') {
    return s;
  }
  return 'voice-1';
}

type ClipPair = { amount: string; qr: string };
const blobUrlCache = new Map<VoiceGuideId, ClipPair>();
const inflightLoads = new Map<VoiceGuideId, Promise<ClipPair>>();

function base64ToBlobUrl(b64: string): string {
  const binary = atob(b64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
}

async function importVoiceModule(voiceId: VoiceGuideId): Promise<{ amount: string; qr: string }> {
  switch (voiceId) {
    case 'voice-2':
      return import('./voiceAudio/voice-2');
    case 'voice-3':
      return import('./voiceAudio/voice-3');
    case 'voice-4':
      return import('./voiceAudio/voice-4');
    case 'voice-1':
    default:
      return import('./voiceAudio/voice-1');
  }
}

function loadVoiceClips(voiceId: VoiceGuideId): Promise<ClipPair> {
  const cached = blobUrlCache.get(voiceId);
  if (cached) return Promise.resolve(cached);

  const existing = inflightLoads.get(voiceId);
  if (existing) return existing;

  const promise = importVoiceModule(voiceId)
    .then((mod) => {
      const pair: ClipPair = {
        amount: base64ToBlobUrl(mod.amount),
        qr: base64ToBlobUrl(mod.qr),
      };
      blobUrlCache.set(voiceId, pair);
      inflightLoads.delete(voiceId);
      return pair;
    })
    .catch((err) => {
      inflightLoads.delete(voiceId);
      throw err;
    });

  inflightLoads.set(voiceId, promise);
  return promise;
}

/**
 * Preload the active Hindi voice clips into memory so tapping Add Funds starts
 * audio synchronously inside the user gesture (zero autoplay block, zero 404).
 */
export function preloadVoiceGuide(voiceIdRaw: unknown): void {
  if (typeof window === 'undefined') return;
  const voiceId = normalizeVoiceGuideId(voiceIdRaw);
  loadVoiceClips(voiceId).catch(() => {});
}

let sharedAudio: HTMLAudioElement | null = null;
let repeatTimer: number | null = null;
let sessionCounter = 0;
let activeSessionId = 0;
let activeScreenKey: string | null = null;

function getAudioElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.preload = 'auto';
  }
  return sharedAudio;
}

function clearRepeatTimer(): void {
  if (repeatTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(repeatTimer);
    repeatTimer = null;
  }
}

export function stopVoiceGuide(): void {
  activeSessionId = 0;
  activeScreenKey = null;
  clearRepeatTimer();
  if (sharedAudio) {
    try {
      sharedAudio.onended = null;
      sharedAudio.onerror = null;
      sharedAudio.pause();
      sharedAudio.currentTime = 0;
    } catch {}
  }
}

export function isVoiceGuideRunningFor(voiceIdRaw: unknown, screen: VoiceGuideScreen): boolean {
  const voiceId = normalizeVoiceGuideId(voiceIdRaw);
  return activeSessionId !== 0 && activeScreenKey === `${voiceId}:${screen}`;
}

export interface PlayVoiceGuideOptions {
  /** Number of total plays for this screen (e.g. 2 = play once, wait 5s, play once more). Default: 1. */
  maxPlays?: number;
  /** Delay in milliseconds between consecutive plays. Default: 5000ms. */
  repeatDelayMs?: number;
  onEnded?: () => void;
  onError?: () => void;
}

function startClipPlayback(
  url: string,
  sessionId: number,
  playNumber: number,
  maxPlays: number,
  repeatDelayMs: number,
  options?: PlayVoiceGuideOptions
): void {
  if (activeSessionId !== sessionId) return;
  const audio = getAudioElement();
  if (!audio) return;

  try {
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    audio.currentTime = 0;
    audio.muted = false;
    audio.volume = 1;
    audio.src = url;

    audio.onended = () => {
      if (activeSessionId !== sessionId) return;
      if (playNumber < maxPlays) {
        clearRepeatTimer();
        repeatTimer = window.setTimeout(() => {
          repeatTimer = null;
          if (activeSessionId !== sessionId) return;
          startClipPlayback(url, sessionId, playNumber + 1, maxPlays, repeatDelayMs, options);
        }, repeatDelayMs);
      } else {
        activeSessionId = 0;
        activeScreenKey = null;
        options?.onEnded?.();
      }
    };

    audio.onerror = () => {
      if (activeSessionId !== sessionId) return;
      activeSessionId = 0;
      activeScreenKey = null;
      clearRepeatTimer();
      options?.onError?.();
    };

    const p = audio.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        if (activeSessionId !== sessionId) return;
        activeSessionId = 0;
        activeScreenKey = null;
        clearRepeatTimer();
        options?.onError?.();
      });
    }
  } catch {
    if (activeSessionId === sessionId) {
      activeSessionId = 0;
      activeScreenKey = null;
      clearRepeatTimer();
      options?.onError?.();
    }
  }
}

export function playVoiceGuide(
  voiceIdRaw: unknown,
  screen: VoiceGuideScreen,
  options?: PlayVoiceGuideOptions
): void {
  if (typeof window === 'undefined') return;

  const voiceId = normalizeVoiceGuideId(voiceIdRaw);
  const maxPlays = Math.max(1, options?.maxPlays ?? 1);
  const repeatDelayMs = Math.max(0, options?.repeatDelayMs ?? 5000);

  // Start a fresh session and immediately cancel any prior audio/timer
  clearRepeatTimer();
  const sessionId = ++sessionCounter;
  activeSessionId = sessionId;
  activeScreenKey = `${voiceId}:${screen}`;

  const cached = blobUrlCache.get(voiceId);
  if (cached) {
    // Synchronous playback path: preserves mobile browser user-gesture unlock!
    startClipPlayback(cached[screen], sessionId, 1, maxPlays, repeatDelayMs, options);
    return;
  }

  // Fallback async load (e.g. very first click before preload finishes)
  loadVoiceClips(voiceId)
    .then((pair) => {
      if (activeSessionId !== sessionId) return;
      startClipPlayback(pair[screen], sessionId, 1, maxPlays, repeatDelayMs, options);
    })
    .catch(() => {
      if (activeSessionId !== sessionId) return;
      activeSessionId = 0;
      activeScreenKey = null;
      options?.onError?.();
    });
}
