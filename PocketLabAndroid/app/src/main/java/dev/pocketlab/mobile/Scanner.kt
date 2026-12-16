@file:Suppress("DEPRECATION")
package dev.pocketlab.mobile

import android.app.Activity
import android.content.Intent
import android.hardware.Camera
import android.os.Bundle
import android.view.*
import android.widget.*
import com.google.zxing.*
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

class Scanner:Activity(),SurfaceHolder.Callback{
    private var camera:Camera?=null
    private lateinit var preview:SurfaceView
    private val reading=AtomicBoolean()
    private val decoder=Executors.newSingleThreadExecutor()
    private var finished=false
    override fun onCreate(b:Bundle?){
        super.onCreate(b)
        val root=FrameLayout(this)
        preview=SurfaceView(this)
        preview.holder.addCallback(this)
        root.addView(preview)
        root.addView(TextView(this).apply{
            text="Scan the QR code on your PC\nRuntime  ›  Pair phone"
            textSize=18f
            gravity=Gravity.CENTER
            setTextColor(-1)
            setBackgroundColor(0xcc101319.toInt())
            setPadding(20,96,20,60)
        },FrameLayout.LayoutParams(-1,-2,Gravity.TOP))
        setContentView(root)
    }
    override fun surfaceCreated(holder:SurfaceHolder){openCamera()}
    override fun surfaceChanged(holder:SurfaceHolder,f:Int,w:Int,h:Int){}
    override fun surfaceDestroyed(holder:SurfaceHolder){closeCamera()}
    override fun onResume(){super.onResume();openCamera()}
    private fun openCamera(){
        if(camera!=null||!preview.holder.surface.isValid||finished)return
        try{
            val c=Camera.open()
            camera=c
            val p=c.parameters
            val size=p.supportedPreviewSizes.minByOrNull{kotlin.math.abs(it.width-1280)+kotlin.math.abs(it.height-720)}!!
            p.setPreviewSize(size.width,size.height)
            if("continuous-picture" in p.supportedFocusModes)p.focusMode="continuous-picture"
            c.parameters=p
            c.setDisplayOrientation(90)
            c.setPreviewDisplay(preview.holder)
            c.setPreviewCallback{bytes,_->
                if(bytes!=null&&!finished&&reading.compareAndSet(false,true)){
                    decoder.execute{
                        val value=runCatching{
                            val src=PlanarYUVLuminanceSource(bytes,size.width,size.height,0,0,size.width,size.height,false)
                            QRCodeReader().decode(BinaryBitmap(HybridBinarizer(src))).text
                        }.getOrNull()
                        runOnUiThread{
                            reading.set(false)
                            if(value?.startsWith("PL1|")==true&&!finished&&camera!=null){
                                finished=true
                                setResult(RESULT_OK,Intent().putExtra("qr",value))
                                finish()
                            }
                        }
                    }
                }
            }
            c.startPreview()
        }catch(e:Exception){
            Toast.makeText(this,"Camera unavailable. Close other camera apps and try again.",Toast.LENGTH_LONG).show()
            finish()
        }
    }
    private fun closeCamera(){camera?.apply{setPreviewCallback(null);stopPreview();release()};camera=null}
    override fun onPause(){closeCamera();super.onPause()}
    override fun onDestroy(){decoder.shutdown();super.onDestroy()}
}
