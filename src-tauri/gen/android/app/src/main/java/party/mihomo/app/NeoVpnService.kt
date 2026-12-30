package party.mihomo.app

import android.app.*
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.VpnService
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import android.system.Os
import android.util.Log
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.Keep
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import java.io.File
import java.io.IOException
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

@Keep
object VpnBridge {
  @JvmStatic private external fun initializeBackend(dataDir: String): Boolean
  @JvmStatic external fun ready(): Boolean
  @JvmStatic external fun setTunnel(fd: Int): Boolean
  @JvmStatic external fun completeRequest(success: Boolean)
  @JvmStatic external fun completeUpdate(id: Int, response: String)
  @JvmStatic external fun healthy(): Boolean
  @JvmStatic external fun control(request: String): String
  @JvmStatic external fun notificationStats(refresh: Boolean): String?

  enum class State(val subtitle: Int) {
    OFF(R.string.tile_off), CONNECTING(R.string.tile_connecting),
    ON(R.string.tile_on), DISCONNECTING(R.string.tile_disconnecting)
  }

  @Volatile var initialized = false
  @Volatile var state = State.OFF
  val connected get() = state == State.ON
  val changing get() = state == State.CONNECTING || state == State.DISCONNECTING

  // Either the service or the activity can be first after Android reclaims the process.
  @Synchronized fun prepareFiles(context: Context) {
    Os.setenv("CLASH_NEO_NATIVE_LIB_DIR", context.applicationInfo.nativeLibraryDir, true)
    if (context.packageName.endsWith(".smoketest")) Os.setenv("CLASH_NEO_DOMESTIC_DIRECT", "1", true)
    val work = File(context.dataDir, "work")
    for (name in listOf("geoip.metadb", "geosite.dat")) {
      val target = File(work, name)
      if (target.exists()) continue
      val temp = File(work, "$name.tmp")
      try {
        work.mkdirs()
        context.assets.open("files/$name").use { input ->
          temp.outputStream().use { output -> input.copyTo(output) }
        }
        if (!temp.renameTo(target)) throw IOException("Failed to install $name")
      } catch (e: IOException) {
        temp.delete()
        Log.e("ClashNeo", "Failed to initialize $name", e)
      }
    }
  }

  fun prepareBackend(context: Context) {
    if (initialized && ready()) return
    prepareFiles(context)
    System.loadLibrary("clash_neo_lib")
    initialized = true
    check(initializeBackend(context.dataDir.absolutePath)) { "VPN backend unavailable" }
  }

  fun needsNotificationPrompt(context: Context): Boolean =
    Build.VERSION.SDK_INT >= 33 &&
      ContextCompat.checkSelfPermission(context, android.Manifest.permission.POST_NOTIFICATIONS) !=
        android.content.pm.PackageManager.PERMISSION_GRANTED &&
      !context.getSharedPreferences("vpn", Context.MODE_PRIVATE).getBoolean("askedNotifications", false)

  fun start(context: Context) {
    try {
      ContextCompat.startForegroundService(context, Intent(context, NeoVpnService::class.java))
    } catch (e: RuntimeException) {
      startFailed(context, e)
    }
  }

  fun startFailed(context: Context, error: Throwable) {
    Log.e("NeoVPN", "Unable to start VPN service", error)
    if (initialized) completeRequest(false)
    Toast.makeText(context, R.string.vpn_start_failed, Toast.LENGTH_LONG).show()
    NeoTileService.refresh(context)
  }

  fun stop(context: Context) {
    if (connected) context.startService(Intent(context, NeoVpnService::class.java).setAction("disconnect"))
    else if (initialized) completeRequest(!changing)
  }
}

/** Only hosts Android's VPN approval dialog. Never initializes Tauri or a WebView. */
class VpnConsentActivity : ComponentActivity() {
  private val consent = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
    if (it.resultCode == RESULT_OK && VpnService.prepare(this) == null) VpnBridge.start(this)
    finish()
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    if (savedInstanceState != null) return
    val prompt = VpnService.prepare(this)
    if (prompt != null) consent.launch(prompt)
    else {
      VpnBridge.start(this)
      finish()
    }
  }
}

class NeoVpnService : VpnService() {
  companion object {
    private const val CHANNEL = "vpn"
    private const val ID = 701
    // One worker even across revoke / reconnect, so an old stop cannot close a new tunnel.
    private val worker = Executors.newSingleThreadScheduledExecutor()
  }
  private val main = Handler(Looper.getMainLooper())
  @Volatile private var closed = false
  private var descriptor: ParcelFileDescriptor? = null
  // Only the serial worker changes the tunnel attachment.
  private var attached = false
  private var nextRepairAt = 0L

  private var liveUpdate: java.util.concurrent.ScheduledFuture<*>? = null
  private var displayed = ""

  private fun updateNotification(manager: NotificationManager) {
    var tick = 0
    var node = ""
    liveUpdate = worker.scheduleWithFixedDelay({
      if (closed) return@scheduleWithFixedDelay
      val refresh = tick++ % 3 == 0
      val data = VpnBridge.notificationStats(refresh) ?: return@scheduleWithFixedDelay
      if (refresh) node = data.substringBefore('\n')
      val speed = data.substringAfter('\n')
      val title = if (node.isBlank()) "VPN connected" else "VPN connected · $node"
      main.post {
        if (!closed && VpnBridge.connected && displayed != title + speed) {
          displayed = title + speed
          manager.notify(ID, notification(speed, title))
        }
      }
    }, 0, 1000, TimeUnit.MILLISECONDS)
  }

  private fun notification(status: String, title: String = getString(R.string.app_name)): Notification {
    val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    val disconnect = PendingIntent.getService(this, 1,
      Intent(this, NeoVpnService::class.java).setAction("disconnect"), PendingIntent.FLAG_IMMUTABLE)
    return NotificationCompat.Builder(this, CHANNEL)
      .setSmallIcon(R.drawable.neo_tile)
      .setOngoing(true).setOnlyAlertOnce(true)
      .setShowWhen(false).setContentTitle(title).setContentText(status).setContentIntent(open)
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      .addAction(0, "Disconnect", disconnect).build()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == "disconnect") {
      shutdown()
      return START_NOT_STICKY
    }
    if (closed || VpnBridge.connected || VpnBridge.changing) {
      if (VpnBridge.connected) VpnBridge.completeRequest(true)
      return START_NOT_STICKY
    }
    val manager = getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= 26) {
      manager.createNotificationChannel(NotificationChannel(CHANNEL, "VPN", NotificationManager.IMPORTANCE_LOW))
    }
    // The user may revoke VPN authorization between the tap and service start.
    try {
      startForeground(ID, notification(getString(R.string.tile_connecting)))
    } catch (e: RuntimeException) {
      VpnBridge.startFailed(this, e)
      stopSelf(startId)
      return START_NOT_STICKY
    }
    VpnBridge.state = VpnBridge.State.CONNECTING
    NeoTileService.refresh(this)
    worker.execute {
      try {
        VpnBridge.prepareBackend(applicationContext)
        check(prepare(this) == null) { "VPN permission required" }
        if (closed) return@execute
        val builder = Builder().setSession(getString(R.string.app_name)).setMtu(1500)
          .addAddress("172.19.0.1", 30).addRoute("0.0.0.0", 0)
          .addAddress("fdfe:dcba:9876::1", 126).addRoute("::", 0)
          .addDnsServer("172.19.0.2")
          .addDisallowedApplication(packageName)
        if (Build.VERSION.SDK_INT >= 29) builder.setMetered(false)
        val tun = checkNotNull(builder.establish()) { "VPN permission expired" }
        descriptor = tun
        attached = VpnBridge.setTunnel(tun.fd)
        check(attached) { "Mihomo did not accept the Android tunnel" }
        main.post {
          if (!closed) {
            VpnBridge.state = VpnBridge.State.ON
            VpnBridge.completeRequest(true)
            manager.notify(ID, notification("VPN connected"))
            updateNotification(manager)
            NeoTileService.refresh(this)
            Log.i("NeoVPN", "Android tunnel active")
            monitor()
          }
        }
      } catch (e: Throwable) {
        if (e !is Exception && e !is LinkageError) throw e
        main.post {
          if (!closed) {
            VpnBridge.startFailed(this, e)
            shutdown()
          }
        }
      }
    }
    return START_NOT_STICKY
  }

  private fun monitor(confirmFailure: Boolean = false) {
    worker.schedule({
      if (closed) return@schedule
      if (VpnBridge.healthy()) {
        monitor()
      } else if (!confirmFailure) {
        monitor(true)
      } else if (!closed) {
        // Reuse the existing VPN only. Never establish a new VPN on a timer.
        val tun = descriptor
        val now = android.os.SystemClock.elapsedRealtime()
        val recovered = try {
          if (now >= nextRepairAt && tun != null && tun.fileDescriptor.valid() &&
              prepare(this) == null && !closed) {
            nextRepairAt = now + 120_000L
            Log.w("NeoVPN", "Tunnel health check failed twice, restarting local core")
            attached = VpnBridge.setTunnel(tun.fd)
            attached
          } else false
        } catch (e: Exception) {
          Log.e("NeoVPN", "Tunnel recovery failed", e)
          false
        }
        if (recovered && !closed) monitor()
        else main.post { if (!closed) shutdown() }
      }
    }, if (confirmFailure) 2L else 30L, TimeUnit.SECONDS)
  }

  override fun onRevoke() { main.post { shutdown() } }

  private fun shutdown() {
    if (closed) return
    closed = true
    liveUpdate?.cancel(false)
    val wasConnected = VpnBridge.connected
    VpnBridge.state = VpnBridge.State.DISCONNECTING
    stopForeground(STOP_FOREGROUND_REMOVE)
    NeoTileService.refresh(this)
    worker.execute {
      descriptor?.use { if (attached) VpnBridge.setTunnel(-1) }
      attached = false
      descriptor = null
      main.post {
        stopSelf()
        VpnBridge.state = VpnBridge.State.OFF
        if (VpnBridge.initialized) VpnBridge.completeRequest(wasConnected)
        if (wasConnected) NeoUpdates.idle(applicationContext)
        NeoTileService.refresh(this)
        Log.i("NeoVPN", "Tunnel closed")
      }
    }
  }

  override fun onDestroy() {
    shutdown()
    super.onDestroy()
  }
}

class NeoTileService : TileService() {
  companion object {
    private var visible: NeoTileService? = null
    fun refresh(context: Context) {
      Handler(Looper.getMainLooper()).post {
        visible?.render()
        requestListeningState(context, ComponentName(context, NeoTileService::class.java))
      }
    }
  }

  private fun render() {
    val tile = qsTile ?: return
    tile.state = when {
      VpnBridge.changing -> Tile.STATE_UNAVAILABLE
      VpnBridge.connected -> Tile.STATE_ACTIVE
      else -> Tile.STATE_INACTIVE
    }
    tile.label = getString(R.string.app_name)
    if (Build.VERSION.SDK_INT >= 29) tile.subtitle = getString(VpnBridge.state.subtitle)
    tile.updateTile()
  }

  override fun onStartListening() {
    super.onStartListening()
    visible = this
    render()
  }

  override fun onStopListening() {
    if (visible === this) visible = null
    super.onStopListening()
  }

  override fun onClick() {
    super.onClick()
    if (isLocked) unlockAndRun { toggle() } else toggle()
  }

  @Suppress("DEPRECATION")
  private fun toggle() {
    if (VpnBridge.changing) return
    if (VpnBridge.connected) {
      VpnBridge.stop(this)
    } else if (VpnService.prepare(this) == null) {
      VpnBridge.start(this)
    } else {
      val intent = Intent(this, VpnConsentActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      if (Build.VERSION.SDK_INT >= 34) {
        startActivityAndCollapse(PendingIntent.getActivity(this, 10, intent, PendingIntent.FLAG_IMMUTABLE))
      } else startActivityAndCollapse(intent)
    }
  }
}
