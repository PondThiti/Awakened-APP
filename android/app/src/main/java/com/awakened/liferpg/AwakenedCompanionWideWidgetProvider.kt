package com.awakened.liferpg

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.os.Bundle
import android.widget.RemoteViews

/**
 * 4x2 Companion Banner Home Screen Widget.
 * Shows the selected companion character, dynamic mood quote, quest progress bar, and streak.
 */
class AwakenedCompanionWideWidgetProvider : AppWidgetProvider() {

  override fun onUpdate(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetIds: IntArray
  ) {
    for (id in appWidgetIds) {
      try {
        val opts = appWidgetManager.getAppWidgetOptions(id)
        appWidgetManager.updateAppWidget(id, buildViews(context, opts))
      } catch (_: Throwable) {
      }
    }
  }

  override fun onAppWidgetOptionsChanged(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetId: Int,
    newOptions: Bundle?
  ) {
    try {
      appWidgetManager.updateAppWidget(appWidgetId, buildViews(context, newOptions))
    } catch (_: Throwable) {
    }
  }

  companion object {
    fun buildViews(context: Context, options: Bundle? = null): RemoteViews {
      val views = RemoteViews(context.packageName, R.layout.awakened_widget_companion_wide)
      val size = WidgetSizeClass.fromOptions(options)
      val dataResult = AwakenedWidgetTheme.readDataResult(context)
      val data = (dataResult as? WidgetDataResult.Ok)?.data
      val theme = AwakenedWidgetTheme.resolve(context, data)

      AwakenedWidgetTheme.applyDynamicCardBackground(
        context, views, R.id.widget_bg_layer, R.id.widget_comp_wide_root, theme, size, 300, 140
      )
      views.setOnClickPendingIntent(
        R.id.widget_comp_wide_root,
        AwakenedWidgetTheme.routeClickIntent(context, AwakenedWidgetTheme.ROUTE_HOME, 7160)
      )

      val lang = AwakenedL10n.resolveLang(context, data?.optString("lang", ""))
      val l10n = AwakenedL10n.localizedContext(context, lang)
      val charId = theme.characterId
      val fresh = data?.optString("dayKey", "") == AwakenedWidgetProvider.todayKey()
      val rankId = data?.optString("rankId", "E")?.ifBlank { "E" } ?: "E"
      val level = data?.optInt("level", 1) ?: 1
      val restDay = data?.optBoolean("restDay", false) ?: false
      val questsDone = if (fresh) data?.optInt("questsDone", 0) ?: 0 else 0
      val questsTotal = data?.optInt("questsTotal", 0) ?: 0
      val streak = data?.optInt("streak", 0) ?: 0
      val xpEarnedToday = if (fresh) data?.optInt("xpEarnedToday", 0) ?: 0 else 0

      val mood = if (data == null) {
        "idle"
      } else {
        AwakenedCharacters.resolveQuestMood(restDay, questsDone, questsTotal)
      }

      val bmp = AwakenedCharacters.renderBitmap(context, charId, mood, rankId, 240)
      if (bmp != null) {
        views.setImageViewBitmap(R.id.widget_comp_wide_art, bmp)
      } else {
        views.setImageViewResource(
          R.id.widget_comp_wide_art,
          AwakenedCharacters.drawableRes(charId, mood, rankId)
        )
      }

      AwakenedWidgetTheme.applyCellBackground(views, R.id.widget_comp_wide_rank, theme)
      views.setTextViewText(R.id.widget_comp_wide_rank, "Rank $rankId · Lv.$level")
      views.setTextColor(R.id.widget_comp_wide_rank, theme.accent)

      val charName = AwakenedCharacters.localizedName(context, charId, lang)
      views.setTextViewText(R.id.widget_comp_wide_name, charName)
      views.setTextColor(R.id.widget_comp_wide_name, theme.onSurface)

      AwakenedWidgetTheme.applyCellBackground(views, R.id.widget_comp_wide_badge, theme)
      val complete = questsTotal > 0 && questsDone >= questsTotal
      val badgeText = when {
        restDay -> l10n.getString(R.string.widget_companion_rest)
        complete -> l10n.getString(R.string.widget_companion_all_done)
        questsTotal > 0 -> "$questsDone/$questsTotal"
        else -> "0/0"
      }
      views.setTextViewText(R.id.widget_comp_wide_badge, badgeText)
      views.setTextColor(
        R.id.widget_comp_wide_badge,
        if (complete) theme.success else theme.accent
      )

      AwakenedWidgetTheme.applyCellBackground(views, R.id.widget_comp_wide_speech, theme)
      val speech = AwakenedCharacters.localizedMoodSpeech(context, charId, mood, lang)
      views.setTextViewText(R.id.widget_comp_wide_speech, speech)
      views.setTextColor(R.id.widget_comp_wide_speech, theme.onSurfaceVariant)

      val pct = when {
        restDay -> 100
        questsTotal > 0 -> ((questsDone.toDouble() / questsTotal) * 100).toInt().coerceIn(0, 100)
        else -> 0
      }
      val barBmp = AwakenedWidgetTheme.createProgressBitmap(
        context = context,
        percent = pct,
        trackColor = theme.progressTrack,
        fillColor = if (complete) theme.success else theme.progressFill,
        borderColor = theme.cellBorder,
        widthDp = 200,
        heightDp = 8
      )
      views.setImageViewBitmap(R.id.widget_comp_wide_bar, barBmp)

      val footerText = if (data == null) {
        l10n.getString(R.string.widget_companion_tap_hint)
      } else {
        l10n.getString(R.string.widget_footer_summary, streak, xpEarnedToday)
      }
      views.setTextViewText(R.id.widget_comp_wide_footer, footerText)
      views.setTextColor(R.id.widget_comp_wide_footer, theme.onSurfaceMuted)

      return views
    }
  }
}
