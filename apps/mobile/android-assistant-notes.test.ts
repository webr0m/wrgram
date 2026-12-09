import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (name: string) => readFileSync(new URL(`./android/app/src/main/java/cc/webrom/wrgram/${name}.java`, import.meta.url), 'utf8');

describe('notas de WR IA sin abrir otra instancia de WRGram', () => {
  it('el botón existente abre solo el diálogo sobre ShellActivity, no MainActivity', () => {
    const bridge = read('NativeBridge');
    const branch = bridge.match(/case "native\.assistant":(.*?)break;/)?.[1];
    expect(branch).toContain('AssistantNotesDialog.show(activity,assistant)');
    expect(branch).toContain('a.ok(true)');
    expect(branch).not.toMatch(/startActivity|Intent|MainActivity/);
    const dialog = read('AssistantNotesDialog');
    expect(dialog).toContain('show(ShellActivity activity, AssistantController assistant)');
    expect(dialog).toContain('Dialogs.builder(activity)');
    expect(dialog).not.toMatch(/MainActivity|startActivity|new AssistantController|assistant\.(status|send|select|clear|revoke)\(/);
  });

  it('conserva las notas cifradas existentes sin transmitirlas ni migrarlas', () => {
    const dialog = read('AssistantNotesDialog');
    expect(dialog).toContain('AssistantNotes.read(activity)');
    expect(dialog).toContain('AssistantNotes.add(activity, title, content)');
    expect(dialog).toContain('AssistantNotes.clear(activity)');
    expect(dialog).toContain('storage().execute(');
    expect(dialog).not.toMatch(/https?:|HttpURLConnection|TdApi|localStorage|evaluateJavascript/);
    expect(read('AssistantNotes')).toContain('"assistant-notes.v1.enc"');
  });

  it('permite crear notas y revisar propuestas sin guardar ni borrar al abrir', () => {
    const dialog = read('AssistantNotesDialog');
    expect(dialog).toContain('setPositiveButton("Crear nota", null)');
    expect(dialog).toContain('assistant.proposals()');
    expect(dialog).toContain('setOnClickListener(view -> review(proposal))');
    expect(dialog).toContain('setPositiveButton("Guardar nota cifrada", null)');
    expect(dialog).toContain('setPositiveButton("Borrar notas personales", null)');
    expect(dialog).toContain('setNegativeButton("Cancelar", null)');
    const open = dialog.match(/private void open\(\) \{([\s\S]*?)private boolean visible\(\)/)?.[1];
    expect(open).toBeDefined();
    expect(open).not.toMatch(/AssistantNotes\.(add|clear)/);
    expect(dialog).toContain('input("Título de tu nota", 80, false)');
    expect(dialog).toContain('input("Contenido local de la nota", 5000, true)');
  });

  it('no reabre ventanas al terminar una lectura si se cerró o bloqueó la app', () => {
    const dialog = read('AssistantNotesDialog');
    expect(dialog).toContain('!activity.isFinishing() && !activity.isDestroyed() && AppLock.isUnlocked()');
    expect(dialog).toContain('ageAccess().allowed()');
    expect(dialog).toContain('dialog != null && dialog.isShowing()');
    expect(dialog).toContain('if (!visible()) return; busy = false; actions(true); done.accept(result)');
    expect(dialog).toContain('if (busy || !visible()) return;');
    expect(dialog).toContain('source.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(false)');
  });
});
