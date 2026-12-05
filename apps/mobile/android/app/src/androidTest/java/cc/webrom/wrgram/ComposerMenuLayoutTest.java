package cc.webrom.wrgram;

import android.view.View;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONObject;
import org.json.JSONTokener;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;

/** Actual React controls and command hook, isolated from Telegram and from real sessions. */
@RunWith(AndroidJUnit4.class)
public class ComposerMenuLayoutTest {
    @Test public void integratedMenusFitAndCommandsPrepareADraftWithoutSending()throws Exception{
        var instrumentation=InstrumentationRegistry.getInstrumentation();String html;
        try(var input=instrumentation.getContext().getAssets().open("composer-review.html");var output=new java.io.ByteArrayOutputStream()){byte[] buffer=new byte[8192];int count;while((count=input.read(buffer))!=-1)output.write(buffer,0,count);html=output.toString(StandardCharsets.UTF_8.name());}
        for(int widthDp:new int[]{320,390})for(int zoom:new int[]{100,200}){
            AtomicReference<WebView> current=new AtomicReference<>();CountDownLatch loaded=new CountDownLatch(1);
            instrumentation.runOnMainSync(()->{
                WebView web=new WebView(instrumentation.getTargetContext());current.set(web);web.setLayerType(View.LAYER_TYPE_SOFTWARE,null);web.getSettings().setJavaScriptEnabled(true);web.getSettings().setBlockNetworkLoads(true);web.getSettings().setUseWideViewPort(true);web.getSettings().setTextZoom(zoom);
                float density=web.getResources().getDisplayMetrics().density;int width=Math.round(widthDp*density),height=Math.round(760*density);web.measure(View.MeasureSpec.makeMeasureSpec(width,View.MeasureSpec.EXACTLY),View.MeasureSpec.makeMeasureSpec(height,View.MeasureSpec.EXACTLY));web.layout(0,0,width,height);
                web.setWebViewClient(new WebViewClient(){@Override public void onPageFinished(WebView view,String url){loaded.countDown();}});web.loadDataWithBaseURL("https://appassets.androidplatform.net/",html,"text/html","UTF-8",null);
            });
            assertTrue(loaded.await(20,TimeUnit.SECONDS));
            JSONObject ready=await(current.get(),"!!document.querySelector('.composer-commands')");assertTrue(ready.toString(),ready.getBoolean("ok"));
            JSONObject geometry=read(current.get(),"({bad:[...document.querySelectorAll('.composer button')].filter(b=>{const c=document.querySelector('.composer').getBoundingClientRect(),r=b.getBoundingClientRect();return r.left<c.left-1||r.right>c.right+1||r.width<39||r.height<43;}).map(b=>b.getAttribute('aria-label')),field:document.querySelector('.rich-field').getBoundingClientRect().width,old:document.querySelectorAll('.sender-bar,.bot-composer-tools').length,avatar:!!document.querySelector('.composer-identity img')})");
            assertEquals("Overflow at "+widthDp+"/"+zoom+": "+geometry,0,geometry.getJSONArray("bad").length());assertTrue(geometry.toString(),geometry.getDouble("field")>=40);assertEquals(0,geometry.getInt("old"));assertTrue(geometry.getBoolean("avatar"));
            read(current.get(),"(document.querySelector('.composer-commands').click(),{})");assertTrue(await(current.get(),"document.querySelectorAll('.bot-command-list button').length===2").getBoolean("ok"));
            JSONObject panel=read(current.get(),"(()=>{const r=document.querySelector('.bot-command-list').getBoundingClientRect(),c=document.querySelector('.composer').getBoundingClientRect();return {visible:r.height>0&&r.top>=0&&r.bottom<=c.top+1,width:r.width};})()");assertTrue(panel.toString(),panel.getBoolean("visible"));assertTrue(panel.toString(),panel.getDouble("width")>200);
            if(widthDp==390&&zoom==100){Thread.sleep(250);instrumentation.runOnMainSync(()->savePreview(current.get()));}
            read(current.get(),"(window.composerReview.back(),{})");assertTrue(await(current.get(),"!document.querySelector('.bot-command-list')").getBoolean("ok"));
            read(current.get(),"(document.querySelector('.composer-commands').click(),{})");assertTrue(await(current.get(),"!!document.querySelector('.bot-command-list button')").getBoolean("ok"));
            read(current.get(),"(document.querySelector('.bot-command-list button').click(),{})");assertTrue(await(current.get(),"window.composerReview.text()==='/help@review_bot '").getBoolean("ok"));
            JSONObject traffic=read(current.get(),"({reads:window.composerRequests.filter(q=>q.method==='bot.commands').length,writes:window.composerRequests.filter(q=>/send|senders.set/.test(q.method)).length})");assertEquals(1,traffic.getInt("reads"));assertEquals(0,traffic.getInt("writes"));
            instrumentation.runOnMainSync(()->current.get().destroy());
        }
    }
    private static JSONObject await(WebView web,String expression)throws Exception{
        for(int attempt=0;attempt<40;attempt++){JSONObject result=read(web,"({ok:Boolean("+expression+")})");if(result.getBoolean("ok"))return result;Thread.sleep(50);}
        return read(web,"({ok:Boolean("+expression+"),errors:window.composerErrors,requests:window.composerRequests,body:document.body.innerText.slice(0,500)})");
    }
    private static JSONObject read(WebView web,String expression)throws Exception{
        CountDownLatch done=new CountDownLatch(1);AtomicReference<String> result=new AtomicReference<>();InstrumentationRegistry.getInstrumentation().runOnMainSync(()->web.evaluateJavascript("JSON.stringify("+expression+")",value->{result.set(value);done.countDown();}));assertTrue(done.await(10,TimeUnit.SECONDS));return new JSONObject((String)new JSONTokener(result.get()).nextValue());
    }
    private static void savePreview(WebView web){
        if(android.os.Build.VERSION.SDK_INT<29)return;
        android.graphics.Bitmap bitmap=android.graphics.Bitmap.createBitmap(web.getWidth(),web.getHeight(),android.graphics.Bitmap.Config.ARGB_8888);web.draw(new android.graphics.Canvas(bitmap));
        android.content.ContentValues values=new android.content.ContentValues();values.put(android.provider.MediaStore.Downloads.DISPLAY_NAME,"composer-menu-"+System.currentTimeMillis()+".png");values.put(android.provider.MediaStore.Downloads.MIME_TYPE,"image/png");values.put(android.provider.MediaStore.Downloads.RELATIVE_PATH,android.os.Environment.DIRECTORY_DOWNLOADS+"/WRGram-composer-review");
        try{var uri=web.getContext().getContentResolver().insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI,values);if(uri==null)throw new IllegalStateException("No output");try(var output=web.getContext().getContentResolver().openOutputStream(uri)){if(output==null)throw new IllegalStateException("No output stream");bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG,100,output);}}catch(Exception error){throw new AssertionError(error);}finally{bitmap.recycle();}
    }
}
