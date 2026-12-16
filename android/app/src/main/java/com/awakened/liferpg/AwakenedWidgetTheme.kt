package com.awakened.liferpg

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffColorFilter
import android.graphics.Rect
import android.graphics.RectF
import android.net.Uri
import android.os.Bundle
import android.text.format.DateFormat
import android.widget.RemoteViews
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.util.Locale

sealed class WidgetDataResult {
  data class Ok(val data: JSONObject) : WidgetDataResult()
  object Empty : WidgetDataResult()
  object Error : WidgetDataResult()
}

data class WidgetSizeClass(
  val minWidthDp: Int,
  val minHeightDp: Int
) {
  val isCompactWidth: Boolean get() = minWidthDp in 1..219
  val isCompactHeight: Boolean get() = minHeightDp in 1..104
  val isLargeHeight: Boolean get() = minHeightDp >= 175
  val isLargeWidth: Boolean get() = minWidthDp >= 300

  companion object {
    fun fromOptions(options: Bundle?): WidgetSizeClass {
      val w = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0) ?: 0
      val h = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0) ?: 0
      return WidgetSizeClass(w, h)
    }
  }
}

data class ResolvedWidgetTheme(
  val isDark: Boolean,
  val characterId: String,
  val accentPresetId: String,
  val cardBackgroundRes: Int,
  val cellBackgroundRes: Int,
  val windowBg: Int,
  val cardBg: Int,
  val cardBorder: Int,
  val cardShadow: Int,
  val cellBg: Int,
  val cellBorder: Int,
  val primary: Int,
  val onPrimary: Int,
  val primaryContainer: Int,
  val onPrimaryContainer: Int,
  val accent: Int,
  val success: Int,
  val warning: Int,
  val error: Int,
  val onSurface: Int,
  val onSurfaceVariant: Int,
  val onSurfaceMuted: Int,
  val progressTrack: Int,
  val progressFill: Int,
  val tierBronze: Int,
  val tierSilver: Int,
  val tierGold: Int,
  val tierLegend: Int
)

/**
 * Shared theme, responsive sizing, app-icon tinting, InkCard bitmap progress bar,
 * and deep-link PendingIntent helper for all 5 Awakened Android App Widgets.
 *
 * All default fallback colors come from XML tokens auto-generated from `src/app/theme.ts`
 * (zero hardcoded colors in widget code).
 */
object AwakenedWidgetTheme {
  const val ACTION_OPEN_ROUTE = "com.awakened.liferpg.action.OPEN_ROUTE"
  const val EXTRA_WIDGET_ROUTE = "awakened_widget_route"

  const val ROUTE_HOME = "home"
  const val ROUTE_TRAIN = "train"
  const val ROUTE_TRACK = "track"
  const val ROUTE_NOTIFICATIONS = "profile:settings:notifications"
  const val ROUTE_TROPHIES = "profile:trophies"

  fun readDataResult(context: Context): WidgetDataResult {
    return try {
      val raw = context.getSharedPreferences(AwakenedWidgetProvider.PREFS, Context.MODE_PRIVATE)
        .getString(AwakenedWidgetProvider.KEY_DATA, null)
      if (raw.isNullOrBlank()) {
        WidgetDataResult.Empty
      } else {
        val obj = JSONObject(raw)
        if (obj.length() == 0) WidgetDataResult.Empty else WidgetDataResult.Ok(obj)
      }
    } catch (_: Throwable) {
      WidgetDataResult.Error
    }
  }

  fun isSystemDarkMode(context: Context): Boolean {
    val mask = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
    return mask == Configuration.UI_MODE_NIGHT_YES
  }

  private fun parseColorOrDefault(raw: String?, fallback: Int): Int {
    if (raw.isNullOrBlank()) return fallback
    val trimmed = raw.trim()
    if (!trimmed.startsWith("#")) return fallback
    return try {
      Color.parseColor(trimmed)
    } catch (_: Throwable) {
      fallback
    }
  }

  fun resolve(context: Context, data: JSONObject?): ResolvedWidgetTheme {
    val modeRaw = data?.optString("themeMode", "")?.lowercase(Locale.US) ?: ""
    val isDark = when (modeRaw) {
      "light" -> false
      "dark" -> true
      else -> isSystemDarkMode(context)
    }

    val tokens = data?.optJSONObject("themeTokens")
    val characterId = tokens?.optString("characterId", "")
      ?.ifBlank { data.optString("characterId", "inky") }
      ?.lowercase(Locale.US)
      ?: "inky"
    val presetId = tokens?.optString("accentPresetId", "")
      ?.ifBlank { data.optString("customAccentId", "peach") }
      ?.lowercase(Locale.US)
      ?: "peach"

    val cardBgRes = if (!isDark) {
      R.drawable.widget_card_bg_light
    } else {
      when (presetId) {
        "ocean" -> R.drawable.widget_card_bg_dark_ocean
        "emerald" -> R.drawable.widget_card_bg_dark_emerald
        "violet" -> R.drawable.widget_card_bg_dark_violet
        "crimson" -> R.drawable.widget_card_bg_dark_crimson
        "gold" -> R.drawable.widget_card_bg_dark_gold
        else -> R.drawable.widget_card_bg_dark
      }
    }
    val cellBgRes = when (characterId) {
      "mochi" -> if (isDark) R.drawable.widget_cell_bg_mochi_dark else R.drawable.widget_cell_bg_mochi_light
      "sprout" -> if (isDark) R.drawable.widget_cell_bg_sprout_dark else R.drawable.widget_cell_bg_sprout_light
      "nyx" -> if (isDark) R.drawable.widget_cell_bg_nyx_dark else R.drawable.widget_cell_bg_nyx_light
      "volt" -> if (isDark) R.drawable.widget_cell_bg_volt_dark else R.drawable.widget_cell_bg_volt_light
      "ember" -> if (isDark) R.drawable.widget_cell_bg_ember_dark else R.drawable.widget_cell_bg_ember_light
      else -> if (isDark) R.drawable.widget_cell_bg_dark else R.drawable.widget_cell_bg_light
    }

    fun fallback(lightRes: Int, darkRes: Int): Int =
      ContextCompat.getColor(context, if (isDark) darkRes else lightRes)

    fun colorToken(key: String, lightRes: Int, darkRes: Int): Int {
      val fb = fallback(lightRes, darkRes)
      return parseColorOrDefault(tokens?.optString(key, ""), fb)
    }

    return ResolvedWidgetTheme(
      isDark = isDark,
      characterId = characterId,
      accentPresetId = presetId,
      cardBackgroundRes = cardBgRes,
      cellBackgroundRes = cellBgRes,
      windowBg = colorToken("windowBg", R.color.widget_light_bg, R.color.widget_dark_bg),
      cardBg = colorToken("cardBg", R.color.widget_light_surface, R.color.widget_dark_surface),
      cardBorder = colorToken("cardBorder", R.color.widget_light_border, R.color.widget_dark_border),
      cardShadow = colorToken("cardShadow", R.color.widget_light_shadow, R.color.widget_dark_shadow),
      cellBg = colorToken("cellBg", R.color.widget_light_surface_variant, R.color.widget_dark_surface_variant),
      cellBorder = colorToken("cellBorder", R.color.widget_light_cell_border, R.color.widget_dark_cell_border),
      primary = colorToken("primary", R.color.widget_light_primary, R.color.widget_dark_primary),
      onPrimary = colorToken("onPrimary", R.color.widget_light_on_primary, R.color.widget_dark_on_primary),
      primaryContainer = colorToken("primaryContainer", R.color.widget_light_primary_container, R.color.widget_dark_primary_container),
      onPrimaryContainer = colorToken("onPrimaryContainer", R.color.widget_light_on_primary_container, R.color.widget_dark_on_primary_container),
      accent = colorToken("accent", R.color.widget_light_accent, R.color.widget_dark_accent),
      success = colorToken("success", R.color.widget_light_success, R.color.widget_dark_success),
      warning = colorToken("warning", R.color.widget_light_warning, R.color.widget_dark_warning),
      error = colorToken("error", R.color.widget_light_error, R.color.widget_dark_error),
      onSurface = colorToken("onSurface", R.color.widget_light_on_surface, R.color.widget_dark_on_surface),
      onSurfaceVariant = colorToken("onSurfaceVariant", R.color.widget_light_on_surface_variant, R.color.widget_dark_on_surface_variant),
      onSurfaceMuted = colorToken("onSurfaceMuted", R.color.widget_light_on_surface_muted, R.color.widget_dark_on_surface_muted),
      progressTrack = colorToken("progressTrack", R.color.widget_light_progress_track, R.color.widget_dark_progress_track),
      progressFill = colorToken("progressFill", R.color.widget_light_progress_fill, R.color.widget_dark_progress_fill),
      tierBronze = colorToken("tierBronze", R.color.widget_light_tier_bronze, R.color.widget_dark_tier_bronze),
      tierSilver = colorToken("tierSilver", R.color.widget_light_tier_silver, R.color.widget_dark_tier_silver),
      tierGold = colorToken("tierGold", R.color.widget_light_tier_gold, R.color.widget_dark_tier_gold),
      tierLegend = colorToken("tierLegend", R.color.widget_light_tier_legend, R.color.widget_dark_tier_legend)
    )
  }

  fun applyCardBackground(views: RemoteViews, rootId: Int, theme: ResolvedWidgetTheme) {
    views.setInt(rootId, "setBackgroundResource", theme.cardBackgroundRes)
  }

  /**
   * Renders an InkCard background bitmap supporting ANY custom HEX color (cardBg, cardBorder, cardShadow)
   * on API 24+ RemoteViews without static preset limitations.
   */
  fun createInkCardBitmap(
    context: Context,
    theme: ResolvedWidgetTheme,
    widthDp: Int,
    heightDp: Int
  ): Bitmap {
    val safeW = widthDp.coerceIn(130, 420)
    val safeH = heightDp.coerceIn(90, 320)
    val scale = context.resources.displayMetrics.density.coerceIn(1.5f, 2.5f)
    val w = (safeW * scale).toInt().coerceIn(220, 900)
    val h = (safeH * scale).toInt().coerceIn(150, 720)

    val radiusPx = 20f * scale
    val strokePx = 2.5f * scale
    val shadowPx = 3f * scale

    val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bmp)

    // Hard offset comic-ink shadow
    val shadowRect = RectF(shadowPx, shadowPx, w.toFloat(), h.toFloat())
    val shadowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = theme.cardShadow
      style = Paint.Style.FILL
    }
    canvas.drawRoundRect(shadowRect, radiusPx, radiusPx, shadowPaint)

    // Main InkCard surface
    val halfStroke = strokePx / 2f
    val cardRect = RectF(
      halfStroke,
      halfStroke,
      w - shadowPx - halfStroke,
      h - shadowPx - halfStroke
    )
    val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = theme.cardBg
      style = Paint.Style.FILL
    }
    canvas.drawRoundRect(cardRect, radiusPx, radiusPx, fillPaint)

    // Crisp InkCard outline (exact custom HEX / character outline)
    val borderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = theme.cardBorder
      style = Paint.Style.STROKE
      strokeWidth = strokePx
    }
    canvas.drawRoundRect(cardRect, radiusPx, radiusPx, borderPaint)
    return bmp
  }

  fun applyDynamicCardBackground(
    context: Context,
    views: RemoteViews,
    bgLayerId: Int,
    rootId: Int,
    theme: ResolvedWidgetTheme,
    size: WidgetSizeClass,
    defaultWidthDp: Int = 260,
    defaultHeightDp: Int = 140
  ) {
    try {
      val wDp = if (size.minWidthDp > 0) size.minWidthDp else defaultWidthDp
      val hDp = if (size.minHeightDp > 0) size.minHeightDp else defaultHeightDp
      val bmp = createInkCardBitmap(context, theme, wDp, hDp)
      views.setInt(rootId, "setBackgroundResource", 0)
      views.setImageViewBitmap(bgLayerId, bmp)
    } catch (_: Throwable) {
      applyCardBackground(views, rootId, theme)
    }
  }

  fun applyCellBackground(views: RemoteViews, cellId: Int, theme: ResolvedWidgetTheme) {
    views.setInt(cellId, "setBackgroundResource", theme.cellBackgroundRes)
  }

  fun dpToPx(context: Context, dp: Float): Int {
    val density = context.resources.displayMetrics.density.coerceAtLeast(1f)
    return (dp * density).toInt().coerceAtLeast(1)
  }

  /** Renders an exact Awakened app icon PNG tinted to any WCAG-verified theme color (API 24+ safe). */
  fun createTintedIcon(context: Context, drawableRes: Int, tintColor: Int, sizeDp: Int = 18): Bitmap? {
    return try {
      val src = BitmapFactory.decodeResource(context.resources, drawableRes) ?: return null
      val px = dpToPx(context, sizeDp.toFloat()).coerceIn(18, 96)
      val out = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
      val canvas = Canvas(out)
      val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply {
        colorFilter = PorterDuffColorFilter(tintColor, PorterDuff.Mode.SRC_IN)
      }
      canvas.drawBitmap(src, null, Rect(0, 0, px, px), paint)
      if (!src.isRecycled) src.recycle()
      out
    } catch (_: Throwable) {
      null
    }
  }

  fun setTintedIcon(
    context: Context,
    views: RemoteViews,
    viewId: Int,
    drawableRes: Int,
    tintColor: Int,
    sizeDp: Int = 16
  ) {
    val bmp = createTintedIcon(context, drawableRes, tintColor, sizeDp)
    if (bmp != null) {
      views.setImageViewBitmap(viewId, bmp)
    } else {
      views.setImageViewResource(viewId, drawableRes)
    }
  }

  /** Renders a crisp Ink-styled horizontal progress bar supporting any Light/Dark/Custom Accent color. */
  fun createProgressBitmap(
    context: Context,
    percent: Int,
    trackColor: Int,
    fillColor: Int,
    borderColor: Int,
    widthDp: Int = 240,
    heightDp: Int = 9
  ): Bitmap {
    val w = dpToPx(context, widthDp.toFloat()).coerceIn(120, 640)
    val h = dpToPx(context, heightDp.toFloat()).coerceIn(8, 32)
    val strokePx = dpToPx(context, 1f).toFloat()
    val radius = h / 2f

    val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bmp)
    val halfStroke = strokePx / 2f
    val trackRect = RectF(halfStroke, halfStroke, w - halfStroke, h - halfStroke)

    val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = trackColor
      style = Paint.Style.FILL
    }
    canvas.drawRoundRect(trackRect, radius, radius, trackPaint)

    val clamped = percent.coerceIn(0, 100)
    if (clamped > 0) {
      val usableW = (w - strokePx * 2f).coerceAtLeast(1f)
      val fillW = (usableW * clamped / 100f).coerceAtLeast(h.toFloat().coerceAtMost(usableW))
      val fillRect = RectF(strokePx, strokePx, (strokePx + fillW).coerceAtMost(w - strokePx), h - strokePx)
      val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = fillColor
        style = Paint.Style.FILL
      }
      canvas.drawRoundRect(fillRect, radius, radius, fillPaint)
    }

    val borderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = borderColor
      style = Paint.Style.STROKE
      strokeWidth = strokePx
    }
    canvas.drawRoundRect(trackRect, radius, radius, borderPaint)
    return bmp
  }

  /** Draws a circular avatar with a crisp Ink-style border ring matching AppShell's avatarRing. */
  fun createRingedAvatar(
    src: Bitmap,
    ringColor: Int,
    bgColor: Int,
    sizePx: Int = 144
  ): Bitmap {
    val circle = AwakenedImages.circleCrop(src, sizePx)
    val out = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(out)
    val strokePx = (sizePx * 0.06f).coerceAtLeast(4f)
    val center = sizePx / 2f
    val innerRadius = center - strokePx

    val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = bgColor
      style = Paint.Style.FILL
    }
    canvas.drawCircle(center, center, innerRadius, bgPaint)

    val inset = strokePx.toInt()
    val dest = Rect(inset, inset, sizePx - inset, sizePx - inset)
    canvas.drawBitmap(circle, null, dest, Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG))

    val ringPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = ringColor
      style = Paint.Style.STROKE
      strokeWidth = strokePx
    }
    canvas.drawCircle(center, center, center - strokePx / 2f, ringPaint)

    if (!circle.isRecycled) circle.recycle()
    return out
  }

  /** Creates a deep-link PendingIntent that opens MainActivity directly on the target screen. */
  fun routeClickIntent(context: Context, route: String, requestCode: Int): PendingIntent {
    val intent = Intent(context, MainActivity::class.java).apply {
      action = ACTION_OPEN_ROUTE
      data = Uri.parse("com.awakened.liferpg://widget/$route")
      putExtra(EXTRA_WIDGET_ROUTE, route)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or
        Intent.FLAG_ACTIVITY_SINGLE_TOP or
        Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    return PendingIntent.getActivity(
      context,
      requestCode,
      intent,
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )
  }

  /** Formats canonical `HH:MM` respecting the user's Android 12h / 24h system setting. */
  fun formatClockTime(context: Context, hhmm: String): String {
    val parts = hhmm.trim().split(":")
    if (parts.size != 2) return hhmm
    val h = parts[0].toIntOrNull() ?: return hhmm
    val m = parts[1].toIntOrNull() ?: return hhmm
    if (h !in 0..23 || m !in 0..59) return hhmm
    if (DateFormat.is24HourFormat(context)) {
      return String.format(Locale.US, "%02d:%02d", h, m)
    }
    val period = if (h < 12) "AM" else "PM"
    val h12 = when {
      h == 0 -> 12
      h > 12 -> h - 12
      else -> h
    }
    return String.format(Locale.US, "%d:%02d %s", h12, m, period)
  }
}
