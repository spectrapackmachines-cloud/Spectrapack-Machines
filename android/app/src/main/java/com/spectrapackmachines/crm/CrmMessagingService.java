package com.spectrapackmachines.crm;

import android.app.*;
import android.content.Intent;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.io.*;
import java.net.*;
import org.json.JSONObject;

public final class CrmMessagingService extends FirebaseMessagingService {
    @Override public void onNewToken(String token) {
        String key=CrmPush.prefs(this).getString("key","");if(key.isEmpty())return;
        HttpURLConnection connection=null;
        try {
            connection=(HttpURLConnection)new URL(CrmUrls.ORIGIN+"/api/crm/mobile/notification").openConnection();
            connection.setInstanceFollowRedirects(false);connection.setConnectTimeout(4000);connection.setReadTimeout(4000);connection.setRequestMethod("PUT");connection.setDoOutput(true);
            connection.setRequestProperty("Authorization","Bearer "+key);connection.setRequestProperty("Content-Type","application/json");
            try(OutputStream output=connection.getOutputStream()){output.write(new JSONObject().put("token",token).toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));}
            connection.getResponseCode();
        }catch(Exception ignored){ /* Re-register on the next authenticated app launch. */ }
        finally{if(connection!=null)connection.disconnect();}
    }
    @Override public void onMessageReceived(RemoteMessage message) {
        String event=message.getData().get("eventId"), key=CrmPush.prefs(this).getString("key","");
        if(event==null || !event.matches("[a-fA-F0-9-]{36}") || key.isEmpty() || !CrmPush.enabled(this))return;
        HttpURLConnection connection=null;
        try {
            connection=(HttpURLConnection)new URL(CrmUrls.ORIGIN+"/api/crm/mobile/notification?event="+event).openConnection();
            connection.setInstanceFollowRedirects(false);connection.setConnectTimeout(4000);connection.setReadTimeout(4000);
            connection.setRequestProperty("Authorization","Bearer "+key);
            if(connection.getResponseCode()!=200)return;
            ByteArrayOutputStream buffer=new ByteArrayOutputStream();
            try(InputStream stream=connection.getInputStream()) { byte[] bytes=new byte[1024];int count;while((count=stream.read(bytes))!=-1){buffer.write(bytes,0,count);if(buffer.size()>4096)return;} }
            JSONObject data=new JSONObject(buffer.toString("UTF-8"));String leadId=data.getString("leadId");
            if(!leadId.matches("[a-fA-F0-9-]{36}") || !key.equals(CrmPush.prefs(this).getString("key","")))return;
            Intent open=new Intent(this,MainActivity.class).putExtra("leadId",leadId).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent pending=PendingIntent.getActivity(this,event.hashCode(),open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
            Notification notification=new NotificationCompat.Builder(this,CrmPush.CHANNEL).setSmallIcon(R.drawable.ic_notification).setContentTitle(data.getString("title")).setContentText(data.getString("body")).setContentIntent(pending).setAutoCancel(true).setOnlyAlertOnce(true).setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setCategory(NotificationCompat.CATEGORY_MESSAGE).setPriority(NotificationCompat.PRIORITY_HIGH).build();
            getSystemService(NotificationManager.class).notify(event.hashCode(),notification);
        } catch(Exception ignored) { /* No contact data or credentials in logs. */ }
        finally {if(connection!=null)connection.disconnect();}
    }
}
