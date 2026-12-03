package com.spectrapackmachines.crm;

import android.app.*;
import android.content.*;
import android.os.Build;
import android.content.pm.PackageManager;
import androidx.core.app.NotificationManagerCompat;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.messaging.FirebaseMessaging;
import org.json.JSONObject;

final class CrmPush {
    static final int PERMISSION = 23;
    static final String CHANNEL = "crm_leads";
    interface Result { void complete(String token, String error); }
    static android.content.SharedPreferences prefs(Context context) { return context.getSharedPreferences("crm-push",0); }
    static void restore(Context context) {
        try { String config=prefs(context).getString("config",""); if(!config.isEmpty()) initialize(context,new JSONObject(config)); }
        catch(Exception ignored) { }
        NotificationChannel channel=new NotificationChannel(CHANNEL,"New leads & assignments",NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("New CRM leads for admins and assigned leads for employees");
        context.getSystemService(NotificationManager.class).createNotificationChannel(channel);
    }
    static void initialize(Context context,JSONObject config) throws Exception {
        if(FirebaseApp.getApps(context).isEmpty()) {
            FirebaseOptions options=new FirebaseOptions.Builder().setProjectId(config.getString("projectId")).setApplicationId(config.getString("applicationId")).setApiKey(config.getString("apiKey")).setGcmSenderId(config.getString("senderId")).build();
            FirebaseApp.initializeApp(context,options);
        }
    }
    static boolean permitted(Context context) {
        return (Build.VERSION.SDK_INT<33 || context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED) && NotificationManagerCompat.from(context).areNotificationsEnabled();
    }
    static boolean enabled(Context context) { return permitted(context) && !prefs(context).getString("key","").isEmpty(); }
    static void token(Context context,JSONObject config,Result result) {
        try {
            initialize(context,config);
            prefs(context).edit().putString("config",config.toString()).apply();
            FirebaseMessaging.getInstance().setAutoInitEnabled(true);
            FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> result.complete(task.isSuccessful()?task.getResult():"",task.isSuccessful()?"":"Could not connect to Google Play services. Please retry."));
        } catch(Exception ignored) { result.complete("","Firebase phone configuration is unavailable."); }
    }
    static void bind(Context context,String key) {
        if(!key.matches("[a-fA-F0-9-]{36}\\.[A-Za-z0-9_-]{43}"))throw new IllegalArgumentException();
        prefs(context).edit().putString("key",key).apply();
    }
    static void disable(Context context) {
        prefs(context).edit().remove("key").apply();
        context.getSystemService(NotificationManager.class).cancelAll();
        try { FirebaseMessaging.getInstance().setAutoInitEnabled(false); } catch(Exception ignored) { }
    }
}
