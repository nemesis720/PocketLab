package dev.pocketlab.mobile

import android.app.*
import android.content.Intent
import android.os.*
import java.net.*
import org.json.JSONObject

class Watch:Service(){
    private val channel="cells"
    private val manager by lazy {getSystemService(NotificationManager::class.java)}
    private val handler=Handler(Looper.getMainLooper())
    private var thread:Thread?=null
    @Volatile private var generation=0
    override fun onBind(i:Intent?)=null
    override fun onCreate(){
        super.onCreate()
        manager.createNotificationChannel(NotificationChannel(channel,"Cell execution",NotificationManager.IMPORTANCE_DEFAULT))
    }
    private fun notice(msg:String,running:Boolean):Notification{
        val tap=PendingIntent.getActivity(this,0,Intent(this,MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP),PendingIntent.FLAG_IMMUTABLE)
        return Notification.Builder(this,channel).setSmallIcon(android.R.drawable.stat_notify_sync)
            .setContentTitle("PocketLab").setContentText(msg).setContentIntent(tap)
            .setOngoing(running).setAutoCancel(!running).setOnlyAlertOnce(running).build()
    }
    override fun onStartCommand(i:Intent?,flags:Int,startId:Int):Int{
        val id=i?.getStringExtra("id")?:return START_NOT_STICKY
        generation=startId
        thread?.interrupt()
        manager.cancel(22)
        startForeground(21,notice("Cell running on your PC",true))
        thread=Thread{
            val peer=if(i.getBooleanExtra("wifi",false))Link.load(this) else null
            var failures=0
            var msg="Monitoring ended. Check the PC for results."
            val start=SystemClock.elapsedRealtime()
            while(startId==generation && SystemClock.elapsedRealtime()-start<5*3600000L){
                try{
                    Thread.sleep(if(failures>0)6000 else 2200)
                    if(generation!=startId)return@Thread
                    val c=if(i.getBooleanExtra("wifi",false))requireNotNull(peer).call("/progress")
                        else (URL("http://127.0.0.1:8765/progress").openConnection() as HttpURLConnection).apply{
                            connectTimeout=3500;readTimeout=4000;instanceFollowRedirects=false
                        }
                    val data=try{
                        if(c.responseCode==403){msg="Phone access ended.";break}
                        JSONObject(c.inputStream.bufferedReader().use{it.readText()})
                    }finally{c.disconnect()}
                    if(data.optString("id")!=id){msg="The active cell changed. Check PocketLab.";break}
                    if(!data.optBoolean("running")){
                        msg=(if(data.optBoolean("failed"))"Cell failed" else "Cell finished")+" · "+data.optString("elapsed")+" s"
                        break
                    }
                    if(failures>0&&generation==startId)manager.notify(21,notice("Cell running on your PC",true))
                    failures=0
                }catch(e:InterruptedException){return@Thread}
                catch(e:Exception){
                    if(generation!=startId)return@Thread
                    if(++failures==1)manager.notify(21,notice("Reconnecting to PC…",true))
                    if(failures>=45)break
                }
            }
            handler.post{
                if(generation==startId){
                    stopForeground(STOP_FOREGROUND_REMOVE)
                    manager.notify(22,notice(msg,false))
                    stopSelf(startId)
                }
            }
        }.apply{start()}
        return START_NOT_STICKY
    }
    override fun onTimeout(startId:Int,fgsType:Int){stopSelf()}
    override fun onDestroy(){generation=-1;thread?.interrupt();super.onDestroy()}
}
