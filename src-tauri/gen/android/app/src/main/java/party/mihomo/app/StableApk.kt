package party.mihomo.app

import org.json.JSONArray
import org.json.JSONObject

/** Release metadata is untrusted. Derive the download URL from the fixed repository. */
internal data class StableApk(
  val version: String,
  val code: Long,
  val size: Long,
  val sha256: String,
  val changelog: String
) {
  val url: String get() = "$REPO/releases/download/android-v$version/clash-neo-android-$version-arm64-v8a.apk"
  fun summary() = JSONObject().put("version", version).put("changelog", changelog)

  companion object {
    const val REPO = "https://github.com/aytoast/clash-neo"
    const val FEED = "https://api.github.com/repos/aytoast/clash-neo/releases?per_page=100"
    const val INDEX = "https://raw.githubusercontent.com/aytoast/clash-neo/stable-updates/updates/android.json"
    const val MAX_BYTES = 160L * 1024 * 1024
    private val tag = Regex("""android-v([1-9]\d{0,2}|0)\.([1-9]\d{0,2}|0)\.([1-9]\d{0,2}|0)""")
    private val hash = Regex("""sha256:([A-Fa-f0-9]{64})""")

    fun select(releases: JSONArray, installed: Long): StableApk? {
      var latest: StableApk? = null
      for (i in 0 until releases.length()) {
        val release = releases.optJSONObject(i) ?: continue
        if (release.opt("prerelease") != false || release.opt("draft") != false) continue
        val match = tag.matchEntire(release.optString("tag_name")) ?: continue
        if (release.optString("html_url") != "$REPO/releases/tag/" + match.value) continue
        val (major, minor, patch) = match.destructured
        val version = "$major.$minor.$patch"
        val code = major.toLong() * 1000000 + minor.toLong() * 1000 + patch.toLong()
        if (code <= installed || code < (latest?.code ?: 0L)) continue
        val assets = release.optJSONArray("assets") ?: continue
        val file = "clash-neo-android-$version-arm64-v8a.apk"
        val matches = (0 until assets.length()).mapNotNull(assets::optJSONObject)
          .filter { it.optString("name") == file && it.optString("state") == "uploaded" }
        if (matches.isEmpty()) continue
        check(matches.size == 1 && code != latest?.code) { "Ambiguous Android release" }
        val asset = matches.single()
        val digest = checkNotNull(hash.matchEntire(asset.optString("digest"))) { "Missing release checksum" }
        val size = asset.optLong("size")
        check(size in 1L..MAX_BYTES) { "Invalid APK size" }
        val notes = if (release.isNull("body")) "" else release.optString("body").take(8192)
        val apk = StableApk(version, code, size, digest.groupValues[1].lowercase(), notes)
        check(asset.optString("browser_download_url") == apk.url) { "Unexpected download URL" }
        latest = apk
      }
      return latest
    }
  }
}

internal enum class UpdateAction { SKIP, NOTIFY, DEFER, REQUEST_PERMISSION, INSTALL }

internal fun updateAction(
  manual: Boolean, automatic: Boolean, silent: Boolean,
  vpnInUse: Boolean, allowed: Boolean
): UpdateAction = when {
  !manual && !automatic -> UpdateAction.SKIP
  !manual && !silent -> UpdateAction.NOTIFY
  !manual && vpnInUse -> UpdateAction.DEFER
  !allowed -> UpdateAction.REQUEST_PERMISSION
  else -> UpdateAction.INSTALL
}
