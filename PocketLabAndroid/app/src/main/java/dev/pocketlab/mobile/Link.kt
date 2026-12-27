package dev.pocketlab.mobile

import android.content.Context
import android.security.keystore.*
import android.util.Base64
import android.webkit.*
import java.io.*
import java.net.*
import java.security.*
import java.security.cert.*
import javax.crypto.*
import javax.crypto.spec.GCMParameterSpec
import javax.net.ssl.*
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import org.json.JSONObject

class Link(val ip:String,val pin:String,private val token:String){
    val origin="https://p"+pin.take(32)+".invalid/"
    private val factory by lazy {
        val checker=object:X509TrustManager{
            override fun getAcceptedIssuers()=emptyArray<X509Certificate>()
            override fun checkClientTrusted(chain:Array<X509Certificate>,auth:String){throw CertificateException()}
            override fun checkServerTrusted(chain:Array<X509Certificate>,auth:String){
                val cert=chain.firstOrNull()?:throw CertificateException()
                val digest=MessageDigest.getInstance("SHA-256").digest(cert.encoded).joinToString(""){"%02x".format(it.toInt() and 255)}
                if(digest!=pin)throw CertificateException("PC identity changed")
                cert.checkValidity()
            }
        }
        SSLContext.getInstance("TLS").apply{init(null,arrayOf<TrustManager>(checker),null)}.socketFactory
    }
    fun call(path:String,data:ByteArray?=null,file:String=""):HttpsURLConnection{
        require(path.matches(Regex("/[a-z.-]*")) && !file.contains('\n') && !file.contains('\r'))
        val c=URL("https://$ip:8766$path").openConnection(Proxy.NO_PROXY) as HttpsURLConnection
        c.sslSocketFactory=factory
        c.hostnameVerifier=HostnameVerifier { host,_ -> host==ip }
        c.instanceFollowRedirects=false
        c.connectTimeout=4500
        c.readTimeout=if(path in listOf("/progress","/pair","/status","/logout")) 8000 else 90000
        c.useCaches=false
        c.setRequestProperty("Authorization",if(path=="/pair") "Pair $token" else "Bearer $token")
        if(file.isNotEmpty())c.setRequestProperty("X-Path",file)
        if(data!=null){
            c.requestMethod="POST"
            c.doOutput=true
            c.setFixedLengthStreamingMode(data.size)
            c.outputStream.use{it.write(data)}
        }
        return c
    }
    fun save(ctx:Context){
        val cipher=Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE,key())
        val data=cipher.iv+cipher.doFinal("$ip|$pin|$token".toByteArray())
        check(prefs(ctx).edit().putString("peer",Base64.encodeToString(data,Base64.NO_WRAP)).commit())
    }
    companion object{
        private fun prefs(c:Context)=c.getSharedPreferences("phone",Context.MODE_PRIVATE)
        fun forget(c:Context){prefs(c).edit().clear().commit()}
        private fun key():SecretKey{
            val ks=KeyStore.getInstance("AndroidKeyStore").apply{load(null)}
            val name="pocketlab.pair"
            (ks.getKey(name,null) as? SecretKey)?.let{return it}
            return KeyGenerator.getInstance("AES","AndroidKeyStore").apply{
                init(KeyGenParameterSpec.Builder(name,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
            }.generateKey()
        }
        fun load(c:Context):Link?=runCatching{
            val b=Base64.decode(prefs(c).getString("peer",null)?:return null,Base64.DEFAULT)
            val cipher=Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE,key(),GCMParameterSpec(128,b.copyOfRange(0,12)))
            val (ip,pin,token)=String(cipher.doFinal(b,12,b.size-12)).split('|')
            Link(ip,pin,token)
        }.getOrNull()
        fun pair(raw:String):Link{
            val parts=raw.split('|')
            require(parts.size==4 && parts[0]=="PL1")
            val (_,ip,pin,secret)=parts
            require(ip.matches(Regex("""[0-9]{1,3}(\.[0-9]{1,3}){3}""")) && ip.split('.').all{it.toInt()<=255 && it.toInt().toString()==it})
            require(InetAddress.getByName(ip).isSiteLocalAddress)
            require(pin.matches(Regex("[0-9a-f]{64}")) && secret.matches(Regex("[A-Za-z0-9_-]{43}")))
            val c=Link(ip,pin,secret).call("/pair","{}".toByteArray())
            try{
                if(c.responseCode==403)error("Expired")
                check(c.responseCode==200)
                val token=JSONObject(c.inputStream.bufferedReader().use{it.readText()}).getString("token")
                require(token.matches(Regex("[A-Za-z0-9_-]{43}")))
                return Link(ip,pin,token)
            }finally{c.disconnect()}
        }
    }
}

class Transport(val link:Link,val prefix:ByteArray){
    class Payload(val path:String,val file:String):ByteArrayOutputStream()
    private val bodies=ConcurrentHashMap<String,Payload>()
    @JavascriptInterface fun begin(path:String,file:String):String{
        if(path !in setOf("/info","/status","/switch","/run","/reconnect","/reset","/disconnect",
            "/resources","/files","/folder","/download","/upload","/pdf","/books","/book","/save-book",
            "/ai-models","/ai-start","/ai-status","/ai-cancel","/ai-unload","/runtime-check")
            || bodies.size>=12 || file.length>4096)return ""
        val id=UUID.randomUUID().toString()
        bodies[id]=Payload(path,file)
        return id
    }
    @JavascriptInterface fun text(id:String,s:String){
        val payload=bodies[id]?:return
        val bytes=s.toByteArray()
        if(payload.size()+bytes.size>60_000_000){drop(id);return}
        payload.write(bytes)
    }
    @JavascriptInterface fun chunk(id:String,s:String){
        val payload=bodies[id]?:return
        if(s.length>131072){drop(id);return}
        val bytes=Base64.decode(s,Base64.DEFAULT)
        if(payload.size()+bytes.size>32*1024*1024){drop(id);return}
        payload.write(bytes)
    }
    @JavascriptInterface fun drop(id:String){bodies.remove(id)}
    fun response(path:String):WebResourceResponse{
        try{
            val req=bodies.remove(path.removePrefix("/_rpc/"))
            require(req!=null || path in listOf("/","/ui.js","/progress"))
            val c=link.call(req?.path?:path,req?.toByteArray(),req?.file?:"")
            val status=c.responseCode
            require(status in 200..299 || status in 400..599)
            val input=if(status>=400)c.errorStream?:byteArrayOf().inputStream() else c.inputStream
            val mime=c.contentType?.substringBefore(';')?:"application/octet-stream"
            val headers=mutableMapOf("Cache-Control" to "no-store","X-Content-Type-Options" to "nosniff")
            c.getHeaderField("Content-Security-Policy")?.let{headers["Content-Security-Policy"]=it}
            return WebResourceResponse(mime,if(mime.startsWith("text/"))"UTF-8" else null,status,if(status==200)"OK" else "Failed",headers,
                if(path=="/ui.js") SequenceInputStream(prefix.inputStream(),input) else input)
        }catch(e:Exception){
            return WebResourceResponse("application/json","UTF-8",503,"Unavailable",emptyMap(),"""{"error":"PC unreachable. Check Wi-Fi."}""".byteInputStream())
        }
    }
}
