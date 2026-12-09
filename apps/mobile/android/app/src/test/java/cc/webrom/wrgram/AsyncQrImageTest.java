package cc.webrom.wrgram;

import java.util.ArrayDeque;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.Test;
import static org.junit.Assert.*;

public class AsyncQrImageTest {
    @Test public void encodesOnWorkerThenPublishesOnUiAndCaches() {
        AsyncQrImage cache = new AsyncQrImage();
        ArrayDeque<Runnable> worker = new ArrayDeque<>(), ui = new ArrayDeque<>();
        AtomicInteger renders = new AtomicInteger(), notices = new AtomicInteger();
        AsyncQrImage.Encoder encoder = value -> { renders.incrementAndGet(); return "png:" + value; };
        assertEquals("", cache.image("tg://login?a", worker::add, ui::add, encoder, notices::incrementAndGet));
        assertEquals(0, renders.get());
        worker.remove().run();
        assertEquals(0, notices.get());
        ui.remove().run();
        assertEquals(1, notices.get());
        assertEquals("png:tg://login?a", cache.image("tg://login?a", worker::add, ui::add, encoder, notices::incrementAndGet));
        assertTrue(worker.isEmpty());
        assertEquals(1, renders.get());
    }

    @Test public void staleLoginAndDetachedResultsCannotBePublished() {
        AsyncQrImage cache = new AsyncQrImage();
        ArrayDeque<Runnable> worker = new ArrayDeque<>(), ui = new ArrayDeque<>();
        AtomicInteger notices = new AtomicInteger();
        cache.image("tg://login?old", worker::add, ui::add, value -> value, notices::incrementAndGet);
        cache.image("tg://login?new", worker::add, ui::add, value -> value, notices::incrementAndGet);
        worker.remove().run();
        ui.remove().run();
        assertEquals(0, notices.get());
        worker.remove().run();
        cache.clear();
        ui.remove().run();
        assertEquals(0, notices.get());
    }

    @Test public void invalidAndFailedEncodingsNeverLeakOrRetryContinuously() {
        AsyncQrImage cache = new AsyncQrImage();
        ArrayDeque<Runnable> worker = new ArrayDeque<>(), ui = new ArrayDeque<>();
        AtomicInteger notices = new AtomicInteger();
        assertEquals("", cache.image("https://example.com", worker::add, ui::add, value -> value, notices::incrementAndGet));
        assertTrue(worker.isEmpty());
        cache.image("tg://login?bad", worker::add, ui::add, value -> { throw new Exception("encode"); }, notices::incrementAndGet);
        worker.remove().run();
        ui.remove().run();
        assertEquals("", cache.image("tg://login?bad", worker::add, ui::add, value -> value, notices::incrementAndGet));
        assertTrue(worker.isEmpty());
    }
}
