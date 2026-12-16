package com.awakened.liferpg

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import androidx.core.content.ContextCompat
import java.util.Calendar
import java.util.Locale

/**
 * Native Android character registry & renderer backed by the canonical
 * VectorDrawables generated from `src/features/characters/characterShapes.ts`.
 * Zero hardcoded Thai strings: all copy is loaded from localized XML resources.
 */
object AwakenedCharacters {

  private val VALID_IDS = setOf("inky", "mochi", "sprout", "nyx", "volt", "ember")

  fun normalizeId(raw: String?): String {
    val clean = raw?.trim()?.lowercase(Locale.US) ?: "inky"
    return if (clean in VALID_IDS) clean else "inky"
  }

  /**
   * Computes the companion's dynamic mood from today's quest progress, rest day, and time of day.
   */
  fun resolveQuestMood(
    restDay: Boolean,
    questsDone: Int,
    questsTotal: Int,
    hourOfDay: Int = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
  ): String {
    if (restDay) return "sleep"
    if (questsTotal > 0 && questsDone >= questsTotal) return "proud"
    if (questsTotal > 0 && questsDone * 2 >= questsTotal && questsDone > 0) return "happy"
    if (questsDone > 0) return "calm"
    if (hourOfDay >= 20) return "dizzy"
    return "idle"
  }

  fun drawableRes(characterId: String?, mood: String = "idle", rankId: String = "E"): Int {
    val c = normalizeId(characterId)
    val m = mood.trim().lowercase(Locale.US)
    val isTopRank = rankId.equals("M", ignoreCase = true) || rankId.equals("SS", ignoreCase = true)
    if (isTopRank && m == "proud") {
      return when (c) {
        "mochi" -> R.drawable.ic_char_mochi_rank_m
        "sprout" -> R.drawable.ic_char_sprout_rank_m
        "nyx" -> R.drawable.ic_char_nyx_rank_m
        "volt" -> R.drawable.ic_char_volt_rank_m
        "ember" -> R.drawable.ic_char_ember_rank_m
        else -> R.drawable.ic_char_inky_rank_m
      }
    }

    return when (c) {
      "mochi" -> when (m) {
        "happy" -> R.drawable.ic_char_mochi_happy
        "sleep" -> R.drawable.ic_char_mochi_sleep
        "dizzy" -> R.drawable.ic_char_mochi_dizzy
        "calm" -> R.drawable.ic_char_mochi_calm
        "proud" -> R.drawable.ic_char_mochi_proud
        else -> R.drawable.ic_char_mochi_idle
      }
      "sprout" -> when (m) {
        "happy" -> R.drawable.ic_char_sprout_happy
        "sleep" -> R.drawable.ic_char_sprout_sleep
        "dizzy" -> R.drawable.ic_char_sprout_dizzy
        "calm" -> R.drawable.ic_char_sprout_calm
        "proud" -> R.drawable.ic_char_sprout_proud
        else -> R.drawable.ic_char_sprout_idle
      }
      "nyx" -> when (m) {
        "happy" -> R.drawable.ic_char_nyx_happy
        "sleep" -> R.drawable.ic_char_nyx_sleep
        "dizzy" -> R.drawable.ic_char_nyx_dizzy
        "calm" -> R.drawable.ic_char_nyx_calm
        "proud" -> R.drawable.ic_char_nyx_proud
        else -> R.drawable.ic_char_nyx_idle
      }
      "volt" -> when (m) {
        "happy" -> R.drawable.ic_char_volt_happy
        "sleep" -> R.drawable.ic_char_volt_sleep
        "dizzy" -> R.drawable.ic_char_volt_dizzy
        "calm" -> R.drawable.ic_char_volt_calm
        "proud" -> R.drawable.ic_char_volt_proud
        else -> R.drawable.ic_char_volt_idle
      }
      "ember" -> when (m) {
        "happy" -> R.drawable.ic_char_ember_happy
        "sleep" -> R.drawable.ic_char_ember_sleep
        "dizzy" -> R.drawable.ic_char_ember_dizzy
        "calm" -> R.drawable.ic_char_ember_calm
        "proud" -> R.drawable.ic_char_ember_proud
        else -> R.drawable.ic_char_ember_idle
      }
      else -> when (m) {
        "happy" -> R.drawable.ic_char_inky_happy
        "sleep" -> R.drawable.ic_char_inky_sleep
        "dizzy" -> R.drawable.ic_char_inky_dizzy
        "calm" -> R.drawable.ic_char_inky_calm
        "proud" -> R.drawable.ic_char_inky_proud
        else -> R.drawable.ic_char_inky_idle
      }
    }
  }

  /**
   * Renders the companion's VectorDrawable onto an anti-aliased ARGB_8888 Bitmap.
   * Optionally frames it in a crisp circular badge (great for Notification LargeIcon & avatars).
   */
  fun renderBitmap(
    context: Context,
    characterId: String?,
    mood: String = "idle",
    rankId: String = "E",
    sizePx: Int = 192,
    circleBgColor: Int? = null,
    circleBorderColor: Int? = null
  ): Bitmap? {
    return try {
      val safePx = sizePx.coerceIn(64, 512)
      val resId = drawableRes(characterId, mood, rankId)
      val drawable = ContextCompat.getDrawable(context, resId) ?: return null
      val bmp = Bitmap.createBitmap(safePx, safePx, Bitmap.Config.ARGB_8888)
      val canvas = Canvas(bmp)

      val inset = if (circleBgColor != null) (safePx * 0.10f).toInt() else 0
      if (circleBgColor != null) {
        val center = safePx / 2f
        val strokePx = (safePx * 0.045f).coerceAtLeast(3f)
        val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
          color = circleBgColor
          style = Paint.Style.FILL
        }
        canvas.drawCircle(center, center, center - strokePx, fillPaint)
        if (circleBorderColor != null) {
          val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = circleBorderColor
            style = Paint.Style.STROKE
            strokeWidth = strokePx
          }
          canvas.drawCircle(center, center, center - strokePx / 2f, strokePaint)
        }
      }

      drawable.setBounds(inset, inset, safePx - inset, safePx - inset)
      drawable.draw(canvas)
      bmp
    } catch (_: Throwable) {
      null
    }
  }

  fun localizedName(context: Context, characterId: String?, lang: String? = null): String {
    val resId = when (normalizeId(characterId)) {
      "mochi" -> R.string.char_name_mochi
      "sprout" -> R.string.char_name_sprout
      "nyx" -> R.string.char_name_nyx
      "volt" -> R.string.char_name_volt
      "ember" -> R.string.char_name_ember
      else -> R.string.char_name_inky
    }
    return AwakenedL10n.getString(context, resId, lang)
  }

  fun localizedAlarmSpeech(context: Context, characterId: String?, lang: String? = null): String {
    val resId = when (normalizeId(characterId)) {
      "mochi" -> R.string.char_alarm_mochi
      "sprout" -> R.string.char_alarm_sprout
      "nyx" -> R.string.char_alarm_nyx
      "volt" -> R.string.char_alarm_volt
      "ember" -> R.string.char_alarm_ember
      else -> R.string.char_alarm_inky
    }
    return AwakenedL10n.getString(context, resId, lang)
  }

  fun localizedMoodSpeech(
    context: Context,
    characterId: String?,
    mood: String,
    lang: String? = null
  ): String {
    val c = normalizeId(characterId)
    val m = mood.trim().lowercase(Locale.US)
    val resId = when (c) {
      "mochi" -> when (m) {
        "happy" -> R.string.char_mood_mochi_happy
        "sleep" -> R.string.char_mood_mochi_sleep
        "dizzy" -> R.string.char_mood_mochi_dizzy
        "calm" -> R.string.char_mood_mochi_calm
        "proud" -> R.string.char_mood_mochi_proud
        else -> R.string.char_mood_mochi_idle
      }
      "sprout" -> when (m) {
        "happy" -> R.string.char_mood_sprout_happy
        "sleep" -> R.string.char_mood_sprout_sleep
        "dizzy" -> R.string.char_mood_sprout_dizzy
        "calm" -> R.string.char_mood_sprout_calm
        "proud" -> R.string.char_mood_sprout_proud
        else -> R.string.char_mood_sprout_idle
      }
      "nyx" -> when (m) {
        "happy" -> R.string.char_mood_nyx_happy
        "sleep" -> R.string.char_mood_nyx_sleep
        "dizzy" -> R.string.char_mood_nyx_dizzy
        "calm" -> R.string.char_mood_nyx_calm
        "proud" -> R.string.char_mood_nyx_proud
        else -> R.string.char_mood_nyx_idle
      }
      "volt" -> when (m) {
        "happy" -> R.string.char_mood_volt_happy
        "sleep" -> R.string.char_mood_volt_sleep
        "dizzy" -> R.string.char_mood_volt_dizzy
        "calm" -> R.string.char_mood_volt_calm
        "proud" -> R.string.char_mood_volt_proud
        else -> R.string.char_mood_volt_idle
      }
      "ember" -> when (m) {
        "happy" -> R.string.char_mood_ember_happy
        "sleep" -> R.string.char_mood_ember_sleep
        "dizzy" -> R.string.char_mood_ember_dizzy
        "calm" -> R.string.char_mood_ember_calm
        "proud" -> R.string.char_mood_ember_proud
        else -> R.string.char_mood_ember_idle
      }
      else -> when (m) {
        "happy" -> R.string.char_mood_inky_happy
        "sleep" -> R.string.char_mood_inky_sleep
        "dizzy" -> R.string.char_mood_inky_dizzy
        "calm" -> R.string.char_mood_inky_calm
        "proud" -> R.string.char_mood_inky_proud
        else -> R.string.char_mood_inky_idle
      }
    }
    return AwakenedL10n.getString(context, resId, lang)
  }
}
