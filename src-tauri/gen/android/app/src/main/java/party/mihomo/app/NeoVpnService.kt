package party.mihomo.app

import android.app.*
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.VpnService
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import android.util.Log
import android.widget.Toast
import androidx.annotation.Keep
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

@Keep
object VpnBridge {
  @JvmStatic external fun ready(): Boolean
  @JvmStatic external fun setTunnel(fd: Int): Boolean
  @JvmStatic external fun completeRequest(success: Boolean)
  @JvmStatic external fun completeUpdate(id: Int, response: String)
  @JvmStatic external fun healthy(): Boolean
  @JvmStatic external fun control(request: String): String
  @JvmStatic external fun notificationStats(refresh: Boolean): String?

  @Volatile var initialized = false
  @Volatile var fromTile = false
  @Volatile var connected = false
  @Volatile var changing = false

  fun needsNotificationPrompt(context: Context): Boolean =
    Build.VERSION.SDK_INT >= 33 &&
      ContextCompat.checkSelfPermission(context, android.Manifest.permission.POST_NOTIFICATIONS) !=
        android.content.pm.PackageManager.PERMISSION_GRANTED &&
      !context.getSharedPreferences("vpn", Context.MODE_PRIVATE).getBoolean("askedNotifications", false)

  fun start(context: Context) {
    try {
      ContextCompat.startForegroundService(context, Intent(context, NeoVpnService::class.java))
    } catch (e: RuntimeException) {
      Log.e("NeoVPN", "Unable to start VPN service", e)
      completeRequest(false)
    }
  }

  fun stop(context: Context) {
    if (connected) context.startService(Intent(context, NeoVpnService::class.java).setAction("disconnect"))
    else completeRequest(!changing)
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
    if (VpnBridge.connected || VpnBridge.changing) {
      VpnBridge.completeRequest(VpnBridge.connected)
      return START_NOT_STICKY
    }
    val manager = getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= 26) {
      manager.createNotificationChannel(NotificationChannel(CHANNEL, "VPN", NotificationManager.IMPORTANCE_LOW))
    }
    startForeground(ID, notification("Connecting…"))
    VpnBridge.changing = true
    worker.execute {
      try {
        check(VpnBridge.initialized && VpnBridge.ready()) { "Open Clash Neo first" }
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
            VpnBridge.connected = true
            VpnBridge.changing = false
            VpnBridge.completeRequest(true)
            manager.notify(ID, notification("VPN connected"))
            updateNotification(manager)
            NeoTileService.refresh(this)
            Log.i("NeoVPN", "Android tunnel active")
            monitor()
          }
        }
      } catch (e: Exception) {
        Log.e("NeoVPN", "Tunnel startup failed", e)
        main.post {
          if (!closed) {
            VpnBridge.completeRequest(false)
            Toast.makeText(this, e.message, Toast.LENGTH_LONG).show()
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
    VpnBridge.connected = false
    VpnBridge.changing = true
    stopForeground(STOP_FOREGROUND_REMOVE)
    NeoTileService.refresh(this)
    worker.execute {
      descriptor?.use { if (attached) VpnBridge.setTunnel(-1) }
      attached = false
      descriptor = null
      VpnBridge.changing = false
      if (VpnBridge.initialized) VpnBridge.completeRequest(wasConnected)
      if (wasConnected) NeoUpdates.idle(applicationContext)
      NeoTileService.refresh(this)
      main.post { stopSelf() }
      Log.i("NeoVPN", "Tunnel closed")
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
    tile.state = if (VpnBridge.connected) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
    tile.label = getString(R.string.app_name)
    if (Build.VERSION.SDK_INT >= 29) {
      tile.subtitle = if (VpnBridge.connected) "Connected" else "Off"
    }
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
    } else if (
      VpnBridge.initialized && VpnBridge.ready() &&
      !VpnBridge.needsNotificationPrompt(this) && VpnService.prepare(this) == null
    ) {
      VpnBridge.start(this)
    } else {
      VpnBridge.fromTile = true
      val intent = Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      if (Build.VERSION.SDK_INT >= 34) {
        startActivityAndCollapse(PendingIntent.getActivity(this, 10, intent, PendingIntent.FLAG_IMMUTABLE))
      } else startActivityAndCollapse(intent)
    }
  }
}
