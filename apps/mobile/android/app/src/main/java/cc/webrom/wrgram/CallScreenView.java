package cc.webrom.wrgram;

import android.content.Context;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.Chronometer;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Responsive native call UI. It renders state; only the activity can perform actions. */
final class CallScreenView extends LinearLayout {
    record Actions(Runnable back,Runnable accept,Runnable mute,Runnable audio,Runnable end,Runnable verify,Runnable more) {}
    record Model(String name,String status,long connectedAt,boolean active,boolean connected,boolean ringing,boolean canStart,boolean muted,boolean changingMute,boolean audioReady,String route,String emojis) {}
    final CallAvatarView avatar;
    final CallVideoView remoteVideo, localVideo;
    private final LinearLayout videoControls;
    private final Button camera, flip;
    private final Palette palette;
    private final TextView name,status,caption;
    private final Chronometer timer;
    private final Button back,accept,mute,audio,end,verify;

    CallScreenView(Context context,Palette palette,Actions actions){
        super(context);this.palette=palette;setOrientation(VERTICAL);setGravity(Gravity.CENTER_HORIZONTAL);
        setPadding(dp(22),dp(16),dp(22),dp(24));setBackgroundColor(palette.canvas);
        LinearLayout toolbar=row();
        back=button("Minimizar",actions.back());style(back,palette.surface,palette.ink);toolbar.addView(back,weighted());
        TextView brand=label("WRGRAM · VOZ",11,palette.muted);brand.setTypeface(null,Typeface.BOLD);toolbar.addView(brand,weighted());
        Button more=button("Opciones",actions.more());style(more,palette.surface,palette.ink);toolbar.addView(more,weighted());addView(toolbar,full());
        gap(28);
        avatar=new CallAvatarView(context,palette);addView(avatar,new LayoutParams(dp(116),dp(116)));
        remoteVideo=new CallVideoView(context);remoteVideo.setContentDescription("Vídeo del contacto");
        localVideo=new CallVideoView(context);localVideo.setContentDescription("Vista previa de tu cámara");
        addView(remoteVideo,new LayoutParams(-1,dp(240)));addView(localVideo,new LayoutParams(dp(144),dp(108)));
        remoteVideo.setVisibility(GONE);localVideo.setVisibility(GONE);
        videoControls=row();camera=button("Activar cámara",()->{});flip=button("Girar cámara",()->{});
        videoControls.addView(camera,weighted());videoControls.addView(flip,weighted());addView(videoControls,full());videoControls.setVisibility(GONE);
        gap(20);name=label("Telegram",28,palette.ink);name.setTypeface(null,Typeface.BOLD);addView(name,full());
        gap(8);status=label("",15,palette.muted);status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);addView(status,full());
        timer=new Chronometer(context);timer.setTextColor(palette.ink);timer.setTextSize(24);timer.setGravity(Gravity.CENTER);timer.setTypeface(Typeface.MONOSPACE);LayoutParams time=full();time.topMargin=dp(10);addView(timer,time);
        gap(14);verify=button("Verificar cifrado",actions.verify());style(verify,palette.surface,palette.accent);addView(verify,full());
        gap(28);
        LinearLayout controls=row();
        mute=button("Silenciar",actions.mute());mute.setCompoundDrawablesWithIntrinsicBounds(0,R.drawable.ic_call_mic,0,0);mute.setCompoundDrawablePadding(dp(10));
        audio=button("Audio",actions.audio());audio.setCompoundDrawablesWithIntrinsicBounds(0,R.drawable.ic_call_audio,0,0);audio.setCompoundDrawablePadding(dp(10));
        mute.setMinHeight(dp(112));audio.setMinHeight(dp(112));LayoutParams control=weighted();control.setMargins(0,0,dp(6),0);controls.addView(mute,control);
        LayoutParams second=weighted();second.setMargins(dp(6),0,0,0);controls.addView(audio,second);addView(controls,full());
        gap(24);LinearLayout actionsRow=row();
        accept=button("Responder",actions.accept());style(accept,0xff168856,0xffffffff);LayoutParams answer=weighted();answer.setMargins(0,0,dp(6),0);actionsRow.addView(accept,answer);
        end=button("Colgar",actions.end());style(end,0xffd13b47,0xffffffff);LayoutParams hangup=weighted();hangup.setMargins(dp(6),0,0,0);actionsRow.addView(end,hangup);addView(actionsRow,full());
        gap(18);caption=label("",12,palette.muted);addView(caption,full());
    }
    void render(Model state){
        name.setText(state.name());avatar.name(state.name());status.setText(state.status());back.setText(state.active()?"Minimizar":"Volver");
        if(state.connected()&&state.connectedAt()>0){if(timer.getBase()!=state.connectedAt())timer.setBase(state.connectedAt());timer.setVisibility(VISIBLE);timer.start();}
        else{timer.stop();timer.setVisibility(GONE);}
        verify.setEnabled(!state.emojis().isEmpty());verify.setText(state.emojis().isEmpty()?"Cifrado de extremo a extremo":state.emojis()+"\nVerificar cifrado");
        mute.setText(state.muted()?"Activar micrófono":"Silenciar");mute.setEnabled(state.active()&&!state.changingMute());mute.setAlpha(mute.isEnabled()?1f:.45f);
        style(mute,state.muted()?palette.accent:palette.surface,state.muted()?palette.onAccent:palette.ink);
        mute.setContentDescription(state.muted()?"Activar micrófono. Actualmente silenciado":"Silenciar micrófono. Actualmente activado");
        if(Build.VERSION.SDK_INT>=30)mute.setStateDescription(state.muted()?"Silenciado":"Activado");
        audio.setText("Audio\n"+state.route());audio.setEnabled(state.audioReady());audio.setAlpha(audio.isEnabled()?1f:.45f);style(audio,palette.surface,palette.ink);
        accept.setText(state.ringing()?"Responder":"Volver a llamar");accept.setVisibility(state.ringing()||state.canStart()?VISIBLE:GONE);
        end.setText(state.ringing()?"Rechazar":state.active()?"Colgar":"Cerrar");
        caption.setText(state.active()?"Puedes minimizar la pantalla y seguir hablando.":"Las llamadas de voz se conectan directamente con Telegram.");
    }
    void stopTimer(){timer.stop();}
    void videoState(boolean active,boolean video,boolean enabled,boolean changing,Runnable toggle,Runnable rotate){
        videoControls.setVisibility(active?VISIBLE:GONE);
        remoteVideo.setVisibility(active&&video?VISIBLE:GONE);localVideo.setVisibility(active&&enabled?VISIBLE:GONE);
        camera.setText(enabled?"Apagar cámara":"Activar cámara");camera.setEnabled(!changing);flip.setEnabled(enabled&&!changing);
        camera.setOnClickListener(view->toggle.run());flip.setOnClickListener(view->rotate.run());
        style(camera,palette.surface,palette.ink);style(flip,palette.surface,palette.ink);
    }
    void closeVideo(){remoteVideo.close();localVideo.close();}
    private Button button(String text,Runnable action){
        Button button=new Button(getContext());button.setText(text);button.setTextSize(14);button.setAllCaps(false);button.setMinWidth(0);button.setMinimumWidth(0);button.setMinHeight(dp(56));button.setPadding(dp(10),dp(12),dp(10),dp(12));button.setMaxLines(3);button.setGravity(Gravity.CENTER);button.setOnClickListener(view->action.run());return button;
    }
    private void style(Button button,int background,int foreground){
        GradientDrawable shape=new GradientDrawable();shape.setColor(background);shape.setCornerRadius(dp(22));button.setBackground(shape);button.setTextColor(foreground);
        for(android.graphics.drawable.Drawable icon:button.getCompoundDrawables())if(icon!=null)icon.setTint(foreground);
    }
    private TextView label(String text,int size,int color){TextView view=new TextView(getContext());view.setText(text);view.setTextSize(size);view.setTextColor(color);view.setGravity(Gravity.CENTER);view.setPadding(0,dp(2),0,dp(2));return view;}
    private LinearLayout row(){LinearLayout value=new LinearLayout(getContext());value.setOrientation(HORIZONTAL);value.setGravity(Gravity.CENTER_VERTICAL);return value;}
    private LayoutParams full(){return new LayoutParams(-1,-2);}
    private LayoutParams weighted(){return new LayoutParams(0,-2,1);}
    private void gap(int height){addView(new View(getContext()),new LayoutParams(1,dp(height)));}
    private int dp(int value){return Math.round(value*getResources().getDisplayMetrics().density);}
}
