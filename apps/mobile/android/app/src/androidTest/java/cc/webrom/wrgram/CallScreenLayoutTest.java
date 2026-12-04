package cc.webrom.wrgram;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.os.SystemClock;
import android.view.ContextThemeWrapper;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.io.FileOutputStream;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;

/** Synthetic view only: no account, Telegram request, microphone or outgoing call. */
@RunWith(AndroidJUnit4.class)
public class CallScreenLayoutTest {
    @Test public void controlsFitNarrowScreensWithLargeFontsAndActionsStayConnected(){
        var instrumentation=InstrumentationRegistry.getInstrumentation();
        instrumentation.runOnMainSync(()->{
            for(float font:new float[]{1f,2f}){
                Configuration config=new Configuration(instrumentation.getTargetContext().getResources().getConfiguration());config.fontScale=font;
                Context context=new ContextThemeWrapper(instrumentation.getTargetContext().createConfigurationContext(config),R.style.AppTheme);
                final int[] actions={0};Runnable action=()->actions[0]++;
                CallScreenView view=new CallScreenView(context,Palette.get("telegram-night"),new CallScreenView.Actions(action,action,action,action,action,action,action));
                view.render(new CallScreenView.Model("Contacto de prueba con un nombre completo", "En llamada",SystemClock.elapsedRealtime()-65000,true,true,false,false,true,false,true,"Audífonos con cable","🔑 🌳 🐱 ☀️"));
                int width=Math.round(320*context.getResources().getDisplayMetrics().density);
                view.measure(View.MeasureSpec.makeMeasureSpec(width,View.MeasureSpec.EXACTLY),View.MeasureSpec.makeMeasureSpec(0,View.MeasureSpec.UNSPECIFIED));
                view.layout(0,0,width,view.getMeasuredHeight());assertButtons(view,width,context.getResources().getDisplayMetrics().density);
                Button mute=find(view,"Activar micrófono");assertNotNull(mute);mute.performClick();assertEquals(1,actions[0]);
                if(font==1f)save(context,view,"call-connected.png");
                view.render(new CallScreenView.Model("Contacto de prueba","Llamada finalizada",0,false,false,false,true,false,false,false,"Automático",""));
                assertNotNull(find(view,"Volver a llamar"));view.stopTimer();
            }
        });
    }
    private static void assertButtons(View view,int width,float density){
        if(view instanceof Button button){assertTrue("Botón demasiado ancho: "+button.getText(),button.getMeasuredWidth()<=width);assertTrue("Control demasiado pequeño",button.getMeasuredHeight()>=48*density);}
        if(view instanceof ViewGroup group)for(int i=0;i<group.getChildCount();i++){View child=group.getChildAt(i);if(child.getVisibility()==View.GONE)continue;assertTrue("Desbordamiento horizontal",child.getRight()<=group.getWidth());assertButtons(child,width,density);}
    }
    private static Button find(View view,String text){
        if(view instanceof Button button&&button.getText().toString().equals(text))return button;
        if(view instanceof ViewGroup group)for(int i=0;i<group.getChildCount();i++){Button match=find(group.getChildAt(i),text);if(match!=null)return match;}return null;
    }
    private static void save(Context context,View view,String name){
        try{Bitmap bitmap=Bitmap.createBitmap(view.getWidth(),view.getHeight(),Bitmap.Config.ARGB_8888);view.draw(new Canvas(bitmap));
            if(android.os.Build.VERSION.SDK_INT>=29){
                android.content.ContentValues values=new android.content.ContentValues();values.put(android.provider.MediaStore.Downloads.DISPLAY_NAME,"call-connected-"+System.currentTimeMillis()+".png");values.put(android.provider.MediaStore.Downloads.MIME_TYPE,"image/png");values.put(android.provider.MediaStore.Downloads.RELATIVE_PATH,android.os.Environment.DIRECTORY_DOWNLOADS+"/WRGram-call-review");
                android.net.Uri uri=context.getContentResolver().insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI,values);if(uri==null)throw new IllegalStateException("Output unavailable");
                try(var output=context.getContentResolver().openOutputStream(uri)){if(output==null)throw new IllegalStateException("Output unavailable");bitmap.compress(Bitmap.CompressFormat.PNG,100,output);}
            }else{File folder=new File(context.getExternalFilesDir(null),"call-review");if(!folder.isDirectory()&&!folder.mkdirs())throw new IllegalStateException("Output unavailable");try(FileOutputStream output=new FileOutputStream(new File(folder,name))){bitmap.compress(Bitmap.CompressFormat.PNG,100,output);}}
            bitmap.recycle();
        }catch(Exception error){throw new AssertionError(error);}
    }
}
