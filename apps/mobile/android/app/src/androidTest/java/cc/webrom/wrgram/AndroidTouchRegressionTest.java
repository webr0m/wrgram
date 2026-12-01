package cc.webrom.wrgram;

import static org.junit.Assert.*;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONArray;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Real MotionEvents in the bundled WebView, exclusively in the unconnected debug package.
 * The synthetic port never reaches Telegram; the authenticated release app is untouched. */
@RunWith(AndroidJUnit4.class)
public class AndroidTouchRegressionTest {
    @org.junit.Before public void accessDeclaration() throws Exception { AccessTestSupport.allow(); }
    @org.junit.After public void removeDeclaration() throws Exception { AccessTestSupport.reset(); }
    private static WebView web(View view) {
        if (view instanceof WebView) return (WebView)view;
        if (view instanceof ViewGroup) for (int i=0;i<((ViewGroup)view).getChildCount();i++) {
            WebView found=web(((ViewGroup)view).getChildAt(i)); if(found!=null)return found;
        }
        return null;
    }
    private static String js(ActivityScenario<ShellActivity> scenario,String script) throws Exception {
        CountDownLatch done=new CountDownLatch(1); AtomicReference<String> result=new AtomicReference<>();
        scenario.onActivity(activity->{
            assertTrue(BuildConfig.DEBUG);
            assertFalse("Never inspect an authenticated account",((WrgramApplication)activity.getApplication()).telegram().ready());
            WebView view=web(activity.getWindow().getDecorView()); assertNotNull(view);
            view.evaluateJavascript(script,value->{result.set(value);done.countDown();});
        });
        assertTrue(done.await(10,TimeUnit.SECONDS)); return result.get();
    }
    private static void until(ActivityScenario<ShellActivity> scenario,String predicate) throws Exception {
        long end=SystemClock.uptimeMillis()+15000;
        while(SystemClock.uptimeMillis()<end) {
            if("true".equals(js(scenario,predicate)))return;
            SystemClock.sleep(50);
        }
        fail("Bundled gesture condition not met: "+predicate+"; debug-only UI: "+js(scenario,"document.body.innerText.slice(0,450)"));
    }
    private static void fixture(ActivityScenario<ShellActivity> scenario) throws Exception {
        until(scenario,"document.readyState==='complete' && !!document.querySelector('.auth-card') && !!window.WRGramNative");
        js(scenario,"(()=>{const p=window.WRGramNative,receive=p.onmessage; p.onmessage=e=>{const v=JSON.parse(e.data);if(String(v.id)==='100000009')window.__gestureBase=v.result;receive(e);};p.postMessage(JSON.stringify({id:'100000009',method:'state',params:{}}));return true;})()");
        until(scenario,"!!window.__gestureBase");
        js(scenario,"(()=>{const p=window.WRGramNative,receive=p.onmessage;window.__gestureCalls=[];p.onmessage=()=>{};p.postMessage=raw=>{const q=JSON.parse(raw);window.__gestureCalls.push(q.method);const result=q.method==='message.properties'?{reply:true,copy:true,reactions:[]}:q.method==='catalog'?{sets:[],items:[{key:'fixture-sticker',label:'WRGRAM_FIXTURE sticker',emoji:'🙂'}]}:q.method==='inbox.tabs'?[]:null;queueMicrotask(()=>receive({data:JSON.stringify({id:q.id,result})}));};const state={...window.__gestureBase,ready:true,auth:'ready',online:true,selfId:'-91',active:'-91',name:'WRGRAM_FIXTURE',canSend:true,chatsBusy:false,chatsEnd:true,access:{checked:true,allowed:true},chats:[{id:'-91',title:'WRGRAM_FIXTURE',type:'private',supported:true,preview:'WRGRAM_FIXTURE',unread:0,date:1760000000}],messages:[{id:'101',chatId:'-91',text:'WRGRAM_FIXTURE: touch regression',sender:'WRGRAM_FIXTURE',outgoing:true,date:1760000000,status:'sent',read:true,entities:[],reactions:[],buttons:[]}],history:{loading:false,error:'',end:true,latest:true}};receive({data:JSON.stringify({event:'state',state,snapshot:true})});return true;})()");
        until(scenario,"!!document.querySelector('.bubble') && !!document.querySelector('.workspace[data-platform=android]')");
    }
    private static float[] point(ActivityScenario<ShellActivity> scenario,String selector) throws Exception {
        String value=js(scenario,"(()=>{const r=document.querySelector("+org.json.JSONObject.quote(selector)+").getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,innerWidth];})()");
        JSONArray xy=new JSONArray(value); AtomicReference<Float> width=new AtomicReference<>();
        scenario.onActivity(activity->width.set((float)web(activity.getWindow().getDecorView()).getWidth()));
        float scale=width.get()/(float)xy.getDouble(2);
        return new float[]{(float)xy.getDouble(0)*scale,(float)xy.getDouble(1)*scale,scale};
    }
    private static void touch(ActivityScenario<ShellActivity> scenario,long down,int action,float x,float y) {
        scenario.onActivity(activity->{
            MotionEvent event=MotionEvent.obtain(down,SystemClock.uptimeMillis(),action,x,y,0);
            try {web(activity.getWindow().getDecorView()).dispatchTouchEvent(event);}finally{event.recycle();}
        });
    }
    private static void hold(ActivityScenario<ShellActivity> scenario,String selector,String expected) throws Exception {
        float[] xy=point(scenario,selector); long down=SystemClock.uptimeMillis();
        touch(scenario,down,MotionEvent.ACTION_DOWN,xy[0],xy[1]);
        SystemClock.sleep(650); until(scenario,expected);
        touch(scenario,down,MotionEvent.ACTION_UP,xy[0],xy[1]); SystemClock.sleep(250);
    }
    @Test public void heldMessageOpensOneMenuWithoutAReleaseClick() throws Exception {
        try(ActivityScenario<ShellActivity> scenario=ActivityScenario.launch(ShellActivity.class)) {
            fixture(scenario);
            js(scenario,"window.__releaseClicks=0;document.querySelector('.bubble').addEventListener('click',()=>window.__releaseClicks++);true");
            hold(scenario,".bubble","!!document.querySelector('[role=dialog][aria-label=\"Opciones del mensaje\"]')");
            assertEquals("1",js(scenario,"window.__gestureCalls.filter(m=>m==='message.properties').length"));
            assertEquals("0",js(scenario,"window.__releaseClicks"));
        }
    }
    @Test public void heldChatDoesNotOpenTheConversationWhenReleased() throws Exception {
        try(ActivityScenario<ShellActivity> scenario=ActivityScenario.launch(ShellActivity.class)) {
            fixture(scenario);
            js(scenario,"document.querySelector('.android-navigation button').click();true");
            hold(scenario,".chat-row-main","!!document.querySelector('[role=dialog]')");
            assertEquals("0",js(scenario,"window.__gestureCalls.filter(m=>m==='chat.open').length"));
        }
    }
    @Test public void heldStickerPreviewsButNeverSends() throws Exception {
        try(ActivityScenario<ShellActivity> scenario=ActivityScenario.launch(ShellActivity.class)) {
            fixture(scenario);
            js(scenario,"document.querySelector('.compose-area button[aria-label=\"Emojis, GIF y stickers\"]').click();true");
            until(scenario,"!!document.querySelector('.expression-picker')");
            js(scenario,"Array.from(document.querySelectorAll('.expression-picker [role=tab]')).find(b=>b.textContent.includes('Stickers')).click();true");
            until(scenario,"!!document.querySelector('.catalog-grid > button')");
            hold(scenario,".catalog-grid > button","!!document.querySelector('[role=dialog][aria-label=\"Enviar a esta conversación\"]')");
            assertEquals("0",js(scenario,"window.__gestureCalls.filter(m=>m==='send.catalog').length"));
        }
    }
    @Test public void movementAndCancellationNeverBecomeALongPress() throws Exception {
        try(ActivityScenario<ShellActivity> scenario=ActivityScenario.launch(ShellActivity.class)) {
            fixture(scenario); float[] xy=point(scenario,".bubble"); long down=SystemClock.uptimeMillis();
            touch(scenario,down,MotionEvent.ACTION_DOWN,xy[0],xy[1]); SystemClock.sleep(100);
            touch(scenario,down,MotionEvent.ACTION_MOVE,xy[0],xy[1]-100); SystemClock.sleep(650);
            touch(scenario,down,MotionEvent.ACTION_UP,xy[0],xy[1]-100);
            down=SystemClock.uptimeMillis(); touch(scenario,down,MotionEvent.ACTION_DOWN,xy[0],xy[1]);
            touch(scenario,down,MotionEvent.ACTION_CANCEL,xy[0],xy[1]); SystemClock.sleep(650);
            assertEquals("0",js(scenario,"window.__gestureCalls.filter(m=>m==='message.properties').length"));
            assertEquals("false",js(scenario,"!!document.querySelector('[role=dialog]')"));
        }
    }
    @Test public void horizontalSwipesReplyAndOpenOptionsWithoutSending() throws Exception {
        try(ActivityScenario<ShellActivity> scenario=ActivityScenario.launch(ShellActivity.class)) {
            fixture(scenario); float[] xy=point(scenario,".bubble"); long down=SystemClock.uptimeMillis();
            touch(scenario,down,MotionEvent.ACTION_DOWN,xy[0],xy[1]); SystemClock.sleep(80);
            touch(scenario,down,MotionEvent.ACTION_MOVE,xy[0]-85*xy[2],xy[1]);
            touch(scenario,down,MotionEvent.ACTION_UP,xy[0]-85*xy[2],xy[1]);
            until(scenario,"!!document.querySelector('.compose-reply')");
            xy=point(scenario,".bubble"); down=SystemClock.uptimeMillis();
            touch(scenario,down,MotionEvent.ACTION_DOWN,xy[0],xy[1]); SystemClock.sleep(80);
            touch(scenario,down,MotionEvent.ACTION_MOVE,xy[0]+85*xy[2],xy[1]);
            touch(scenario,down,MotionEvent.ACTION_UP,xy[0]+85*xy[2],xy[1]);
            until(scenario,"!!document.querySelector('[role=dialog][aria-label=\"Opciones del mensaje\"]')");
            assertEquals("0",js(scenario,"window.__gestureCalls.filter(m=>m.startsWith('send.')).length"));
        }
    }
}
