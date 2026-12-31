package com.anonymous.ResQ

import android.Manifest
import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Log
import android.view.WindowManager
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

    @ReactMethod
    fun setCrashAlertMode(enabled: Boolean) {
        val context = reactApplicationContext
        val activity = context.currentActivity
        if (activity != null) {
            activity.runOnUiThread {
                try {
                    if (activity is MainActivity) {
                        activity.setCrashAlertWindowFlags(enabled)
                    } else {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                            activity.setShowWhenLocked(enabled)
                            activity.setTurnScreenOn(enabled)
                        } else {
                            @Suppress("DEPRECATION")
                            if (enabled) {
                                activity.window.addFlags(
                                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                                )
                            } else {
                                activity.window.clearFlags(
                                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                                )
                            }
                        }

                        if (enabled) {
                            activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                        } else {
                            activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                        }
                    }
                } catch (e: Exception) {
                    Log.e(tag, "Failed to update crash alert window flags: ${e.message}", e)
                }
            }
        } else {
            Log.w(tag, "setCrashAlertMode($enabled): currentActivity is null.")
        }

        if (!enabled) {
            try {
                val notificationManager =
                    context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                notificationManager?.cancel(911)
            } catch (e: Exception) {
                Log.e(tag, "Failed to cancel emergency notification: ${e.message}", e)
            }
        }
    }

    @ReactMethod
    fun canUseFullScreenIntent(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                val notificationManager =
                    reactApplicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                val allowed = notificationManager?.canUseFullScreenIntent() ?: false
                promise.resolve(allowed)
            } else {
                promise.resolve(true)
            }
        } catch (e: Exception) {
            Log.e(tag, "Failed to check canUseFullScreenIntent: ${e.message}", e)
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun openFullScreenIntentSettings() {
        val context = reactApplicationContext
        try {
            val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT).apply {
                    data = Uri.parse("package:${context.packageName}")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
            } else {
                Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                    data = Uri.parse("package:${context.packageName}")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
            }
            context.startActivity(intent)
        } catch (e: Exception) {
            Log.w(tag, "Falling back to app details settings: ${e.message}")
            try {
                val fallback = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                    data = Uri.parse("package:${context.packageName}")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(fallback)
            } catch (fallbackErr: Exception) {
                Log.e(tag, "Failed to open settings: ${fallbackErr.message}", fallbackErr)
            }
        }
    }

    @ReactMethod
    fun canDrawOverlays(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                promise.resolve(Settings.canDrawOverlays(reactApplicationContext))
            } else {
                promise.resolve(true)
            }
        } catch (e: Exception) {
            Log.e(tag, "Failed to check canDrawOverlays: ${e.message}", e)
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun openOverlaySettings() {
        val context = reactApplicationContext
        try {
            val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION).apply {
                    data = Uri.parse("package:${context.packageName}")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
            } else {
                Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                    data = Uri.parse("package:${context.packageName}")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
            }
            context.startActivity(intent)
        } catch (e: Exception) {
            Log.w(tag, "Falling back to app details settings: ${e.message}")
            try {
                val fallback = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                    data = Uri.parse("package:${context.packageName}")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(fallback)
            } catch (fallbackErr: Exception) {
                Log.e(tag, "Failed to open settings: ${fallbackErr.message}", fallbackErr)
            }
        }
    }

    @ReactMethod fun addListener(eventName: String) {}
    @ReactMethod fun removeListeners(count: Int) {}
}