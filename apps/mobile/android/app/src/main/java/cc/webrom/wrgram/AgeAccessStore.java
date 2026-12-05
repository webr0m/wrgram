package cc.webrom.wrgram;

import android.content.Context;
import java.io.File;
import java.nio.file.Files;
import java.time.LocalDate;

/** Compatibility for existing bridge callers. WRGram no longer collects age or residence. */
final class AgeAccessStore {
    AgeAccessStore(Context context) {
        // Retire only the former product declaration; never touch Telegram sessions or their keys.
        try { Files.deleteIfExists(new File(context.getNoBackupFilesDir(), "age-access.v1.enc").toPath()); }
        catch (Exception ignored) { /* A failed cleanup must not prevent Telegram login. */ }
    }
    synchronized AgePolicy.Receipt receipt() { return null; }
    synchronized boolean allowed() { return true; }
    synchronized boolean blocked() { return false; }
    synchronized void reload() {}
    /** Legacy callers are acknowledged without inspecting or persisting their declaration. */
    synchronized void declare(String ignoredCountry, LocalDate ignoredBirth) {}
    synchronized void forgetApproval() {}
}
