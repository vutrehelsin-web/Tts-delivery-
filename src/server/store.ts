import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  BASE_ARGENTINE_VOICES,
  INITIAL_CLONED_TEST_VOICES,
} from '../data/catalog.ts';
import type { GeneratedClip, VoiceProfile } from '../types/voice.ts';
import { sanitizeId } from '../utils/voiceLogic.ts';

const DATA_ROOT = path.resolve(process.cwd(), 'data');
const CLIPS_DIR = path.resolve(DATA_ROOT, 'clips');
const SAMPLES_DIR = path.resolve(DATA_ROOT, 'samples');
const STORE_FILE = path.resolve(DATA_ROOT, 'store.json');

interface PersistedData {
  clonedVoices: VoiceProfile[];
  clips: GeneratedClip[];
}

function ensureDirectories(): void {
  fs.mkdirSync(DATA_ROOT, { recursive: true });
  fs.mkdirSync(CLIPS_DIR, { recursive: true });
  fs.mkdirSync(SAMPLES_DIR, { recursive: true });
}

function resolveInside(baseDir: string, filename: string): string {
  const safeName = path.basename(filename);
  const resolved = path.resolve(baseDir, safeName);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Ruta de archivo fuera del directorio permitido.');
  }
  return resolved;
}

function readStore(): PersistedData {
  ensureDirectories();
  if (!fs.existsSync(STORE_FILE)) {
    const initial: PersistedData = {
      clonedVoices: INITIAL_CLONED_TEST_VOICES,
      clips: [],
    };
    fs.writeFileSync(STORE_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }

  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedData>;
    return {
      clonedVoices: Array.isArray(parsed.clonedVoices)
        ? parsed.clonedVoices
        : INITIAL_CLONED_TEST_VOICES,
      clips: Array.isArray(parsed.clips) ? parsed.clips : [],
    };
  } catch {
    return {
      clonedVoices: INITIAL_CLONED_TEST_VOICES,
      clips: [],
    };
  }
}

function writeStore(data: PersistedData): void {
  ensureDirectories();
  fs.writeFileSync(STORE_FILE, JSON.stringify(data, null, 2), 'utf8');
}

export function listAllVoices(): VoiceProfile[] {
  const store = readStore();
  return [...BASE_ARGENTINE_VOICES, ...store.clonedVoices];
}

export function findVoiceById(id: string): VoiceProfile | undefined {
  const safe = sanitizeId(id);
  return listAllVoices().find((v) => v.id === safe);
}

export function addClonedVoice(voice: VoiceProfile): VoiceProfile {
  const store = readStore();
  store.clonedVoices = [voice, ...store.clonedVoices];
  writeStore(store);
  return voice;
}

export function removeClonedVoice(id: string): boolean {
  const safe = sanitizeId(id);
  const isBase = BASE_ARGENTINE_VOICES.some((v) => v.id === safe);
  if (isBase) return false;

  const store = readStore();
  const target = store.clonedVoices.find((v) => v.id === safe);
  if (!target) return false;

  if (target.sampleAudioUrl) {
    const sampleName = path.basename(target.sampleAudioUrl);
    try {
      const samplePath = resolveInside(SAMPLES_DIR, sampleName);
      if (fs.existsSync(samplePath)) {
        fs.unlinkSync(samplePath);
      }
    } catch {
      // Ignore cleanup errors
    }
  }

  store.clonedVoices = store.clonedVoices.filter((v) => v.id !== safe);
  writeStore(store);
  return true;
}

export function saveReferenceSample(base64: string, mimeType: string): string {
  ensureDirectories();
  const extMap: Record<string, string> = {
    'audio/wav': 'wav',
    'audio/wave': 'wav',
    'audio/x-wav': 'wav',
    'audio/mpeg': 'mp3',
    'audio/mp3': 'mp3',
    'audio/webm': 'webm',
    'audio/ogg': 'ogg',
    'audio/mp4': 'm4a',
    'audio/x-m4a': 'm4a',
  };
  const ext = extMap[mimeType.toLowerCase()] || 'webm';
  const id = `sample-${crypto.randomUUID()}`;
  const filename = `${id}.${ext}`;
  const fullPath = resolveInside(SAMPLES_DIR, filename);
  fs.writeFileSync(fullPath, Buffer.from(base64, 'base64'));
  return `/api/samples/${filename}`;
}

export function getSampleFilePath(filename: string): string | null {
  if (!/^[a-zA-Z0-9_-]+\.(wav|mp3|webm|ogg|m4a)$/.test(filename)) {
    return null;
  }
  const fullPath = resolveInside(SAMPLES_DIR, filename);
  return fs.existsSync(fullPath) ? fullPath : null;
}

export function saveClipAudio(
  wavBuffer: Buffer,
  meta: Omit<GeneratedClip, 'id' | 'audioUrl' | 'createdAt'>
): GeneratedClip {
  ensureDirectories();
  const id = `clip-${crypto.randomUUID()}`;
  const filename = `${id}.wav`;
  const fullPath = resolveInside(CLIPS_DIR, filename);
  fs.writeFileSync(fullPath, wavBuffer);

  const clip: GeneratedClip = {
    id,
    ...meta,
    audioUrl: `/api/clips/${filename}`,
    createdAt: new Date().toISOString(),
  };

  const store = readStore();
  store.clips = [clip, ...store.clips].slice(0, 40);
  writeStore(store);
  return clip;
}

export function listClips(): GeneratedClip[] {
  return readStore().clips;
}

export function getClipFilePath(filename: string): string | null {
  if (!/^[a-zA-Z0-9_-]+\.wav$/.test(filename)) {
    return null;
  }
  const fullPath = resolveInside(CLIPS_DIR, filename);
  return fs.existsSync(fullPath) ? fullPath : null;
}

export function removeClip(id: string): boolean {
  const safe = sanitizeId(id);
  const store = readStore();
  const exists = store.clips.some((c) => c.id === safe);
  if (!exists) return false;

  try {
    const clipPath = resolveInside(CLIPS_DIR, `${safe}.wav`);
    if (fs.existsSync(clipPath)) {
      fs.unlinkSync(clipPath);
    }
  } catch {
    // Ignore cleanup errors
  }

  store.clips = store.clips.filter((c) => c.id !== safe);
  writeStore(store);
  return true;
}
