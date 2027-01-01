package party.mihomo.app

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.net.Uri
import android.os.Binder
import android.os.Bundle
import android.os.Process
import android.util.Base64

/** Only the Android shell on an authorized ADB transport may issue commands. */
class ControlProvider : ContentProvider() {
  override fun onCreate() = true

  override fun call(method: String, arg: String?, extras: Bundle?): Bundle {
    if (Binder.getCallingUid() != Process.SHELL_UID) throw SecurityException("ADB shell required")
    require(method == "control" && arg != null && arg.length <= 28000)
    val flags = Base64.NO_WRAP or Base64.NO_PADDING or Base64.URL_SAFE
    val request = Base64.decode(arg, flags).toString(Charsets.UTF_8)
    val token = Binder.clearCallingIdentity()
    val result = try {
      if (VpnBridge.initialized && VpnBridge.ready()) VpnBridge.control(request)
      else """{"error":"NOT_READY"}"""
    } finally {
      Binder.restoreCallingIdentity(token)
    }
    val bytes = result.toByteArray(Charsets.UTF_8)
    require(bytes.size < 384 * 1024)
    return Bundle().apply { putString("response", Base64.encodeToString(bytes, flags)) }
  }

  override fun getType(uri: Uri): String? = null
  override fun query(uri: Uri, projection: Array<out String>?, selection: String?,
    selectionArgs: Array<out String>?, sortOrder: String?): Cursor? = null
  override fun insert(uri: Uri, values: ContentValues?): Uri? = null
  override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?) = 0
  override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?) = 0
}
