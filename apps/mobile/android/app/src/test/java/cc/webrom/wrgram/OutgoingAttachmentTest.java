package cc.webrom.wrgram;

import java.io.File;
import java.nio.file.Files;
import java.util.concurrent.CompletableFuture;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

import static org.junit.Assert.*;

public class OutgoingAttachmentTest {
    @Rule public TemporaryFolder temp=new TemporaryFolder();

    private OutgoingAttachment draft(File folder,String name)throws Exception{
        OutgoingAttachment item=new OutgoingAttachment();
        item.path=new File(folder,name);
        Files.write(item.path.toPath(),new byte[]{1,2,3,4});
        return item;
    }

    @Test public void pendingResponseAndDialogCleanupCannotDeleteTheUploadInput()throws Exception{
        OutgoingAttachment item=draft(temp.newFolder("picker"),"IMG-20240417-WA0067.jpg");
        File original=item.path;
        String input=item.prepare(temp.getRoot(),"primary","photos",false);
        item.submitted();
        // The callback only means "message created". The native uploader opens it later.
        item.discard();
        item.discard(); // late onClose / Activity.destroy / timeout cleanup
        byte[] uploaded=CompletableFuture.supplyAsync(()->{
            try{return Files.readAllBytes(new File(input).toPath());}
            catch(Exception error){throw new AssertionError(error);}
        }).get();
        assertArrayEquals(new byte[]{1,2,3,4},uploaded);
        assertFalse(original.exists());
        assertTrue(input.startsWith(new File(temp.getRoot(),"telegram/files/photos").getAbsolutePath()+File.separator));
    }

    @Test public void cancellingAnUnsubmittedDraftStillDeletesIt()throws Exception{
        OutgoingAttachment item=draft(temp.newFolder("cancel"),"image.png");
        item.prepare(temp.getRoot(),"primary","photos",false);
        File file=item.path;
        item.discard();
        assertFalse(file.exists());
        assertFalse(file.getParentFile().exists());
    }

    @Test public void timeoutAndFailureKeepTheSourceForTdlibAndRetry()throws Exception{
        OutgoingAttachment item=draft(temp.newFolder("timeout"),"image.webp");
        String path=item.prepare(temp.getRoot(),"primary","photos",false);
        item.submitted();
        // No final update, or UpdateMessageSendFailed: a UI discard isn't a cancellation.
        item.discard();
        assertTrue(new File(path).canRead());
        assertEquals(path,item.prepare(temp.getRoot(),"primary","photos",false));
    }

    @Test public void albumsDoNotDeleteSiblingsOrOverwriteEqualNames()throws Exception{
        File folder=temp.newFolder("album");
        OutgoingAttachment first=draft(folder,"one.jpg"),second=draft(folder,"two.jpg");
        first.prepare(temp.getRoot(),"primary","photos",false);
        assertTrue(second.path.exists());
        second.prepare(temp.getRoot(),"primary","photos",false);
        OutgoingAttachment duplicate=draft(temp.newFolder("other"),"one.jpg");
        duplicate.prepare(temp.getRoot(),"primary","photos",false);
        assertNotEquals(first.path,duplicate.path);
        assertTrue(first.path.exists());
        assertTrue(second.path.exists());
    }

    @Test public void filesBelongToTheCorrectAccountAndCacheCategory()throws Exception{
        String slot="0123456789abcdef0123456789abcdef";
        for(String type:new String[]{"photos","documents","animations","videos","music","voice","video_notes"}){
            OutgoingAttachment item=draft(temp.newFolder(),"file.bin");
            String path=item.prepare(temp.getRoot(),slot,type,false);
            assertTrue(path.startsWith(new File(temp.getRoot(),"accounts/"+slot+"/telegram/files/"+type).getAbsolutePath()+File.separator));
        }
        OutgoingAttachment secret=draft(temp.newFolder(),"secret.jpg");
        String path=secret.prepare(temp.getRoot(),slot,"photos",true);
        assertTrue(path.startsWith(new File(temp.getRoot(),"accounts/"+slot+"/telegram/secret").getAbsolutePath()+File.separator));
    }

    @Test public void emptyMissingOrInvalidFilesAreRefusedBeforeSubmission()throws Exception{
        OutgoingAttachment item=new OutgoingAttachment();
        assertThrows(IllegalArgumentException.class,()->item.prepare(temp.getRoot(),"primary","photos",false));
        item.path=temp.newFile("empty.jpg");
        assertThrows(IllegalArgumentException.class,()->item.prepare(temp.getRoot(),"primary","photos",false));
        item.path=new File(temp.getRoot(),"missing.jpg");
        assertThrows(IllegalArgumentException.class,()->item.prepare(temp.getRoot(),"primary","photos",false));
        OutgoingAttachment valid=draft(temp.newFolder(),"valid.jpg");
        assertThrows(IllegalArgumentException.class,()->valid.prepare(temp.getRoot(),"primary","../escape",false));
        assertThrows(IllegalArgumentException.class,()->valid.prepare(temp.getRoot(),"../account","photos",false));
    }

    @Test public void missingOrHostileProviderNamesDoNotBreakImport(){
        assertEquals("archivo",OutgoingAttachment.safeName(null,"archivo"));
        assertEquals("foto",OutgoingAttachment.safeName("   ","foto"));
        assertEquals("foto",OutgoingAttachment.safeName("../image.jpg","foto"));
        assertEquals("imagen_2026.jpg",OutgoingAttachment.safeName("imagen/2026.jpg","foto"));
        assertEquals(90,OutgoingAttachment.safeName("a".repeat(100)+".jpg","foto").length());
    }
}
