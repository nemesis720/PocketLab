package dev.pocketlab.mobile

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Base64
import android.view.*
import android.webkit.*
import android.widget.*
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private val peer by lazy { Link.load(this) }
    private val home by lazy { peer?.origin?:"http://127.0.0.1:8765/" }
    private val handler=android.os.Handler(android.os.Looper.getMainLooper())
    private var automatic=false
    private var locked=false
    private var ending=false
    private var showingLogin=false
    private var pausedKernel=false
    private var pairing=false
    private var editorReady=false
    private lateinit var reconnect:Button
    private lateinit var scroll:ScrollView
    private lateinit var scanButton:Button
    private fun loginPage(text:String){
        web.clearFocus()
        getSystemService(android.view.inputmethod.InputMethodManager::class.java)
            .hideSoftInputFromWindow(web.windowToken,0)
        message.text=text
        scroll.visibility=View.VISIBLE
        web.importantForAccessibility=View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
    }
    private fun showEditor(){
        if(locked||ending||pairing||failed||!editorReady)return
        if(scroll.visibility==View.GONE)return
        showingLogin=false
        pausedKernel=false
        scroll.visibility=View.GONE
        web.importantForAccessibility=View.IMPORTANT_FOR_ACCESSIBILITY_AUTO
    }
    private fun status(value:String){
        if(locked||ending||pairing||failed||isDestroyed||!editorReady)return
        if(value=="online"){showEditor();return}
        if(value=="revoked"){signOut(false);return}
        val stopped=value=="stopped"
        if(showingLogin&&pausedKernel==stopped)return
        pausedKernel=stopped
        showingLogin=true
        reconnect.text=if(stopped)"Restart Python" else "Reconnect to PC"
        loginPage(if(stopped)"Python has stopped. Restart it or scan a new code." else "PC disconnected. Reconnecting…")
    }
    private fun confirmLogout(){
        if(ending||pairing||isDestroyed)return
        android.app.AlertDialog.Builder(this).setTitle("Log out of PocketLab?")
            .setMessage("Save your work first. This phone will forget the PC. Running cells will continue on the PC.")
            .setNegativeButton("Cancel",null)
            .setPositiveButton("Log out"){_,_->signOut(true)}.show()
    }
    private fun signOut(revoke:Boolean){
        if(ending)return
        val previous=peer
        ending=true
        automatic=false
        locked=true
        handler.removeCallbacks(retryTask)
        stopService(Intent(this,Watch::class.java))
        getSystemService(android.app.NotificationManager::class.java).cancel(22)
        Link.forget(this)
        web.stopLoading()
        web.loadUrl("about:blank")
        loginPage("Logging out…")
        for(i in 0 until offline.childCount)offline.getChildAt(i).isEnabled=false
        if(revoke&&previous!=null){
            Thread{
                val removed=runCatching{
                    val c=previous.call("/logout","{}".toByteArray())
                    try{c.responseCode in listOf(200,403)}finally{c.disconnect()}
                }.getOrDefault(false)
                if(!removed)runOnUiThread{
                    Toast.makeText(applicationContext,"Logged out here. To revoke access on the PC, choose Runtime → Pair phone → Forget phone.",Toast.LENGTH_LONG).show()
                }
            }.start()
        }
        if(!revoke)toast("Access ended. Scan a new code to pair again.")
        recreate()
    }
    private val retryTask=Runnable{ if(automatic&&failed&&!isDestroyed)connect() }
    private fun scan(){
        if(ending||pairing)return
        locked=true
        automatic=false
        handler.removeCallbacks(retryTask)
        if(checkSelfPermission(android.Manifest.permission.CAMERA)!=0)
            requestPermissions(arrayOf(android.Manifest.permission.CAMERA),8)
        else startActivityForResult(Intent(this,Scanner::class.java),3)
    }
    override fun onRequestPermissionsResult(code:Int,names:Array<out String>,grants:IntArray){
        super.onRequestPermissionsResult(code,names,grants)
        if(code==8){
            if(grants.firstOrNull()==0)scan() else toast("Allow camera access to scan the PC code.")
        }
    }
    private lateinit var web: WebView
    private lateinit var offline: LinearLayout
    private lateinit var message: TextView
    private var picker: ValueCallback<Array<Uri>>? = null
    private var failed = false
    private val disk = Executors.newSingleThreadExecutor()
    private val dark = Color.rgb(16,19,25)
    private val green = Color.rgb(194,249,140)
    private fun dp(x: Int) = (x * resources.displayMetrics.density).toInt()
    private fun trusted(u: Uri) = u.scheme==Uri.parse(home).scheme && u.encodedAuthority==Uri.parse(home).encodedAuthority
    private fun toast(s: String) = Toast.makeText(this,s,Toast.LENGTH_LONG).show()

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        val root = FrameLayout(this)
        root.setBackgroundColor(dark)
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false)
            root.setOnApplyWindowInsetsListener { v, insets ->
                val b = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.ime() or WindowInsets.Type.displayCutout())
                v.setPadding(b.left,b.top,b.right,b.bottom)
                insets
            }
        }
        web=WebView(this)
        root.addView(web,FrameLayout.LayoutParams(-1,-1))
        offline=LinearLayout(this).apply {
            orientation=LinearLayout.VERTICAL
            gravity=Gravity.CENTER_VERTICAL
            setBackgroundColor(dark)
            setPadding(dp(28),dp(16),dp(28),dp(16))
        }
        fun line(label:String, size:Float, color:Int) = TextView(this).apply {
            text=label
            textSize=size
            setTextColor(color)
            setPadding(0,0,0,dp(16))
            offline.addView(this)
        }
        line(">_  PocketLab",28f,green)
        message=line("Connecting to your PC…",17f,Color.WHITE)
        line("On your PC, choose Runtime → Pair phone → Show QR code. Use the same private Wi-Fi. Scan only your own PC’s code. Your phone will be able to run Python on that PC.",15f,Color.rgb(182,194,209))
        scanButton=Button(this).apply {
            text="Scan QR code"
            isAllCaps=false
            setTextColor(dark)
            background=GradientDrawable().apply { setColor(green); cornerRadius=dp(14).toFloat() }
            setOnClickListener { scan() }
        }
        offline.addView(scanButton,LinearLayout.LayoutParams(-1,dp(50)))
        fun option(label:String,action:()->Unit):Button{
            val button=Button(this).apply{
                text=label
                isAllCaps=false
                setTextColor(if(label=="Log out")Color.rgb(255,179,166) else Color.WHITE)
                background=GradientDrawable().apply {setColor(Color.rgb(36,44,56));cornerRadius=dp(14).toFloat()}
                setOnClickListener{if(!ending&&!pairing)action()}
            }
            offline.addView(button,LinearLayout.LayoutParams(-1,dp(50)).apply{topMargin=dp(10)})
            return button
        }
        reconnect=option(if(peer==null)"Connect by USB" else "Reconnect to PC"){
            locked=false
            if(editorReady&&!failed&&pausedKernel)web.evaluateJavascript("window.pocketResume()",null)
            else if(editorReady&&!failed&&peer!=null){
                message.text="Checking PC connection…"
                showingLogin=false
                web.evaluateJavascript("window.pocketCheck()",null)
            }else connect()
        }
        if(peer!=null)option("Log out"){confirmLogout()}
        scroll=ScrollView(this).apply{isFillViewport=true;addView(offline);setBackgroundColor(dark)}
        root.addView(scroll,FrameLayout.LayoutParams(-1,-1))
        if(Build.VERSION.SDK_INT>=33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=0)
            requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS),9)
        setContentView(root)
        web.setBackgroundColor(dark)
        web.settings.apply {
            userAgentString=userAgentString+" PocketLabAndroid"
            javaScriptEnabled=true
            domStorageEnabled=true
            allowFileAccess=false
            allowContentAccess=false
            mixedContentMode=WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setSupportMultipleWindows(false)
            cacheMode=WebSettings.LOAD_NO_CACHE
        }
        val downloadScript=assets.open("downloads.js").bufferedReader().use { it.readText() }
        val sessionScript=assets.open("session.js").bufferedReader().use { it.readText() }
        web.addJavascriptInterface(object{
            @JavascriptInterface fun state(value:String){runOnUiThread{status(value)}}
            @JavascriptInterface fun logout(){runOnUiThread{confirmLogout()}}
        },"PocketSession")
        val bridge=peer?.let { Transport(it,assets.open("wifi.js").use{a->a.readBytes()}) }
        if(bridge!=null)web.addJavascriptInterface(bridge,"PocketTransport")
        web.webViewClient=object:WebViewClient(){
            override fun shouldOverrideUrlLoading(view:WebView,r:WebResourceRequest):Boolean =
                !trusted(r.url) || r.url.path!="/"
            override fun shouldInterceptRequest(view:WebView,r:WebResourceRequest):WebResourceResponse? {
                if(trusted(r.url)){
                    if(bridge==null)return null
                    if(r.method=="GET")return bridge.response(r.url.path.orEmpty())
                }
                if(r.url.scheme=="data" || r.url.scheme=="blob")return null
                return WebResourceResponse("text/plain","UTF-8",403,"Blocked",emptyMap(),ByteArrayInputStream(byteArrayOf()))
            }
            override fun onReceivedError(view:WebView,r:WebResourceRequest,e:WebResourceError){
                if(r.isForMainFrame&&!ending&&!locked) problem("PC connection unavailable.")
            }
            override fun onReceivedHttpError(view:WebView,r:WebResourceRequest,e:WebResourceResponse){
                if(r.isForMainFrame&&!ending&&!locked){
                    if(e.statusCode==403&&peer!=null){signOut(false);return}
                    problem(if(e.statusCode==403)"Access revoked. Scan a new code." else "PC unavailable. Check Wi-Fi and Start.bat.")
                }
            }
            override fun onPageFinished(view:WebView,url:String){
                if(failed || url!=home || ending || locked)return
                view.evaluateJavascript("!!(document.getElementById('cells') && typeof execute==='function')"){ok->
                    if(failed||ending||locked)return@evaluateJavascript
                    if(ok!="true"){problem("PocketLab could not load its editor.");return@evaluateJavascript}
                    view.evaluateJavascript(downloadScript,null)
                    editorReady=true
                    view.evaluateJavascript(sessionScript,null)
                }
            }
        }
        web.webChromeClient=object:WebChromeClient(){
            override fun onShowFileChooser(w:WebView,cb:ValueCallback<Array<Uri>>,params:FileChooserParams):Boolean{
                picker?.onReceiveValue(null)
                picker=cb
                val intent=Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type="*/*"
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE,params.mode==FileChooserParams.MODE_OPEN_MULTIPLE)
                }
                try{startActivityForResult(intent,1)}catch(e:Exception){
                    picker=null;cb.onReceiveValue(null);toast("File picker unavailable.")
                }
                return true
            }
            override fun onJsPrompt(view:WebView,url:String,msg:String,defaultValue:String?,result:JsPromptResult):Boolean{
                if(url==home && msg=="__pocketlab_watch__"){
                    result.confirm("ok")
                    if(defaultValue?.matches(Regex("[0-9a-f]{16}"))==true)
                        try{startForegroundService(Intent(this@MainActivity,Watch::class.java).putExtra("id",defaultValue).putExtra("wifi",peer!=null))}
                        catch(e:Exception){toast("Monitoring unavailable. Check results in PocketLab.")}
                    return true
                }
                if(url!=home || msg!="__pocketlab_export__")return false
                val name=defaultValue.orEmpty().substringAfterLast('/').substringAfterLast('\\').take(160).ifBlank{"Notebook.ipynb"}
                val intent=Intent(Intent.ACTION_CREATE_DOCUMENT).apply{
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type=when(name.substringAfterLast('.').lowercase()){
                        "pdf"->"application/pdf"
                        "py"->"text/plain"
                        else->"application/octet-stream"
                    }
                    putExtra(Intent.EXTRA_TITLE,name)
                }
                try{startActivityForResult(intent,2);result.confirm("accepted")}
                catch(e:Exception){result.cancel();toast("Save dialog unavailable.")}
                return true
            }
        }
        if(peer!=null)connect() else problem("Connect your PC")
    }
    private fun problem(s:String){
        failed=true
        handler.removeCallbacks(retryTask)
        message.text=if(automatic)"$s Retrying…" else s
        if(automatic)handler.postDelayed(retryTask,5000)
        loginPage(message.text.toString())
    }
    private fun connect(){
        handler.removeCallbacks(retryTask)
        locked=false
        showingLogin=false
        editorReady=false
        pausedKernel=false
        automatic=true
        failed=false
        message.text="Connecting to your PC…"
        web.loadUrl(home)
    }
    override fun onActivityResult(requestCode:Int,resultCode:Int,data:Intent?){
        super.onActivityResult(requestCode,resultCode,data)
        if(requestCode==3 && resultCode==RESULT_OK){
            val raw=data?.getStringExtra("qr")?:return
            pairing=true
            message.text="Checking PC identity…"
            disk.execute{
                try{
                    Link.pair(raw).save(this)
                    runOnUiThread{if(!isDestroyed){stopService(Intent(this,Watch::class.java));recreate()}}
                }catch(e:Exception){
                    runOnUiThread{pairing=false;if(!isDestroyed)problem(when{
                        e.message=="Expired"->"Code expired or already used. Show a new one."
                        e is javax.net.ssl.SSLException->"PC identity check failed. Scan a fresh code from your PC."
                        else->"Could not pair. Check Wi-Fi, the PC address and the private firewall rule."
                    })}
                }
            }
        }else if(requestCode==1){
            val uris=mutableListOf<Uri>()
            if(resultCode==RESULT_OK){
                data?.data?.let { uris.add(it) }
                data?.clipData?.let{clip->for(i in 0 until clip.itemCount)clip.getItemAt(i).uri?.let{uris.add(it)}}
            }
            val chosen=uris.distinct().filter { it.scheme=="content" }
            picker?.onReceiveValue(if(chosen.isEmpty())null else chosen.toTypedArray())
            picker=null
        }else if(requestCode==2){
            val target=data?.data
            if(resultCode==RESULT_OK && target!=null && target.scheme=="content")
                readChunk(target,0,ByteArrayOutputStream())
            else release()
        }
    }
    private fun release(){web.evaluateJavascript("delete window.pendingPocketFile",null)}
    private fun readChunk(target:Uri,offset:Int,out:ByteArrayOutputStream){
        val size=131072
        web.evaluateJavascript("window.pendingPocketFile?.slice($offset,${offset+size})"){raw->
            try{
                require(raw.startsWith('"') && raw.endsWith('"'))
                val part=raw.substring(1,raw.length-1)
                out.write(Base64.decode(part,Base64.DEFAULT))
                require(out.size()<=32*1024*1024)
                if(part.length==size){
                    readChunk(target,offset+size,out)
                }else{
                    release()
                    disk.execute {
                        val msg=try{
                            checkNotNull(contentResolver.openOutputStream(target,"w")).use{out.writeTo(it)}
                            "File saved"
                        }catch(e:Exception){"Could not save file"}
                        runOnUiThread{toast(msg)}
                    }
                }
            }catch(e:Exception){release();toast("Export interrupted. Try Save to PC.")}
        }
    }
    @Deprecated("Legacy system back callback")
    override fun onBackPressed(){
        if(scroll.visibility==View.VISIBLE){
            if(locked&&editorReady&&!ending&&!pairing&&!failed){
                locked=false
                showingLogin=false
                web.evaluateJavascript("window.pocketCheck()",null)
            }else moveTaskToBack(true)
        }
        else web.evaluateJavascript("(()=>{const d=document.querySelector('dialog[open]');if(d){d.close();return true}if(typeof closeMenu==='function' && !document.getElementById('panel').hidden){closeMenu();return true}return false})()"){
            if(it!="true")android.app.AlertDialog.Builder(this).setTitle("PocketLab")
                .setItems(arrayOf("Keep running in background","Connection settings","Log out","Cancel")){_,which->
                    if(which==0)moveTaskToBack(true)
                    if(which==1){
                        automatic=false;locked=true;pausedKernel=false
                        reconnect.text="Return to notebook"
                        loginPage("Connection settings")
                    }
                    if(which==2)confirmLogout()
                }.show()
        }
    }
    override fun onDestroy(){
        ending=true
        picker?.onReceiveValue(null)
        handler.removeCallbacksAndMessages(null)
        disk.shutdown()
        (web.parent as? ViewGroup)?.removeView(web)
        web.destroy()
        super.onDestroy()
    }
}
