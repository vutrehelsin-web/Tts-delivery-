import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCurlSnippet,
  buildNodeSnippet,
  buildStyleDirective,
  estimateWavDurationSec,
  formatDuration,
  isValidGeminiVoice,
  sanitizeId,
  validateCloneProfileInput,
  validateDialogueInput,
  validateSingleTtsInput,
} from './voiceLogic';

test('buildStyleDirective includes Argentine Rioplatense inflection and overrides', () => {
  const result = buildStyleDirective(
    {
      region: 'Buenos Aires (Rioplatense)',
      department: 'Cobranzas',
      stylePrompt: 'Clear diction, calm confidence.',
    },
    {
      pace: 'pausado',
      warmth: 'equilibrada',
      environment: 'telefonia_sip',
      customDirection: 'Soften closing phrase.',
    }
  );

  assert.match(result, /Rioplatense/);
  assert.match(result, /Cobranzas/);
  assert.match(result, /Clear diction/);
  assert.match(result, /VoIP telephony/);
  assert.match(result, /Soften closing phrase/);
  assert.equal(result.includes('..'), false);
});

test('buildStyleDirective supports Posadas (Misiones) regional inflection', () => {
  const result = buildStyleDirective(
    {
      region: 'Posadas (Misiones)',
      department: 'Retención y Fidelización',
      stylePrompt: 'Soft melodic NEA cadence',
    },
    {
      pace: 'natural',
      warmth: 'calida',
      environment: 'estudio',
    }
  );
  assert.match(result, /Posadas, Misiones NEA/);
  assert.match(result, /Soft melodic NEA cadence/);
});

test('validateSingleTtsInput rejects empty text, missing voice, and oversized payloads', () => {
  assert.equal(validateSingleTtsInput('', 'valentina-ar').valid, false);
  assert.equal(validateSingleTtsInput('Hola, ¿cómo estás?', '').valid, false);
  assert.equal(validateSingleTtsInput('a'.repeat(4001), 'valentina-ar').valid, false);
  assert.equal(validateSingleTtsInput('Hola, te llamo desde soporte.', 'valentina-ar').valid, true);
});

test('validateDialogueInput enforces both Agente and Cliente lines', () => {
  assert.equal(
    validateDialogueInput([{ speaker: 'Agente', text: 'Hola!' }], 'valentina-ar').valid,
    false
  );
  assert.equal(
    validateDialogueInput(
      [
        { speaker: 'Agente', text: 'Hola, soy Valentina.' },
        { speaker: 'Agente', text: '¿Con quién hablo?' },
      ],
      'valentina-ar'
    ).valid,
    false
  );
  assert.equal(
    validateDialogueInput(
      [
        { speaker: 'Agente', text: 'Buenas tardes, ¿hablo con Martín?' },
        { speaker: 'Cliente', text: 'Sí, |mhm| decime.' },
      ],
      'valentina-ar'
    ).valid,
    true
  );
});

test('validateCloneProfileInput validates name and either sample or description', () => {
  assert.equal(
    validateCloneProfileInput({
      name: 'A',
      department: 'Ventas Consultivas',
      styleDescription: 'Voz cálida porteña',
      hasAudioSample: false,
    }).valid,
    false
  );
  assert.equal(
    validateCloneProfileInput({
      name: 'Mora QA',
      department: 'Ventas Consultivas',
      styleDescription: 'corta',
      hasAudioSample: false,
    }).valid,
    false
  );
  assert.equal(
    validateCloneProfileInput({
      name: 'Mora QA',
      department: 'Ventas Consultivas',
      styleDescription: '',
      hasAudioSample: true,
    }).valid,
    true
  );
});

test('estimateWavDurationSec computes 24kHz 16-bit mono WAV duration accurately', () => {
  assert.equal(estimateWavDurationSec(44), 0);
  // 48,000 bytes PCM = 1.0 second
  assert.equal(estimateWavDurationSec(44 + 48000), 1.0);
  // 120,000 bytes PCM = 2.5 seconds
  assert.equal(estimateWavDurationSec(44 + 120000), 2.5);
  assert.equal(formatDuration(2.5), '2.5 s');
});

test('sanitizeId and isValidGeminiVoice prevent unsafe inputs', () => {
  assert.equal(sanitizeId('../../etc/passwd'), 'etcpasswd');
  assert.equal(sanitizeId('clip_123-abc'), 'clip_123-abc');
  assert.equal(isValidGeminiVoice('Kore'), true);
  assert.equal(isValidGeminiVoice('Zephyr'), true);
  assert.equal(isValidGeminiVoice('UnknownVoice'), false);
});

test('integration snippet builders include active voice and endpoint', () => {
  const curl = buildCurlSnippet({
    origin: 'https://vozsur.example',
    voiceId: 'camila-ar',
    text: 'Hola "Martín", te llamo por tu plan.',
    pace: 'natural',
    warmth: 'calida',
    environment: 'estudio',
  });
  assert.match(curl, /https:\/\/vozsur\.example\/api\/tts\/single/);
  assert.match(curl, /camila-ar/);

  const node = buildNodeSnippet({
    origin: 'https://vozsur.example',
    voiceId: 'camila-ar',
    text: 'Hola Martín',
    pace: 'natural',
    warmth: 'calida',
    environment: 'estudio',
  });
  assert.match(node, /fetch\("https:\/\/vozsur\.example\/api\/tts\/single"/);
});
