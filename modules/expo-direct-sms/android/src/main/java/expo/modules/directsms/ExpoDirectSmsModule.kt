package expo.modules.directsms

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.telephony.SmsManager
import androidx.core.content.ContextCompat
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ExpoDirectSmsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ExpoDirectSms")

    AsyncFunction("sendSMS") { phoneNumber: String, message: String ->
      try {
        val context = appContext.reactContext
          ?: throw CodedException("ERR_SMS_NO_CONTEXT", "Application context is unavailable.", null)

        val hasPermission = ContextCompat.checkSelfPermission(
          context,
          Manifest.permission.SEND_SMS
        ) == PackageManager.PERMISSION_GRANTED
        if (!hasPermission) {
          throw CodedException("ERR_SMS_PERMISSION", "SEND_SMS permission is not granted.", null)
        }

        val trimmedNumber = phoneNumber.trim()
        val trimmedMessage = message.trim()
        if (trimmedNumber.isEmpty()) {
          throw CodedException("ERR_SMS_INVALID_NUMBER", "Phone number cannot be empty.", null)
        }
        if (trimmedMessage.isEmpty()) {
          throw CodedException("ERR_SMS_INVALID_MESSAGE", "SMS message cannot be empty.", null)
        }

        val smsManager: SmsManager = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
          context.getSystemService(SmsManager::class.java)
        } else {
          @Suppress("DEPRECATION")
          SmsManager.getDefault()
        } ?: throw CodedException("ERR_SMS_UNAVAILABLE", "SmsManager is unavailable on this device.", null)

        if (trimmedMessage.length > 160) {
          val parts = smsManager.divideMessage(trimmedMessage)
          smsManager.sendMultipartTextMessage(trimmedNumber, null, parts, null, null)
        } else {
          smsManager.sendTextMessage(trimmedNumber, null, trimmedMessage, null, null)
        }

        return@AsyncFunction "Sent to $trimmedNumber"
      } catch (e: CodedException) {
        throw e
      } catch (e: Exception) {
        throw CodedException("ERR_SMS_FAILED", "Failed to send SMS: ${e.message}", e)
      }
    }
  }
}