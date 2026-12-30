package party.mihomo.app

import android.os.Bundle
import android.view.View
import androidx.activity.addCallback
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  @androidx.annotation.Keep
  fun configureUpdates(check: Boolean, silent: Boolean, port: Int) {
    NeoUpdates.configure(applicationContext, check, silent, port)
  }

  @androidx.annotation.Keep
  fun requestAppUpdate(request: Int, version: String) {
    NeoUpdates.manual(applicationContext, version, request)
  }

  @androidx.annotation.Keep
  fun manageUpdatePermission() {
    if (android.os.Build.VERSION.SDK_INT >= 26) runOnUiThread {
      runCatching {
        startActivity(android.content.Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
          android.net.Uri.parse("package:" + packageName)))
      }.onFailure {
        android.widget.Toast.makeText(this, R.string.update_permission, android.widget.Toast.LENGTH_LONG).show()
      }
    }
  }

  private fun reviewUpdate(intent: android.content.Intent?) {
    if (intent?.action != packageName + ".UPDATE_OPEN") return
    val version = intent.getStringExtra("update") ?: return
    if (!version.matches(Regex("""\d{1,3}\.\d{1,3}\.\d{1,3}"""))) return
    intent.removeExtra("update")
    if (NeoUpdates.offered(this, version)) reviewUpdate(version)
  }

  fun reviewUpdate(version: String) {
    android.app.AlertDialog.Builder(this)
      .setTitle(R.string.update_channel)
      .setMessage(getString(R.string.update_message, version))
      .setPositiveButton(R.string.update_action) { _, _ -> NeoUpdates.manual(applicationContext, version, null) }
      .setNegativeButton(android.R.string.cancel, null)
      .show()
  }

  override fun onNewIntent(intent: android.content.Intent) {
    super.onNewIntent(intent)
    reviewUpdate(intent)
  }

  override fun onPause() {
    NeoUpdates.paused(this)
    super.onPause()
  }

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
    NeoUpdates.resumed(this)
    reviewUpdate(intent)
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    VpnBridge.prepareFiles(this)
    enableEdgeToEdge()
    // Register before Tauri so WebView history still takes precedence. Finishing a
    // tile-launched task would also exit the process hosting the active VPN.
    onBackPressedDispatcher.addCallback(this) {
      if (isTaskRoot && (VpnBridge.connected || VpnBridge.changing) && moveTaskToBack(true)) {
        return@addCallback
      }
      isEnabled = false
      try { onBackPressedDispatcher.onBackPressed() } finally { isEnabled = true }
    }
    super.onCreate(savedInstanceState)

    // Overlays mounted outside the React shell also need to avoid system bars.
    val content = findViewById<View>(android.R.id.content)
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val safe = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or
          WindowInsetsCompat.Type.ime()
      )
      view.setPadding(safe.left, safe.top, safe.right, safe.bottom)
      // Keep bottom sheets above the IME and avoid resizing the WebView twice.
      insets.inset(safe.left, safe.top, safe.right, safe.bottom)
    }
    ViewCompat.requestApplyInsets(content)
  }
}
