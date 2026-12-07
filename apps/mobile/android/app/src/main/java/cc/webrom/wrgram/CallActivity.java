package cc.webrom.wrgram;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.widget.ScrollView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.ContextCompat;
import java.util.List;

public final class CallActivity extends AccessActivity {
    static final String USER="voice_call_user";
    static final String VIDEO="video_call_video";
    private TelegramCalls calls;
    private TdSession owner;
    private CallScreenView screen;
    private long outgoing,lastPeer;
    private String lastName="Telegram",localError="";
    private boolean requestingMicrophone,autoAsked,observed,keepAwake,isVideo;
    private Object audioObserver;
    private boolean cameraOnly;
    private final Runnable observer=this::render;
    private final ActivityResultLauncher<String[]> microphone=registerForActivityResult(new ActivityResultContracts.RequestMultiplePermissions(),grants->{
        requestingMicrophone=false;
        boolean audio=ContextCompat.checkSelfPermission(this,Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED;
        boolean camera=ContextCompat.checkSelfPermission(this,Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED;
        if(audio&&mayShow()&&(!isVideo||camera)){localError="";if(cameraOnly){cameraOnly=false;calls.camera(true,false);render();}else begin();}
        else{cameraOnly=false;localError=audio?"Permiso de cámara denegado. No se activó el vídeo.":getString(R.string.call_microphone_denied);render();}
    });

    @Override protected void onCreate(Bundle state){
        super.onCreate(state);if(!requireAccess())return;
        WrgramApplication app=(WrgramApplication)getApplication();calls=app.calls();owner=app.telegram();
        if(state!=null&&(!owner.slot.equals(state.getString("ownerSlot"))||owner.selfId!=state.getLong("ownerId"))){finish();return;}
        outgoing=state==null?getIntent().getLongExtra(USER,0):state.getLong(USER);
        isVideo=state==null?getIntent().getBooleanExtra(VIDEO,false):state.getBoolean("isVideo");
        lastPeer=state==null?(calls.active()?calls.peer():outgoing):state.getLong("lastPeer");
        if(state!=null){requestingMicrophone=state.getBoolean("requestingMicrophone");autoAsked=state.getBoolean("autoAsked");keepAwake=state.getBoolean("keepAwake");}
        if(!calls.active()&&lastPeer==0){finish();return;}
        getOnBackPressedDispatcher().addCallback(this,new OnBackPressedCallback(true){@Override public void handleOnBackPressed(){finish();}});
        Palette palette=Palette.get(this);
        screen=new CallScreenView(this,palette,new CallScreenView.Actions(this::finish,this::askToBegin,calls::toggleMute,this::showAudioRoutes,()->{if(calls.active())calls.hangUp();finish();},this::showFingerprint,this::showOptions));
        ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setBackgroundColor(palette.canvas);scroll.addView(screen,new ScrollView.LayoutParams(-1,-2));
        scroll.setOnApplyWindowInsetsListener((view,insets)->{
            if(android.os.Build.VERSION.SDK_INT>=30){android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());view.setPadding(bars.left,bars.top,bars.right,bars.bottom);}
            else view.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
            return insets;
        });
        setContentView(scroll);scroll.requestApplyInsets();applyAwake();
    }
    @Override protected void onStart(){
        super.onStart();AppLock.activityStarted(this);
        if(calls!=null&&screen!=null){calls.addObserver(observer);observed=true;audioObserver=CallAudioRoutes.observe(this,this::render);calls.videoObserver((bytes,width,height,rotation,local)->{if(screen!=null)(local?screen.localVideo:screen.remoteVideo).frame(bytes,width,height,rotation);});}
    }
    @Override protected void onResume(){
        super.onResume();if(screen==null)return;
        if(!mayShow()){if(AppLock.enabled(this)&&!AppLock.isUnlocked())startActivity(new android.content.Intent(this,ShellActivity.class).addFlags(android.content.Intent.FLAG_ACTIVITY_CLEAR_TOP));finish();return;}render();
        if(outgoing>0&&!calls.active()&&!requestingMicrophone&&!autoAsked){autoAsked=true;askToBegin();}
    }
    @Override protected void onStop(){
        if(calls!=null){calls.videoObserver(null);if(!isChangingConfigurations())calls.cameraInBackground();}
        if(observed){calls.removeObserver(observer);observed=false;}
        CallAudioRoutes.unobserve(this,audioObserver);audioObserver=null;
        if(screen!=null)screen.stopTimer();AppLock.activityStopped(!isChangingConfigurations()&&!requestingMicrophone);super.onStop();
    }
    @Override protected void onDestroy(){if(screen!=null)screen.closeVideo();super.onDestroy();}
    @Override protected void onSaveInstanceState(Bundle state){
        super.onSaveInstanceState(state);state.putLong(USER,outgoing);state.putLong("lastPeer",lastPeer);state.putBoolean("requestingMicrophone",requestingMicrophone);state.putBoolean("autoAsked",autoAsked);state.putBoolean("keepAwake",keepAwake);state.putBoolean("isVideo",isVideo);
        if(owner!=null){state.putString("ownerSlot",owner.slot);state.putLong("ownerId",owner.selfId);}
    }
    private boolean mayShow(){return requireAccess()&&owner==((WrgramApplication)getApplication()).telegram()&&owner.ready()&&(!AppLock.enabled(this)||AppLock.isUnlocked());}
    private void askToBegin(){
        if(requestingMicrophone||!mayShow())return;localError="";
        if(calls.ringing())isVideo=false; // answering never silently enables a previously permitted camera
        if(ContextCompat.checkSelfPermission(this,Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED&&(!isVideo||ContextCompat.checkSelfPermission(this,Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED))begin();
        else{requestingMicrophone=true;microphone.launch(isVideo?new String[]{Manifest.permission.RECORD_AUDIO,Manifest.permission.CAMERA}:new String[]{Manifest.permission.RECORD_AUDIO});}
    }
    private void begin(){
        if(calls.ringing())calls.accept(false);
        else if(!calls.active()&&lastPeer>0){long peer=outgoing>0?outgoing:lastPeer;outgoing=0;calls.start(peer,isVideo);}
        render();
    }
    private void render(){
        if(screen==null||!mayShow())return;
        if(calls.active()){lastPeer=calls.peer();localError="";}
        String known=PersonName.of(owner.user(lastPeer));if(known!=null&&!known.isBlank())lastName=known;
        screen.avatar.bind(owner,lastPeer,lastName);
        screen.render(new CallScreenView.Model(lastName,localError.isEmpty()?calls.status():localError,calls.connectedAt(),calls.active(),calls.connected(),calls.ringing(),!calls.active()&&lastPeer>0,calls.muted(),calls.changingMute(),calls.audioReady(),CallAudioRoutes.selected(this),calls.fingerprint()));
        screen.videoState(calls.active(),calls.video(),calls.cameraEnabled(),calls.changingCamera(),this::toggleCamera,()->calls.camera(true,true));
    }
    private void toggleCamera(){
        if(!mayShow()||!calls.active())return;
        if(calls.cameraEnabled()){calls.camera(false,false);return;}
        if(ContextCompat.checkSelfPermission(this,Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED){calls.camera(true,false);return;}
        isVideo=true;cameraOnly=true;requestingMicrophone=true;microphone.launch(new String[]{Manifest.permission.RECORD_AUDIO,Manifest.permission.CAMERA});
    }
    private void showAudioRoutes(){
        if(!mayShow()||!calls.audioReady())return;
        List<CallAudioRoutes.Route> routes=CallAudioRoutes.available(this);
        if(routes.isEmpty()){Toast.makeText(this,"Android no informó salidas de audio disponibles.",Toast.LENGTH_SHORT).show();return;}
        String[] labels=new String[routes.size()];int selected=-1;
        for(int i=0;i<routes.size();i++){labels[i]=routes.get(i).name();if(routes.get(i).selected())selected=i;}
        Dialogs.builder(this).setTitle("Salida de audio").setSingleChoiceItems(labels,selected,(dialog,index)->{
            if(!mayShow()||!calls.selectAudioRoute(routes.get(index).id()))Toast.makeText(this,"Esa salida ya no está disponible.",Toast.LENGTH_SHORT).show();
            dialog.dismiss();render();
        }).setNegativeButton("Cancelar",null).show();
    }
    private void showFingerprint(){
        if(!mayShow())return;String emojis=calls.fingerprint();
        Dialogs.builder(this).setTitle("Verificar cifrado").setMessage(emojis.isEmpty()?"Los emojis de verificación aparecen cuando Telegram establece la conexión segura.":emojis+"\n\nCompara estos emojis con los que ve tu contacto durante esta llamada. Si coinciden, la clave de la llamada es la misma en ambos dispositivos.").setPositiveButton("Entendido",null).show();
    }
    private void showOptions(){
        if(!mayShow())return;
        String[] options={"Elegir salida de audio","Verificar cifrado",keepAwake?"Permitir que se apague la pantalla":"Mantener la pantalla encendida","Minimizar llamada"};
        Dialogs.builder(this).setTitle("Opciones de llamada").setItems(options,(dialog,index)->{
            if(index==0)showAudioRoutes();else if(index==1)showFingerprint();else if(index==2){keepAwake=!keepAwake;applyAwake();}else finish();
        }).setNegativeButton("Cerrar",null).show();
    }
    private void applyAwake(){if(keepAwake)getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);}
}
