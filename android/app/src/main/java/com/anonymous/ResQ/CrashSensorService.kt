package com.anonymous.ResQ

import android.Manifest
import android.app.ActivityOptions
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.app.PendingIntent
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import androidx.localbroadcastmanager.content.LocalBroadcastManager
import kotlin.math.sqrt

class CrashSensorService : Service(), SensorEventListener {
    private lateinit var sensorManager: SensorManager
    private var accelerometer: Sensor? = null
    private val CHANNEL_ID = "ResQSosChannel"
    private val EMERGENCY_CHANNEL_ID = "ResQEmergencyAlertChannel_v2"
    private val EMERGENCY_NOTIFICATION_ID = 911
    private val TAG = "CrashSensorService"
    private val WAKE_LOCK_TIMEOUT_MS = 12 * 60 * 60 * 1000L // 12-hour safety timeout

    // --- WakeLock: keeps CPU alive when screen is off ---
    private var wakeLock: PowerManager.WakeLock? = null

    // --- Crash debounce: sliding window approach ---
    // Require 2+ readings above threshold within CRASH_WINDOW_MS to avoid
    // false positives from single-spike events (potholes, drops, bumps).
    private val CRASH_THRESHOLD_G = 5.5         // Slightly lower so real crashes aren't missed
    private val CRASH_WINDOW_MS = 300L           // 300ms window for spike correlation
    private val REQUIRED_SPIKE_COUNT = 3         // Need at least 2 readings above threshold
    private var spikeCount = 0
    private var firstSpikeTimestamp = 0L
    private var isProcessingCrash = false
    private var lastCrashTimestamp = 0L
    private val CRASH_COOLDOWN_MS = 120_000L     // 2-minute cooldown between triggers

    override fun onCreate() {
        super.onCreate()
        sensorManager = getSystemService(Context.SENSOR_SERVICE) as SensorManager
        accelerometer = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
        createNotificationChannel()
    }

    private fun hasLocationPermission(): Boolean {
        val fineGranted = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val coarseGranted = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        return fineGranted || coarseGranted
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (!hasLocationPermission()) {
            Log.w(TAG, "Stopping CrashSensorService: location permission not granted.")
            stopSelf()
            return START_NOT_STICKY
        }

        val notification: Notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("🚨 ResQ SOS Active")
            .setContentText("Monitoring accelerometer in the background.")
            .setSmallIcon(R.drawable.ic_notification)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .build()

        try {
            val serviceType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
            } else {
                0
            }
            ServiceCompat.startForeground(this, 144, notification, serviceType)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to start foreground service: ${e.message}", e)
            stopSelf()
            return START_NOT_STICKY
        }

        // Release any previously held WakeLock before re-acquiring.
        try {
            wakeLock?.let { if (it.isHeld) it.release() }
            val powerManager = getSystemService(Context.POWER_SERVICE) as PowerManager
            wakeLock = powerManager.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK,
                "ResQ::CrashSensorWakeLock"
            )
            wakeLock?.acquire(WAKE_LOCK_TIMEOUT_MS)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to acquire WakeLock: ${e.message}", e)
        }

        // SENSOR_DELAY_GAME = ~20ms sampling rate (vs SENSOR_DELAY_NORMAL = ~200ms).
        // A car crash impulse lasts 50-150ms — we need 20ms sampling to catch the peak.
        accelerometer?.let {
            sensorManager.unregisterListener(this)
            sensorManager.registerListener(this, it, SensorManager.SENSOR_DELAY_GAME)
        }

        return START_NOT_STICKY
    }

    override fun onSensorChanged(event: SensorEvent?) {
        if (event?.sensor?.type != Sensor.TYPE_ACCELEROMETER) return
        if (isProcessingCrash) return

        // Enforce cooldown between crash triggers
        val now = System.currentTimeMillis()
        if (now - lastCrashTimestamp < CRASH_COOLDOWN_MS) return

        // Normalize accelerometer values to G-force units
        val x = event.values[0] / SensorManager.GRAVITY_EARTH
        val y = event.values[1] / SensorManager.GRAVITY_EARTH
        val z = event.values[2] / SensorManager.GRAVITY_EARTH
        val totalG = sqrt((x * x + y * y + z * z).toDouble())

        if (totalG > CRASH_THRESHOLD_G) {
            if (spikeCount == 0) {
                // Start the sliding window on first spike
                firstSpikeTimestamp = now
                spikeCount = 1
            } else if (now - firstSpikeTimestamp <= CRASH_WINDOW_MS) {
                // Another spike within the window
                spikeCount++
                if (spikeCount >= REQUIRED_SPIKE_COUNT) {
                    // Confirmed crash pattern — fire the event
                    isProcessingCrash = true
                    lastCrashTimestamp = now
                    spikeCount = 0

                    // 1. Wake up the physical screen hardware immediately
                    try {
                        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
                        @Suppress("DEPRECATION")
                        val screenWakeLock = pm.newWakeLock(
                            PowerManager.SCREEN_BRIGHT_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP or PowerManager.ON_AFTER_RELEASE,
                            "ResQ::CrashScreenWakeLock"
                        )
                        screenWakeLock.acquire(30000L) // Screen stays on for 30s countdown
                    } catch (e: Exception) {
                        e.printStackTrace()
                    }

                    // 2. Build explicit deep-link full-screen intent for locked screen
                    val fullScreenIntent = Intent(
                        Intent.ACTION_VIEW,
                        Uri.parse("resq://alert"),
                        this,
                        MainActivity::class.java
                    ).apply {
                        addFlags(
                            Intent.FLAG_ACTIVITY_NEW_TASK or
                            Intent.FLAG_ACTIVITY_SINGLE_TOP or
                            Intent.FLAG_ACTIVITY_CLEAR_TOP
                        )
                        putExtra(MainActivity.EXTRA_CRASH_ALERT, true)
                    }

                    val pendingFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                    } else {
                        PendingIntent.FLAG_UPDATE_CURRENT
                    }

                    val fullScreenPendingIntent = PendingIntent.getActivity(
                        this,
                        2001,
                        fullScreenIntent,
                        pendingFlags
                    )

                    // 3. Post full-screen intent notification (the official Android 10+ mechanism to wake up locked screen)
                    try {
                        val notificationManager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                        val emergencyNotification = NotificationCompat.Builder(this, EMERGENCY_CHANNEL_ID)
                            .setContentTitle("🚨 POTENTIAL CRASH DETECTED!")
                            .setContentText("Emergency countdown active. View screen to cancel.")
                            .setSmallIcon(R.drawable.ic_notification)
                            .setPriority(NotificationCompat.PRIORITY_MAX)
                            .setCategory(NotificationCompat.CATEGORY_ALARM)
                            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                            .setContentIntent(fullScreenPendingIntent)
                            .setFullScreenIntent(fullScreenPendingIntent, true)
                            .setAutoCancel(true)
                            .build()

                        notificationManager.notify(EMERGENCY_NOTIFICATION_ID, emergencyNotification)
                    } catch (e: Exception) {
                        e.printStackTrace()
                    }

                    // 4. Launch alert immediately when phone is unlocked/on
                    try {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                            val options = ActivityOptions.makeBasic()
                                .setPendingIntentBackgroundActivityStartMode(
                                    ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED
                                )
                                .toBundle()
                            fullScreenPendingIntent.send(this, 0, null, null, null, null, options)
                        } else {
                            startActivity(fullScreenIntent)
                        }
                    } catch (e: Exception) {
                        Log.w(TAG, "Direct PendingIntent launch failed, trying startActivity: ${e.message}")
                        try {
                            startActivity(fullScreenIntent)
                        } catch (fallbackErr: Exception) {
                            Log.w(TAG, "Fallback startActivity failed: ${fallbackErr.message}")
                        }
                    }

                    // 5. Broadcast to React Native JS engine to route to /alert screen
                    LocalBroadcastManager.getInstance(this)
                        .sendBroadcast(Intent("CRASH_DETECTED_EVENT"))
                    // Release the processing lock after cooldown
                    Handler(Looper.getMainLooper()).postDelayed({
                        isProcessingCrash = false
                    }, CRASH_COOLDOWN_MS)
                }
            } else {
                // Spikes too spread out — reset the window
                firstSpikeTimestamp = now
                spikeCount = 1
            }
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

    override fun onDestroy() {
        super.onDestroy()
        try {
            sensorManager.unregisterListener(this)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to unregister sensor listener: ${e.message}", e)
        }
        // Release WakeLock to avoid battery drain after service stops
        try {
            wakeLock?.let { if (it.isHeld) it.release() }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to release WakeLock: ${e.message}", e)
        } finally {
            wakeLock = null
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val notificationManager = getSystemService(NotificationManager::class.java)

            val serviceChannel = NotificationChannel(
                CHANNEL_ID,
                "ResQ Background Monitor",
                NotificationManager.IMPORTANCE_LOW
            )

            val emergencyChannel = NotificationChannel(
                EMERGENCY_CHANNEL_ID,
                "ResQ Emergency Alerts",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Wakes up screen and sounds emergency alarm"
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
                enableVibration(true)
                setBypassDnd(true)
            }

            notificationManager?.createNotificationChannel(serviceChannel)
            notificationManager?.createNotificationChannel(emergencyChannel)
        }
    }
}