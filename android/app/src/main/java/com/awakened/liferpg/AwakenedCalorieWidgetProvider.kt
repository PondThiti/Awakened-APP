package com.awakened.liferpg

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews

class AwakenedCalorieWidgetProvider : AppWidgetProvider() {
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
      val views = RemoteViews(context.packageName, R.layout.awakened_widget_calorie)
      val size = WidgetSizeClass.fromOptions(options)
      val dataResult = AwakenedWidgetTheme.readDataResult(context)
      val data = (dataResult as? WidgetDataResult.Ok)?.data
      val theme = AwakenedWidgetTheme.resolve(context, data)
      val trackIntent = AwakenedWidgetTheme.routeClickIntent(
        context,
        AwakenedWidgetTheme.ROUTE_TRACK,
        7130
      )

      AwakenedWidgetTheme.applyDynamicCardBackground(
        context, views, R.id.widget_bg_layer, R.id.widget_calorie_root, theme, size, 260, 130
      )
      views.setOnClickPendingIntent(R.id.widget_calorie_root, trackIntent)

      if (data == null) {
        val isError = dataResult is WidgetDataResult.Error
        val l10n = AwakenedL10n.localizedContext(context)
        views.setViewVisibility(R.id.widget_calorie_content, View.GONE)
        views.setViewVisibility(R.id.widget_calorie_empty, View.VISIBLE)
        AwakenedWidgetTheme.setTintedIcon(
          context,
          views,
          R.id.widget_calorie_empty_icon,
          R.drawable.ic_widget_fire,
          if (isError) theme.error else theme.warning,
          22
        )
        views.setTextViewText(R.id.widget_calorie_empty_title, l10n.getString(R.string.widget_calorie_empty_title))
        views.setTextColor(
          R.id.widget_calorie_empty_title,
          if (isError) theme.error else theme.onSurface
        )
        views.setTextViewText(
          R.id.widget_calorie_empty_hint,
          l10n.getString(if (isError) R.string.widget_calorie_error_hint else R.string.widget_calorie_empty_sync)
        )
        views.setTextColor(R.id.widget_calorie_empty_hint, theme.onSurfaceMuted)
        return views
      }

      views.setViewVisibility(R.id.widget_calorie_content, View.VISIBLE)
      views.setViewVisibility(R.id.widget_calorie_empty, View.GONE)

      val lang = AwakenedL10n.resolveLang(context, data.optString("lang", ""))
      val l10n = AwakenedL10n.localizedContext(context, lang)
      val fresh = data.optString("dayKey", "") == AwakenedWidgetProvider.todayKey()

      val kcal = if (fresh) data.optInt("kcal", 0) else 0
      val goal = data.optInt("kcalGoal", 2000).coerceAtLeast(1)
      val carbs = if (fresh) data.optInt("carbsG", 0) else 0
      val protein = if (fresh) data.optInt("proteinG", 0) else 0
      val fat = if (fresh) data.optInt("fatG", 0) else 0
      val water = if (fresh) data.optInt("waterMl", 0) else 0
      val waterGoal = data.optInt("waterGoal", 2000).coerceAtLeast(1)

      val pct = ((kcal.toDouble() / goal) * 100).toInt().coerceIn(0, 100)

      AwakenedWidgetTheme.setTintedIcon(
        context,
        views,
        R.id.widget_calorie_icon,
        R.drawable.ic_widget_fire,
        theme.warning,
        16
      )
      views.setTextViewText(R.id.widget_calorie_header, l10n.getString(R.string.widget_calorie_header))
      views.setTextColor(R.id.widget_calorie_header, theme.onSurface)

      AwakenedWidgetTheme.applyCellBackground(views, R.id.widget_calorie_pct, theme)
      views.setTextViewText(R.id.widget_calorie_pct, "$pct%")
      views.setTextColor(R.id.widget_calorie_pct, if (pct >= 100) theme.success else theme.warning)

      views.setTextViewText(R.id.widget_calorie_kcal, "$kcal")
      views.setTextColor(R.id.widget_calorie_kcal, theme.warning)
      views.setTextViewText(R.id.widget_calorie_goal, "/ $goal kcal")
      views.setTextColor(R.id.widget_calorie_goal, theme.onSurfaceMuted)

      val barBmp = AwakenedWidgetTheme.createProgressBitmap(
        context = context,
        percent = pct,
        trackColor = theme.progressTrack,
        fillColor = if (pct >= 100) theme.success else theme.progressFill,
        borderColor = theme.cellBorder,
        widthDp = if (size.isCompactWidth) 180 else 240,
        heightDp = 8
      )
      views.setImageViewBitmap(R.id.widget_calorie_progress_bar, barBmp)

      views.setTextViewText(
        R.id.widget_calorie_macros,
        l10n.getString(R.string.widget_calorie_macros, carbs, protein, fat)
      )
      views.setTextColor(R.id.widget_calorie_macros, theme.onSurfaceVariant)

      AwakenedWidgetTheme.setTintedIcon(
        context,
        views,
        R.id.widget_calorie_water_icon,
        R.drawable.ic_widget_water,
        theme.accent,
        13
      )
      val waterText = if (size.isLargeHeight) {
        l10n.getString(R.string.widget_calorie_water_goal, water, waterGoal)
      } else {
        l10n.getString(R.string.widget_calorie_water, water)
      }
      views.setTextViewText(R.id.widget_calorie_water, waterText)
      views.setTextColor(R.id.widget_calorie_water, theme.accent)

      // Compact height: keep kcal + progress bar crisp without clipping Thai secondary lines
      views.setViewVisibility(
        R.id.widget_calorie_macros,
        if (size.isCompactHeight) View.GONE else View.VISIBLE
      )
      views.setViewVisibility(
        R.id.widget_calorie_water_row,
        if (size.isCompactHeight) View.GONE else View.VISIBLE
      )

      return views
    }
  }
}
