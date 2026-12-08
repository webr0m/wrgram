package cc.webrom.wrgram;

import org.drinkless.tdlib.TdApi;
import org.json.JSONObject;

/** Allowlisted byte counters: no local paths, remote identifiers or session data. */
final class MediaDownloadProgress {
    static JSONObject project(TdApi.File file) throws Exception {
        if (file == null || file.id <= 0 || file.local == null) return null;
        long total = Math.max(0, Math.max(file.size, file.expectedSize));
        long downloaded = Math.max(0, file.local.downloadedSize);
        if (total > 0) downloaded = Math.min(downloaded, total);
        return new JSONObject().put("id", file.id).put("downloaded", downloaded).put("total", total);
    }
}
