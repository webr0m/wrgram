package cc.webrom.wrgram;

import android.app.AlertDialog;
import android.text.InputFilter;
import android.text.InputType;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import java.util.concurrent.Callable;
import java.util.function.Consumer;
import org.json.JSONArray;
import org.json.JSONObject;

/** Local notes and explicit proposal review, hosted by the current UI, never the legacy activity. */
final class AssistantNotesDialog {
    private final ShellActivity activity;
    private final AssistantController assistant;
    private final Palette palette;
    private final LinearLayout list;
    private AlertDialog dialog;
    private boolean busy;

    private AssistantNotesDialog(ShellActivity activity, AssistantController assistant) {
        this.activity = activity; this.assistant = assistant; palette = Palette.get(activity);
        list = column();
    }

    static void show(ShellActivity activity, AssistantController assistant) {
        new AssistantNotesDialog(activity, assistant).open();
    }

    private void open() {
        ScrollView scroll = new ScrollView(activity); scroll.addView(list);
        dialog = Dialogs.builder(activity).setTitle("Notas personales de WR IA").setView(scroll)
            .setNegativeButton("Cerrar", null).setPositiveButton("Crear nota", null)
            .setNeutralButton("Borrar todas", null).create();
        dialog.setOnShowListener(ignored -> {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> edit());
            dialog.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener(view -> confirmClear());
            refresh();
        });
        dialog.show();
    }

    private boolean visible() {
        return !activity.isFinishing() && !activity.isDestroyed() && AppLock.isUnlocked()
            && ((WrgramApplication) activity.getApplication()).ageAccess().allowed()
            && dialog != null && dialog.isShowing();
    }

    private void refresh() {
        list.removeAllViews(); list.addView(text("Cargando notas…", 14));
        storage(() -> AssistantNotes.read(activity), notes -> render(notes), "No se pudieron abrir las notas personales cifradas.");
    }

    private void render(JSONArray notes) {
        list.removeAllViews();
        list.addView(text("Locales y cifradas en este dispositivo. No se envían a Telegram ni se añaden a las consultas de IA.", 13));
        list.addView(text("Notas guardadas · " + notes.length(), 18));
        if (notes.length() == 0) list.addView(text("No hay notas personales guardadas.", 14));
        for (int i = 0; i < notes.length(); i++) {
            JSONObject note = notes.optJSONObject(i); if (note == null) continue;
            list.addView(text(note.optString("title"), 16));
            list.addView(text(note.optString("text"), 14));
        }
        list.addView(text("Propuestas pendientes de confirmar", 18));
        if (assistant.proposals().isEmpty()) list.addView(text("No hay propuestas pendientes. Solo se guardarán si las revisas y confirmas.", 14));
        for (JSONObject proposal : assistant.proposals()) {
            Button review = new Button(activity); review.setText("Revisar nota propuesta: " + proposal.optString("title"));
            review.setOnClickListener(view -> review(proposal)); list.addView(review);
        }
    }

    private void review(JSONObject proposal) {
        if (busy || !visible()) return;
        AlertDialog confirmation = Dialogs.builder(activity).setTitle(proposal.optString("title"))
            .setMessage(proposal.optString("text") + "\n\nSolo se guardará cifrada aquí si confirmas.")
            .setNegativeButton("Cancelar", null).setPositiveButton("Guardar nota cifrada", null).create();
        confirmation.setOnShowListener(ignored -> confirmation.getButton(AlertDialog.BUTTON_POSITIVE)
            .setOnClickListener(view -> save(proposal.optString("title"), proposal.optString("text"), confirmation)));
        confirmation.show();
    }

    private void edit() {
        if (busy || !visible()) return;
        LinearLayout fields = column();
        EditText title = input("Título de tu nota", 80, false);
        EditText content = input("Contenido local de la nota", 5000, true);
        fields.addView(title); fields.addView(content);
        AlertDialog editor = Dialogs.builder(activity).setTitle("Nota personal cifrada · solo aquí").setView(fields)
            .setNegativeButton("Cancelar", null).setPositiveButton("Guardar localmente", null).create();
        editor.setOnShowListener(ignored -> editor.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            if (title.getText().toString().trim().isEmpty()) { title.setError("Escribe un título."); return; }
            if (content.getText().toString().trim().isEmpty()) { content.setError("Escribe el contenido."); return; }
            save(title.getText().toString(), content.getText().toString(), editor);
        }));
        editor.show();
    }

    private void save(String title, String content, AlertDialog source) {
        if (busy || !visible()) return;
        source.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(false);
        storage(() -> { AssistantNotes.add(activity, title, content); return true; }, ignored -> {
            source.dismiss();
            Toast.makeText(activity, "Nota personal guardada cifrada. No se envió a Telegram.", Toast.LENGTH_SHORT).show();
            refresh();
        }, "No se pudo guardar la nota. Revisa título, texto y el límite de 50 notas.",
            () -> { if (source.isShowing()) source.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(true); });
    }

    private void confirmClear() {
        if (busy || !visible()) return;
        AlertDialog confirmation = Dialogs.builder(activity).setTitle("¿Borrar todas las notas personales de WR IA?")
            .setMessage("No afecta a las notas por chat ni a Telegram. No se puede deshacer.")
            .setNegativeButton("Cancelar", null).setPositiveButton("Borrar notas personales", null).create();
        confirmation.setOnShowListener(ignored -> confirmation.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            if (busy || !visible()) return;
            confirmation.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(false);
            storage(() -> { AssistantNotes.clear(activity); return true; }, done -> { confirmation.dismiss(); refresh(); },
                "No se pudieron borrar las notas personales.",
                () -> { if (confirmation.isShowing()) confirmation.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(true); });
        }));
        confirmation.show();
    }

    private <T> void storage(Callable<T> work, Consumer<T> done, String failure) { storage(work, done, failure, () -> {}); }
    private <T> void storage(Callable<T> work, Consumer<T> done, String failure, Runnable failed) {
        if (busy || !visible()) return;
        busy = true; actions(false);
        ((WrgramApplication) activity.getApplication()).storage().execute(() -> {
            try {
                T result = work.call();
                activity.runOnUiThread(() -> { if (!visible()) return; busy = false; actions(true); done.accept(result); });
            } catch (Exception ignored) {
                activity.runOnUiThread(() -> {
                    if (!visible()) return;
                    busy = false; actions(true); failed.run();
                    Toast.makeText(activity, failure, Toast.LENGTH_LONG).show();
                    // A failed read must not leave the loading placeholder on screen.
                    if (list.getChildCount() == 1) { list.removeAllViews(); list.addView(text(failure, 14)); }
                });
            }
        });
    }

    private void actions(boolean enabled) {
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(enabled);
        dialog.getButton(AlertDialog.BUTTON_NEUTRAL).setEnabled(enabled);
    }
    private LinearLayout column() {
        LinearLayout body = new LinearLayout(activity); body.setOrientation(LinearLayout.VERTICAL);
        body.setPadding(dp(20), dp(12), dp(20), dp(12)); body.setBackgroundColor(palette.surface); return body;
    }
    private TextView text(String value, int size) {
        TextView view = new TextView(activity); view.setText(value); view.setTextSize(size); view.setTextColor(palette.ink);
        view.setPadding(0, dp(8), 0, dp(8)); view.setTextIsSelectable(true); return view;
    }
    private EditText input(String hint, int max, boolean multiline) {
        EditText view = new EditText(activity); view.setHint(hint); view.setTextColor(palette.ink); view.setHintTextColor(palette.muted);
        view.setInputType(InputType.TYPE_CLASS_TEXT | (multiline ? InputType.TYPE_TEXT_FLAG_MULTI_LINE : InputType.TYPE_TEXT_FLAG_CAP_SENTENCES));
        view.setFilters(new InputFilter[]{new InputFilter.LengthFilter(max)}); if (multiline) view.setMinLines(4); return view;
    }
    private int dp(int value) { return Math.round(value * activity.getResources().getDisplayMetrics().density); }
}
