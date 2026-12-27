package com.spectrapackmachines.crm;
import android.app.*;
import android.content.*;
import android.os.SystemClock;
import androidx.core.app.NotificationCompat;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import java.util.*;

/** Authenticated generic alerts. No contact details in notification extras. */
final class CrmAlertNotifications {
    static final String ALARM="crm_followup_alarm_v1", UPDATES="crm_app_updates";
    static boolean valid(String event){return event!=null&&event.matches("[a-fA-F0-9-]{36}");}
    static void test(Context c){try{show(c,UUID.randomUUID().toString(),new JSONObject().put("kind","alarm_test").put("title","Spectra CRM test alarm").put("body","This is a sound and vibration test on this device. Dismiss to stop."),false);}catch(Exception ignored){}}
    static PendingIntent action(Context c,String event,String action){
        Intent i=new Intent(c,CrmAlarmReceiver.class).setAction(action).setData(android.net.Uri.parse("spectra-alarm://"+event)).putExtra("eventId",event);
        return PendingIntent.getBroadcast(c,0,i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    }
    static synchronized void clear(Context c){
        for(String id:CrmPush.prefs(c).getStringSet("snoozed",Collections.emptySet()))c.getSystemService(AlarmManager.class).cancel(action(c,id,"ring"));
        CrmPush.prefs(c).edit().remove("snoozed").remove("shownEvents").apply();c.getSystemService(NotificationManager.class).cancelAll();
    }
    static synchronized void snooze(Context c,String event){
        if(!valid(event)||!CrmPush.enabled(c))return;
        c.getSystemService(NotificationManager.class).cancel(event.hashCode());
        Set<String> ids=new HashSet<>(CrmPush.prefs(c).getStringSet("snoozed",Collections.emptySet()));ids.add(event);
        CrmPush.prefs(c).edit().putStringSet("snoozed",ids).apply();
        // Android may defer this re-alert. No exact-alarm permission is requested.
        c.getSystemService(AlarmManager.class).setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP,SystemClock.elapsedRealtime()+10*60*1000,action(c,event,"ring"));
    }
    static void dismiss(Context c,String event){if(valid(event)){c.getSystemService(NotificationManager.class).cancel(event.hashCode());c.getSystemService(AlarmManager.class).cancel(action(c,event,"ring"));}}
    static void receive(Context c,String event,boolean snoozed){
        String key=CrmPush.prefs(c).getString("key","");if(!valid(event)||key.isEmpty()||!CrmPush.enabled(c))return;
        HttpURLConnection connection=null;
        try{
            connection=(HttpURLConnection)new URL(CrmUrls.ORIGIN+"/api/crm/mobile/notification?event="+event).openConnection();
            connection.setInstanceFollowRedirects(false);connection.setConnectTimeout(4000);connection.setReadTimeout(4000);connection.setRequestProperty("Authorization","Bearer "+key);
            if(connection.getResponseCode()!=200)return;
            ByteArrayOutputStream buffer=new ByteArrayOutputStream();
            try(InputStream stream=connection.getInputStream()){byte[] bytes=new byte[1024];int count;while((count=stream.read(bytes))!=-1){buffer.write(bytes,0,count);if(buffer.size()>4096)return;}}
            JSONObject data=new JSONObject(buffer.toString("UTF-8"));if(!key.equals(CrmPush.prefs(c).getString("key",""))||!CrmPush.enabled(c))return;
            show(c,event,data,snoozed);
        }catch(Exception ignored){ /* No credentials or contact data in logs. */ }finally{if(connection!=null)connection.disconnect();}
    }
    private static synchronized void show(Context c,String event,JSONObject data,boolean snoozed)throws Exception{
        Set<String> seen=new HashSet<>(CrmPush.prefs(c).getStringSet("shownEvents",Collections.emptySet()));if(!snoozed&&seen.contains(event))return;
        boolean test="alarm_test".equals(data.optString("kind")),alarm=test||"follow_up".equals(data.optString("kind")),release="release".equals(data.optString("kind"));
        String lead=data.optString("leadId","");if(!release&&!test&&!valid(lead))return;
        Intent open=new Intent(c,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if(release)open.putExtra("checkUpdate",true);else if(!test)open.putExtra("leadId",lead);
        PendingIntent pending=PendingIntent.getActivity(c,event.hashCode(),open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        String body=data.getString("body");
        NotificationCompat.Builder b=new NotificationCompat.Builder(c,alarm?ALARM:release?UPDATES:CrmPush.CHANNEL)
            .setSmallIcon(R.drawable.ic_notification).setContentTitle(data.getString("title")).setContentText(body).setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setContentIntent(pending).setAutoCancel(true).setOnlyAlertOnce(true).setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setCategory(alarm?NotificationCompat.CATEGORY_ALARM:release?NotificationCompat.CATEGORY_STATUS:NotificationCompat.CATEGORY_MESSAGE).setPriority(NotificationCompat.PRIORITY_HIGH);
        if(alarm){b.setTimeoutAfter(60000).setDeleteIntent(action(c,event,"dismiss"));if(!test)b.addAction(0,"Snooze 10 min",action(c,event,"snooze"));b.addAction(0,"Dismiss",action(c,event,"dismiss"));}
        Notification notice=b.build();if(alarm)notice.flags|=Notification.FLAG_INSISTENT;
        c.getSystemService(NotificationManager.class).notify(event.hashCode(),notice);
        if(seen.size()>100)seen.clear();seen.add(event);CrmPush.prefs(c).edit().putStringSet("shownEvents",seen).apply();
    }
}
