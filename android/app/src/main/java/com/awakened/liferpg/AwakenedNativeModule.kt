package com.awakened.liferpg

import android.Manifest
import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.database.Cursor
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.media.AudioManager
import android.media.ToneGenerator
import android.net.Uri
import android.os.Build
import android.os.CancellationSignal
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.OpenableColumns
import android.provider.Settings
import android.text.format.DateFormat
import android.view.HapticFeedbackConstants
import android.view.WindowManager
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.modules.core.PermissionAwareActivity
import com.facebook.react.modules.core.PermissionListener
import com.facebook.react.ReactPackage
import com.facebook.react.uimanager.ViewManager
import java.lang.ref.WeakReference
import java.security.SecureRandom
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicReference

class AwakenedNativeModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private var pickImagePromise: Promise? = null
  private var pickProfileImagePromise: Promise? = null
  private val PICK_IMAGE_REQUEST = 49102
  private val PICK_PROFILE_IMAGE_REQUEST = 49103
  private val POST_NOTIFICATIONS_REQUEST = 49104
  private val secureRandom = SecureRandom()
  private val updateExecutor = Executors.newSingleThreadExecutor()

  init {
    activeReactContext = WeakReference(reactContext)
    reactContext.addActivityEventListener(object : BaseActivityEventListener() {
      override fun onActivityResult(
        activity: Activity?,
        requestCode: Int,
        resultCode: Int,
        data: Intent?
      ) {
        if (requestCode == PICK_IMAGE_REQUEST) {
          val promise = pickImagePromise
          pickImagePromise = null
          if (promise == null) return

          if (resultCode == Activity.RESULT_OK && data?.data != null) {
            val uri: Uri = data.data!!
            val name = resolveDisplayName(uri) ?: uri.lastPathSegment ?: "food_scan.jpg"
            promise.resolve(name)
          } else {
            promise.resolve(null)
          }
        } else if (requestCode == PICK_PROFILE_IMAGE_REQUEST) {
          val promise = pickProfileImagePromise
          pickProfileImagePromise = null
          if (promise == null) return

          if (resultCode == Activity.RESULT_OK && data?.data != null) {
            try {
              val uri: Uri = data.data!!
              val bitmap = AwakenedImages.decodeProfileSquare(reactContext, uri, 512)
              if (bitmap != null) {
                val file = AwakenedImages.saveAvatar(reactContext, bitmap)
                promise.resolve("file://${file.absolutePath}")
              } else {
                promise.resolve(null)
              }
            } catch (_: Throwable) {
              promise.resolve(null)
            }
          } else {
            promise.resolve(null)
          }
        }
      }
    })
  }

  private fun resolveDisplayName(uri: Uri): String? {
    var cursor: Cursor? = null
    return try {
      cursor = reactContext.contentResolver.query(uri, null, null, null, null)
      if (cursor != null && cursor.moveToFirst()) {
        val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
        if (idx >= 0) cursor.getString(idx) else null
      } else {
        null
      }
    } catch (_: Throwable) {
      null
    } finally {
      cursor?.close()
    }
  }

  override fun getName(): String = "AwakenedNative"

  @ReactMethod
  fun setKeepScreenOn(enabled: Boolean) {
    val activity = currentActivity ?: return
    activity.runOnUiThread {
      try {
        if (enabled) {
          activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } else {
          activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
      } catch (_: Throwable) {
      }
    }
  }

  @ReactMethod
  fun playTone(type: String) {
    if (type == "none") return
    try {
      val toneGen = ToneGenerator(AudioManager.STREAM_NOTIFICATION, 65)
      val (toneType, durationMs) = when (type) {
        "systemInit" -> ToneGenerator.TONE_PROP_ACK to 190
        "rankUp", "levelUp" -> ToneGenerator.TONE_PROP_ACK to 160
        "quest" -> ToneGenerator.TONE_PROP_BEEP2 to 160
        "warning" -> ToneGenerator.TONE_PROP_PROMPT to 170
        "penalty" -> ToneGenerator.TONE_PROP_NACK to 210
        else -> ToneGenerator.TONE_PROP_BEEP to 160
      }
      toneGen.startTone(toneType, durationMs)
      Handler(Looper.getMainLooper()).postDelayed({
        try {
          toneGen.release()
        } catch (_: Throwable) {
        }
      }, durationMs + 100L)
    } catch (_: Throwable) {
    }
  }

  @ReactMethod
  fun pickImage(promise: Promise) {
    val activity = currentActivity
    if (activity == null) {
      promise.resolve(null)
      return
    }
    pickImagePromise = promise
    try {
      val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
        addCategory(Intent.CATEGORY_OPENABLE)
        type = "image/*"
      }
      activity.startActivityForResult(intent, PICK_IMAGE_REQUEST)
    } catch (_: Throwable) {
      pickImagePromise = null
      promise.resolve(null)
    }
  }

  @ReactMethod
  fun pickProfileImage(promise: Promise) {
    val activity = currentActivity
    if (activity == null) {
      promise.resolve(null)
      return
    }
    pickProfileImagePromise = promise
    try {
      val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
        addCategory(Intent.CATEGORY_OPENABLE)
        type = "image/*"
      }
      activity.startActivityForResult(intent, PICK_PROFILE_IMAGE_REQUEST)
    } catch (_: Throwable) {
      pickProfileImagePromise = null
      promise.resolve(null)
    }
  }

  @ReactMethod
  fun getNotificationPermissionStatus(promise: Promise) {
    val granted = AwakenedScheduler.canPostNotifications(reactContext)
    promise.resolve(if (granted) "granted" else "denied")
  }

  @ReactMethod
  fun requestNotificationPermission(promise: Promise) {
    if (Build.VERSION.SDK_INT >= 33) {
      val activity = currentActivity
      if (activity is PermissionAwareActivity) {
        if (activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) ==
          PackageManager.PERMISSION_GRANTED
        ) {
          promise.resolve(true)
        } else {
          activity.requestPermissions(
            arrayOf(Manifest.permission.POST_NOTIFICATIONS),
            POST_NOTIFICATIONS_REQUEST,
            object : PermissionListener {
              override fun onRequestPermissionsResult(
                requestCode: Int,
                permissions: Array<String>,
                grantResults: IntArray
              ): Boolean {
                if (requestCode == POST_NOTIFICATIONS_REQUEST) {
                  val granted = grantResults.isNotEmpty() &&
                    grantResults[0] == PackageManager.PERMISSION_GRANTED
                  promise.resolve(granted)
                  return true
                }
                return false
              }
            }
          )
        }
      } else {
        promise.resolve(AwakenedScheduler.canPostNotifications(reactContext))
      }
    } else {
      promise.resolve(AwakenedScheduler.canPostNotifications(reactContext))
    }
  }

  @ReactMethod
  fun getPermissionDiagnostics(promise: Promise) {
    try {
      val map = Arguments.createMap().apply {
        putBoolean("notificationsGranted", AwakenedScheduler.canPostNotifications(reactContext))
        putBoolean("exactAlarmGranted", AwakenedScheduler.canScheduleExactAlarms(reactContext))
        putBoolean("fullScreenIntentGranted", AwakenedScheduler.canUseFullScreenIntent(reactContext))
        putBoolean("ignoringBatteryOptimizations", AwakenedScheduler.isIgnoringBatteryOptimizations(reactContext))
        putInt("androidApiLevel", Build.VERSION.SDK_INT)
      }
      promise.resolve(map)
    } catch (_: Throwable) {
      val fallback = Arguments.createMap().apply {
        putBoolean("notificationsGranted", false)
        putBoolean("exactAlarmGranted", false)
        putBoolean("fullScreenIntentGranted", false)
        putBoolean("ignoringBatteryOptimizations", false)
        putInt("androidApiLevel", Build.VERSION.SDK_INT)
      }
      promise.resolve(fallback)
    }
  }

  @ReactMethod
  fun openNotificationSettings() {
    try {
      val intent = if (Build.VERSION.SDK_INT >= 26) {
        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
          putExtra(Settings.EXTRA_APP_PACKAGE, reactContext.packageName)
          flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
      } else {
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
          data = Uri.parse("package:" + reactContext.packageName)
          flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
      }
      reactContext.startActivity(intent)
    } catch (_: Throwable) {
    }
  }

  @ReactMethod
  fun openExactAlarmSettings() {
    try {
      val intent = if (Build.VERSION.SDK_INT >= 31) {
        Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
          data = Uri.parse("package:" + reactContext.packageName)
          flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
      } else {
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
          data = Uri.parse("package:" + reactContext.packageName)
          flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
      }
      reactContext.startActivity(intent)
    } catch (_: Throwable) {
      openAppDetailsSettings()
    }
  }

  @ReactMethod
  fun openFullScreenIntentSettings() {
    try {
      val intent = if (Build.VERSION.SDK_INT >= 34) {
        Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT).apply {
          data = Uri.parse("package:" + reactContext.packageName)
          flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
      } else {
        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
          putExtra(Settings.EXTRA_APP_PACKAGE, reactContext.packageName)
          flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
      }
      reactContext.startActivity(intent)
    } catch (_: Throwable) {
      openNotificationSettings()
    }
  }

  @ReactMethod
  fun openBatteryOptimizationSettings() {
    try {
      val intent = if (Build.VERSION.SDK_INT >= 23) {
        Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply {
          flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
      } else {
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
          data = Uri.parse("package:" + reactContext.packageName)
          flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
      }
      reactContext.startActivity(intent)
    } catch (_: Throwable) {
      openAppDetailsSettings()
    }
  }

  private fun openAppDetailsSettings() {
    try {
      val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
        data = Uri.parse("package:" + reactContext.packageName)
        flags = Intent.FLAG_ACTIVITY_NEW_TASK
      }
      reactContext.startActivity(intent)
    } catch (_: Throwable) {
    }
  }

  @ReactMethod
  fun scheduleItem(
    id: String,
    kind: String,
    hour: Double,
    minute: Double,
    days: ReadableArray?,
    dateKey: String?,
    title: String,
    body: String,
    snoozeLabel: String?,
    dismissLabel: String?,
    skipToday: Boolean,
    promise: Promise
  ) {
    try {
      val daySet = mutableSetOf<Int>()
      if (days != null) {
        for (i in 0 until days.size()) {
          daySet.add(days.getInt(i))
        }
      }
      val status = AwakenedScheduler.scheduleItem(
        context = reactContext,
        id = id,
        kind = kind,
        hour = hour.toInt(),
        minute = minute.toInt(),
        days = daySet,
        dateKey = dateKey?.ifBlank { null },
        title = title,
        body = body,
        snoozeLabel = snoozeLabel ?: AwakenedScheduler.defaultSnoozeLabel(reactContext),
        dismissLabel = dismissLabel ?: AwakenedScheduler.defaultDismissLabel(reactContext),
        skipToday = skipToday
      )
      promise.resolve(status)
    } catch (_: Throwable) {
      promise.resolve("skipped")
    }
  }

  @ReactMethod
  fun cancelItem(id: String, promise: Promise) {
    try {
      AwakenedScheduler.cancelItem(reactContext, id)
      promise.resolve(true)
    } catch (_: Throwable) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun cancelAllScheduled(promise: Promise) {
    try {
      AwakenedScheduler.cancelAll(reactContext)
      promise.resolve(true)
    } catch (_: Throwable) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun getScheduledIds(promise: Promise) {
    try {
      val arr = Arguments.createArray()
      for (id in AwakenedScheduler.getScheduledIds(reactContext)) {
        arr.pushString(id)
      }
      promise.resolve(arr)
    } catch (_: Throwable) {
      promise.resolve(Arguments.createArray())
    }
  }

  @ReactMethod
  fun dismissActiveAlarm(promise: Promise) {
    try {
      AwakenedScheduler.dismissActiveAlarm(reactContext)
      promise.resolve(true)
    } catch (_: Throwable) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun snoozeActiveAlarm(minutes: Double, promise: Promise) {
    try {
      AwakenedScheduler.snoozeActiveAlarm(reactContext, minutes = minutes.toInt())
      promise.resolve(true)
    } catch (_: Throwable) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun isAlarmScreenVisible(promise: Promise) {
    promise.resolve(AwakenedAlarmState.isAlarmActiveOrVisible())
  }

  @ReactMethod
  fun updateWidgetData(json: String) {
    try {
      val prefs = reactContext.getSharedPreferences(AwakenedWidgetProvider.PREFS, Context.MODE_PRIVATE)
      val previous = prefs.getString(AwakenedWidgetProvider.KEY_DATA, null)
      if (previous == json) {
        return
      }
      prefs.edit()
        .putString(AwakenedWidgetProvider.KEY_DATA, json)
        .apply()
      AwakenedWidgetProvider.updateAll(reactContext)
    } catch (_: Throwable) {
    }
  }

  @ReactMethod
  fun is24HourFormat(promise: Promise) {
    try {
      promise.resolve(DateFormat.is24HourFormat(reactContext))
    } catch (_: Throwable) {
      promise.resolve(true)
    }
  }

  /** Crisp clock-wheel tick haptic (Android native CLOCK_TICK / EFFECT_TICK, crash-safe). */
  @ReactMethod
  fun performWheelTickHaptic() {
    try {
      val activity = currentActivity
      if (activity != null) {
        activity.runOnUiThread {
          try {
            val view = activity.window?.decorView
            val performed = view?.performHapticFeedback(
              HapticFeedbackConstants.CLOCK_TICK
            ) ?: false
            if (!performed) {
              vibrateSubtleTick()
            }
          } catch (_: Throwable) {
            vibrateSubtleTick()
          }
        }
      } else {
        vibrateSubtleTick()
      }
    } catch (_: Throwable) {
    }
  }

  private fun vibrateSubtleTick() {
    try {
      val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val mgr = reactContext.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
        mgr?.defaultVibrator
      } else {
        @Suppress("DEPRECATION")
        reactContext.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
      } ?: return
      if (!vibrator.hasVibrator()) return
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        vibrator.vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_TICK))
      } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        vibrator.vibrate(VibrationEffect.createOneShot(6, 70))
      } else {
        @Suppress("DEPRECATION")
        vibrator.vibrate(6)
      }
    } catch (_: Throwable) {
    }
  }

  @ReactMethod
  fun consumePendingWidgetRoute(promise: Promise) {
    try {
      promise.resolve(pendingWidgetRoute.getAndSet(null))
    } catch (_: Throwable) {
      promise.resolve(null)
    }
  }

  @ReactMethod
  fun testAlarmSound(play: Boolean) {
    try {
      if (play) {
        AwakenedAlarmPlayer.playTest(reactContext, 15_000L)
      } else {
        AwakenedAlarmPlayer.stop()
      }
    } catch (_: Throwable) {
    }
  }

  @ReactMethod
  fun requestPinWidget(type: String?, promise: Promise) {
    try {
      if (Build.VERSION.SDK_INT >= 26) {
        val appWidgetManager = reactContext.getSystemService(AppWidgetManager::class.java)
        val providerClass = when (type) {
          "quests" -> AwakenedQuestsWidgetProvider::class.java
          "clock" -> AwakenedClockWidgetProvider::class.java
          "calorie" -> AwakenedCalorieWidgetProvider::class.java
          "trophy" -> AwakenedTrophyWidgetProvider::class.java
          "companion_2x2" -> AwakenedCompanionSmallWidgetProvider::class.java
          "companion_4x2" -> AwakenedCompanionWideWidgetProvider::class.java
          else -> AwakenedWidgetProvider::class.java
        }
        val myProvider = ComponentName(reactContext, providerClass)
        if (appWidgetManager != null && appWidgetManager.isRequestPinAppWidgetSupported) {
          val success = appWidgetManager.requestPinAppWidget(myProvider, null, null)
          promise.resolve(success)
          return
        }
      }
      promise.resolve(false)
    } catch (_: Throwable) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun requestPinShortcut(label: String, avatarPath: String?, promise: Promise) {
    try {
      if (!ShortcutManagerCompat.isRequestPinShortcutSupported(reactContext)) {
        promise.resolve(false)
        return
      }
      val launchIntent = Intent(reactContext, MainActivity::class.java).apply {
        action = Intent.ACTION_MAIN
        addCategory(Intent.CATEGORY_LAUNCHER)
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
      }
      val icon = if (!avatarPath.isNullOrBlank()) {
        val bmp = AwakenedImages.loadAvatar(avatarPath, 192)
        if (bmp != null) {
          val circle = AwakenedImages.circleCrop(bmp, 192)
          IconCompat.createWithBitmap(circle)
        } else {
          IconCompat.createWithResource(reactContext, R.mipmap.ic_launcher)
        }
      } else {
        IconCompat.createWithResource(reactContext, R.mipmap.ic_launcher)
      }
      val shortcut = ShortcutInfoCompat.Builder(reactContext, "awakened_user_profile_shortcut")
        .setShortLabel(label.ifBlank { "Awakened" })
        .setLongLabel(label.ifBlank { "Awakened" })
        .setIcon(icon)
        .setIntent(launchIntent)
        .build()
      val success = ShortcutManagerCompat.requestPinShortcut(reactContext, shortcut, null)
      promise.resolve(success)
    } catch (_: Throwable) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun copyToClipboard(text: String) {
    try {
      val clipboard = reactContext.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
      val clip = ClipData.newPlainText("Awakened", text)
      clipboard.setPrimaryClip(clip)
    } catch (_: Throwable) {
    }
  }

  @ReactMethod
  fun getDeviceRegion(promise: Promise) {
    try {
      val country = Locale.getDefault().country ?: ""
      promise.resolve(country.uppercase(Locale.US))
    } catch (_: Throwable) {
      promise.resolve("")
    }
  }

  @ReactMethod
  fun canAuthenticateBiometric(promise: Promise) {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        val bm = reactContext.getSystemService(BiometricManager::class.java)
        if (bm != null) {
          val res = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            bm.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK or BiometricManager.Authenticators.DEVICE_CREDENTIAL)
          } else {
            @Suppress("DEPRECATION")
            bm.canAuthenticate()
          }
          promise.resolve(res == BiometricManager.BIOMETRIC_SUCCESS)
          return
        }
      }
      val km = reactContext.getSystemService(Context.KEYGUARD_SERVICE) as? android.app.KeyguardManager
      promise.resolve(km?.isDeviceSecure == true)
    } catch (_: Throwable) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun authenticateBiometric(title: String, subtitle: String, promise: Promise) {
    val activity = currentActivity
    if (activity == null) {
      promise.resolve(false)
      return
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      activity.runOnUiThread {
        try {
          val cancellationSignal = CancellationSignal()
          val lang = AwakenedL10n.resolveLang(reactContext)
          val resolvedTitle = if (title.isBlank()) {
            AwakenedL10n.getString(reactContext, R.string.biometric_default_title, lang)
          } else {
            title
          }
          val resolvedSubtitle = if (subtitle.isBlank()) {
            AwakenedL10n.getString(reactContext, R.string.biometric_default_subtitle, lang)
          } else {
            subtitle
          }
          val builder = BiometricPrompt.Builder(activity)
            .setTitle(resolvedTitle)
            .setSubtitle(resolvedSubtitle)

          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            builder.setAllowedAuthenticators(
              BiometricManager.Authenticators.BIOMETRIC_WEAK or BiometricManager.Authenticators.DEVICE_CREDENTIAL
            )
          } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            @Suppress("DEPRECATION")
            builder.setDeviceCredentialAllowed(true)
          } else {
            val cancelLabel = AwakenedL10n.getString(reactContext, R.string.biometric_cancel, lang)
            builder.setNegativeButton(cancelLabel, activity.mainExecutor) { _, _ ->
              promise.resolve(false)
            }
          }

          val prompt = builder.build()
          prompt.authenticate(
            cancellationSignal,
            activity.mainExecutor,
            object : BiometricPrompt.AuthenticationCallback() {
              override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult?) {
                super.onAuthenticationSucceeded(result)
                promise.resolve(true)
              }
              override fun onAuthenticationError(errorCode: Int, errString: CharSequence?) {
                super.onAuthenticationError(errorCode, errString)
                promise.resolve(false)
              }
            }
          )
        } catch (_: Throwable) {
          promise.resolve(false)
        }
      }
    } else {
      promise.resolve(false)
    }
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  fun getRandomBytesHex(length: Int): String {
    val safeLen = length.coerceIn(1, 256)
    val bytes = ByteArray(safeLen)
    secureRandom.nextBytes(bytes)
    return bytes.joinToString("") { "%02x".format(Locale.US, it) }
  }

  @ReactMethod
  fun setAppIconForCharacter(characterId: String, promise: Promise) {
    try {
      val switched = AwakenedIconSwitcher.applyCharacterIcon(reactContext, characterId)
      promise.resolve(switched)
    } catch (_: Throwable) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun getActiveCharacterIcon(promise: Promise) {
    try {
      promise.resolve(AwakenedIconSwitcher.getActiveCharacterIcon(reactContext))
    } catch (_: Throwable) {
      promise.resolve("inky")
    }
  }

  @ReactMethod
  fun consumePendingWidgetActions(promise: Promise) {
    try {
      val prefs = reactContext.getSharedPreferences(AwakenedWidgetProvider.PREFS, Context.MODE_PRIVATE)
      val raw = prefs.getString(AwakenedWidgetProvider.KEY_PENDING_ACTIONS, "[]") ?: "[]"
      prefs.edit().putString(AwakenedWidgetProvider.KEY_PENDING_ACTIONS, "[]").apply()
      promise.resolve(raw)
    } catch (_: Throwable) {
      promise.resolve("[]")
    }
  }

  @ReactMethod
  fun canRequestPackageInstalls(promise: Promise) {
    try {
      promise.resolve(AwakenedAppUpdater.canRequestPackageInstalls(reactContext))
    } catch (_: Throwable) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun openInstallUnknownAppsSettings(promise: Promise) {
    try {
      promise.resolve(AwakenedAppUpdater.openInstallUnknownAppsSettings(reactContext))
    } catch (_: Throwable) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun downloadAndVerifyUpdateApk(
    downloadUrl: String,
    fileName: String,
    expectedSha256: String,
    appVersion: String,
    promise: Promise
  ) {
    val safeVersion = appVersion.ifBlank { BuildConfig.VERSION_NAME }
    val userAgent = "Awakened-Android/$safeVersion"
    updateExecutor.execute {
      try {
        val result = AwakenedAppUpdater.downloadAndVerifyApk(
          context = reactContext,
          downloadUrl = downloadUrl,
          fileName = fileName,
          expectedSha256 = expectedSha256,
          userAgent = userAgent
        ) { downloaded, total, percent, phase ->
          try {
            if (reactContext.hasActiveReactInstance()) {
              val payload = Arguments.createMap().apply {
                putDouble("bytesDownloaded", downloaded.toDouble())
                putDouble("totalBytes", total.toDouble())
                putInt("percent", percent)
                putString("phase", phase)
              }
              reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit("AwakenedUpdateProgress", payload)
            }
          } catch (_: Throwable) {
          }
        }
        val map = Arguments.createMap().apply {
          putBoolean("ok", result.ok)
          putString("code", result.code)
          if (result.filePath != null) putString("filePath", result.filePath) else putNull("filePath")
          if (result.sha256 != null) putString("sha256", result.sha256) else putNull("sha256")
          putDouble("bytesDownloaded", result.bytesDownloaded.toDouble())
          putInt("httpStatus", result.httpStatus)
        }
        promise.resolve(map)
      } catch (_: Throwable) {
        val fallback = Arguments.createMap().apply {
          putBoolean("ok", false)
          putString("code", "IO_ERROR")
          putNull("filePath")
          putNull("sha256")
          putDouble("bytesDownloaded", 0.0)
          putInt("httpStatus", 0)
        }
        promise.resolve(fallback)
      }
    }
  }

  @ReactMethod
  fun cancelUpdateDownload() {
    try {
      AwakenedAppUpdater.cancelActiveDownload()
    } catch (_: Throwable) {
    }
  }

  @ReactMethod
  fun installVerifiedUpdateApk(filePath: String, expectedSha256: String, promise: Promise) {
    try {
      val status = AwakenedAppUpdater.installVerifiedApk(reactContext, filePath, expectedSha256)
      promise.resolve(status)
    } catch (_: Throwable) {
      promise.resolve("INSTALLER_ERROR")
    }
  }

  @ReactMethod
  fun clearCachedUpdateApks(promise: Promise) {
    try {
      promise.resolve(AwakenedAppUpdater.clearCachedUpdates(reactContext))
    } catch (_: Throwable) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun getInstalledSigningInfo(promise: Promise) {
    try {
      val info = AwakenedAppUpdater.getInstalledSigningInfo(reactContext)
      val map = Arguments.createMap().apply {
        putString("signingType", info.signingType)
        if (info.certSha256 != null) putString("certSha256", info.certSha256) else putNull("certSha256")
        if (info.subject != null) putString("subject", info.subject) else putNull("subject")
        putBoolean("isDebuggable", info.isDebuggable)
      }
      promise.resolve(map)
    } catch (_: Throwable) {
      val fallback = Arguments.createMap().apply {
        putString("signingType", "unknown")
        putNull("certSha256")
        putNull("subject")
        putBoolean("isDebuggable", false)
      }
      promise.resolve(fallback)
    }
  }

  companion object {
    private var activeReactContext: WeakReference<ReactApplicationContext>? = null
    private val pendingWidgetRoute = AtomicReference<String?>(null)

    @JvmStatic
    fun setPendingWidgetRoute(route: String?) {
      if (route.isNullOrBlank()) return
      pendingWidgetRoute.set(route)
      try {
        val ctx = activeReactContext?.get() ?: return
        if (ctx.hasActiveReactInstance()) {
          ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("AwakenedWidgetNavigate", route)
        }
      } catch (_: Throwable) {
      }
    }

    @JvmStatic
    fun notifyWidgetAction() {
      try {
        val ctx = activeReactContext?.get() ?: return
        if (ctx.hasActiveReactInstance()) {
          ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("AwakenedWidgetAction", null)
        }
      } catch (_: Throwable) {
      }
    }

    @JvmStatic
    fun notifyAlarmStateChanged(active: Boolean, screenVisible: Boolean, alarmId: String?) {
      try {
        val ctx = activeReactContext?.get() ?: return
        if (ctx.hasActiveReactInstance()) {
          val map = Arguments.createMap().apply {
            putBoolean("active", active)
            putBoolean("screenVisible", screenVisible)
            if (alarmId != null) putString("alarmId", alarmId) else putNull("alarmId")
          }
          ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("AwakenedAlarmStateChanged", map)
        }
      } catch (_: Throwable) {
      }
    }
  }
}

class AwakenedNativePackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> {
    return listOf(AwakenedNativeModule(reactContext))
  }

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> {
    return emptyList()
  }
}
