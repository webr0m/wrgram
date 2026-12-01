package cc.webrom.wrgram;

/** Shared guard for calls started from a chat, a contact or the call history. */
final class VoiceCallPolicy {
    private VoiceCallPolicy() {}
    static String refusal(long userId, long selfId, boolean regular, boolean active, long peer) {
        if (userId <= 0 || userId == selfId || !regular) return "Este contacto no admite llamadas.";
        if (active && peer != userId) return "Ya tienes una llamada en curso.";
        return null;
    }
}
