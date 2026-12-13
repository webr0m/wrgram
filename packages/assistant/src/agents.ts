import type { WriaOption } from './options';

/** Honest UI capabilities; these are text assistants, not Telegram/file execution agents. */
export const WRIA_AGENTS: ReadonlyArray<{
  id: WriaOption; name: string; type: string; icon: 'chat' | 'pool' | 'code' | 'fast';
  description: string; capabilities: readonly string[]; limit: string;
}> = [
  { id: 'primary', name: 'Motor principal', type: 'Asistente general', icon: 'chat',
    description: 'Para conversar, entender un tema y dar forma a tus ideas.',
    capabilities: ['Redactar y resumir texto propio', 'Explicar y planificar', 'Preparar propuestas de notas'],
    limit: 'Texto. No lee tus chats ni ejecuta acciones en Telegram.' },
  { id: 'free-pool', name: 'Conjunto gratuito · Alternancia automática', type: 'Asistente gratuito', icon: 'pool',
    description: 'Para tareas de texto usando uno de los servicios gratuitos habilitados.',
    capabilities: ['Ideas y borradores', 'Organizar información propia', 'Proponer notas personales'],
    limit: 'Selección automática antes de cada consulta. Cuotas gratuitas; no cambia de motor si falla.' },
  { id: 'qoder', name: 'WRIA M4', type: 'Código y análisis', icon: 'code',
    description: 'Para consultar sobre código, desglosar problemas y revisar texto técnico.',
    capabilities: ['Explicar fragmentos que pegues', 'Proponer soluciones', 'Dividir una tarea en pasos'],
    limit: 'Solo instrucciones propias. No accede a tu repositorio, archivos ni terminal desde WRGram.' },
  { id: 'qoder-efficient', name: 'WRIA eficiente', type: 'Consultas breves', icon: 'fast',
    description: 'Para instrucciones concisas y tareas pequeñas con el motor eficiente configurado.',
    capabilities: ['Respuestas breves', 'Reescrituras y listas', 'Consultas de código acotadas'],
    limit: 'La velocidad y disponibilidad dependen del servicio. Sin respaldo automático.' },
];
