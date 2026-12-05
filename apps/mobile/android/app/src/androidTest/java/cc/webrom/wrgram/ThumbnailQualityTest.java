package cc.webrom.wrgram;

import android.graphics.Bitmap;
import android.view.View;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONObject;
import org.json.JSONTokener;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;

/** Real React and CSS, real decodes, synthetic files; no real account or network. */
@RunWith(AndroidJUnit4.class)
public class ThumbnailQualityTest {
    @Test public void photosUpgradeAndCachedRemountsRemainSharp()throws Exception{
        var instrumentation=InstrumentationRegistry.getInstrumentation();String html;
        try(var input=instrumentation.getContext().getAssets().open("media-review.html");var output=new ByteArrayOutputStream()){byte[] buffer=new byte[8192];int count;while((count=input.read(buffer))!=-1)output.write(buffer,0,count);html=output.toString(StandardCharsets.UTF_8.name());}
        // Give the isolated controls fixed boxes just as the avatar/photo hosts in the application do.
        html=html.replace("</style>","#quality-avatar .media-view,#quality-photo .media-view{display:block;width:100%;height:100%}#quality-avatar img,#quality-photo img{width:100%;height:100%;object-fit:cover}</style>");
        final String page=html;AtomicReference<WebView> current=new AtomicReference<>();CountDownLatch loaded=new CountDownLatch(1);var requests=ConcurrentHashMap.<Integer>newKeySet();
        instrumentation.runOnMainSync(()->{
            WebView web=new WebView(instrumentation.getTargetContext());current.set(web);web.getSettings().setJavaScriptEnabled(true);web.getSettings().setUseWideViewPort(true);
            float density=web.getResources().getDisplayMetrics().density;int width=Math.round(390*density),height=Math.round(760*density);web.measure(View.MeasureSpec.makeMeasureSpec(width,View.MeasureSpec.EXACTLY),View.MeasureSpec.makeMeasureSpec(height,View.MeasureSpec.EXACTLY));web.layout(0,0,width,height);
            web.setWebViewClient(new WebViewClient(){
                @Override public void onPageFinished(WebView view,String url){loaded.countDown();}
                @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest request){
                    String path=request.getUrl().getPath();if(path==null||!path.matches("/media/[0-9]+"))return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
                    int id=Integer.parseInt(path.substring(7));requests.add(id);int size=switch(id){case 101->160;case 102->640;case 201->90;case 202->320;default->1280;};
                    Bitmap bitmap=Bitmap.createBitmap(size,size,Bitmap.Config.ARGB_8888);bitmap.eraseColor(0xff4088cc);ByteArrayOutputStream output=new ByteArrayOutputStream();bitmap.compress(Bitmap.CompressFormat.PNG,100,output);bitmap.recycle();
                    return new WebResourceResponse("image/png",null,200,"OK",java.util.Map.of("Cache-Control","max-age=3600"),new ByteArrayInputStream(output.toByteArray()));
                }
            });web.loadDataWithBaseURL("https://appassets.androidplatform.net/",page,"text/html","UTF-8",null);
        });
        try{
            assertTrue(loaded.await(20,TimeUnit.SECONDS));WebView web=current.get();
            until(web,"[...document.querySelectorAll('#root .media-view')].length===2&&[...document.querySelectorAll('#root .media-view')].every(e=>e.classList.contains('media-sharp')&&e.querySelector('img')?.complete&&e.querySelector('img')?.naturalWidth>=e.clientWidth*devicePixelRatio)");
            assertTrue(requests.contains(101));assertFalse("Small avatar should not fetch the full profile",requests.contains(102));assertTrue(requests.contains(203));assertFalse("No speculative tiny photo fetch",requests.contains(201));assertFalse(requests.contains(202));
            read(web,"(window.mediaReview.enlarge(),{})");until(web,"document.querySelector('#quality-avatar img')?.naturalWidth===640&&document.querySelector('#quality-avatar .media-view')?.classList.contains('media-sharp')");
            for(int cycle=0;cycle<3;cycle++){read(web,"(window.mediaReview.remount(),{})");until(web,"[...document.querySelectorAll('#root .media-view')].every(e=>e.classList.contains('media-sharp')&&getComputedStyle(e.querySelector('img')).opacity==='1'&&e.querySelector('img').naturalWidth>=e.clientWidth*devicePixelRatio)");}
        }finally{instrumentation.runOnMainSync(()->current.get().destroy());}
    }
    private static void until(WebView web,String expression)throws Exception{
        for(int attempt=0;attempt<80;attempt++){if(read(web,"({ok:Boolean("+expression+")})").getBoolean("ok"))return;Thread.sleep(50);}
        fail(read(web,"({errors:window.composerErrors,images:[...document.querySelectorAll('#root img')].map(e=>({src:e.src,width:e.clientWidth,natural:e.naturalWidth,opacity:getComputedStyle(e).opacity,classes:e.parentElement.className})),density:devicePixelRatio})").toString());
    }
    private static JSONObject read(WebView web,String expression)throws Exception{
        CountDownLatch done=new CountDownLatch(1);AtomicReference<String> result=new AtomicReference<>();InstrumentationRegistry.getInstrumentation().runOnMainSync(()->web.evaluateJavascript("JSON.stringify("+expression+")",value->{result.set(value);done.countDown();}));assertTrue(done.await(10,TimeUnit.SECONDS));return new JSONObject((String)new JSONTokener(result.get()).nextValue());
    }
}
