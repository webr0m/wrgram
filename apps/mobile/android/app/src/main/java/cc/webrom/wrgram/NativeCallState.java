package cc.webrom.wrgram;

import org.json.JSONObject;

/** Current account's voice-call banner; no polling or additional Telegram requests. */
final class NativeCallState {
    private NativeCallState(){}
    static JSONObject snapshot(TdSession session,NativeSnapshot dto)throws Exception{
        TelegramCalls calls=((WrgramApplication)session.context().getApplicationContext()).calls();
        JSONObject value=new JSONObject().put("active",calls.active()).put("peer",Long.toString(calls.peer())).put("name",calls.name()).put("status",calls.status()).put("connected",calls.connected());
        JSONObject photo=dto.userPhoto(session.user(calls.peer()));
        value.put("video",calls.video());
        if(photo!=null)value.put("photo",photo);
        return value;
    }
}
