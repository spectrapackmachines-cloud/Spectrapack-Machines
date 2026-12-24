package com.spectrapackmachines.crm;

import android.app.*;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import org.json.JSONObject;
import java.net.*;
import java.io.*;
import java.security.MessageDigest;
import java.util.Arrays;

/** A user-approved download, SHA-256 and installed signing certificate checks, then Android's installer. */
final class CrmUpdates {
    private final Activity activity;
    private volatile boolean checking,downloading,directRequested;
    private File pending;
    private long lastCheck;
    CrmUpdates(Activity activity) { this.activity=activity; }
    void start() { if(downloading)return;directRequested=true;check(true); }
    private HttpURLConnection connection(String address) throws Exception {
        if(!CrmUrls.isTrustedOrigin(address))throw new IOException();
        HttpURLConnection connection=(HttpURLConnection)new URL(address).openConnection();
        connection.setInstanceFollowRedirects(false);connection.setConnectTimeout(15000);connection.setReadTimeout(20000);
        return connection;
    }
    void check(boolean manual) {
        if(checking||downloading||(!manual&&System.currentTimeMillis()-lastCheck<3600000))return;
        checking=true;lastCheck=System.currentTimeMillis();
        new Thread(()->{
            HttpURLConnection response=null;
            try {
                response=connection(CrmUrls.ORIGIN+"/downloads/android-release.json");response.setRequestProperty("Cache-Control","no-cache");
                if(response.getResponseCode()!=200)throw new IOException();
                ByteArrayOutputStream buffer=new ByteArrayOutputStream();
                try(InputStream input=response.getInputStream()){byte[] bytes=new byte[2048];int count;while((count=input.read(bytes))!=-1){buffer.write(bytes,0,count);if(buffer.size()>16000)throw new IOException();}}
                JSONObject release=new JSONObject(buffer.toString("UTF-8"));
                int code=release.getInt("versionCode"), installed=activity.getPackageManager().getPackageInfo(activity.getPackageName(),0).versionCode;
                String url=release.getString("url"),sha=release.getString("sha256");
                if(!CrmUrls.isTrustedOrigin(url)||!Uri.parse(url).getPath().startsWith("/downloads/")||!Uri.parse(url).getPath().endsWith(".apk")||!sha.matches("[a-f0-9]{64}"))throw new IOException();
                activity.runOnUiThread(()->{boolean direct=directRequested;directRequested=false;if(activity.isFinishing()||downloading)return;if(code>installed){if(direct)download(url,sha,code);else new AlertDialog.Builder(activity).setTitle("Spectra CRM update available").setMessage("Version "+release.optString("versionName")+"\n"+release.optString("notes","New CRM improvements")+"\n\nDownload the update, then confirm installation in Android.").setNegativeButton("Later",null).setPositiveButton("Download update",(dialog,which)->download(url,sha,code)).show();}else if(manual||direct)message("Your app is up to date.");});
            }catch(Exception ignored){boolean report=manual||directRequested;directRequested=false;if(report)activity.runOnUiThread(()->message("Could not check for updates. Please retry when connected."));}
            finally {if(response!=null)response.disconnect();checking=false;}
        },"crm-update-check").start();
    }
    private void message(String text){if(!activity.isFinishing())android.widget.Toast.makeText(activity,text,android.widget.Toast.LENGTH_LONG).show();}
    private void download(String url,String expected,int versionCode) {
        if(downloading)return;downloading=true;
        final java.util.concurrent.atomic.AtomicBoolean cancel=new java.util.concurrent.atomic.AtomicBoolean();
        ProgressDialog progress=new ProgressDialog(activity);progress.setTitle("Downloading Spectra CRM");progress.setMessage("Keep the app open while the update downloads.");progress.setProgressStyle(ProgressDialog.STYLE_HORIZONTAL);progress.setMax(100);progress.setCancelable(false);progress.setButton(DialogInterface.BUTTON_NEGATIVE,"Cancel",(dialog,which)->cancel.set(true));progress.show();
        new Thread(()->{
            HttpURLConnection response=null;File file=null;
            try {
                File directory=new File(activity.getCacheDir(),"updates");if(!directory.exists()&&!directory.mkdirs())throw new IOException();
                file=new File(directory,"spectra-crm.apk");response=connection(url);if(response.getResponseCode()!=200)throw new IOException();
                long size=response.getContentLengthLong(),total=0;if(size>80*1024*1024)throw new IOException();
                MessageDigest digest=MessageDigest.getInstance("SHA-256");
                try(InputStream input=response.getInputStream();OutputStream output=new FileOutputStream(file)) {
                    byte[] bytes=new byte[32768];int count;
                    while((count=input.read(bytes))!=-1) {
                        if(cancel.get())throw new IOException();total+=count;if(total>80*1024*1024)throw new IOException();
                        output.write(bytes,0,count);digest.update(bytes,0,count);
                        int value=size>0?(int)(total*100/size):0;activity.runOnUiThread(()->{if(!activity.isFinishing())progress.setProgress(value);});
                    }
                }
                StringBuilder actual=new StringBuilder();for(byte value:digest.digest())actual.append(String.format(java.util.Locale.US,"%02x",value));
                if(!expected.equals(actual.toString()))throw new IOException();
                verify(file,versionCode);pending=file;
                activity.runOnUiThread(()->{progress.dismiss();install();});
            }catch(Exception ignored){if(file!=null)file.delete();activity.runOnUiThread(()->{progress.dismiss();if(!cancel.get())message("Update could not be verified. Please retry; your current app is unchanged.");});}
            finally{if(response!=null)response.disconnect();downloading=false;}
        },"crm-update-download").start();
    }
    private void verify(File file,int expectedVersion) throws Exception {
        PackageManager pm=activity.getPackageManager();int flags=Build.VERSION.SDK_INT>=28?PackageManager.GET_SIGNING_CERTIFICATES:PackageManager.GET_SIGNATURES;
        PackageInfo candidate=pm.getPackageArchiveInfo(file.getAbsolutePath(),flags),current=pm.getPackageInfo(activity.getPackageName(),flags);
        if(candidate==null||!activity.getPackageName().equals(candidate.packageName)||candidate.versionCode!=expectedVersion||candidate.versionCode<=current.versionCode)throw new IOException();
        Signature[] oldSigners=Build.VERSION.SDK_INT>=28?current.signingInfo.getApkContentsSigners():current.signatures;
        Signature[] newSigners=Build.VERSION.SDK_INT>=28?candidate.signingInfo.getApkContentsSigners():candidate.signatures;
        if(!Arrays.equals(oldSigners,newSigners))throw new IOException();
    }
    void resume() { if(pending!=null&&activity.getPackageManager().canRequestPackageInstalls())install(); }
    private void install() {
        if(activity.isFinishing()||pending==null)return;
        if(!activity.getPackageManager().canRequestPackageInstalls()) {
            new AlertDialog.Builder(activity).setTitle("Allow this app to install updates").setMessage("Android requires permission to install the downloaded CRM update. Enable it on the next screen, then return here.").setNegativeButton("Later",null).setPositiveButton("Open Android settings",(dialog,which)->activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+activity.getPackageName())))).show();return;
        }
        File file=pending;pending=null;
        Uri uri=FileProvider.getUriForFile(activity,activity.getPackageName()+".updates",file);
        try{activity.startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));}
        catch(Exception ignored){message("Android could not open the installer. Please retry the download.");}
    }
}
