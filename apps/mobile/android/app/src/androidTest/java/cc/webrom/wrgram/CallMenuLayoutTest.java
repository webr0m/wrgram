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

/** Measures actual SSR components and compiled CSS in Android WebView, without a Telegram session. */
@RunWith(AndroidJUnit4.class)
public class CallMenuLayoutTest {
    @Test public void callButtonsStayInsideTheViewportAtNarrowWidthsAndLargeText()throws Exception{
        var instrumentation=InstrumentationRegistry.getInstrumentation();String html;
        try(var input=instrumentation.getContext().getAssets().open("call-menu.html");var output=new java.io.ByteArrayOutputStream()){byte[] buffer=new byte[8192];int count;while((count=input.read(buffer))!=-1)output.write(buffer,0,count);html=output.toString(StandardCharsets.UTF_8.name());}
        for(int widthDp:new int[]{320,390})for(int zoom:new int[]{100,200}){
            CountDownLatch loaded=new CountDownLatch(1);AtomicReference<WebView> current=new AtomicReference<>();
            instrumentation.runOnMainSync(()->{
                WebView web=new WebView(instrumentation.getTargetContext());current.set(web);web.getSettings().setJavaScriptEnabled(true);web.getSettings().setBlockNetworkLoads(true);web.getSettings().setUseWideViewPort(true);web.getSettings().setTextZoom(zoom);
                float density=web.getResources().getDisplayMetrics().density;int width=Math.round(widthDp*density),height=Math.round(760*density);
                web.measure(View.MeasureSpec.makeMeasureSpec(width,View.MeasureSpec.EXACTLY),View.MeasureSpec.makeMeasureSpec(height,View.MeasureSpec.EXACTLY));web.layout(0,0,width,height);
                web.setWebViewClient(new WebViewClient(){@Override public void onPageFinished(WebView view,String url){loaded.countDown();}});
                web.loadDataWithBaseURL("https://appassets.androidplatform.net/",html,"text/html","UTF-8",null);
            });
            assertTrue("No cargó la revisión de llamadas",loaded.await(20,TimeUnit.SECONDS));
            AtomicReference<String> result=new AtomicReference<>();CountDownLatch measured=new CountDownLatch(1);
            instrumentation.runOnMainSync(()->current.get().evaluateJavascript("JSON.stringify({width:innerWidth,bad:Array.from(document.querySelectorAll('.android-calls-content button')).filter(b=>{const r=b.getBoundingClientRect();return r.width>0&&(r.left < -1||r.right > innerWidth+1||b.scrollWidth>b.clientWidth+2);}).map(b=>b.textContent||b.getAttribute('aria-label'))})",value->{result.set(value);measured.countDown();}));
            assertTrue(measured.await(10,TimeUnit.SECONDS));JSONObject data=new JSONObject((String)new JSONTokener(result.get()).nextValue());
            assertTrue("Ancho incorrecto de WebView: "+data,Math.abs(widthDp-data.getInt("width"))<=1);
            assertEquals("Desbordamiento a "+widthDp+" dp, texto "+zoom+"%: "+data,0,data.getJSONArray("bad").length());
            instrumentation.runOnMainSync(()->current.get().destroy());
        }
    }
}
