package com.spectrapackmachines.crm;
import android.content.*;
public final class CrmAlarmReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c,Intent i){
        String event=i.getStringExtra("eventId");if(!CrmAlertNotifications.valid(event))return;
        if("dismiss".equals(i.getAction()))CrmAlertNotifications.dismiss(c,event);
        else if("snooze".equals(i.getAction()))CrmAlertNotifications.snooze(c,event);
        else if("ring".equals(i.getAction())){PendingResult pending=goAsync();new Thread(()->{try{CrmAlertNotifications.receive(c,event,true);}finally{pending.finish();}},"crm-snoozed-alert").start();}
    }
}
