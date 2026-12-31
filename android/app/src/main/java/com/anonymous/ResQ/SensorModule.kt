package com.anonymous.ResQ

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import androidx.core.content.ContextCompat
import androidx.localbroadcastmanager.content.LocalBroadcastManager
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule

class SensorModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {
    private var receiver: BroadcastReceiver? = null
    private val tag = "SensorModule"

    override fun getName(): String = "CrashSensor"

    private fun hasLocationPermission(context: Context): Boolean {
        val fineGranted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val coarseGranted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        return fineGranted || coarseGranted
    }

    @ReactMethod
    fun startService() {
        val context = reactApplicationContext
        if (!hasLocationPermission(context)) {
            Log.w(tag, "Skipping CrashSensorService start: location permission not granted.")
            return
        }

        val serviceIntent = Intent(context, CrashSensorService::class.java)
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(serviceIntent)
            } else {
                context.startService(serviceIntent)
            }
        } catch (e: Exception) {
            Log.e(tag, "Failed to start CrashSensorService: ${e.message}", e)
            return
        }

        if (receiver == null) {
            receiver = object : BroadcastReceiver() {
                override fun onReceive(context: Context?, intent: Intent?) {
                    try {
                        if (reactApplicationContext.hasActiveReactInstance()) {
                            reactApplicationContext
                                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                                .emit("OnCrashDetected", null)
                        } else {
                            Log.w(tag, "React instance inactive; skipping OnCrashDetected event.")
                        }
                    } catch (e: Exception) {
                        Log.e(tag, "Failed to emit OnCrashDetected event: ${e.message}", e)
                    }
                }
            }
            try {
                LocalBroadcastManager.getInstance(context)
                    .registerReceiver(receiver!!, IntentFilter("CRASH_DETECTED_EVENT"))
            } catch (e: Exception) {
                Log.e(tag, "Failed to register crash receiver: ${e.message}", e)
                receiver = null
            }
        }
    }

    @ReactMethod
    fun stopService() {
        val context = reactApplicationContext
        try {
            context.stopService(Intent(context, CrashSensorService::class.java))
        } catch (e: Exception) {
            Log.e(tag, "Failed to stop CrashSensorService: ${e.message}", e)
        }
        receiver?.let {
            try {
                LocalBroadcastManager.getInstance(context).unregisterReceiver(it)
            } catch (e: Exception) {
                Log.e(tag, "Failed to unregister crash receiver: ${e.message}", e)
            } finally {
                receiver = null
            }
        }
    }

    @ReactMethod fun addListener(eventName: String) {}
    @ReactMethod fun removeListeners(count: Int) {}
}