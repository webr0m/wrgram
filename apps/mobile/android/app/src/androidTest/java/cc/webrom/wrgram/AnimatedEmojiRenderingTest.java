package cc.webrom.wrgram;

import static org.junit.Assert.*;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Real bundled canvas/Lottie path, synthetic vectors only. Never opens an account. */
@RunWith(AndroidJUnit4.class)
public class AnimatedEmojiRenderingTest {
    @org.junit.Before public void accessDeclaration() throws Exception { AccessTestSupport.allow(); }
    @org.junit.After public void removeDeclaration() throws Exception { AccessTestSupport.reset(); }
    private static WebView web(View view) {
        if(view instanceof WebView)return (WebView)view;
        if(view instanceof ViewGroup)for(int i=0;i<((ViewGroup)view).getChildCount();i++){WebView found=web(((ViewGroup)view).getChildAt(i));if(found!=null)return found;}
        return null;
    }
    private static String js(ActivityScenario<ShellActivity> scenario,String script)throws Exception{
        CountDownLatch done=new CountDownLatch(1);AtomicReference<String> value=new AtomicReference<>();
        scenario.onActivity(activity->{
            assertFalse("Never inspect an authenticated account",((WrgramApplication)activity.getApplication()).telegram().ready());
            WebView view=web(activity.getWindow().getDecorView());assertNotNull(view);
            view.evaluateJavascript(script,result->{value.set(result);done.countDown();});
        });
        assertTrue(done.await(10,TimeUnit.SECONDS));return value.get();
    }
    private static void until(ActivityScenario<ShellActivity> scenario,String predicate)throws Exception{
        long end=System.nanoTime()+TimeUnit.SECONDS.toNanos(30);
        while(System.nanoTime()<end){if("true".equals(js(scenario,predicate)))return;Thread.sleep(100);}
        fail("Synthetic animation condition not met: "+predicate+" "+js(scenario,"JSON.stringify({url:location.href,state:document.readyState,hidden:document.hidden,rootChildren:document.getElementById('root')?.children.length,tiles:document.querySelectorAll('.fixture-tile').length,ready:document.querySelectorAll('.is-ready').length,stats:typeof window.animationStats,errors:window.composerErrors})"));
    }
    @Test public void repeatedPremiumEmojisShareOnePlayerPaintAndRelease()throws Exception{
        String html;
        try(java.io.InputStream input=InstrumentationRegistry.getInstrumentation().getContext().getAssets().open("animations-review.html")){
            html=new String(input.readAllBytes(),StandardCharsets.UTF_8);
        }
        final String fixture=html;
        try(ActivityScenario<ShellActivity> scenario=ActivityScenario.launch(ShellActivity.class)){
            until(scenario,"document.readyState==='complete' && !!window.WRGramNative");
            scenario.onActivity(activity->{
                assertFalse(((WrgramApplication)activity.getApplication()).telegram().ready());
                WebView view=web(activity.getWindow().getDecorView());assertNotNull(view);
                view.setWebViewClient(new android.webkit.WebViewClient());
                view.loadDataWithBaseURL("https://appassets.androidplatform.net/animations-review.html?count=100&unique=1",fixture,"text/html","UTF-8",null);
            });
            until(scenario,"document.querySelectorAll('.is-ready canvas').length>0 && typeof window.animationStats==='function'");
            js(scenario,"window.__animationStats=null;window.animationStats().then(value=>window.__animationStats=value);true");
            until(scenario,"!!window.__animationStats");
            assertEquals("true",js(scenario,"window.__animationStats.downloads===1 && window.__animationStats.errors===0 && window.__animationStats.players<=1 && window.__animationStats.svgNodes===0"));
            assertEquals("true",js(scenario,"(()=>{const c=document.querySelector('.is-ready canvas');return [...c.getContext('2d').getImageData(0,0,c.width,c.height).data].some((v,i)=>i%4===3&&v>0);})()"));
            js(scenario,"document.querySelector('button').click();true");
            until(scenario,"document.querySelectorAll('.fixture-tile canvas').length===0");
            js(scenario,"window.__animationStats=null;window.animationStats().then(value=>window.__animationStats=value);true");
            until(scenario,"window.__animationStats?.players===0");
            assertEquals("true",js(scenario,"window.composerErrors.length===0"));
        }
    }
    @Test public void agentSelectorOffersPrincipalAndFreePoolWithoutSendingInstructions()throws Exception{
        String html;
        try(java.io.InputStream input=InstrumentationRegistry.getInstrumentation().getContext().getAssets().open("agents-review.html")){
            html=new String(input.readAllBytes(),StandardCharsets.UTF_8);
        }
        final String fixture=html;
        try(ActivityScenario<ShellActivity> scenario=ActivityScenario.launch(ShellActivity.class)){
            until(scenario,"document.readyState==='complete' && !!window.WRGramNative");
            scenario.onActivity(activity->{
                assertFalse(((WrgramApplication)activity.getApplication()).telegram().ready());
                WebView view=web(activity.getWindow().getDecorView());assertNotNull(view);
                view.setWebViewClient(new android.webkit.WebViewClient());
                view.loadDataWithBaseURL("https://appassets.androidplatform.net/agents-review.html",fixture,"text/html","UTF-8",null);
            });
            until(scenario,"document.querySelectorAll('input[type=radio]').length===4");
            assertEquals("true",js(scenario,"!document.querySelector('fieldset').disabled && !!document.querySelector('input[value=primary]') && !!document.querySelector('input[value=\"free-pool\"]')"));
            js(scenario,"document.querySelector('main>label input').click();document.querySelector('details').open=true;document.querySelector('input[value=\"free-pool\"]').click();true");
            until(scenario,"document.querySelector('#selection').textContent==='free-pool · consentimiento: false'");
            assertEquals("true",js(scenario,"!document.querySelector('details').open"));
            js(scenario,"document.querySelectorAll('main>label input')[1].click();true");
            until(scenario,"document.querySelector('fieldset').disabled");
            assertEquals("true",js(scenario,"window.composerErrors.length===0"));
        }
    }
}
