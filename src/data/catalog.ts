import type { CallScriptTemplate, VoiceProfile } from '../types/voice';

export const BASE_ARGENTINE_VOICES: VoiceProfile[] = [
  {
    id: 'valentina-ar',
    name: 'Valentina Gómez',
    roleTitle: 'Atención al Cliente y Fidelización',
    department: 'Atención al Cliente',
    region: 'Buenos Aires (Rioplatense)',
    category: 'base_ar',
    baseVoice: 'Kore',
    avatarUrl: '/src/assets/images/avatar_valentina_ar_1795624207524.jpg',
    stylePrompt:
      'Warm, empathetic 28-year-old Argentine woman from Buenos Aires. Natural porteña cadence, reassuring smile in voice, crisp articulation for customer care.',
    traits: ['Voseo cálido', 'Timbre medio', 'Empatía alta'],
    createdAt: '2026-01-15T10:00:00.000Z',
  },
  {
    id: 'camila-ar',
    name: 'Camila Pereyra',
    roleTitle: 'Gestión de Cobranzas y Acuerdos',
    department: 'Cobranzas',
    region: 'Buenos Aires (Rioplatense)',
    category: 'base_ar',
    baseVoice: 'Zephyr',
    avatarUrl: '/src/assets/images/avatar_camila_ar_1795624207775.jpg',
    stylePrompt:
      'Composed, articulate 32-year-old Argentine woman. Polite firmness, zero harshness, balanced breath control ideal for payment agreements and verification.',
    traits: ['Dicción firme', 'Trato cordial', 'Claridad numérica'],
    createdAt: '2026-01-15T10:00:00.000Z',
  },
  {
    id: 'lucia-ar',
    name: 'Lucía Ferreyra',
    roleTitle: 'Ventas Consultivas y Onboarding',
    department: 'Ventas Consultivas',
    region: 'Córdoba',
    category: 'base_ar',
    baseVoice: 'Zephyr',
    avatarUrl: '/src/assets/images/avatar_lucia_ar_1795624208441.jpg',
    stylePrompt:
      'Bright, engaging 26-year-old Argentine woman with gentle Cordobesa melodic intonation. Upbeat, persuasive yet sincere tone for inbound sales.',
    traits: ['Sonrisa audible', 'Ritmo ágil', 'Tonada cordobesa'],
    createdAt: '2026-01-15T10:00:00.000Z',
  },
  {
    id: 'sofia-ar',
    name: 'Sofía Benítez',
    roleTitle: 'Mesa de Ayuda y Soporte Técnico',
    department: 'Mesa de Ayuda Técnica',
    region: 'Rosario',
    category: 'base_ar',
    baseVoice: 'Kore',
    avatarUrl: '/src/assets/images/avatar_sofia_ar_1795624208868.jpg',
    stylePrompt:
      'Patient, structured 34-year-old Argentine woman from Rosario. Measured pauses when dictating codes, URLs, or step-by-step troubleshooting instructions.',
    traits: ['Ritmo pausado', 'Paciente', 'Precisión técnica'],
    createdAt: '2026-01-15T10:00:00.000Z',
  },
  {
    id: 'julieta-misiones-ar',
    name: 'Julieta Acosta',
    roleTitle: 'Retención y Atención Cercana (NEA)',
    department: 'Retención y Fidelización',
    region: 'Posadas (Misiones)',
    category: 'base_ar',
    baseVoice: 'Kore',
    avatarUrl: '/src/assets/images/avatar_julieta_misiones_1795625437424.jpg',
    stylePrompt:
      'Warm, calm 27-year-old Argentine woman from Posadas, Misiones. Soft melodic NEA Litoral inflection, gentle approachable smile, soothing cadence ideal for retention and empathetic customer care.',
    traits: ['Tonada misionera', 'Trato sereno', 'Empatía cercana'],
    createdAt: '2026-01-15T10:00:00.000Z',
  },
];

export const INITIAL_CLONED_TEST_VOICES: VoiceProfile[] = [
  {
    id: 'clone-qa-palermo',
    name: 'Agustina (Clon QA · Palermo)',
    roleTitle: 'Perfil Clonado de Prueba — Retención',
    department: 'Retención y Fidelización',
    region: 'Buenos Aires (Rioplatense)',
    category: 'cloned_test',
    baseVoice: 'Kore',
    stylePrompt:
      'Cloned test persona modeled on a soft-spoken 30-year-old female supervisor from Palermo. Intimate microphone proximity, calm de-escalation inflection, smooth Rioplatense voseo.',
    traits: ['Perfil de prueba', 'Desescalamiento', 'Baja sibilancia'],
    sampleTranscript:
      'Hola, quedate tranquilo que lo revisamos juntos ahora mismo para darte una solución.',
    createdAt: '2026-02-10T14:30:00.000Z',
  },
  {
    id: 'clone-qa-ivr',
    name: 'Micaela (Clon QA · IVR Bancario)',
    roleTitle: 'Perfil Clonado de Prueba — IVR & Validación',
    department: 'Atención al Cliente',
    region: 'Buenos Aires (Rioplatense)',
    category: 'cloned_test',
    baseVoice: 'Zephyr',
    stylePrompt:
      'Cloned test persona modeled on an Argentine institutional IVR announcer. Neutral-warm tone, crisp enunciation of digits and menu options, studio clarity.',
    traits: ['Perfil de prueba', 'Lectura de dígitos', 'IVR'],
    sampleTranscript:
      'Bienvenido al centro de atención. Por favor, ingresá los ocho dígitos de tu DNI seguidos de numeral.',
    createdAt: '2026-02-14T09:15:00.000Z',
  },
];

export const CALL_CENTER_TEMPLATES: CallScriptTemplate[] = [
  {
    id: 'tpl-bienvenida-ivr',
    title: 'Bienvenida IVR y Validación DNI',
    department: 'Atención al Cliente',
    mode: 'single',
    text: 'Hola, gracias por comunicarte con Atención al Cliente. <breath> Soy Valentina. Para agilizar tu consulta, ¿me decís tu nombre y los últimos cuatro números de tu DNI?',
  },
  {
    id: 'tpl-retencion',
    title: 'Retención con Beneficio Comercial',
    department: 'Retención y Fidelización',
    mode: 'single',
    text: 'Entiendo perfectamente tu punto, Martín. <breath> Antes de avanzar con la baja, te cuento que tenés disponible una bonificación del cuarenta por ciento por seis meses sin permanencia. ¿Querés que la activemos ahora?',
  },
  {
    id: 'tpl-cobranza',
    title: 'Acuerdo de Pago Amigable',
    department: 'Cobranzas',
    mode: 'single',
    text: 'Buenos días, ¿hablo con Carolina? Te llamo desde el área de gestión de cuentas. Notamos un saldo pendiente de la factura de este mes y queríamos ofrecerte abonarlo en dos cuotas sin interés desde la app.',
  },
  {
    id: 'tpl-soporte',
    title: 'Guía de Reinicio Técnico',
    department: 'Mesa de Ayuda Técnica',
    mode: 'single',
    text: 'Quedate tranquila que lo resolvemos en un minuto. <breath> Fijate en la parte trasera del módem, presioná el botón gris durante diez segundos y contame qué color toma la luz principal.',
  },
  {
    id: 'tpl-dual-llamada',
    title: 'Llamada Entrante: Consulta de Facturación',
    department: 'Atención al Cliente',
    mode: 'dialogue',
    text: '',
    dialogueLines: [
      {
        speaker: 'Agente',
        text: 'Buenas tardes, gracias por llamar a Soporte. <breath> Mi nombre es Valentina, ¿en qué te puedo ayudar hoy?',
      },
      {
        speaker: 'Cliente',
        text: 'Hola Valentina, ¿qué tal? Mirá, me llegó un cargo extra en la factura de este mes y no entiendo de qué es.',
      },
      {
        speaker: 'Agente',
        text: '|mhm| Claro, te entiendo. Quedate tranquilo que ya mismo lo reviso en tu cuenta. ¿Me pasás tu número de DNI, por favor?',
      },
      {
        speaker: 'Cliente',
        text: 'Sí, |dale| es treinta y cuatro millones doscientos diez mil ciento ochenta.',
      },
      {
        speaker: 'Agente',
        text: 'Perfecto, ahí lo encontré. <breath> Efectivamente fue un error de bonificación que ya te estoy reintegrando en el acto.',
      },
    ],
  },
];

export const BATCH_QA_PHRASES = [
  {
    id: 'qa-saludo',
    label: 'Saludo y apertura',
    text: 'Hola, buenas tardes. Gracias por comunicarte con nuestro centro de atención, ¿con quién tengo el gusto de hablar?',
  },
  {
    id: 'qa-dni',
    label: 'Confirmación numérica',
    text: 'Perfecto, me confirmás entonces tu DNI treinta y cinco millones ochocientos cuarenta mil doscientos nueve, ¿es correcto?',
  },
  {
    id: 'qa-empatia',
    label: 'Contención y empatía',
    text: 'Entiendo tu molestia y te pido disculpas por la demora. Quedate tranquilo que me ocupo personalmente de dejarlo resuelto hoy.',
  },
  {
    id: 'qa-cierre',
    label: 'Cierre de llamada',
    text: 'Tu número de gestión es el cuatro ocho nueve dos. ¿Te puedo ayudar con algo más antes de finalizar la llamada? Que tengas un excelente día.',
  },
];
