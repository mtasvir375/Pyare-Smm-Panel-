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

export function getVoiceGuideAudioUrl(voiceId: VoiceGuideId, screen: VoiceGuideScreen): string {
  return `/audio/voice-guide/${voiceId}-${screen}.mp3`;
}

let sharedAudio: HTMLAudioElement | null = null;
let currentKey: string | null = null;

function getAudioElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.preload = 'auto';
  }
  return sharedAudio;
}

export function stopVoiceGuide(): void {
  currentKey = null;
  if (sharedAudio) {
    try {
      sharedAudio.pause();
      sharedAudio.currentTime = 0;
    } catch {}
  }
}

/**
 * Unlocks audio playback inside a direct user click/tap gesture on mobile browsers.
 */
export function unlockVoiceGuide(): void {
  const audio = getAudioElement();
  if (!audio) return;
  try {
    audio.muted = true;
    const p = audio.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        audio.pause();
        audio.currentTime = 0;
        audio.muted = false;
      }).catch(() => {
        audio.muted = false;
      });
    } else {
      audio.pause();
      audio.muted = false;
    }
  } catch {
    audio.muted = false;
  }
}

export function playVoiceGuide(
  voiceIdRaw: unknown,
  screen: VoiceGuideScreen,
  options?: { onEnded?: () => void; onError?: () => void }
): void {
  const audio = getAudioElement();
  if (!audio) return;

  const voiceId = normalizeVoiceGuideId(voiceIdRaw);
  const url = getVoiceGuideAudioUrl(voiceId, screen);
  const playKey = `${voiceId}:${screen}`;

  try {
    audio.pause();
    audio.currentTime = 0;
    audio.muted = false;
    audio.volume = 1;
    audio.src = url;
    currentKey = playKey;

    audio.onended = () => {
      if (currentKey === playKey) {
        currentKey = null;
        options?.onEnded?.();
      }
    };
    audio.onerror = () => {
      if (currentKey === playKey) {
        currentKey = null;
        options?.onError?.();
      }
    };

    const p = audio.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        if (currentKey === playKey) {
          currentKey = null;
          options?.onError?.();
        }
      });
    }
  } catch {
    currentKey = null;
    options?.onError?.();
  }
}
