export type GeminiVoiceName = 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';

export type VoiceCategory = 'base_ar' | 'cloned_test';

export type CallCenterDepartment =
  | 'Atención al Cliente'
  | 'Cobranzas'
  | 'Ventas Consultivas'
  | 'Mesa de Ayuda Técnica'
  | 'Retención y Fidelización';

export type ArgentineRegion =
  | 'Buenos Aires (Rioplatense)'
  | 'Córdoba'
  | 'Rosario'
  | 'Mendoza'
  | 'Posadas (Misiones)';

export type PacePreset = 'pausado' | 'natural' | 'agil';
export type WarmthPreset = 'formal' | 'equilibrada' | 'calida';
export type AcousticEnv = 'estudio' | 'telefonia_sip' | 'oficina';

export interface VoiceProfile {
  id: string;
  name: string;
  roleTitle: string;
  department: CallCenterDepartment;
  region: ArgentineRegion;
  category: VoiceCategory;
  baseVoice: GeminiVoiceName;
  avatarUrl?: string;
  stylePrompt: string;
  traits: string[];
  sampleTranscript?: string;
  sampleAudioUrl?: string;
  createdAt: string;
}

export interface ProsodyOverrides {
  pace: PacePreset;
  warmth: WarmthPreset;
  environment: AcousticEnv;
  customDirection?: string;
}

export interface CallScriptTemplate {
  id: string;
  title: string;
  department: CallCenterDepartment;
  mode: 'single' | 'dialogue';
  text: string;
  dialogueLines?: DialogueLine[];
}

export interface DialogueLine {
  speaker: 'Agente' | 'Cliente';
  text: string;
}

export interface GeneratedClip {
  id: string;
  mode: 'single' | 'dialogue' | 'qa_batch';
  voiceId: string;
  voiceName: string;
  title: string;
  textPreview: string;
  audioUrl: string;
  durationSec: number;
  latencyMs: number;
  model: string;
  createdAt: string;
}

export interface BatchQaItemResult {
  id: string;
  label: string;
  text: string;
  status: 'ok' | 'error';
  audioUrl?: string;
  durationSec?: number;
  latencyMs?: number;
  error?: string;
}
