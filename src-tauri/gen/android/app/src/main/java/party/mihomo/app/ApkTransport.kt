package party.mihomo.app

import android.content.Context
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.os.Build
import org.json.JSONArray
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.net.InetSocketAddress
import java.net.Proxy
import java.net.URL
import java.security.MessageDigest
import javax.net.ssl.HttpsURLConnection

/** No profile, account, traffic, cookies or device identifiers are sent to GitHub. */
internal class ApkTransport(private val context: Context, private val port: Int) {
  private class Unavailable : IOException()
  private val manager = context.packageManager
  private val flags = if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES
                      else @Suppress("DEPRECATION") PackageManager.GET_SIGNATURES
  private val installed by lazy { manager.getPackageInfo(context.packageName, flags) }

  @Suppress("DEPRECATION")
  private fun version(pkg: PackageInfo) =
    if (Build.VERSION.SDK_INT >= 28) pkg.longVersionCode else pkg.versionCode.toLong()

  @Suppress("DEPRECATION")
  private fun signatures(pkg: PackageInfo) =
    (if (Build.VERSION.SDK_INT >= 28) pkg.signingInfo?.apkContentsSigners else pkg.signatures)
      ?.toSet().orEmpty()

  private fun <T> fetch(address: String, consume: (InputStream) -> T): T {
    val proxy = if (port in 1..65535) Proxy(Proxy.Type.HTTP, InetSocketAddress("127.0.0.1", port)) else Proxy.NO_PROXY
    val proxies = if (proxy == Proxy.NO_PROXY) listOf(proxy) else listOf(proxy, Proxy.NO_PROXY)
    val metadata = address == StableApk.FEED || address == StableApk.INDEX
    for (via in proxies) {
      try {
        var url = URL(address)
        for (redirect in 0..4) {
          check(url.protocol == "https" && url.userInfo == null && url.port in listOf(-1, 443))
          if (metadata) check(url.toString() == address)
          else check(url.host in setOf("github.com", "release-assets.githubusercontent.com",
            "objects.githubusercontent.com", "github-releases.githubusercontent.com"))
          val connection = url.openConnection(via) as HttpsURLConnection
          try {
            connection.instanceFollowRedirects = false
            connection.connectTimeout = 8000
            connection.readTimeout = 25000
            connection.useCaches = false
            connection.setRequestProperty("User-Agent", "Clash-Neo-Android")
            connection.setRequestProperty("Accept", if (address == StableApk.FEED) "application/vnd.github+json" else "*/*")
            val code = connection.responseCode
            if (metadata && code in setOf(403, 429)) throw Unavailable()
            if (code in listOf(301, 302, 303, 307, 308)) {
              url = URL(url, checkNotNull(connection.getHeaderField("Location")))
              continue
            }
            if (code >= 500) throw IOException("GitHub unavailable")
            check(code == 200) { "GitHub returned HTTP $code" }
            return connection.inputStream.use(consume)
          } finally {
            connection.disconnect()
          }
        }
        error("Too many redirects")
      } catch (e: IOException) {
        if (e is Unavailable || via == Proxy.NO_PROXY || Thread.currentThread().isInterrupted) throw e
      }
    }
    error("No update connection")
  }

  fun latest(): StableApk? = try {
    readFeed(StableApk.FEED)
  } catch (e: IOException) {
    if (Thread.currentThread().isInterrupted) throw e
    readFeed(StableApk.INDEX)
  }

  private fun readFeed(url: String): StableApk? = fetch(url) { input ->
    val bytes = ByteArrayOutputStream()
    val chunk = ByteArray(8192)
    while (true) {
      val n = input.read(chunk)
      if (n < 0) break
      check(bytes.size() + n <= 4 * 1024 * 1024) { "Release list too large" }
      bytes.write(chunk, 0, n)
    }
    StableApk.select(JSONArray(bytes.toString("UTF-8")), version(installed))
  }

  private fun valid(file: File, apk: StableApk): Boolean {
    if (!file.isFile || file.length() != apk.size) return false
    val hash = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { stream ->
      val chunk = ByteArray(65536)
      while (true) {
        val n = stream.read(chunk)
        if (n < 0) break
        hash.update(chunk, 0, n)
      }
    }
    val digest = hash.digest().joinToString("") { "%02x".format(it) }
    if (digest != apk.sha256) return false
    val info = manager.getPackageArchiveInfo(file.absolutePath, flags) ?: return false
    val signer = signatures(installed)
    return info.packageName == context.packageName && info.versionName == apk.version &&
      apk.code > version(installed) && version(info) == apk.code &&
      signer.isNotEmpty() && signatures(info) == signer
  }

  fun download(apk: StableApk, cancelled: () -> Boolean): File {
    val file = File(context.cacheDir, "neo-update.apk")
    if (valid(file, apk)) return file
    val pending = File(context.cacheDir, "neo-update.part")
    try {
      fetch(apk.url) { input ->
        pending.outputStream().use { out ->
          val chunk = ByteArray(65536)
          var count = 0L
          while (true) {
            check(!cancelled()) { "Update cancelled" }
            val n = input.read(chunk)
            if (n < 0) break
            count += n
            check(count <= apk.size) { "APK exceeds expected size" }
            out.write(chunk, 0, n)
          }
          if (count != apk.size) throw IOException("Incomplete download")
          out.fd.sync()
        }
      }
      check(pending.renameTo(file)) { "Cannot cache update" }
      if (!valid(file, apk)) {
        file.delete()
        error("APK signature, version or SHA-256 mismatch")
      }
      return file
    } finally {
      pending.delete()
    }
  }
}
