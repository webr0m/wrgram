package cc.webrom.wrgram;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.TextView;
import java.io.File;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.drinkless.tdlib.TdApi;

/** One small Telegram avatar, decoded off the UI thread with no image polling. */
final class CallAvatarView extends FrameLayout {
    private static final ExecutorService IMAGES=Executors.newSingleThreadExecutor();
    private final Handler main=new Handler(Looper.getMainLooper());
    private final ImageView image;
    private final TextView initials;
    private long peer=-1;
    private int photoId=-1, generation;
    CallAvatarView(Context context,Palette palette){
        super(context);
        GradientDrawable background=new GradientDrawable();background.setShape(GradientDrawable.OVAL);background.setColor(palette.soft);
        setBackground(background);setClipToOutline(true);
        initials=new TextView(context);initials.setTextSize(36);initials.setTypeface(null,Typeface.BOLD);initials.setTextColor(palette.accent);initials.setGravity(Gravity.CENTER);
        addView(initials,new LayoutParams(-1,-1));
        image=new ImageView(context);image.setScaleType(ImageView.ScaleType.CENTER_CROP);addView(image,new LayoutParams(-1,-1));
        setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
    }
    void bind(TdSession owner,long userId,String name){
        initials.setText(initials(name));
        TdApi.User user=owner.user(userId);TdApi.ProfilePhoto photo=user==null?null:user.profilePhoto;
        TdApi.File small=photo==null?null:photo.small;
        int id=small==null?0:small.id;
        if(peer==userId&&photoId==id)return;
        peer=userId;photoId=id;int attempt=++generation;image.setImageDrawable(null);initials.setVisibility(VISIBLE);
        if(photo!=null&&photo.minithumbnail!=null&&photo.minithumbnail.data!=null&&photo.minithumbnail.data.length<=16384){
            byte[] bytes=photo.minithumbnail.data.clone();IMAGES.execute(()->show(owner,attempt,BitmapFactory.decodeByteArray(bytes,0,bytes.length)));
        }
        if(small==null)return;
        TdApi.File cached=owner.cachedFile(id);if(cached==null)cached=small;
        if(cached.local!=null&&cached.local.isDownloadingCompleted){decode(owner,attempt,cached);return;}
        owner.perform(new TdApi.DownloadFile(id,1,0,0,true),file->{if(attempt==generation)decode(owner,attempt,file);},ignored->{});
    }
    void name(String name){initials.setText(initials(name));}
    private void decode(TdSession owner,int attempt,TdApi.File photo){
        if(photo.local==null||!photo.local.isDownloadingCompleted||photo.local.path==null)return;
        String path=photo.local.path;
        IMAGES.execute(()->{
            Bitmap bitmap=null;
            try{
                File file=new File(path).getCanonicalFile();boolean allowed=false;
                for(File root:new File[]{getContext().getNoBackupFilesDir(),getContext().getFilesDir(),getContext().getCacheDir()})if(file.getPath().startsWith(root.getCanonicalPath()+File.separator))allowed=true;
                if(!allowed||file.length()>2*1024*1024)return;
                BitmapFactory.Options bounds=new BitmapFactory.Options();bounds.inJustDecodeBounds=true;BitmapFactory.decodeFile(file.getPath(),bounds);
                if(bounds.outWidth<=0||bounds.outHeight<=0)return;
                BitmapFactory.Options options=new BitmapFactory.Options();options.inSampleSize=1;
                while(bounds.outWidth/options.inSampleSize>512||bounds.outHeight/options.inSampleSize>512)options.inSampleSize*=2;
                bitmap=BitmapFactory.decodeFile(file.getPath(),options);
            }catch(Exception ignored){}
            show(owner,attempt,bitmap);
        });
    }
    private void show(TdSession owner,int attempt,Bitmap bitmap){
        if(bitmap==null)return;
        main.post(()->{
            if(attempt!=generation||!isAttachedToWindow()||((WrgramApplication)getContext().getApplicationContext()).telegram()!=owner){bitmap.recycle();return;}
            image.setImageBitmap(bitmap);initials.setVisibility(GONE);
        });
    }
    static String initials(String name){
        if(name==null||name.trim().isEmpty())return "?";
        StringBuilder value=new StringBuilder();String[] parts=name.trim().split("\\s+");
        for(int i=0;i<Math.min(2,parts.length);i++)value.appendCodePoint(parts[i].codePointAt(0));
        return value.toString().toUpperCase(java.util.Locale.ROOT);
    }
    @Override protected void onDetachedFromWindow(){generation++;peer=-1;photoId=-1;image.setImageDrawable(null);super.onDetachedFromWindow();}
}
