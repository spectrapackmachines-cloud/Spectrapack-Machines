package com.spectrapackmachines.crm;
public final class CrmApplication extends android.app.Application {
    @Override public void onCreate() { super.onCreate(); CrmPush.restore(this); }
}
