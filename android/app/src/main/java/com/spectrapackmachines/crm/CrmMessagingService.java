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
        CrmAlertNotifications.receive(this,message.getData().get("eventId"),false);
    }
}
