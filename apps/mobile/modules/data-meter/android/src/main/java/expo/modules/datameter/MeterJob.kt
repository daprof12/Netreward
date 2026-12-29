package expo.modules.datameter

import android.app.job.JobParameters
import android.app.job.JobService

/** Android runs this about every 15 minutes, also while the app is closed. */
class MeterJob : JobService() {
  override fun onStartJob(params: JobParameters?): Boolean {
    Meter.sample(applicationContext)
    return false
  }

  override fun onStopJob(params: JobParameters?): Boolean = false
}
