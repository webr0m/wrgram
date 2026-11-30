import { Component, type ErrorInfo, type ReactNode } from 'react';
import './error-boundary.css';

/**
 * Lo que queda en pantalla cuando un panel revienta a mitad del pintado. Sin borde no se ve nada: React desmonta el
 * árbol entero y el hueco lo rellena el `--canvas` de `tokens.css:1`, un rectángulo negro que el usuario lee como
 * «se colgó WRGram» y que solo se quita recargando la pestaña. Es lo que pasó con los temas del foro (ronda FJ):
 * el `sort` contra un objeto lanzó dentro del renderizado y la pestaña se fue a negro sin decir nada.
 *
 * Va en su propio módulo, y no dentro de `App.tsx`, por dos razones: `App.tsx` es lo que se protege, así que un
 * error de sintaxis o de pintado en él no puede quedar cubierto por sí mismo; y el andamio de `?preview=1`
 * (`preview.ts`) monta la interfaz sin `main.tsx`, así que el borde tiene que poder envolverse aparte.
 */
export function FailedPanel({ message }: { message: string }) {
  return (
    <main className="panel-fatal" role="alert">
      <h1>Esta pantalla no se pudo pintar.</h1>
      <p>Recarga para volver a intentarlo. La sesión sigue abierta y no se ha enviado ni borrado nada.</p>
      {message ? <p className="panel-fatal-detail">{message}</p> : null}
      <button type="button" onClick={() => window.location.reload()}>Volver a cargar</button>
    </main>
  );
}

/** El único `ErrorBoundary` de la interfaz compartida: el de `apps/web/src/components/ErrorBoundary.tsx` no viaja al paquete de Android. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { message: string }> {
  state: { message: string } = { message: '' };
  static getDerivedStateFromError(error: unknown): { message: string } {
    return { message: error instanceof Error ? error.message : String(error ?? '') };
  }
  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('WRGram', error, info.componentStack);
  }
  render(): ReactNode {
    return this.state.message ? <FailedPanel message={this.state.message} /> : this.props.children;
  }
}
