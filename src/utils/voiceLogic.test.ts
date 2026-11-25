import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCurlSnippet,
  buildExportConfigFilename,
  buildExportConfigPayload,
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

test('buildExportConfigPayload and buildExportConfigFilename produce valid export JSON structure', () => {
  const payload = buildExportConfigPayload({
    voice: {
      id: 'julieta-misiones-ar',
      name: 'Julieta Acosta',
      roleTitle: 'Retención y Atención Cercana (NEA)',
      department: 'Retención y Fidelización',
      region: 'Posadas (Misiones)',
      category: 'base_ar',
      baseVoice: 'Kore',
      stylePrompt: 'Warm melodic NEA cadence.',
      traits: ['Tonada misionera', 'Trato sereno'],
      createdAt: '2026-01-15T10:00:00.000Z',
    },
    scriptText: '  Hola, ¿cómo estás? Te llamo desde Posadas.  ',
    overrides: {
      pace: 'pausado',
      warmth: 'calida',
      environment: 'telefonia_sip',
      customDirection: '  Enfatizar claridad  ',
    },
    endpointOrigin: 'https://voz.tudominio.com/',
    exportedAt: '2026-11-25T12:00:00.000Z',
  });

  assert.equal(payload.schemaVersion, '1.0');
  assert.equal(payload.endpoint, 'https://voz.tudominio.com/api/tts/single');
  assert.equal(payload.voice.id, 'julieta-misiones-ar');
  assert.equal(payload.voice.region, 'Posadas (Misiones)');
  assert.equal(payload.script.text, 'Hola, ¿cómo estás? Te llamo desde Posadas.');
  assert.equal(payload.script.characterCount, payload.script.text.length);
  assert.equal(payload.prosody.pace, 'pausado');
  assert.equal(payload.prosody.customDirection, 'Enfatizar claridad');
  assert.match(payload.resolvedStyleDirective, /Posadas, Misiones NEA/);
  assert.equal(payload.requestPayload.voiceId, 'julieta-misiones-ar');
  assert.equal(payload.requestPayload.overrides.environment, 'telefonia_sip');

  assert.equal(
    buildExportConfigFilename('julieta-misiones-ar', '2026-11-25T12:00:00.000Z'),
    'vozsur-config-julieta-misiones-ar-2026-11-25.json'
  );
  assert.equal(
    buildExportConfigFilename('../bad/id', '2026-11-25T12:00:00.000Z'),
    'vozsur-config-badid-2026-11-25.json'
  );
});
