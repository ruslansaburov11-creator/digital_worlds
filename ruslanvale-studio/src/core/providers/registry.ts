import type { ProviderInfo } from './types'

export const PROVIDERS: ProviderInfo[] = [
  { id: 'anthropic', name: 'Anthropic Claude', kind: ['llm'], status: 'planned', keyLabel: 'API key', docsUrl: 'https://docs.anthropic.com/', description: 'Разбивка сценария на сцены, визуальные промпты.' },
  { id: 'openai', name: 'OpenAI', kind: ['llm', 'image'], status: 'planned', keyLabel: 'API key', docsUrl: 'https://platform.openai.com/docs', description: 'LLM и генерация изображений.' },
  { id: 'google-ai', name: 'Google AI (Gemini / Imagen / Veo)', kind: ['llm', 'image', 'video'], status: 'planned', keyLabel: 'API key', docsUrl: 'https://ai.google.dev/', description: 'Официальный Gemini API: текст, изображения, видео.' },
  { id: 'higgsfield', name: 'Higgsfield', kind: ['image', 'video'], status: 'planned', keyLabel: 'API key', docsUrl: 'https://higgsfield.ai/', description: 'Генерация видео/изображений — только через официальный API, после согласования.' },
  { id: 'elevenlabs', name: 'ElevenLabs', kind: ['voice'], status: 'planned', keyLabel: 'xi-api-key', docsUrl: 'https://elevenlabs.io/docs', description: 'Синтез озвучки (текст → речь).' }
]
