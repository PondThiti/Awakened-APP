package com.awakened.liferpg

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.os.Bundle
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews

class AwakenedClockWidgetProvider : AppWidgetProvider() {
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
      val views = RemoteViews(context.packageName, R.layout.awakened_widget_clock)
      val size = WidgetSizeClass.fromOptions(options)
      val dataResult = AwakenedWidgetTheme.readDataResult(context)
      val data = (dataResult as? WidgetDataResult.Ok)?.data
      val theme = AwakenedWidgetTheme.resolve(context, data)
      val notifIntent = AwakenedWidgetTheme.routeClickIntent(
        context,
        AwakenedWidgetTheme.ROUTE_NOTIFICATIONS,
        7120
      )

      AwakenedWidgetTheme.applyCardBackground(views, R.id.widget_clock_root, theme)
      views.setOnClickPendingIntent(R.id.widget_clock_root, notifIntent)

      if (dataResult is WidgetDataResult.Error) {
        views.setViewVisibility(R.id.widget_clock_content, View.GONE)
        views.setViewVisibility(R.id.widget_clock_error, View.VISIBLE)
        AwakenedWidgetTheme.setTintedIcon(
          context,
          views,
          R.id.widget_clock_error_icon,
          R.drawable.ic_widget_clock,
          theme.error,
          22
        )
        views.setTextViewText(R.id.widget_clock_error_title, "Awakened")
        views.setTextColor(R.id.widget_clock_error_title, theme.error)
        views.setTextViewText(R.id.widget_clock_error_hint, "โหลดตารางปลุกไม่ได้ · แตะเพื่อซิงก์ใหม่")
        views.setTextColor(R.id.widget_clock_error_hint, theme.onSurfaceMuted)
        return views
      }

      views.setViewVisibility(R.id.widget_clock_content, View.VISIBLE)
      views.setViewVisibility(R.id.widget_clock_error, View.GONE)

      val th = data?.optString("lang", "th") != "en"

      // Scale live clock smoothly across Small / Medium / Large
      val clockSp = when {
        size.isCompactWidth || size.isCompactHeight -> 24f
        size.isLargeHeight -> 36f
        else -> 30f
      }
      views.setTextViewTextSize(R.id.widget_clock_time, TypedValue.COMPLEX_UNIT_SP, clockSp)
      views.setTextColor(R.id.widget_clock_time, theme.accent)

      AwakenedWidgetTheme.applyCellBackground(views, R.id.widget_clock_alarm_row, theme)

      val alarmTimeRaw = data?.optString("alarmTime", "") ?: ""
      val morningRaw = data?.optString("morningReminderTime", "") ?: ""
      val noonRaw = data?.optString("noonReminderTime", "") ?: ""
      val eveningRaw = data?.optString("eveningReminderTime", "") ?: ""

      if (data == null) {
        // Empty (not yet synced) state: still show live clock + clean sync hint
        AwakenedWidgetTheme.setTintedIcon(
          context,
          views,
          R.id.widget_clock_alarm_icon,
          R.drawable.ic_widget_clock,
          theme.onSurfaceMuted,
          13
        )
        views.setTextViewText(R.id.widget_clock_alarm_text, "เปิดแอปเพื่อตั้งเวลาปลุก")
        views.setTextColor(R.id.widget_clock_alarm_text, theme.onSurfaceMuted)
        views.setViewVisibility(R.id.widget_clock_remind_row, View.GONE)
        return views
      }

      // Alarm info (formatted in user's 12h/24h preference)
      if (alarmTimeRaw.isNotBlank()) {
        val formatted = AwakenedWidgetTheme.formatClockTime(context, alarmTimeRaw)
        AwakenedWidgetTheme.setTintedIcon(
          context,
          views,
          R.id.widget_clock_alarm_icon,
          R.drawable.ic_widget_clock,
          theme.warning,
          13
        )
        views.setTextViewText(
          R.id.widget_clock_alarm_text,
          if (th) "ปลุก $formatted" else "Alarm $formatted"
        )
        views.setTextColor(R.id.widget_clock_alarm_text, theme.warning)
      } else {
        AwakenedWidgetTheme.setTintedIcon(
          context,
          views,
          R.id.widget_clock_alarm_icon,
          R.drawable.ic_widget_clock,
          theme.onSurfaceMuted,
          13
        )
        views.setTextViewText(
          R.id.widget_clock_alarm_text,
          if (th) "ปิดนาฬิกาปลุกอยู่" else "Alarm Off"
        )
        views.setTextColor(R.id.widget_clock_alarm_text, theme.onSurfaceMuted)
      }

      // Hide secondary reminder line only when widget height is ultra-compact
      if (size.isCompactHeight) {
        views.setViewVisibility(R.id.widget_clock_remind_row, View.GONE)
        return views
      }

      views.setViewVisibility(R.id.widget_clock_remind_row, View.VISIBLE)
      val notifParts = mutableListOf<String>()
      if (morningRaw.isNotBlank()) {
        val f = AwakenedWidgetTheme.formatClockTime(context, morningRaw)
        notifParts.add(if (th) "เช้า $f" else "Morn $f")
      }
      if (noonRaw.isNotBlank()) {
        val f = AwakenedWidgetTheme.formatClockTime(context, noonRaw)
        notifParts.add(if (th) "เที่ยง $f" else "Noon $f")
      }
      if (eveningRaw.isNotBlank()) {
        val f = AwakenedWidgetTheme.formatClockTime(context, eveningRaw)
        notifParts.add(if (th) "เย็น $f" else "Eve $f")
      }

      if (notifParts.isNotEmpty()) {
        AwakenedWidgetTheme.setTintedIcon(
          context,
          views,
          R.id.widget_clock_remind_icon,
          R.drawable.ic_widget_bolt,
          theme.accent,
          12
        )
        views.setTextViewText(R.id.widget_clock_remind_text, notifParts.joinToString(" · "))
        views.setTextColor(R.id.widget_clock_remind_text, theme.onSurfaceVariant)
      } else {
        AwakenedWidgetTheme.setTintedIcon(
          context,
          views,
          R.id.widget_clock_remind_icon,
          R.drawable.ic_widget_bolt,
          theme.onSurfaceMuted,
          12
        )
        views.setTextViewText(
          R.id.widget_clock_remind_text,
          if (th) "แจ้งเตือนเควส: ปิดอยู่" else "Reminders Off"
        )
        views.setTextColor(R.id.widget_clock_remind_text, theme.onSurfaceMuted)
      }

      return views
    }
  }
}
