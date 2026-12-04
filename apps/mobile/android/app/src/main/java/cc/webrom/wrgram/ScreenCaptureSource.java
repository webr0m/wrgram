package cc.webrom.wrgram;

import android.app.Activity;
import android.content.Intent;
import android.view.WindowManager;

/** Media opened from a protected conversation keeps that conversation's capture policy. */
final class ScreenCaptureSource {
    private static final String PRIVATE_SOURCE="cc.webrom.wrgram.PRIVATE_CAPTURE_SOURCE";
    private ScreenCaptureSource(){}
    static void inherit(Activity activity,Intent intent){
        if(intent==null||intent.getComponent()==null||!intent.getComponent().getPackageName().equals(activity.getPackageName()))return;
        String name=intent.getComponent().getClassName();
        if(name.equals(PlayerActivity.class.getName())||name.equals(MiniAppActivity.class.getName())||name.equals(TelegraphActivity.class.getName()))
            intent.putExtra(PRIVATE_SOURCE,(activity.getWindow().getAttributes().flags&WindowManager.LayoutParams.FLAG_SECURE)!=0);
    }
    static void apply(Activity activity){
        boolean secure=activity.getIntent()==null||activity.getIntent().getBooleanExtra(PRIVATE_SOURCE,true);
        if(secure)activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        else activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }
}
