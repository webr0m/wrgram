package cc.webrom.wrgram;

import android.content.Context;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Build;
import java.util.ArrayList;
import java.util.List;

final class CallAudioRoutes {
    record Route(int id,String name,boolean selected) {}
    private CallAudioRoutes(){}
    static List<Route> available(Context context){
        List<Route> routes=new ArrayList<>();AudioManager audio=context.getSystemService(AudioManager.class);
        if(audio==null)return routes;
        try{
            if(Build.VERSION.SDK_INT>=31){
                AudioDeviceInfo current=audio.getCommunicationDevice();
                routes.add(new Route(-1,"Automático",current==null));
                for(AudioDeviceInfo device:audio.getAvailableCommunicationDevices())if(device.isSink())routes.add(new Route(device.getId(),label(device.getType()),current!=null&&current.getId()==device.getId()));
            }else{
                routes.add(new Route(-1,"Auricular o audífonos",!audio.isSpeakerphoneOn()));
                routes.add(new Route(-2,"Altavoz",audio.isSpeakerphoneOn()));
            }
        }catch(RuntimeException ignored){}
        return routes;
    }
    static String selected(Context context){for(Route route:available(context))if(route.selected())return route.name();return "Automático";}
    static boolean select(Context context,int id){
        AudioManager audio=context.getSystemService(AudioManager.class);if(audio==null)return false;
        try{
            if(Build.VERSION.SDK_INT>=31){
                if(id==-1){audio.clearCommunicationDevice();return true;}
                for(AudioDeviceInfo device:audio.getAvailableCommunicationDevices())if(device.getId()==id&&device.isSink())return audio.setCommunicationDevice(device);
                return false;
            }
            if(id!=-1&&id!=-2)return false;audio.setSpeakerphoneOn(id==-2);return true;
        }catch(RuntimeException ignored){return false;}
    }
    static String label(int type){
        return switch(type){
            case AudioDeviceInfo.TYPE_BUILTIN_EARPIECE -> "Auricular";
            case AudioDeviceInfo.TYPE_BUILTIN_SPEAKER -> "Altavoz";
            case AudioDeviceInfo.TYPE_BLUETOOTH_SCO,AudioDeviceInfo.TYPE_BLE_HEADSET,AudioDeviceInfo.TYPE_BLE_SPEAKER -> "Bluetooth";
            case AudioDeviceInfo.TYPE_WIRED_HEADPHONES,AudioDeviceInfo.TYPE_WIRED_HEADSET -> "Audífonos con cable";
            case AudioDeviceInfo.TYPE_USB_HEADSET,AudioDeviceInfo.TYPE_USB_DEVICE -> "Audio USB";
            default -> "Dispositivo de audio";
        };
    }
    static Object observe(Context context,Runnable changed){
        if(Build.VERSION.SDK_INT<31)return null;
        try{return Modern.observe(context,changed);}catch(RuntimeException ignored){return null;}
    }
    static void unobserve(Context context,Object listener){if(Build.VERSION.SDK_INT>=31&&listener!=null)try{Modern.unobserve(context,listener);}catch(RuntimeException ignored){}}
    @androidx.annotation.RequiresApi(31)
    private static final class Modern {
        static Object observe(Context context,Runnable changed){
            AudioManager audio=context.getSystemService(AudioManager.class);if(audio==null)return null;
            AudioManager.OnCommunicationDeviceChangedListener listener=device->changed.run();
            audio.addOnCommunicationDeviceChangedListener(context.getMainExecutor(),listener);return listener;
        }
        static void unobserve(Context context,Object listener){AudioManager audio=context.getSystemService(AudioManager.class);if(audio!=null)audio.removeOnCommunicationDeviceChangedListener((AudioManager.OnCommunicationDeviceChangedListener)listener);}
    }
}
