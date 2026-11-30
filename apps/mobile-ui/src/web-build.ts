/**
 * La marca de la compilación que se está ejecutando (lote de diagnóstico del 404, 29 de noviembre de 2026).
 *
 * **Por qué hace falta.** El log del miniPC contaba 524 peticiones de archivo rebotadas con 404 y no decía desde
 * qué JavaScript salieron. `EMPTY.version` de `contract.ts` vale lo mismo en el bundle publicado que en el que
 * sigue en la caché del navegador, así que la única cosa que los separa es el nombre con hash que Vite escribe
 * en el `<script type="module">` de la página: `index-BXX7IZ2i.js`. Con ese nombre en el `x-wrgram-build` del rpc
 * y en el `?b=` de las URLs de archivo, un 404 dice si lo pidió la compilación corregida o un cliente viejo.
 *
 * **Por qué no usa la versión.** La versión la escribe una persona en tres archivos a la vez y puede quedarse
 * descolgada del artefacto; el nombre del bundle lo produce la propia compilación y no se puede desanclar solo.
 */
let cached: string | undefined;

/** El nombre del archivo, sin ruta ni extensión, recortado al alfabeto que el servidor admite en el log. */
function tagOf(raw: string): string {
  const path = raw.split('#')[0].split('?')[0];
  const base = path.slice(path.lastIndexOf('/') + 1);
  return base.replace(/\.[A-Za-z0-9]+$/, '').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 64);
}

export function buildTag(): string {
  if (cached !== undefined) return cached;
  // El script de entrada de la página es el bundle publicado; `import.meta.url` es el mismo módulo cuando la
  // pantalla se sirvió sin `<script>` (las pruebas del puerto, que corren en Node y no tienen documento).
  const script = typeof document === 'undefined' ? '' : document.querySelector('script[type="module"][src]')?.getAttribute('src') ?? '';
  const self = typeof import.meta?.url === 'string' ? import.meta.url : '';
  cached = tagOf(script || self) || 'sin-bundle';
  return cached;
}

/** La URL de un archivo de esta sesión, con la marca pegada: un `<img>` no puede poner cabeceras. */
export function mediaHrefWithTag(base: string, id: number): string {
  return `${base}/media/${id}?b=${encodeURIComponent(buildTag())}`;
}
