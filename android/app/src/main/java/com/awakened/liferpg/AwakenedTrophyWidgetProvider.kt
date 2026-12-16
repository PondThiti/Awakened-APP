package com.awakened.liferpg

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews

class AwakenedTrophyWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
    for (id in appWidgetIds) {
      try {
        val opts = appWidgetManager.getAppWidgetOptions(id)
        appWidgetManager.updateAppWidget(id, buildViews(context, opts))
      } catch (_: Throwable) {}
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
    } catch (_: Throwable) {}
  }

  companion object {
    fun buildViews(context: Context, options: Bundle? = null): RemoteViews {
      val views = RemoteViews(context.packageName, R.layout.awakened_widget_trophy)
      val size = WidgetSizeClass.fromOptions(options)
      val dataResult = AwakenedWidgetTheme.readDataResult(context)
      val data = (dataResult as? WidgetDataResult.Ok)?.data
      val theme = AwakenedWidgetTheme.resolve(context, data)
      val trophyIntent = AwakenedWidgetTheme.routeClickIntent(
        context,
        AwakenedWidgetTheme.ROUTE_TROPHIES,
        7140
      )

      AwakenedWidgetTheme.applyDynamicCardBackground(
        context, views, R.id.widget_bg_layer, R.id.widget_trophy_root, theme, size, 260, 130
      )
      views.setOnClickPendingIntent(R.id.widget_trophy_root, trophyIntent)

      if (data == null) {
        val isError = dataResult is WidgetDataResult.Error
        val l10n = AwakenedL10n.localizedContext(context)
        views.setViewVisibility(R.id.widget_trophy_content, View.GONE)
        views.setViewVisibility(R.id.widget_trophy_empty, View.VISIBLE)
        AwakenedWidgetTheme.setTintedIcon(
          context,
          views,
          R.id.widget_trophy_empty_icon,
          R.drawable.ic_widget_trophy,
          if (isError) theme.error else theme.tierGold,
          22
        )
        views.setTextViewText(R.id.widget_trophy_empty_title, l10n.getString(R.string.widget_trophy_empty_title))
        views.setTextColor(
          R.id.widget_trophy_empty_title,
          if (isError) theme.error else theme.onSurface
        )
        views.setTextViewText(
          R.id.widget_trophy_empty_hint,
          l10n.getString(if (isError) R.string.widget_trophy_error_hint else R.string.widget_trophy_empty_sync)
        )
        views.setTextColor(R.id.widget_trophy_empty_hint, theme.onSurfaceMuted)
        return views
      }

      views.setViewVisibility(R.id.widget_trophy_content, View.VISIBLE)
      views.setViewVisibility(R.id.widget_trophy_empty, View.GONE)

      val lang = AwakenedL10n.resolveLang(context, data.optString("lang", ""))
      val l10n = AwakenedL10n.localizedContext(context, lang)
      val rankId = data.optString("rankId", "E")
      val level = data.optInt("level", 1)
      val trophies = data.optInt("trophiesDone", 0)
      val totalTrophies = data.optInt("trophiesTotal", 199).coerceAtLeast(1)
      val pct = ((trophies.toDouble() / totalTrophies) * 100).toInt().coerceIn(0, 100)

      val bronze = data.optInt("bronzeDone", 0)
      val silver = data.optInt("silverDone", 0)
      val gold = data.optInt("goldDone", 0)
      val legend = data.optInt("legendDone", 0)

      AwakenedWidgetTheme.setTintedIcon(
        context,
        views,
        R.id.widget_trophy_header_icon,
        R.drawable.ic_widget_trophy,
        theme.tierGold,
        16
      )
      views.setTextViewText(R.id.widget_trophy_header, l10n.getString(R.string.widget_trophy_header))
      views.setTextColor(R.id.widget_trophy_header, theme.onSurface)

      views.setTextViewText(R.id.widget_trophy_rank, "Rank $rankId · Lv.$level")
      views.setTextColor(R.id.widget_trophy_rank, theme.accent)

      views.setTextViewText(R.id.widget_trophy_total, "$trophies / $totalTrophies ($pct%)")
      views.setTextColor(R.id.widget_trophy_total, theme.success)

      val progressBmp = AwakenedWidgetTheme.createProgressBitmap(
        context = context,
        percent = pct,
        trackColor = theme.progressTrack,
        fillColor = theme.progressFill,
        borderColor = theme.cellBorder,
        widthDp = if (size.isCompactWidth) 180 else 240,
        heightDp = 6
      )
      views.setImageViewBitmap(R.id.widget_trophy_progress_bar, progressBmp)

      // Apply themed cell backgrounds + WCAG-verified tier colors matching app Trophy Room
      AwakenedWidgetTheme.applyCellBackground(views, R.id.widget_trophy_bronze, theme)
      AwakenedWidgetTheme.applyCellBackground(views, R.id.widget_trophy_silver, theme)
      AwakenedWidgetTheme.applyCellBackground(views, R.id.widget_trophy_gold, theme)
      AwakenedWidgetTheme.applyCellBackground(views, R.id.widget_trophy_legend, theme)

      if (size.isCompactWidth) {
        views.setTextViewText(R.id.widget_trophy_bronze, "B $bronze")
        views.setTextViewText(R.id.widget_trophy_silver, "S $silver")
        views.setTextViewText(R.id.widget_trophy_gold, "G $gold")
        views.setTextViewText(R.id.widget_trophy_legend, "L $legend")
      } else {
        views.setTextViewText(R.id.widget_trophy_bronze, "B $bronze/68")
        views.setTextViewText(R.id.widget_trophy_silver, "S $silver/49")
        views.setTextViewText(R.id.widget_trophy_gold, "G $gold/57")
        views.setTextViewText(R.id.widget_trophy_legend, "L $legend/25")
      }

      views.setTextColor(R.id.widget_trophy_bronze, theme.tierBronze)
      views.setTextColor(R.id.widget_trophy_silver, theme.tierSilver)
      views.setTextColor(R.id.widget_trophy_gold, theme.tierGold)
      views.setTextColor(R.id.widget_trophy_legend, theme.tierLegend)

      views.setViewVisibility(
        R.id.widget_trophy_tiers_row1,
        if (size.isCompactHeight) View.GONE else View.VISIBLE
      )

      return views
    }
  }
}
