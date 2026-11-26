import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  BASE_ARGENTINE_VOICES,
  INITIAL_CLONED_TEST_VOICES,
} from '../data/catalog.ts';
import type {
  ArgentineRegion,
  CallCenterDepartment,
  GeminiVoiceName,
  GeneratedClip,
  VoiceProfile,
} from '../types/voice.ts';
import { sanitizeId } from '../utils/voiceLogic.ts';

const DATA_ROOT = path.resolve(process.cwd(), 'data');
const CLIPS_DIR = path.resolve(DATA_ROOT, 'clips');
const SAMPLES_DIR = path.resolve(DATA_ROOT, 'samples');
const STORE_FILE = path.resolve(DATA_ROOT, 'store.json');

interface PersistedData {
  clonedVoices: VoiceProfile[];
  clips: GeneratedClip[];
}

interface ClonedVoiceRow {
  id: string;
  name: string;
  role_title: string;
  department: string;
  region: string;
  base_voice: string;
  style_prompt: string;
  traits: unknown;
  sample_transcript: string | null;
  sample_storage_path: string | null;
  created_at: string;
}

interface GeneratedClipRow {
  id: string;
  mode: string;
  voice_id: string;
  voice_name: string;
  title: string;
  text_preview: string;
  storage_path: string;
  duration_sec: number | string;
  latency_ms: number;
  model: string;
  created_at: string;
}

let cachedSupabase: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return false;
  if (url.includes('YOUR_PROJECT_REF') || key.includes('YOUR_SUPABASE')) return false;
  return url.startsWith('https://') || url.startsWith('http://');
}

function getSupabase(): SupabaseClient {
  if (!cachedSupabase) {
    const url = process.env.SUPABASE_URL!.trim();
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY!.trim();
    cachedSupabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cachedSupabase;
}

function getStorageBucket(): string {
  return process.env.SUPABASE_STORAGE_BUCKET?.trim() || 'vozsur-audio';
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

function readLocalStore(): PersistedData {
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

function writeLocalStore(data: PersistedData): void {
  ensureDirectories();
  fs.writeFileSync(STORE_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function mapClonedRow(row: ClonedVoiceRow): VoiceProfile {
  const sampleFilename = row.sample_storage_path ? path.basename(row.sample_storage_path) : null;
  return {
    id: row.id,
    name: row.name,
    roleTitle: row.role_title,
    department: row.department as CallCenterDepartment,
    region: row.region as ArgentineRegion,
    category: 'cloned_test',
    baseVoice: row.base_voice as GeminiVoiceName,
    stylePrompt: row.style_prompt,
    traits: Array.isArray(row.traits) ? row.traits.map(String) : ['Perfil clonado'],
    sampleTranscript: row.sample_transcript ?? undefined,
    sampleAudioUrl: sampleFilename ? `/api/samples/${sampleFilename}` : undefined,
    createdAt: row.created_at,
  };
}

function mapClipRow(row: GeneratedClipRow): GeneratedClip {
  const filename = path.basename(row.storage_path);
  const audioFormat = filename.endsWith('.mp3') ? 'mp3' : 'wav';
  const engine = row.model.startsWith('eleven_') ? 'elevenlabs' : 'gemini';
  return {
    id: row.id,
    mode: (row.mode === 'dialogue' || row.mode === 'qa_batch' ? row.mode : 'single') as GeneratedClip['mode'],
    engine,
    audioFormat,
    voiceId: row.voice_id,
    voiceName: row.voice_name,
    title: row.title,
    textPreview: row.text_preview,
    audioUrl: `/api/clips/${filename}`,
    durationSec: Number(row.duration_sec) || 0,
    latencyMs: Number(row.latency_ms) || 0,
    model: row.model,
    createdAt: row.created_at,
  };
}

export async function listAllVoices(): Promise<VoiceProfile[]> {
  if (!isSupabaseConfigured()) {
    const store = readLocalStore();
    return [...BASE_ARGENTINE_VOICES, ...store.clonedVoices];
  }

  const sb = getSupabase();
  const { data, error } = await sb
    .from('cloned_voices')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.warn('[Supabase listAllVoices] Fallback a almacenamiento local:', error.message);
    const store = readLocalStore();
    return [...BASE_ARGENTINE_VOICES, ...store.clonedVoices];
  }

  const cloned = (data as ClonedVoiceRow[]).map(mapClonedRow);
  return [...BASE_ARGENTINE_VOICES, ...cloned];
}

export async function findVoiceById(id: string): Promise<VoiceProfile | undefined> {
  const safe = sanitizeId(id);
  const voices = await listAllVoices();
  return voices.find((v) => v.id === safe);
}

export async function addClonedVoice(voice: VoiceProfile): Promise<VoiceProfile> {
  if (!isSupabaseConfigured()) {
    const store = readLocalStore();
    store.clonedVoices = [voice, ...store.clonedVoices];
    writeLocalStore(store);
    return voice;
  }

  const sb = getSupabase();
  const sampleStoragePath = voice.sampleAudioUrl
    ? `samples/${path.basename(voice.sampleAudioUrl)}`
    : null;

  const { error } = await sb.from('cloned_voices').insert({
    id: voice.id,
    name: voice.name,
    role_title: voice.roleTitle,
    department: voice.department,
    region: voice.region,
    base_voice: voice.baseVoice,
    style_prompt: voice.stylePrompt,
    traits: voice.traits,
    sample_transcript: voice.sampleTranscript ?? null,
    sample_storage_path: sampleStoragePath,
    created_at: voice.createdAt,
  });

  if (error) {
    console.error('[Supabase addClonedVoice]', error);
    throw new Error('No se pudo guardar la voz clonada en Supabase.');
  }

  return voice;
}

export async function removeClonedVoice(id: string): Promise<boolean> {
  const safe = sanitizeId(id);
  const isBase = BASE_ARGENTINE_VOICES.some((v) => v.id === safe);
  if (isBase) return false;

  if (!isSupabaseConfigured()) {
    const store = readLocalStore();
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
    writeLocalStore(store);
    return true;
  }

  const sb = getSupabase();
  const { data: existing } = await sb
    .from('cloned_voices')
    .select('id, sample_storage_path')
    .eq('id', safe)
    .maybeSingle();

  if (!existing) return false;

  const samplePath = (existing as { sample_storage_path?: string | null }).sample_storage_path;
  if (samplePath) {
    await sb.storage.from(getStorageBucket()).remove([samplePath]);
  }

  const { error } = await sb.from('cloned_voices').delete().eq('id', safe);
  if (error) {
    console.error('[Supabase removeClonedVoice]', error);
    return false;
  }
  return true;
}

export async function saveReferenceSample(base64: string, mimeType: string): Promise<string> {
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
  const buffer = Buffer.from(base64, 'base64');

  if (!isSupabaseConfigured()) {
    ensureDirectories();
    const fullPath = resolveInside(SAMPLES_DIR, filename);
    fs.writeFileSync(fullPath, buffer);
    return `/api/samples/${filename}`;
  }

  const sb = getSupabase();
  const storagePath = `samples/${filename}`;
  const { error } = await sb.storage.from(getStorageBucket()).upload(storagePath, buffer, {
    contentType: mimeType,
    upsert: true,
  });

  if (error) {
    console.error('[Supabase saveReferenceSample]', error);
    throw new Error('No se pudo subir la muestra de audio a Supabase Storage.');
  }

  return `/api/samples/${filename}`;
}

export async function readSampleAudio(
  filename: string
): Promise<{ buffer: Buffer; contentType: string } | null> {
  if (!/^[a-zA-Z0-9_-]+\.(wav|mp3|webm|ogg|m4a)$/.test(filename)) {
    return null;
  }
  const ext = path.extname(filename).slice(1).toLowerCase();
  const mimeMap: Record<string, string> = {
    wav: 'audio/wav',
    mp3: 'audio/mpeg',
    webm: 'audio/webm',
    ogg: 'audio/ogg',
    m4a: 'audio/mp4',
  };
  const contentType = mimeMap[ext] || 'application/octet-stream';

  if (!isSupabaseConfigured()) {
    const fullPath = resolveInside(SAMPLES_DIR, filename);
    if (!fs.existsSync(fullPath)) return null;
    return { buffer: fs.readFileSync(fullPath), contentType };
  }

  const sb = getSupabase();
  const { data, error } = await sb.storage
    .from(getStorageBucket())
    .download(`samples/${filename}`);

  if (error || !data) return null;
  const arr = await data.arrayBuffer();
  return { buffer: Buffer.from(arr), contentType };
}

export async function saveClipAudio(
  audioBuffer: Buffer,
  meta: Omit<GeneratedClip, 'id' | 'audioUrl' | 'createdAt'>,
  format: 'wav' | 'mp3' = 'wav'
): Promise<GeneratedClip> {
  const id = `clip-${crypto.randomUUID()}`;
  const filename = `${id}.${format}`;
  const contentType = format === 'mp3' ? 'audio/mpeg' : 'audio/wav';
  const createdAt = new Date().toISOString();

  if (!isSupabaseConfigured()) {
    ensureDirectories();
    const fullPath = resolveInside(CLIPS_DIR, filename);
    fs.writeFileSync(fullPath, audioBuffer);

    const clip: GeneratedClip = {
      id,
      ...meta,
      audioFormat: format,
      audioUrl: `/api/clips/${filename}`,
      createdAt,
    };

    const store = readLocalStore();
    store.clips = [clip, ...store.clips].slice(0, 40);
    writeLocalStore(store);
    return clip;
  }

  const sb = getSupabase();
  const storagePath = `clips/${filename}`;
  const { error: uploadErr } = await sb.storage
    .from(getStorageBucket())
    .upload(storagePath, audioBuffer, {
      contentType,
      upsert: true,
    });

  if (uploadErr) {
    console.error('[Supabase saveClipAudio upload]', uploadErr);
    throw new Error('No se pudo almacenar el clip de audio en Supabase Storage.');
  }

  const { error: dbErr } = await sb.from('generated_clips').insert({
    id,
    mode: meta.mode,
    voice_id: meta.voiceId,
    voice_name: meta.voiceName,
    title: meta.title,
    text_preview: meta.textPreview,
    storage_path: storagePath,
    duration_sec: meta.durationSec,
    latency_ms: meta.latencyMs,
    model: meta.model,
    created_at: createdAt,
  });

  if (dbErr) {
    console.error('[Supabase saveClipAudio db]', dbErr);
    throw new Error('No se pudo registrar el clip en Supabase Postgres.');
  }

  return {
    id,
    ...meta,
    audioFormat: format,
    audioUrl: `/api/clips/${filename}`,
    createdAt,
  };
}

export async function listClips(): Promise<GeneratedClip[]> {
  if (!isSupabaseConfigured()) {
    return readLocalStore().clips;
  }

  const sb = getSupabase();
  const { data, error } = await sb
    .from('generated_clips')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(40);

  if (error) {
    console.warn('[Supabase listClips] Fallback a almacenamiento local:', error.message);
    return readLocalStore().clips;
  }

  return (data as GeneratedClipRow[]).map(mapClipRow);
}

export async function readClipAudio(
  filename: string
): Promise<{ buffer: Buffer; contentType: string } | null> {
  if (!/^[a-zA-Z0-9_-]+\.(wav|mp3)$/.test(filename)) {
    return null;
  }
  const contentType = filename.endsWith('.mp3') ? 'audio/mpeg' : 'audio/wav';

  if (!isSupabaseConfigured()) {
    const fullPath = resolveInside(CLIPS_DIR, filename);
    if (!fs.existsSync(fullPath)) return null;
    return { buffer: fs.readFileSync(fullPath), contentType };
  }

  const sb = getSupabase();
  const { data, error } = await sb.storage
    .from(getStorageBucket())
    .download(`clips/${filename}`);

  if (error || !data) return null;
  const arr = await data.arrayBuffer();
  return { buffer: Buffer.from(arr), contentType };
}

export async function removeClip(id: string): Promise<boolean> {
  const safe = sanitizeId(id);

  if (!isSupabaseConfigured()) {
    const store = readLocalStore();
    const exists = store.clips.some((c) => c.id === safe);
    if (!exists) return false;

    for (const ext of ['wav', 'mp3'] as const) {
      try {
        const clipPath = resolveInside(CLIPS_DIR, `${safe}.${ext}`);
        if (fs.existsSync(clipPath)) {
          fs.unlinkSync(clipPath);
        }
      } catch {
        // Ignore cleanup errors
      }
    }

    store.clips = store.clips.filter((c) => c.id !== safe);
    writeLocalStore(store);
    return true;
  }

  const sb = getSupabase();
  const { data: existing } = await sb
    .from('generated_clips')
    .select('id, storage_path')
    .eq('id', safe)
    .maybeSingle();

  if (!existing) return false;

  const storagePath = (existing as { storage_path?: string }).storage_path;
  if (storagePath) {
    await sb.storage.from(getStorageBucket()).remove([storagePath]);
  }

  const { error } = await sb.from('generated_clips').delete().eq('id', safe);
  if (error) {
    console.error('[Supabase removeClip]', error);
    return false;
  }
  return true;
}
