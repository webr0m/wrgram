package cc.webrom.wrgram;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.drinkless.tdlib.TdApi;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public class AvatarPhotoTest {
    @Test public void registersBothAvatarSizesWithoutDownloadingThem()throws Exception{
        WrgramApplication app=(WrgramApplication)InstrumentationRegistry.getInstrumentation().getTargetContext().getApplicationContext();NativeMediaStore store=new NativeMediaStore(app,app.telegram());
        try{
            JSONObject photo=AvatarPhoto.create(store,file(81001),file(81002),null,"Canal de prueba");
            assertEquals(81001,photo.getInt("id"));assertEquals(160,photo.getInt("width"));assertEquals(2,photo.getJSONArray("variants").length());assertEquals(640,photo.getJSONArray("variants").getJSONObject(1).getInt("width"));
            assertFalse(photo.getBoolean("ready"));assertFalse(photo.toString().contains("/data/"));
            java.lang.reflect.Field downloads=NativeMediaStore.class.getDeclaredField("downloading");downloads.setAccessible(true);assertTrue(((java.util.Set<?>)downloads.get(store)).isEmpty());
            assertEquals(640,AvatarPhoto.create(store,null,file(81002),null,"Perfil").getInt("width"));
            assertNull(AvatarPhoto.create(store,null,null,null,"Sin foto"));
            TdApi.Minithumbnail mini=new TdApi.Minithumbnail();mini.data=new byte[]{1,2,3};assertEquals(0,AvatarPhoto.create(store,null,null,mini,"Solo vista previa").getInt("id"));
        }finally{store.clear();}
    }
    private static TdApi.File file(int id){TdApi.File file=new TdApi.File();file.id=id;file.size=2000;file.expectedSize=2000;return file;}
}
