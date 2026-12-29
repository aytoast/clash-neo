package party.mihomo.app

import android.Manifest
import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.Log
import android.widget.Toast
import androidx.core.app.NotificationCompat
import org.json.JSONObject
import java.io.File
import java.lang.ref.WeakReference
import java.util.concurrent.Executors
import java.util.concurrent.Future
import java.util.concurrent.atomic.AtomicBoolean

/** Keep update networking off the VPN worker. Jobs also run with the WebView closed. */
internal object NeoUpdates {
  private const val JOB = 26017
  private const val NOTE = 702
  private const val CHANNEL = "updates"
  private const val PREFS = "neo-updates"
  private const val LOG = "NeoUpdates"
  private const val INTERVAL = 12 * 60 * 60 * 1000L
  private val executor = Executors.newSingleThreadExecutor()
  private val queued = AtomicBoolean(false)
  private val main = Handler(Looper.getMainLooper())
  private var foreground = WeakReference<Activity>(null)

  private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
  private fun enabled(ctx: Context) = prefs(ctx).getBoolean("enabled", false)
  private fun silent(ctx: Context) = prefs(ctx).getBoolean("silent", true)
  fun offered(ctx: Context, version: String) = prefs(ctx).getString("offered", null) == version
  private fun inUse() = VpnBridge.connected || VpnBridge.changing
  private fun allowed(ctx: Context) =
    Build.VERSION.SDK_INT < 26 || ctx.packageManager.canRequestPackageInstalls()

  private fun schedule(ctx: Context) {
    val scheduler = ctx.getSystemService(JobScheduler::class.java)
    if (!enabled(ctx)) {
      scheduler.cancel(JOB)
      prefs(ctx).edit().remove("offered").remove("reminder").remove("deferred").apply()
      ctx.getSystemService(NotificationManager::class.java).cancel(NOTE)
      return
    }
    if (scheduler.getPendingJob(JOB) != null) return
    val job = JobInfo.Builder(JOB, ComponentName(ctx, NeoUpdateJob::class.java))
      .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
      .setPeriodic(INTERVAL)
      .setPersisted(true)
      .build()
    if (scheduler.schedule(job) != JobScheduler.RESULT_SUCCESS) Log.w(LOG, "Update job deferred")
  }

  fun configure(ctx: Context, check: Boolean, autoInstall: Boolean, port: Int) {
    val p = prefs(ctx)
    val changed = enabled(ctx) != check || silent(ctx) != autoInstall || !p.contains("enabled")
    p.edit().putBoolean("enabled", check).putBoolean("silent", autoInstall).putInt("port", port).apply()
    if (changed || (check && ctx.getSystemService(JobScheduler::class.java).getPendingJob(JOB) == null)) {
      runCatching { schedule(ctx) }.onFailure { Log.w(LOG, "Cannot schedule update check") }
    }
    if (check && changed) automatic(ctx, true)
  }

  fun resumed(activity: Activity) {
    foreground = WeakReference(activity)
    val ctx = activity.applicationContext
    val version = prefs(ctx).getString("requested", null)
    if (version != null) {
      prefs(ctx).edit().remove("requested").apply()
      if (allowed(ctx)) {
        manual(ctx, version, null)
      } else {
        Toast.makeText(ctx, R.string.update_permission, Toast.LENGTH_LONG).show()
      }
    } else if (enabled(ctx)) {
      val ready = prefs(ctx).getBoolean("deferred", false) && silent(ctx) && !inUse() && allowed(ctx)
      if (!ready) showReminder(ctx)
      automatic(ctx, ready)
    }
  }

  // If system notifications are disabled, offer the same review once per version.
  private fun showReminder(ctx: Context) {
    val p = prefs(ctx)
    val version = p.getString("reminder", null) ?: return
    val activity = foreground.get() as? MainActivity ?: return
    if (activity.isFinishing || activity.isDestroyed || !enabled(ctx) || !offered(ctx, version)) return
    if (p.getString("shown", null) != version) {
      activity.reviewUpdate(version)
      p.edit().putString("shown", version).remove("reminder").apply()
    }
  }

  fun paused(activity: Activity) {
    if (foreground.get() === activity) foreground.clear()
  }

  fun idle(ctx: Context) {
    if (prefs(ctx).getBoolean("deferred", false)) {
      main.postDelayed({
        if (!inUse() && enabled(ctx) && silent(ctx) && allowed(ctx)) automatic(ctx, true)
      }, 60000L)
    }
  }

  fun replaced(ctx: Context) {
    ctx.getSystemService(NotificationManager::class.java).cancel(NOTE)
    prefs(ctx).edit().remove("requested").remove("session").remove("deferred").remove("attempt")
      .remove("offered").remove("reminder").remove("shown").remove("checked").apply()
    File(ctx.cacheDir, "neo-update.apk").delete()
    runCatching { schedule(ctx) }
  }

  private fun automatic(ctx: Context, force: Boolean) {
    if (!enabled(ctx) || !queued.compareAndSet(false, true)) return
    executor.execute {
      try {
        val age = System.currentTimeMillis() - prefs(ctx).getLong("checked", 0)
        if (force || age !in 0 until INTERVAL) runUpdate(ctx, null) { !enabled(ctx) }
      } catch (_: Exception) {
        Log.w(LOG, "Automatic update deferred")
      } finally {
        queued.set(false)
      }
    }
  }

  fun job(ctx: Context, done: (Boolean) -> Unit): Future<*> = executor.submit {
    val retry = try {
      if (enabled(ctx)) runUpdate(ctx, null) { Thread.currentThread().isInterrupted || !enabled(ctx) }
      false
    } catch (_: Exception) {
      Log.w(LOG, "Scheduled update deferred")
      true
    }
    main.post { done(retry) }
  }

  private fun transport(ctx: Context) = ApkTransport(ctx, prefs(ctx).getInt("port", 27890))

  // Only a version string can be requested. Re-resolve it before every install.
  fun manual(ctx: Context, version: String, request: Int?) {
    executor.execute {
      try {
        val result = if (version.isEmpty()) transport(ctx).latest()?.summary() ?: JSONObject.NULL
        else {
          runUpdate(ctx, version) { false }
          JSONObject.NULL
        }
        if (request != null) VpnBridge.completeUpdate(request, JSONObject().put("result", result).toString())
      } catch (_: Exception) {
        if (request != null) VpnBridge.completeUpdate(request, JSONObject().put("error", ctx.getString(R.string.update_failed)).toString())
        else main.post { Toast.makeText(ctx, R.string.update_failed, Toast.LENGTH_LONG).show() }
      }
    }
  }

  private fun runUpdate(ctx: Context, version: String?, cancelled: () -> Boolean) {
    if (cancelled()) return
    val manual = version != null
    val p = prefs(ctx)
    val installer = ctx.packageManager.packageInstaller
    val previous = p.getInt("session", -1)
    if (previous >= 0 && installer.getSessionInfo(previous) != null) {
      if (!manual && System.currentTimeMillis() - p.getLong("attempt", 0) in 0 until INTERVAL) return
      // A previous confirmation may have been dismissed or its notification lost.
      if (installer.mySessions.any { it.sessionId == previous && it.appPackageName == ctx.packageName }) {
        runCatching { installer.abandonSession(previous) }
      }
      p.edit().remove("session").apply()
    }
    val transport = transport(ctx)
    val next = transport.latest()
    if (manual) check(next?.version == version)
    if (next == null) {
      p.edit().putLong("checked", System.currentTimeMillis()).remove("deferred")
        .remove("offered").remove("reminder").apply()
      ctx.getSystemService(NotificationManager::class.java).cancel(NOTE)
      return
    }
    if (cancelled()) return
    val file = if (manual || silent(ctx)) transport.download(next, cancelled) else null
    if (cancelled()) return
    val action = updateAction(manual, enabled(ctx), silent(ctx), inUse(), allowed(ctx))
    p.edit().putLong("checked", System.currentTimeMillis()).putString("offered", next.version)
      .putBoolean("deferred", action == UpdateAction.DEFER || (!manual && action == UpdateAction.REQUEST_PERMISSION)).apply()
    when (action) {
      UpdateAction.INSTALL -> install(ctx, next, checkNotNull(file), manual, cancelled)
      UpdateAction.REQUEST_PERMISSION -> {
        if (manual && Build.VERSION.SDK_INT >= 26) {
          main.post {
            val activity = foreground.get()
            if (activity != null) {
              try {
                p.edit().putString("requested", next.version).apply()
                activity.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.packageName)))
              } catch (_: Exception) {
                p.edit().remove("requested").apply()
                Toast.makeText(ctx, R.string.update_permission, Toast.LENGTH_LONG).show()
              }
            } else notify(ctx, next.version, R.string.update_permission)
          }
        } else notify(ctx, next.version, R.string.update_permission)
      }
      UpdateAction.DEFER -> notify(ctx, next.version, R.string.update_deferred)
      UpdateAction.NOTIFY -> notify(ctx, next.version, R.string.update_available)
      UpdateAction.SKIP -> Unit
    }
  }

  private fun install(ctx: Context, apk: StableApk, file: File, manual: Boolean, cancelled: () -> Boolean) {
    val installer = ctx.packageManager.packageInstaller
    val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
    params.setAppPackageName(ctx.packageName)
    params.setSize(apk.size)
    if (Build.VERSION.SDK_INT >= 31 && silent(ctx)) {
      params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
    }
    val id = installer.createSession(params)
    try {
      installer.openSession(id).use { session ->
        session.openWrite("base.apk", 0, apk.size).use { out ->
          file.inputStream().use { input -> check(input.copyTo(out) == apk.size) }
          session.fsync(out)
        }
        if (cancelled() || (!manual && (!silent(ctx) || inUse()))) {
          session.abandon()
          if (!cancelled()) prefs(ctx).edit().putBoolean("deferred", true).apply()
          return
        }
        val intent = Intent(ctx, NeoUpdateReceiver::class.java).setAction(ctx.packageName + ".UPDATE_RESULT")
          .putExtra("version", apk.version).putExtra("manual", manual)
        val mutable = if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
        val receiver = PendingIntent.getBroadcast(ctx, id, intent, PendingIntent.FLAG_UPDATE_CURRENT or mutable)
        prefs(ctx).edit().putInt("session", id).putLong("attempt", System.currentTimeMillis()).commit()
        session.commit(receiver.intentSender)
      }
    } catch (e: Exception) {
      runCatching { installer.abandonSession(id) }
      prefs(ctx).edit().remove("session").apply()
      throw e
    }
  }

  @Suppress("DEPRECATION")
  fun result(ctx: Context, intent: Intent) {
    val p = prefs(ctx)
    val id = intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1)
    if (id < 0 || p.getInt("session", -1) != id) return
    val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
    val version = intent.getStringExtra("version") ?: return
    if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
      val confirm = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT) ?: return
      val activity = foreground.get()
      if (activity != null && intent.getBooleanExtra("manual", false)) {
        if (runCatching { activity.startActivity(confirm) }.isSuccess) return
      }
      notify(ctx, version, R.string.update_confirm, confirm)
    } else {
      p.edit().remove("session").apply()
      if (status == PackageInstaller.STATUS_SUCCESS) replaced(ctx)
      else if (status != PackageInstaller.STATUS_FAILURE_ABORTED) notify(ctx, version, R.string.update_failed)
    }
  }

  private fun notify(ctx: Context, version: String, text: Int, confirm: Intent? = null) {
    val manager = ctx.getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= 26) {
      manager.createNotificationChannel(NotificationChannel(CHANNEL, ctx.getString(R.string.update_channel), NotificationManager.IMPORTANCE_DEFAULT))
    }
    if (!manager.areNotificationsEnabled() ||
        (Build.VERSION.SDK_INT >= 33 && ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) ||
        (Build.VERSION.SDK_INT >= 26 && manager.getNotificationChannel(CHANNEL)?.importance == NotificationManager.IMPORTANCE_NONE)) {
      if (text != R.string.update_failed && enabled(ctx)) {
        prefs(ctx).edit().putString("reminder", version).apply()
        main.post { showReminder(ctx) }
      }
      return
    }
    val target = confirm ?: Intent(ctx, MainActivity::class.java).setAction(ctx.packageName + ".UPDATE_OPEN")
      .putExtra("update", version)
    val pending = PendingIntent.getActivity(ctx, NOTE, target.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val note = NotificationCompat.Builder(ctx, CHANNEL)
      .setSmallIcon(R.drawable.neo_tile).setContentTitle("Clash Neo $version")
      .setContentText(ctx.getString(text)).setStyle(NotificationCompat.BigTextStyle().bigText(ctx.getString(text)))
      .setOnlyAlertOnce(true).setAutoCancel(true).setContentIntent(pending).build()
    manager.notify(NOTE, note)
  }
}

class NeoUpdateJob : JobService() {
  private var active: Future<*>? = null
  override fun onStartJob(params: JobParameters): Boolean {
    active = NeoUpdates.job(applicationContext) { retry ->
      if (active != null) {
        active = null
        jobFinished(params, retry)
      }
    }
    return true
  }
  override fun onStopJob(params: JobParameters): Boolean {
    active?.cancel(true)
    active = null
    return true
  }
}

class NeoUpdateReceiver : BroadcastReceiver() {
  override fun onReceive(ctx: Context, intent: Intent) {
    when (intent.action) {
      Intent.ACTION_MY_PACKAGE_REPLACED -> NeoUpdates.replaced(ctx.applicationContext)
      ctx.packageName + ".UPDATE_RESULT" -> NeoUpdates.result(ctx.applicationContext, intent)
    }
  }
}
