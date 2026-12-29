package expo.modules.datameter

import android.content.Context
import android.telephony.TelephonyManager
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class DataMeterModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("DataMeter")

    Function("start") { owner: String -> Meter.start(context, owner) }

    Function("stop") { Meter.stop(context) }

    Function("read") { owner: String -> Meter.read(context, owner) }

    Function("drop") { until: Double -> Meter.drop(context, until.toLong()) }

    // The name of the mobile network, for example "MTN NG".
    Function("carrier") {
      (context.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager)?.networkOperatorName ?: ""
    }
  }
}
