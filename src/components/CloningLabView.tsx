import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mic,
  Play,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  ArgentineRegion,
  CallCenterDepartment,
  GeminiVoiceName,
  VoiceProfile,
} from '../types/voice';
import { validateCloneProfileInput } from '../utils/voiceLogic';
import { VoiceAvatar } from './VoiceAvatar';

interface CloningLabViewProps {
  voices: VoiceProfile[];
  onVoiceCreated: (voice: VoiceProfile) => void;
  onVoiceDeleted: (id: string) => void;
  onTestInStudio: (voiceId: string) => void;
}

const DEPARTMENTS: CallCenterDepartment[] = [
  'Atención al Cliente',
  'Cobranzas',
  'Ventas Consultivas',
  'Mesa de Ayuda Técnica',
  'Retención y Fidelización',
];

const REGIONS: ArgentineRegion[] = [
  'Buenos Aires (Rioplatense)',
  'Córdoba',
  'Rosario',
  'Mendoza',
  'Posadas (Misiones)',
];

export function CloningLabView({
  voices,
  onVoiceCreated,
  onVoiceDeleted,
  onTestInStudio,
}: CloningLabViewProps) {
  const [name, setName] = useState('');
  const [department, setDepartment] = useState<CallCenterDepartment>('Atención al Cliente');
  const [region, setRegion] = useState<ArgentineRegion>('Buenos Aires (Rioplatense)');
  const [preferredBase, setPreferredBase] = useState<'auto' | 'Kore' | 'Zephyr'>('auto');
  const [styleDescription, setStyleDescription] = useState('');

  const [sampleBase64, setSampleBase64] = useState<string | null>(null);
  const [sampleMimeType, setSampleMimeType] = useState<string | null>(null);
  const [sampleName, setSampleName] = useState<string | null>(null);
  const [samplePreviewUrl, setSamplePreviewUrl] = useState<string | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const clonedVoices = voices.filter((v) => v.category === 'cloned_test');

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (samplePreviewUrl) URL.revokeObjectURL(samplePreviewUrl);
    };
  }, [samplePreviewUrl]);

  function clearSample() {
    if (samplePreviewUrl) URL.revokeObjectURL(samplePreviewUrl);
    setSampleBase64(null);
    setSampleMimeType(null);
    setSampleName(null);
    setSamplePreviewUrl(null);
  }

  function handleFileSelected(file: File | undefined) {
    if (!file) return;
    setErrorMsg(null);
    if (file.size > 7.5 * 1024 * 1024) {
      setErrorMsg('El archivo supera los 7.5 MB permitidos para análisis.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      const base64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : result;
      if (samplePreviewUrl) URL.revokeObjectURL(samplePreviewUrl);
      setSampleBase64(base64);
      setSampleMimeType(file.type || 'audio/wav');
      setSampleName(file.name);
      setSamplePreviewUrl(URL.createObjectURL(file));
    };
    reader.readAsDataURL(file);
  }

  async function startRecording() {
    setErrorMsg(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Tu navegador no soporta grabación de micrófono en este contexto.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          const resStr = typeof reader.result === 'string' ? reader.result : '';
          const idx = resStr.indexOf(',');
          const b64 = idx >= 0 ? resStr.slice(idx + 1) : resStr;
          if (samplePreviewUrl) URL.revokeObjectURL(samplePreviewUrl);
          setSampleBase64(b64);
          setSampleMimeType(blob.type.split(';')[0] || 'audio/webm');
          setSampleName(`grabacion-mic-${recordingSeconds}s.webm`);
          setSamplePreviewUrl(URL.createObjectURL(blob));
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setErrorMsg(
        'No se pudo acceder al micrófono. Verificá los permisos o subí un archivo de audio.'
      );
    }
  }

  function stopRecording() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  }

  async function handleCreateClone(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const validation = validateCloneProfileInput({
      name,
      department,
      styleDescription,
      hasAudioSample: Boolean(sampleBase64),
    });

    if (!validation.valid) {
      setErrorMsg(validation.error ?? 'Completá los datos requeridos.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: {
        name: string;
        department: CallCenterDepartment;
        region: ArgentineRegion;
        styleDescription: string;
        baseVoice?: GeminiVoiceName;
        sampleBase64?: string;
        sampleMimeType?: string;
      } = {
        name: name.trim(),
        department,
        region,
        styleDescription: styleDescription.trim(),
      };

      if (preferredBase !== 'auto') {
        payload.baseVoice = preferredBase;
      }
      if (sampleBase64 && sampleMimeType) {
        payload.sampleBase64 = sampleBase64;
        payload.sampleMimeType = sampleMimeType;
      }

      const res = await fetch('/api/voices/clone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { voice?: VoiceProfile; error?: string };
      if (!res.ok || !data.voice) {
        throw new Error(data.error || 'No se pudo crear el perfil de voz clonada.');
      }

      onVoiceCreated(data.voice);
      setSuccessMsg(`Voz "${data.voice.name}" analizada y lista para pruebas en estudio.`);
      setName('');
      setStyleDescription('');
      clearSample();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al analizar la muestra.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDelete(voice: VoiceProfile) {
    setDeletingId(voice.id);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/voices/${encodeURIComponent(voice.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const d = (await res.json()) as { error?: string };
        throw new Error(d.error || 'No se pudo eliminar la voz.');
      }
      onVoiceDeleted(voice.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al eliminar la voz.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left 7 cols: Create / Clone Voice Lab */}
      <section
        aria-labelledby="clone-form-heading"
        className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-5"
      >
        <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
          <h2 id="clone-form-heading" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Laboratorio de Clonación para Pruebas
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Subí o grabá una muestra de audio de referencia (o describí el timbre objetivo). El sistema
            transcribe y extrae la huella prosódica para generar un perfil clonado usable en el estudio y
            las pruebas QA.
          </p>
        </div>

        <form onSubmit={handleCreateClone} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="clone-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Nombre del Perfil Clonado
              </label>
              <input
                id="clone-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Florencia QA · Retención"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="clone-dept" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Área de Call Center
              </label>
              <select
                id="clone-dept"
                value={department}
                onChange={(e) => setDepartment(e.target.value as CallCenterDepartment)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              >
                {DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="clone-region" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Variante Regional Argentina
              </label>
              <select
                id="clone-region"
                value={region}
                onChange={(e) => setRegion(e.target.value as ArgentineRegion)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              >
                {REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="clone-base" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Base Acústica Femenina
              </label>
              <select
                id="clone-base"
                value={preferredBase}
                onChange={(e) =>
                  setPreferredBase(e.target.value as 'auto' | 'Kore' | 'Zephyr')
                }
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              >
                <option value="auto">Detección automática</option>
                <option value="Kore">Kore (Timbre medio y cálido)</option>
                <option value="Zephyr">Zephyr (Timbre claro y brillante)</option>
              </select>
            </div>
          </div>

          {/* Audio Upload or Microphone Capture */}
          <div className="space-y-2.5">
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Muestra de Voz de Referencia (Opcional si detallás notas abajo)
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700/80 text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer transition-colors">
                <Upload className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                <span>Subir audio (.wav, .mp3, .webm)</span>
                <input
                  type="file"
                  accept="audio/*"
                  className="sr-only"
                  onChange={(e) => handleFileSelected(e.target.files?.[0])}
                />
              </label>

              {!isRecording ? (
                <button
                  type="button"
                  onClick={startRecording}
                  className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors"
                >
                  <Mic className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Grabar muestra con micrófono</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/60 hover:bg-red-100 dark:hover:bg-red-900/60 text-sm font-medium text-red-700 dark:text-red-300 transition-colors"
                >
                  <Square className="w-4 h-4 fill-current" />
                  <span className="font-mono tabular-nums">
                    Detener grabación ({recordingSeconds} s)
                  </span>
                </button>
              )}
            </div>

            {samplePreviewUrl && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                    {sampleName}
                  </p>
                  <audio controls src={samplePreviewUrl} className="w-full mt-2 h-8" />
                </div>
                <button
                  type="button"
                  onClick={clearSample}
                  className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 self-start sm:self-center shrink-0"
                >
                  Quitar muestra
                </button>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="clone-notes" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Notas Acústicas y Estilo de Locución
            </label>
            <textarea
              id="clone-notes"
              rows={3}
              value={styleDescription}
              onChange={(e) => setStyleDescription(e.target.value)}
              placeholder="Ej: Mujer argentina de 30 años, tono suave y sereno, pausas claras al validar DNI, voseo porteño sin apuro..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-600 focus:outline-none"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-sm text-red-800 dark:text-red-200"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600 dark:text-red-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="flex items-start gap-2.5 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-900 dark:text-emerald-200"
            >
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 transition-colors"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Analizando muestra y clonando...</span>
                </>
              ) : (
                <span>Analizar y Crear Voz de Prueba</span>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Right 5 cols: Cloned Test Voices Catalog */}
      <section
        aria-labelledby="cloned-list-heading"
        className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4"
      >
        <div className="border-b border-slate-100 dark:border-slate-800 pb-3 flex items-center justify-between gap-2">
          <div>
            <h2 id="cloned-list-heading" className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Voces Clonadas para Pruebas
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Perfiles activos en el entorno de QA
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
            {clonedVoices.length} perfiles
          </span>
        </div>

        {clonedVoices.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Todavía no creaste voces clonadas
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Usá el formulario de la izquierda para registrar tu primer perfil de prueba.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {clonedVoices.map((voice) => (
              <article key={voice.id} className="py-4 first:pt-1 last:pb-1 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <VoiceAvatar name={voice.name} isCloned size="sm" />
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {voice.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {voice.department} · {voice.region} · {voice.baseVoice}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDelete(voice)}
                    disabled={deletingId === voice.id}
                    aria-label={`Eliminar ${voice.name}`}
                    className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md transition-colors shrink-0"
                  >
                    {deletingId === voice.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                  </button>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {voice.stylePrompt}
                </p>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {voice.traits.join(' · ')}
                </p>

                {voice.sampleTranscript && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 italic bg-slate-50 dark:bg-slate-950 rounded-lg px-3 py-2 border border-slate-100 dark:border-slate-800">
                    “{voice.sampleTranscript}”
                  </p>
                )}

                {voice.sampleAudioUrl && (
                  <audio controls src={voice.sampleAudioUrl} className="w-full h-8" />
                )}

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => onTestInStudio(voice.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-lg transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Probar en Estudio</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
