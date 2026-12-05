package cc.webrom.wrgram;

import android.content.Intent;
import android.os.Bundle;
import androidx.activity.ComponentActivity;

/** Compatibility entry point for old intents. There is no age declaration screen. */
public final class AgeGateActivity extends ComponentActivity {
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        Class<?> destination=ShellActivity.canHostBundledUi(this)?ShellActivity.class:MainActivity.class;
        startActivity(new Intent(this,destination).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP));
        finish();
    }
}
