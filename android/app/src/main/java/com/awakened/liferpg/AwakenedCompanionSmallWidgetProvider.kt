package com.awakened.liferpg

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.os.Bundle
import android.widget.RemoteViews

/**
 * 2x2 Companion Home Screen Widget.
 * Displays the user's selected character with dynamic quest/rest mood and opens the app on tap.
 */
class AwakenedCompanionSmallWidgetProvider : AppWidgetProvider() {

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
      val views = RemoteViews(context.packageName, R.layout.awakened_widget_companion_small)
      val size = WidgetSizeClass.fromOptions(options)
      val dataResult = AwakenedWidgetTheme.readDataResult(context)
      val data = (dataResult as? WidgetDataResult.Ok)?.data
      val theme = AwakenedWidgetTheme.resolve(context, data)

      AwakenedWidgetTheme.applyDynamicCardBackground(
        context, views, R.id.widget_bg_layer, R.id.widget_comp_small_root, theme, size, 150, 150
      )
      views.setOnClickPendingIntent(
        R.id.widget_comp_small_root,
        AwakenedWidgetTheme.routeClickIntent(context, AwakenedWidgetTheme.ROUTE_HOME, 7150)
      )

      val lang = AwakenedL10n.resolveLang(context, data?.optString("lang", ""))
      val l10n = AwakenedL10n.localizedContext(context, lang)
      val charId = theme.characterId
      val fresh = data?.optString("dayKey", "") == AwakenedWidgetProvider.todayKey()
      val rankId = data?.optString("rankId", "E")?.ifBlank { "E" } ?: "E"
      val restDay = data?.optBoolean("restDay", false) ?: false
      val questsDone = if (fresh) data?.optInt("questsDone", 0) ?: 0 else 0
      val questsTotal = data?.optInt("questsTotal", 0) ?: 0

      val mood = if (data == null) {
        "idle"
      } else {
        AwakenedCharacters.resolveQuestMood(restDay, questsDone, questsTotal)
      }

      val bmp = AwakenedCharacters.renderBitmap(context, charId, mood, rankId, 220)
      if (bmp != null) {
        views.setImageViewBitmap(R.id.widget_comp_small_art, bmp)
      } else {
        views.setImageViewResource(
          R.id.widget_comp_small_art,
          AwakenedCharacters.drawableRes(charId, mood, rankId)
        )
      }

      val charName = AwakenedCharacters.localizedName(context, charId, lang)
      views.setTextViewText(R.id.widget_comp_small_name, charName)
      views.setTextColor(R.id.widget_comp_small_name, theme.onSurface)

      AwakenedWidgetTheme.applyCellBackground(views, R.id.widget_comp_small_status, theme)
      val statusText = when {
        data == null -> l10n.getString(R.string.widget_companion_tap_hint)
        restDay -> l10n.getString(R.string.widget_companion_rest)
        questsTotal > 0 && questsDone >= questsTotal -> l10n.getString(R.string.widget_companion_all_done)
        questsTotal > 0 -> l10n.getString(R.string.widget_companion_quests_progress, questsDone, questsTotal)
        else -> l10n.getString(R.string.widget_companion_tap_hint)
      }
      val statusColor = when {
        questsTotal > 0 && questsDone >= questsTotal -> theme.success
        restDay -> theme.onSurfaceMuted
        else -> theme.accent
      }
      views.setTextViewText(R.id.widget_comp_small_status, statusText)
      views.setTextColor(R.id.widget_comp_small_status, statusColor)

      return views
    }
  }
}
