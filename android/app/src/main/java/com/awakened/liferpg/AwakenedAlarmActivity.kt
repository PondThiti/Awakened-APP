package com.awakened.liferpg

import android.animation.AnimatorSet
import android.animation.ObjectAnimator
import android.animation.ValueAnimator
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowManager
import android.view.animation.AccelerateDecelerateInterpolator
import android.widget.Button
import android.widget.ImageView
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import java.lang.ref.WeakReference
import java.util.Calendar

/**
 * Single-instance full-screen Alarm UI shown over lockscreen or foreground.
 * Prevents duplicate screens on repeated notification taps (`launchMode="singleInstance"`).
 * Dismiss / Snooze immediately stops audio, vibration, WakeLock, and cancels the alarm notification.
 */
class AwakenedAlarmActivity : AppCompatActivity() {

  private var alarmId: String = AwakenedScheduler.DEFAULT_ALARM_ID
  private var alarmTitle: String = "Awakened"
  private var alarmBody: String = ""
  private var snoozeLabel: String = AwakenedScheduler.defaultSnoozeLabel()
  private var dismissLabel: String = AwakenedScheduler.defaultDismissLabel()
  private var timeText: String = "07:00"
  private var handledByUser: Boolean = false
  private var characterAnimator: AnimatorSet? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    applyLockScreenWakeFlags()
    setContentView(R.layout.activity_awakened_alarm)

    activeInstance = WeakReference(this)
    AwakenedAlarmState.isAlarmScreenVisible = true

    bindFromIntent(intent)
    setupButtons()
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    handledByUser = false
    bindFromIntent(intent)
  }

  override fun onStart() {
    super.onStart()
    activeInstance = WeakReference(this)
    AwakenedAlarmState.isAlarmScreenVisible = true
  }

  override fun onResume() {
    super.onResume()
    AwakenedAlarmState.isAlarmScreenVisible = true
    AwakenedNativeModule.notifyAlarmStateChanged(true, true, alarmId)
    startCharacterAnimation()
  }

  override fun onPause() {
    stopCharacterAnimation()
    super.onPause()
  }

  override fun onStop() {
    super.onStop()
    AwakenedAlarmState.isAlarmScreenVisible = false
    AwakenedNativeModule.notifyAlarmStateChanged(
      AwakenedAlarmPlayer.isRingingAlarm(),
      false,
      AwakenedAlarmState.activeAlarmId
    )
    // If user leaves via Home while alarm is still ringing without tapping Dismiss/Snooze,
    // ensure the single silent notification with controls is visible so sound is never orphaned.
    if (!handledByUser && !isFinishing && AwakenedAlarmPlayer.isRingingAlarm()) {
      AwakenedScheduler.postAlarmNotification(
        this,
        alarmId,
        alarmTitle,
        alarmBody,
        snoozeLabel,
        dismissLabel,
        timeText
      )
    }
  }

  override fun onDestroy() {
    stopCharacterAnimation()
    AwakenedAlarmState.isAlarmScreenVisible = false
    if (activeInstance?.get() === this) {
      activeInstance = null
    }
    super.onDestroy()
  }

  @Suppress("DEPRECATION")
  override fun onBackPressed() {
    // Pressing Back dismisses the alarm cleanly so audio is never left hanging.
    handleDismiss()
  }

  private fun applyLockScreenWakeFlags() {
    if (Build.VERSION.SDK_INT >= 27) {
      setShowWhenLocked(true)
      setTurnScreenOn(true)
    } else {
      @Suppress("DEPRECATION")
      window.addFlags(
        WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
          WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
      )
    }
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
  }

  private fun bindFromIntent(intent: Intent?) {
    val lang = AwakenedL10n.resolveLang(this)
    alarmId = intent?.getStringExtra(AwakenedScheduler.EXTRA_ID)
      ?: AwakenedScheduler.DEFAULT_ALARM_ID
    alarmTitle = intent?.getStringExtra(AwakenedScheduler.EXTRA_TITLE)
      ?: AwakenedScheduler.savedAlarmString(
        this,
        "title",
        AwakenedL10n.getString(this, R.string.alarm_default_title, lang)
      )
    alarmBody = intent?.getStringExtra(AwakenedScheduler.EXTRA_BODY)
      ?: AwakenedScheduler.savedAlarmString(this, "body", "")
    snoozeLabel = intent?.getStringExtra(AwakenedScheduler.EXTRA_SNOOZE_LABEL)
      ?: AwakenedScheduler.savedAlarmString(
        this,
        "snoozeLabel",
        AwakenedScheduler.defaultSnoozeLabel(this)
      )
    dismissLabel = intent?.getStringExtra(AwakenedScheduler.EXTRA_DISMISS_LABEL)
      ?: AwakenedScheduler.savedAlarmString(
        this,
        "dismissLabel",
        AwakenedScheduler.defaultDismissLabel(this)
      )

    val cal = Calendar.getInstance()
    val fallbackTime = "%02d:%02d".format(cal.get(Calendar.HOUR_OF_DAY), cal.get(Calendar.MINUTE))
    timeText = intent?.getStringExtra(AwakenedScheduler.EXTRA_TIME_TEXT) ?: fallbackTime

    val resolvedLang = if (
      dismissLabel.any { it in '\u0E00'..'\u0E7F' } ||
      alarmTitle.any { it in '\u0E00'..'\u0E7F' }
    ) "th" else lang

    val data = AwakenedWidgetProvider.readData(this)
    val theme = AwakenedWidgetTheme.resolve(this, data)
    val rankId = data?.optString("rankId", "E")?.ifBlank { "E" } ?: "E"
    val charId = theme.characterId

    val resolvedBody = alarmBody.ifBlank {
      AwakenedCharacters.localizedAlarmSpeech(this, charId, resolvedLang)
    }

    findViewById<ImageView>(R.id.alarm_character_art).apply {
      setImageResource(AwakenedCharacters.drawableRes(charId, "happy", rankId))
      contentDescription = AwakenedCharacters.localizedName(this@AwakenedAlarmActivity, charId, resolvedLang)
    }
    findViewById<TextView>(R.id.alarm_character_name).text =
      AwakenedCharacters.localizedName(this, charId, resolvedLang)

    findViewById<TextView>(R.id.alarm_badge_text).text =
      AwakenedL10n.getString(this, R.string.alarm_badge_label, resolvedLang)
    findViewById<TextView>(R.id.alarm_clock_text).text = timeText
    findViewById<TextView>(R.id.alarm_title_text).text = alarmTitle
    findViewById<TextView>(R.id.alarm_body_text).text = resolvedBody
    findViewById<Button>(R.id.alarm_dismiss_btn).text = dismissLabel
    findViewById<Button>(R.id.alarm_snooze_btn).text = snoozeLabel
    findViewById<Button>(R.id.alarm_open_app_btn).text =
      AwakenedL10n.getString(this, R.string.alarm_dismiss_and_open, resolvedLang)

    applyThemeColors()
  }

  private fun startCharacterAnimation() {
    stopCharacterAnimation()
    val art = findViewById<ImageView>(R.id.alarm_character_art) ?: return
    val density = resources.displayMetrics.density.coerceAtLeast(1f)
    val bounce = ObjectAnimator.ofFloat(art, View.TRANSLATION_Y, 0f, -10f * density, 0f).apply {
      duration = 950L
      repeatCount = ValueAnimator.INFINITE
      interpolator = AccelerateDecelerateInterpolator()
    }
    val tilt = ObjectAnimator.ofFloat(art, View.ROTATION, -4f, 4f, -4f).apply {
      duration = 1900L
      repeatCount = ValueAnimator.INFINITE
      interpolator = AccelerateDecelerateInterpolator()
    }
    characterAnimator = AnimatorSet().apply {
      playTogether(bounce, tilt)
      start()
    }
  }

  private fun stopCharacterAnimation() {
    try {
      characterAnimator?.cancel()
    } catch (_: Throwable) {
    }
    characterAnimator = null
  }

  private fun applyThemeColors() {
    val data = AwakenedWidgetProvider.readData(this)
    val theme = AwakenedWidgetTheme.resolve(this, data)
    val density = resources.displayMetrics.density.coerceAtLeast(1f)

    findViewById<View>(R.id.alarm_root).setBackgroundColor(theme.windowBg)
    findViewById<View>(R.id.alarm_card).background = GradientDrawable().apply {
      shape = GradientDrawable.RECTANGLE
      setColor(theme.cardBg)
      setStroke((2.5f * density).toInt().coerceAtLeast(2), theme.cardBorder)
      cornerRadius = 22f * density
    }

    findViewById<TextView>(R.id.alarm_badge_text).setTextColor(theme.accent)
    findViewById<TextView>(R.id.alarm_character_name).setTextColor(theme.accent)
    findViewById<TextView>(R.id.alarm_clock_text).setTextColor(theme.onSurface)
    findViewById<TextView>(R.id.alarm_title_text).setTextColor(theme.onSurface)
    findViewById<TextView>(R.id.alarm_body_text).apply {
      setTextColor(theme.onPrimaryContainer)
      background = GradientDrawable().apply {
        shape = GradientDrawable.RECTANGLE
        setColor(theme.primaryContainer)
        setStroke((1.5f * density).toInt().coerceAtLeast(1), theme.cardBorder)
        cornerRadius = 16f * density
      }
    }

    findViewById<Button>(R.id.alarm_dismiss_btn).apply {
      setTextColor(theme.onPrimary)
      background = GradientDrawable().apply {
        shape = GradientDrawable.RECTANGLE
        setColor(theme.primary)
        setStroke((2.5f * density).toInt().coerceAtLeast(2), theme.cardBorder)
        cornerRadius = 999f * density
      }
    }

    findViewById<Button>(R.id.alarm_snooze_btn).apply {
      setTextColor(theme.onSurface)
      background = GradientDrawable().apply {
        shape = GradientDrawable.RECTANGLE
        setColor(theme.cellBg)
        setStroke((2f * density).toInt().coerceAtLeast(2), theme.cellBorder)
        cornerRadius = 999f * density
      }
    }

    findViewById<Button>(R.id.alarm_open_app_btn).setTextColor(theme.accent)
  }

  private fun setupButtons() {
    findViewById<Button>(R.id.alarm_dismiss_btn).setOnClickListener {
      handleDismiss()
    }
    findViewById<Button>(R.id.alarm_snooze_btn).setOnClickListener {
      handleSnooze()
    }
    findViewById<Button>(R.id.alarm_open_app_btn).setOnClickListener {
      handleDismissAndOpenApp()
    }
  }

  private fun handleDismiss() {
    handledByUser = true
    AwakenedScheduler.dismissActiveAlarm(this)
    finish()
  }

  private fun handleSnooze() {
    handledByUser = true
    AwakenedScheduler.snoozeActiveAlarm(
      context = this,
      alarmId = alarmId,
      title = alarmTitle,
      body = alarmBody,
      snoozeLabel = snoozeLabel,
      dismissLabel = dismissLabel
    )
    finish()
  }

  private fun handleDismissAndOpenApp() {
    handledByUser = true
    AwakenedScheduler.dismissActiveAlarm(this)
    try {
      if (Build.VERSION.SDK_INT >= 26) {
        val km = getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
        if (km?.isKeyguardLocked == true) {
          km.requestDismissKeyguard(this, null)
        }
      }
      val mainIntent = Intent(this, MainActivity::class.java).apply {
        action = Intent.ACTION_MAIN
        addCategory(Intent.CATEGORY_LAUNCHER)
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
      }
      startActivity(mainIntent)
    } catch (_: Throwable) {
    }
    finish()
  }

  companion object {
    private var activeInstance: WeakReference<AwakenedAlarmActivity>? = null

    fun finishActive() {
      try {
        val act = activeInstance?.get() ?: return
        act.runOnUiThread {
          try {
            act.handledByUser = true
            if (!act.isFinishing && !act.isDestroyed) {
              act.finish()
            }
          } catch (_: Throwable) {
          }
        }
      } catch (_: Throwable) {
      }
    }
  }
}
