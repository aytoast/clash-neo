package party.mihomo.app

import android.os.Bundle
import android.system.Os
import android.util.Log
import android.view.View
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import java.io.File
import java.io.IOException

class MainActivity : TauriActivity() {
  private val vpnPermission = registerForActivityResult(
    androidx.activity.result.contract.ActivityResultContracts.StartActivityForResult()
  ) { result ->
    if (result.resultCode == RESULT_OK && android.net.VpnService.prepare(this) == null) {
      VpnBridge.start(this)
    } else VpnBridge.completeRequest(false)
  }

  // Android 13+ hides foreground service notifications until the user allows them.
  // A declined notification prompt must not block VPN consent or reconnects.
  private val notificationPermission = registerForActivityResult(
    androidx.activity.result.contract.ActivityResultContracts.RequestPermission()
  ) {
    getSharedPreferences("vpn", MODE_PRIVATE).edit().putBoolean("askedNotifications", true).apply()
    prepareVpn()
  }

  private fun prepareVpn() {
    val prompt = android.net.VpnService.prepare(this)
    if (prompt == null) VpnBridge.start(this) else vpnPermission.launch(prompt)
  }

  @androidx.annotation.Keep
  fun requestVpn(enable: Boolean) {
    runOnUiThread {
      if (!enable) {
        VpnBridge.stop(this)
      } else if (VpnBridge.needsNotificationPrompt(this)) {
        notificationPermission.launch(android.Manifest.permission.POST_NOTIFICATIONS)
      } else {
        prepareVpn()
      }
    }
  }

  override fun onResume() {
    super.onResume()
    VpnBridge.initialized = true
    if (VpnBridge.fromTile) {
      VpnBridge.fromTile = false
      startFromTile(80)
    }
  }

  private fun startFromTile(remaining: Int) {
    if (isFinishing || isDestroyed) return
    if (VpnBridge.ready()) requestVpn(true)
    else if (remaining > 0) window.decorView.postDelayed({ startFromTile(remaining - 1) }, 125)
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    Os.setenv("CLASH_NEO_NATIVE_LIB_DIR", applicationInfo.nativeLibraryDir, true)
    if (packageName.endsWith(".smoketest")) Os.setenv("CLASH_NEO_DOMESTIC_DIRECT", "1", true)
    // Tauri resolves app_data_dir to dataDir. APK assets have no filesystem path.
    val work = File(dataDir, "work")
    for (name in listOf("geoip.metadb", "geosite.dat")) {
      val target = File(work, name)
      if (target.exists()) continue
      val temp = File(work, "$name.tmp")
      try {
        work.mkdirs()
        assets.open("files/$name").use { input ->
          temp.outputStream().use { output -> input.copyTo(output) }
        }
        if (!temp.renameTo(target)) throw IOException("Failed to install $name")
      } catch (e: IOException) {
        temp.delete()
        Log.e("ClashNeo", "Failed to initialize $name", e)
      }
    }
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)

    // Overlays mounted outside the React shell also need to avoid system bars.
    val content = findViewById<View>(android.R.id.content)
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val safe = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
      )
      view.setPadding(safe.left, safe.top, safe.right, safe.bottom)
      // Forward the remaining keyboard insets without applying the safe area twice.
      insets.inset(safe.left, safe.top, safe.right, safe.bottom)
    }
    ViewCompat.requestApplyInsets(content)
  }
}
