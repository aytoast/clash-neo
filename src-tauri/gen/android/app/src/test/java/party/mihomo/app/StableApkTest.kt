package party.mihomo.app

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class StableApkTest {
  private val installed = 2001006L
  private fun release(version: String = "2.1.7"): JSONObject {
    val tag = "android-v$version"
    val name = "clash-neo-android-$version-arm64-v8a.apk"
    val asset = JSONObject().put("name", name).put("state", "uploaded").put("size", 34000000L)
      .put("digest", "sha256:" + "a".repeat(64))
      .put("browser_download_url", StableApk.REPO + "/releases/download/$tag/$name")
    return JSONObject().put("tag_name", tag).put("prerelease", false).put("draft", false)
      .put("html_url", StableApk.REPO + "/releases/tag/$tag")
      .put("assets", JSONArray().put(asset))
  }

  private fun pick(vararg items: JSONObject) = StableApk.select(JSONArray(items.toList()), installed)
  private fun asset(item: JSONObject) = item.getJSONArray("assets").getJSONObject(0)

  @Test fun latestNumericVersionWinsRegardlessOfOrder() {
    val selected = pick(release("2.1.9"), release("2.1.12"), release("2.1.8"))
    assertEquals(2001012L, selected?.code)
    assertEquals("2.1.12", selected?.version)
  }

  @Test fun skipOtherChannelsAndRollbacks() {
    for (bad in listOf(
      release().put("prerelease", true), release().put("draft", true),
      release().put("tag_name", "v2.1.7"), release().put("tag_name", "dev"),
      release().put("html_url", "https://github.com/unrelated/app/releases/tag/android-v2.1.7"),
      release("2.1.6"), release("2.1.5"), release("2.01.7"), release("2.1.1000"),
      release("2.1.7-beta"), release().put("draft", "false")
    )) assertNull(pick(bad))
  }

  @Test fun refuseForeignUrlsAndBadChecksums() {
    for ((key, value) in listOf("browser_download_url" to "https://example.org/update.apk",
      "size" to 0L, "size" to StableApk.MAX_BYTES + 1, "digest" to "sha256:deadbeef")) {
      val item = release()
      asset(item).put(key, value)
      assertThrows(IllegalStateException::class.java) { pick(item) }
    }
    val item = release()
    item.getJSONArray("assets").put(asset(item))
    assertThrows(IllegalStateException::class.java) { pick(item) }
  }

  @Test fun rejectWrongArchitectureAndPartialUploads() {
    val item = release()
    asset(item).put("state", "new")
    assertNull(pick(item))
    asset(item).put("state", "uploaded").put("name", "clash-neo-android-2.1.7-x86.apk")
    assertNull(pick(item))
  }

  @Test fun protectRunningTunnelAndRespectPreferences() {
    assertEquals(UpdateAction.SKIP, updateAction(false, false, true, false, true))
    assertEquals(UpdateAction.NOTIFY, updateAction(false, true, false, false, true))
    assertEquals(UpdateAction.DEFER, updateAction(false, true, true, true, true))
    assertEquals(UpdateAction.REQUEST_PERMISSION, updateAction(false, true, true, false, false))
    assertEquals(UpdateAction.INSTALL, updateAction(false, true, true, false, true))
    assertEquals(UpdateAction.REQUEST_PERMISSION, updateAction(true, false, false, true, false))
    assertEquals(UpdateAction.INSTALL, updateAction(true, false, false, true, true))
  }
}
