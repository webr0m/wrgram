-keep class org.drinkless.tdlib.** { *; }
-dontwarn org.drinkless.tdlib.**

# WorkManager 2.10 discovers its generated Room implementation reflectively.
# R8 cannot see that constructor call, and removing it prevents app startup in release.
-keep class androidx.work.impl.WorkDatabase_Impl { <init>(); }
-keep class org.webrtc.ContextUtils {
    public static void initialize(android.content.Context);
}
