import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const policy = readFileSync(new URL('../../public/android/privacy/index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../../public/android/privacy/privacy.css', import.meta.url), 'utf8');
const props = readFileSync(new URL('../../../mobile/android/version.properties', import.meta.url), 'utf8');
const versionName = /versionName=(.+)/.exec(props)?.[1].trim() ?? '';
const versionCode = /versionCode=(.+)/.exec(props)?.[1].trim() ?? '';

describe('política pública de Android aprobada', () => {
  it('identifica la app, responsable y contacto aprobados sin campos pendientes', () => {
    expect(policy).toContain('cc.webrom.wrgram');
    expect(policy).toContain('Rodrigo Olmos, Chile');
    expect(policy).toContain('mailto:ridrogo@gmail.com');
    expect(policy).not.toMatch(/PENDIENTE|\[TODO\]|BORRADOR/);
  });
  it('distingue el control local, Telegram y la IA opcional con consentimiento', () => {
    expect(policy).toContain('No solicita ni registra fecha de nacimiento o país de residencia');
    expect(policy).toContain('17 años o más');
    expect(policy).toContain('los términos y requisitos de registro que proporciona Telegram');
    expect(policy).toContain('no tienen cifrado de extremo a extremo');
    expect(policy).toContain('La generación de WR IA está habilitada');
    expect(policy).toContain('consentimiento explícito');
    expect(policy).toContain('https://console.groq.com/docs/your-data');
  });
  it('describe la alternancia de cuota gratuita, el límite diario y la retención de Workers AI', () => {
    expect(policy).toContain('Conjunto gratuito · Alternancia automática');
    expect(policy).toContain('Groq Free');
    expect(policy).toContain('10.000 Neurons diarios compartidos por cuenta');
    expect(policy).toContain('en Workers Free el exceso detiene solicitudes');
    expect(policy).toContain('no reintenta con el otro si uno falla');
    expect(policy).toContain('Cloudflare Workers AI y Z.ai');
    expect(policy).toContain('https://developers.cloudflare.com/workers-ai/platform/data-usage/');
  });
  it('ofrece instrucciones de eliminación sin confundirlas con borrar Telegram', () => {
    expect(policy).toContain('id="eliminar-datos"');
    expect(policy).toContain('90 días');
    expect(policy).toContain('Desinstalar no garantiza revocar la sesión remota');
    expect(policy).toContain('WRGram no permite crear ni eliminar una cuenta de Telegram');
    expect(policy).toContain('No se promete un plazo contractual');
  });
  it('no añade JavaScript ni rastreadores y respeta la CSP existente', () => {
    expect(policy).not.toMatch(/<script|<iframe|<form|style=/i);
    expect(policy).toContain('href="/android/privacy/privacy.css"');
    expect(policy).toContain('lang="es"');
    expect(css).toContain('focus-visible');
    expect(css).toContain('@media');
  });
  it('describe las funciones que la app sí tiene: chats secretos, agenda opt-in y grabación', () => {
    expect(policy).not.toContain('no implementa chats secretos');
    expect(policy).not.toContain('no sube la agenda');
    expect(policy).not.toContain('no hay grabación propia');
    expect(policy).toContain('sí permite crear chats secretos');
    expect(policy).toContain('Sincronización automática');
    expect(policy).toContain('hasta 200 contactos');
    expect(policy).toContain('nota de voz');
    expect(policy).toContain('videomensaje');
    expect(policy).toContain('última ubicación conocida');
    expect(policy).toContain('Las Mini Apps, Telegraph y el reproductor de vídeo heredan la protección'); expect(policy).toContain('Permite capturas de pantalla en las listas, los ajustes y las llamadas'); expect(policy).toContain('chats privados, secretos o con contenido protegido'); expect(policy).toContain('si no se conoce el origen, se protegen por defecto');
    expect(policy).not.toContain('Limitación conocida de esta versión');
  });
  it('describe la fuente Giphy de la pestaña de GIF: nuestro proxy, consentimiento y tope de archivo', () => {
    expect(policy).toContain('<strong>GIF de Giphy.</strong>');
    expect(policy).toContain('El término de búsqueda viaja por HTTPS hasta <code>wrgram.webrom.cc</code>');
    expect(policy).toContain('calificación pg-13');
    expect(policy).toContain('la IP del teléfono y tu cuenta de Telegram no llegan a Giphy');
    expect(policy).toContain('requiere un consentimiento explícito en pantalla la primera vez que se busca');
    expect(policy).toContain('no funciona si el servidor no tiene configurada la clave de Giphy');
    expect(policy).toContain('El límite por descarga es 12 MB.');
    expect(policy).toContain('la app descarga el GIF a su almacenamiento privado y lo sube a Telegram');
    // La fuente vieja sigue descrita con sus palabras de siempre: Giphy se suma, no sustituye.
    expect(policy).toContain('Buscar GIF en línea transmite el término al bot de GIF configurado por Telegram.');
    // Y el único enlace saliente son las condiciones y la política de Giphy, sin scripts ni formularios.
    expect(policy.split('href="https://giphy.com').length - 1).toBe(2);
    expect(policy).not.toMatch(/giphy\.com\/(?!terms|privacy)/);
  });
  it('cubre el transporte nuevo de la Bot API: host directo, token local y guarda previa', () => {
    expect(policy).toContain('Bot API de Telegram');
    expect(policy).toContain('api.telegram.org');
    expect(policy).toContain('@BotFather');
    expect(policy).toContain('sellado además contra tu cuenta');
    expect(policy).toContain('se elimina al cerrar sesión');
    expect(policy).toContain('Olvidar este bot');
    expect(policy).toContain('no vuelve a mostrarse en pantalla');
    expect(policy).toContain('comprueba con Telegram que ese bot sea administrador');
    expect(policy).toContain('WRGram no intermedia esa conexión');
  });
  it('cubre editar, borrar y fijar lo publicado sin vender borrado de historial', () => {
    expect(policy).toContain('si editas, borras, fijas o desfijas un mensaje ya publicado, el identificador de ese mensaje');
    expect(policy).toContain('no usa la Bot API');
    expect(policy).toContain('el conjunto de permisos que eliges');
    expect(policy).toContain('Sacar al bot del chat no borra lo que ya publicó');
    expect(policy).toContain('no guarda el texto que publicas');
    expect(policy).not.toContain('sacarlo del chat borra');
  });
  it('cubre el fondo de la cuenta que sí viaja a Telegram y la ubicación en directo', () => {
    expect(policy).toContain('<strong>Fondo de la cuenta.</strong>');
    expect(policy).toContain('hueco independiente para el modo claro y para el oscuro');
    expect(policy).toContain('no se sube ningún archivo');
    expect(policy).not.toContain('El fondo se puede reemplazar desde Temas y no se transmite a Telegram');
    expect(policy).toContain('<strong>Ubicación en directo.</strong>');
    expect(policy).toContain('quince minutos, una hora, ocho horas o veinticuatro horas');
    expect(policy).toContain('seis segundos o te has movido doce metros');
    expect(policy).toContain('al cerrarla deja de actualizarse sola');
  });
  it('anuncia la versión de Android que está empaquetada ahora mismo', () => {
    expect(versionName).toMatch(/^\d+\.\d+\.\d+/);
    expect(policy).toContain(`${versionName} (código ${versionCode})`);
    expect(policy).not.toMatch(/código (?:[12]?\d|3[0-3])\)/);
    expect(policy).not.toContain('32 MB');
    expect(policy).toContain('4 GB con Telegram Premium');
    expect(policy).toContain('cerrar el diálogo no cancela un envío ya iniciado');
  });
  it('no vende la pantalla de Complementos como un cartel sin función', () => {
    expect(policy).toContain('abre Mini Apps reales');
    expect(policy).not.toContain('es una propuesta');
    expect(policy).not.toContain('no descarga código externo');
  });
});
