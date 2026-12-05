package cc.webrom.wrgram;

import static org.junit.Assert.*;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class AgeGateShellTest {
    @Test public void freshStartOffersTelegramWithoutAgeForm()throws Exception{
        AccessTestSupport.reset();AccessTestSupport.app().getSharedPreferences("appearance",0).edit().putBoolean("consent",false).commit();
        try(ActivityScenario<ShellActivity> scenario=ActivityScenario.launch(ShellActivity.class)){
            String result="false";
            for(int attempt=0;attempt<100;attempt++){
                result=js(scenario,"!!window.WRGramNative&&!!document.querySelector('.auth-screen')&&!document.querySelector('.age-gate-page')");
                if("true".equals(result))break;Thread.sleep(100);
            }
            assertEquals("true",result);
            assertEquals("true",js(scenario,"document.querySelector('.auth-screen').textContent.includes('17 años o más')"));
            assertEquals("0",js(scenario,"document.querySelectorAll('input[type=date],.age-label select,.age-gate-card').length"));
        }
    }
    private static WebView web(View view){if(view instanceof WebView value)return value;if(view instanceof ViewGroup group)for(int i=0;i<group.getChildCount();i++){WebView value=web(group.getChildAt(i));if(value!=null)return value;}return null;}
    private static String js(ActivityScenario<ShellActivity> scenario,String expression)throws Exception{
        CountDownLatch done=new CountDownLatch(1);AtomicReference<String> value=new AtomicReference<>();
        scenario.onActivity(activity->{WebView view=web(activity.getWindow().getDecorView());assertNotNull(view);view.evaluateJavascript(expression,result->{value.set(result);done.countDown();});});
        assertTrue(done.await(5,TimeUnit.SECONDS));return value.get();
    }
}
