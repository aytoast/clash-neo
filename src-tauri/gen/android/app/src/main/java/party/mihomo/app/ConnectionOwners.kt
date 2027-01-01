package party.mihomo.app

import android.content.Context
import android.net.ConnectivityManager
import android.net.LocalServerSocket
import android.os.Build
import android.os.Process
import android.system.Os
import android.system.OsConstants
import android.util.Log
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.IOException
import java.net.InetAddress
import java.net.InetSocketAddress
import java.util.UUID
import kotlin.concurrent.thread

// Only the active VPN app can resolve ownership. Mihomo runs as a child with
// the same UID. Use the original TUN socket tuple, before fake DNS translation.
internal object ConnectionOwners {
  private var listener: LocalServerSocket? = null

  @Synchronized fun start(context: Context) {
    if (Build.VERSION.SDK_INT < 29 || listener != null) return
    val name = "neo-owners-" + UUID.randomUUID()
    val server = LocalServerSocket(name)
    val cm = context.getSystemService(ConnectivityManager::class.java)
    val pm = context.packageManager
    Os.setenv("CLASH_NEO_OWNER_SOCKET", name, true)
    listener = server
    thread(name = "NeoConnectionOwners", isDaemon = true) {
      while (true) {
        try {
          server.accept().use { socket ->
            if (socket.peerCredentials.uid != Process.myUid()) return@use
            socket.soTimeout = 200
            val input = DataInputStream(socket.inputStream)
            val protocol = input.readUnsignedByte()
            if (protocol != OsConstants.IPPROTO_TCP && protocol != OsConstants.IPPROTO_UDP) return@use
            val local = input.address()
            val remote = input.address()
            val uid = cm.getConnectionOwnerUid(protocol, local, remote)
            // Never assign a shared UID to an arbitrary app.
            val pkg = if (uid > 0) pm.getPackagesForUid(uid)?.singleOrNull() else null
            DataOutputStream(socket.outputStream).apply {
              writeInt(uid.coerceAtLeast(0))
              writeBytes(pkg.orEmpty())
              flush()
            }
          }
        } catch (_: IOException) {
          // The core can restart or cancel a lookup while the service stays up.
        } catch (_: RuntimeException) {
          // VPN permission may change between accept and the system call.
          Log.d("NeoVPN", "Connection owner unavailable")
        }
      }
    }
  }

  private fun DataInputStream.address(): InetSocketAddress {
    val size = readUnsignedByte()
    if (size != 4 && size != 16) throw IOException("Invalid address length")
    val bytes = ByteArray(size)
    readFully(bytes)
    return InetSocketAddress(InetAddress.getByAddress(bytes), readUnsignedShort())
  }
}
