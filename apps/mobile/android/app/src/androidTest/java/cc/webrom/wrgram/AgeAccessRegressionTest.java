package cc.webrom.wrgram;

import static org.junit.Assert.*;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.io.File;
import java.nio.file.Files;
import java.time.LocalDate;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class AgeAccessRegressionTest {
    @Test public void missingOrDeniedReceiptsDoNotBlockLogin()throws Exception{
        AccessTestSupport.reset();var app=AccessTestSupport.app();
        File receipt=new File(app.getNoBackupFilesDir(),"age-access.v1.enc");
        byte[] key=SessionKey.load(app);Files.write(receipt.toPath(),new byte[]{1,2,3,4});
        AgeAccessStore store=new AgeAccessStore(app);
        assertTrue(store.allowed());assertFalse(store.blocked());assertNull(store.receipt());assertFalse(receipt.exists());
        assertArrayEquals(key,SessionKey.load(app));
    }
    @Test public void legacyDeclarationDoesNotPersistResidenceOrBirthDate()throws Exception{
        AccessTestSupport.reset();var app=AccessTestSupport.app();var store=new AgeAccessStore(app);
        store.declare("invalid",LocalDate.now());store.forgetApproval();store.reload();
        assertTrue(store.allowed());assertFalse(store.blocked());
        assertFalse(new File(app.getNoBackupFilesDir(),"age-access.v1.enc").exists());
    }
}
