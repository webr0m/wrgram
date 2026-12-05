package cc.webrom.wrgram;

import org.drinkless.tdlib.TdApi;
import org.json.JSONArray;
import org.json.JSONObject;

/** TDLib chat/profile avatar sizes: retain the small file for rows and the big file for profiles. */
final class AvatarPhoto {
    private AvatarPhoto(){}
    static JSONObject create(NativeMediaStore store,TdApi.File small,TdApi.File big,TdApi.Minithumbnail mini,String name)throws Exception{
        JSONArray variants=new JSONArray();JSONObject photo=null;
        TdApi.File[] files={small,big};int[] widths={160,640};
        for(int index=0;index<files.length;index++){
            JSONObject item=store.register(files[index],"image/jpeg","image",name);
            if(item==null)continue;
            int width=widths[index];item.put("width",width).put("height",width);
            if(photo==null)photo=item;
            variants.put(new JSONObject().put("id",item.getInt("id")).put("width",width).put("height",width).put("size",item.optLong("size",0)));
        }
        if(photo==null&&mini!=null&&mini.data!=null&&mini.data.length<=16384)photo=new JSONObject().put("id",0).put("ready",false).put("mime","image/jpeg").put("kind","image").put("name",name==null?"":name).put("size",0);
        if(photo==null)return null;
        if(variants.length()>0)photo.put("variants",variants);
        if(mini!=null&&mini.data!=null&&mini.data.length<=16384)photo.put("minithumbnail","data:image/jpeg;base64,"+java.util.Base64.getEncoder().encodeToString(mini.data));
        return photo;
    }
}
