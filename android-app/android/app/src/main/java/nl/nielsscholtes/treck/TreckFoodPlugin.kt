package nl.nielsscholtes.treck

import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.records.NutritionRecord
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.time.TimeRangeFilter
import androidx.health.connect.client.units.Energy
import androidx.health.connect.client.units.Mass
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.time.Instant
import java.time.ZoneId

// 24 dec: voeding van één dag naar Health Connect. Eerst onze eigen records van die dag wissen (kan alleen eigen data), dan opnieuw schrijven:
// zo kloppen wijzigen, verschuiven en wissen vanzelf. Toestemming (WRITE_NUTRITION) vraagt de web-app via de Health-plugin.
@CapacitorPlugin(name = "TreckFood")
class TreckFoodPlugin : Plugin() {
    private val lock = Mutex()

    @PluginMethod
    fun set(call: PluginCall) {
        CoroutineScope(Dispatchers.IO).launch {
            try {
                lock.withLock {
                    val zone = ZoneId.systemDefault()
                    val from = Instant.ofEpochMilli(call.data.getLong("from"))
                    val to = Instant.ofEpochMilli(call.data.getLong("to"))
                    val items = call.data.getJSONArray("items")
                    val records = (0 until items.length()).map { i ->
                        val x = items.getJSONObject(i)
                        val start = Instant.ofEpochMilli(x.getLong("at"))
                        val end = start.plusSeconds(1)
                        NutritionRecord(
                            startTime = start, startZoneOffset = zone.rules.getOffset(start),
                            endTime = end, endZoneOffset = zone.rules.getOffset(end),
                            name = x.optString("name"),
                            energy = Energy.kilocalories(x.optDouble("kcal", 0.0)),
                            protein = Mass.grams(x.optDouble("protein", 0.0)),
                            totalCarbohydrate = Mass.grams(x.optDouble("carbs", 0.0)),
                            totalFat = Mass.grams(x.optDouble("fat", 0.0)),
                            metadata = Metadata.manualEntry()
                        )
                    }
                    val client = HealthConnectClient.getOrCreate(context)
                    client.deleteRecords(NutritionRecord::class, TimeRangeFilter.between(from, to))
                    if (records.isNotEmpty()) client.insertRecords(records)
                }
                call.resolve()
            } catch (e: Exception) {
                call.reject(e.message ?: "Health Connect mislukt")
            }
        }
    }
}
