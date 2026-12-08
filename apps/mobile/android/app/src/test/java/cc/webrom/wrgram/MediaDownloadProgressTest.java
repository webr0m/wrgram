package cc.webrom.wrgram;

import org.drinkless.tdlib.TdApi;
import org.junit.Test;
import static org.junit.Assert.*;

public final class MediaDownloadProgressTest {
    private static TdApi.File file(long size, long downloaded) {
        TdApi.File file=new TdApi.File();file.id=7;file.size=size;
        file.local=new TdApi.LocalFile();file.local.downloadedSize=downloaded;file.local.path="/private/session/secret";
        return file;
    }
    @Test public void countersAreAllowlistedAndReal() throws Exception {
        var row=MediaDownloadProgress.project(file(1000,375));
        assertEquals(7,row.getInt("id"));assertEquals(375,row.getLong("downloaded"));assertEquals(1000,row.getLong("total"));
        assertEquals(3,row.length());assertFalse(row.toString().contains("private"));
    }
    @Test public void expectedSizeIsUsedUntilFinalSizeIsKnown() throws Exception {
        var file=file(0,20);file.expectedSize=100;
        assertEquals(100,MediaDownloadProgress.project(file).getLong("total"));
    }
    @Test public void unknownAndCorruptCountersAreSafe() throws Exception {
        assertEquals(0,MediaDownloadProgress.project(file(-1,-10)).getLong("downloaded"));
        assertEquals(0,MediaDownloadProgress.project(file(0,20)).getLong("total"));
        assertEquals(100,MediaDownloadProgress.project(file(100,120)).getLong("downloaded"));
    }
    @Test public void invalidFilesDoNotExposeProgress() throws Exception {
        assertNull(MediaDownloadProgress.project(null));var file=file(10,1);file.id=0;assertNull(MediaDownloadProgress.project(file));
        file.id=1;file.local=null;assertNull(MediaDownloadProgress.project(file));
    }
}
