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
    static String version(Context context){try{return context.getPackageManager().getPackageInfo(context.getPackageName(),0).versionName;}catch(Exception ignored){return "";}}
    static void restore(Context context) {
        try { String config=prefs(context).getString("config",""); if(!config.isEmpty()) initialize(context,new JSONObject(config)); }
        catch(Exception ignored) { }
        NotificationChannel channel=new NotificationChannel(CHANNEL,"Leads & follow-up reminders",NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("New leads, assignments and scheduled follow-up reminders");
        context.getSystemService(NotificationManager.class).createNotificationChannel(channel);
        NotificationChannel alarms=new NotificationChannel(CrmAlertNotifications.ALARM,"Follow-up alarms",NotificationManager.IMPORTANCE_HIGH);
        alarms.setDescription("Alarm sound and vibration for follow-ups; dismiss or snooze from the alert");
        alarms.setSound(android.media.RingtoneManager.getDefaultUri(android.media.RingtoneManager.TYPE_ALARM),new android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_ALARM).setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        alarms.enableVibration(true);alarms.setVibrationPattern(new long[]{0,500,250,500,250,1000});
        context.getSystemService(NotificationManager.class).createNotificationChannel(alarms);
        context.getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel(CrmAlertNotifications.UPDATES,"CRM updates",NotificationManager.IMPORTANCE_DEFAULT));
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
        if(!key.equals(prefs(context).getString("key","")))CrmAlertNotifications.clear(context);
        prefs(context).edit().putString("key",key).apply();
    }
    static void disable(Context context) {
        prefs(context).edit().remove("key").apply();
        CrmAlertNotifications.clear(context);
        try { FirebaseMessaging.getInstance().setAutoInitEnabled(false); } catch(Exception ignored) { }
    }
}
