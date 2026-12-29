package expo.modules.datameter

import android.app.job.JobInfo
import android.app.job.JobScheduler
import android.content.ComponentName
import android.content.Context
import android.content.SharedPreferences
import android.net.TrafficStats
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import org.json.JSONArray
import org.json.JSONObject

/**
 * Counts how much internet this phone uses: only totals, for Wi-Fi and mobile data apart. Never which apps or websites, so it needs no
 * special permission. Android keeps the counters; about every 15 minutes the difference is written down on the phone. Nothing is sent here.
 */
internal object Meter {
  private const val JOB_ID = 4120711
  private const val EVERY_MS = 15 * 60 * 1000L
  private const val KEEP = 700 // a week of quarter hours

  private fun store(context: Context): SharedPreferences = context.getSharedPreferences("nrt_data_meter", Context.MODE_PRIVATE)
  private fun jobs(context: Context) = context.getSystemService(Context.JOB_SCHEDULER_SERVICE) as JobScheduler

  /** Starts for this person. What was counted for someone else, or before a stop, is forgotten. */
  @Synchronized
  fun start(context: Context, owner: String) {
    val store = store(context)
    if (store.getString("owner", null) != owner) {
      store.edit().clear().putString("owner", owner).putString("last", counters(context).toString()).apply()
    }
    if (jobs(context).getPendingJob(JOB_ID) == null) {
      jobs(context).schedule(
        JobInfo.Builder(JOB_ID, ComponentName(context, MeterJob::class.java)).setPeriodic(EVERY_MS).setPersisted(true).build()
      )
    }
  }

  @Synchronized
  fun stop(context: Context) {
    jobs(context).cancel(JOB_ID)
    store(context).edit().clear().apply()
  }

  /** Writes down what was used since the last time. */
  @Synchronized
  fun sample(context: Context) {
    val store = store(context)
    if (store.getString("owner", null) == null) return
    val now = counters(context)
    val last = store.getString("last", null)?.let { JSONObject(it) }
    val samples = JSONArray(store.getString("samples", "[]"))
    if (last != null && now.getLong("t") - last.getLong("t") >= 1000) {
      // Android starts counting from 0 when the phone restarts.
      val restarted = now.getInt("boot") != last.getInt("boot")
      val from = if (restarted) maxOf(last.getLong("t"), now.getLong("t") - SystemClock.elapsedRealtime()) else last.getLong("t")
      val sample = JSONObject().put("s", from).put("e", now.getLong("t"))
      var used = 0L
      for (key in listOf("wu", "wd", "cu", "cd")) {
        val bytes = maxOf(0L, now.getLong(key) - (if (restarted) 0L else last.getLong(key)))
        sample.put(key, bytes)
        used += bytes
      }
      if (used > 0) samples.put(sample)
    }
    while (samples.length() > KEEP) samples.remove(0)
    store.edit().putString("last", now.toString()).putString("samples", samples.toString()).apply()
  }

  /** [{ s, e: start and end in ms, wu, wd: Wi-Fi sent and received, cu, cd: mobile data sent and received }] */
  fun read(context: Context, owner: String): String {
    val store = store(context)
    if (store.getString("owner", null) != owner) return "[]"
    sample(context)
    return store.getString("samples", "[]") ?: "[]"
  }

  /** Forgets everything up to this moment, once the app has put it in its own list. */
  @Synchronized
  fun drop(context: Context, until: Long) {
    val store = store(context)
    val all = JSONArray(store.getString("samples", "[]"))
    val rest = JSONArray()
    for (i in 0 until all.length()) if (all.getJSONObject(i).getLong("e") > until) rest.put(all.getJSONObject(i))
    store.edit().putString("samples", rest.toString()).apply()
  }

  private fun counters(context: Context): JSONObject {
    val mobileUp = maxOf(0L, TrafficStats.getMobileTxBytes())
    val mobileDown = maxOf(0L, TrafficStats.getMobileRxBytes())
    var wifiUp = -1L
    var wifiDown = -1L
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      // The Wi-Fi card itself. The total would count data twice while a VPN is on.
      wifiUp = TrafficStats.getTxBytes("wlan0")
      wifiDown = TrafficStats.getRxBytes("wlan0")
    }
    if (wifiUp < 0 || wifiDown < 0) {
      wifiUp = maxOf(0L, TrafficStats.getTotalTxBytes() - mobileUp)
      wifiDown = maxOf(0L, TrafficStats.getTotalRxBytes() - mobileDown)
    }
    return JSONObject()
      .put("t", System.currentTimeMillis())
      .put("boot", Settings.Global.getInt(context.contentResolver, Settings.Global.BOOT_COUNT, 0))
      .put("wu", wifiUp).put("wd", wifiDown).put("cu", mobileUp).put("cd", mobileDown)
  }
}
