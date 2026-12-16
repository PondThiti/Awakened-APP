package com.awakened.liferpg

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class AwakenedWidgetProvider : AppWidgetProvider() {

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
    const val PREFS = "awakened_widget"
    const val KEY_DATA = "data"
    const val KEY_PENDING_ACTIONS = "pending_actions"

    /** Refreshes every placed instance of all 5 Awakened widgets respecting each widget's size. */
    @JvmStatic
    fun updateAll(context: Context) {
      try {
        val app = context.applicationContext
        val manager = AppWidgetManager.getInstance(app)

        // 1. All-in-One Dashboard Widget
        try {
          val ids = manager.getAppWidgetIds(ComponentName(app, AwakenedWidgetProvider::class.java))
          if (ids != null && ids.isNotEmpty()) {
            for (id in ids) {
              manager.updateAppWidget(id, buildViews(app, manager.getAppWidgetOptions(id)))
            }
          }
        } catch (_: Throwable) {}

        // 2. Quests Widget
        try {
          val ids = manager.getAppWidgetIds(ComponentName(app, AwakenedQuestsWidgetProvider::class.java))
          if (ids != null && ids.isNotEmpty()) {
            for (id in ids) {
              manager.updateAppWidget(
                id,
                AwakenedQuestsWidgetProvider.buildViews(app, manager.getAppWidgetOptions(id))
              )
            }
          }
        } catch (_: Throwable) {}

        // 3. Clock & Alarm Widget
        try {
          val ids = manager.getAppWidgetIds(ComponentName(app, AwakenedClockWidgetProvider::class.java))
          if (ids != null && ids.isNotEmpty()) {
            for (id in ids) {
              manager.updateAppWidget(
                id,
                AwakenedClockWidgetProvider.buildViews(app, manager.getAppWidgetOptions(id))
              )
            }
          }
        } catch (_: Throwable) {}

        // 4. Calorie Summary Widget
        try {
          val ids = manager.getAppWidgetIds(ComponentName(app, AwakenedCalorieWidgetProvider::class.java))
          if (ids != null && ids.isNotEmpty()) {
            for (id in ids) {
              manager.updateAppWidget(
                id,
                AwakenedCalorieWidgetProvider.buildViews(app, manager.getAppWidgetOptions(id))
              )
            }
          }
        } catch (_: Throwable) {}

        // 5. Trophy Room Widget
        try {
          val ids = manager.getAppWidgetIds(ComponentName(app, AwakenedTrophyWidgetProvider::class.java))
          if (ids != null && ids.isNotEmpty()) {
            for (id in ids) {
              manager.updateAppWidget(
                id,
                AwakenedTrophyWidgetProvider.buildViews(app, manager.getAppWidgetOptions(id))
              )
            }
          }
        } catch (_: Throwable) {}

        // 6. Companion 2x2 Widget
        try {
          val ids = manager.getAppWidgetIds(ComponentName(app, AwakenedCompanionSmallWidgetProvider::class.java))
          if (ids != null && ids.isNotEmpty()) {
            for (id in ids) {
              manager.updateAppWidget(
                id,
                AwakenedCompanionSmallWidgetProvider.buildViews(app, manager.getAppWidgetOptions(id))
              )
            }
          }
        } catch (_: Throwable) {}

        // 7. Companion 4x2 Banner Widget
        try {
          val ids = manager.getAppWidgetIds(ComponentName(app, AwakenedCompanionWideWidgetProvider::class.java))
          if (ids != null && ids.isNotEmpty()) {
            for (id in ids) {
              manager.updateAppWidget(
                id,
                AwakenedCompanionWideWidgetProvider.buildViews(app, manager.getAppWidgetOptions(id))
              )
            }
          }
        } catch (_: Throwable) {}
      } catch (_: Throwable) {
      }
    }

    fun todayKey(): String =
      SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

    fun clickIntent(
      context: Context,
      route: String = AwakenedWidgetTheme.ROUTE_HOME,
      requestCode: Int = 7100
    ): PendingIntent = AwakenedWidgetTheme.routeClickIntent(context, route, requestCode)

    fun readData(context: Context): JSONObject? {
      return when (val result = AwakenedWidgetTheme.readDataResult(context)) {
        is WidgetDataResult.Ok -> result.data
        else -> null
      }
    }

    fun buildViews(context: Context, options: Bundle? = null): RemoteViews {
      val views = RemoteViews(context.packageName, R.layout.awakened_widget)
      val size = WidgetSizeClass.fromOptions(options)
      val dataResult = AwakenedWidgetTheme.readDataResult(context)
      val data = (dataResult as? WidgetDataResult.Ok)?.data
      val theme = AwakenedWidgetTheme.resolve(context, data)

      AwakenedWidgetTheme.applyDynamicCardBackground(
        context, views, R.id.widget_bg_layer, R.id.widget_root, theme, size, 280, 140
      )
      views.setOnClickPendingIntent(
        R.id.widget_root,
        clickIntent(context, AwakenedWidgetTheme.ROUTE_HOME, 7100)
      )

      if (data == null) {
        val isError = dataResult is WidgetDataResult.Error
        val l10n = AwakenedL10n.localizedContext(context)
        views.setViewVisibility(R.id.widget_content, View.GONE)
        views.setViewVisibility(R.id.widget_empty, View.VISIBLE)
        AwakenedWidgetTheme.setTintedIcon(
          context,
          views,
          R.id.widget_empty_icon,
          R.drawable.ic_widget_bolt,
          if (isError) theme.error else theme.accent,
          24
        )
        views.setTextViewText(R.id.widget_empty_title, l10n.getString(R.string.widget_default_brand))
        views.setTextColor(R.id.widget_empty_title, if (isError) theme.error else theme.onSurface)
        views.setTextViewText(
          R.id.widget_empty_hint,
          l10n.getString(if (isError) R.string.widget_error_sync_hint else R.string.widget_empty_sync_hint)
        )
        views.setTextColor(R.id.widget_empty_hint, theme.onSurfaceMuted)
        return views
      }

      views.setViewVisibility(R.id.widget_content, View.VISIBLE)
      views.setViewVisibility(R.id.widget_empty, View.GONE)

      val lang = AwakenedL10n.resolveLang(context, data.optString("lang", ""))
      val l10n = AwakenedL10n.localizedContext(context, lang)
      val fresh = data.optString("dayKey", "") == todayKey()

      val name = data.optString("name", "").ifBlank { "Awakened" }
      val rankId = data.optString("rankId", "")
      val level = data.optInt("level", 1)
      val xpPct = data.optDouble("xpPct", 0.0).let { if (it.isNaN()) 0.0 else it }
        .coerceIn(0.0, 100.0).toInt()
      val restDay = data.optBoolean("restDay", false)
      val streak = data.optInt("streak", 0)
      val xpEarnedToday = if (fresh) data.optInt("xpEarnedToday", 0) else 0

      val questsDone = if (fresh) data.optInt("questsDone", 0) else 0
      val questsTotal = data.optInt("questsTotal", 0)
      val kcal = if (fresh) data.optInt("kcal", 0) else 0
      val trophies = data.optInt("trophiesDone", 0)
      val alarmTimeRaw = data.optString("alarmTime", "")
      val alarmTimeFormatted = if (alarmTimeRaw.isNotBlank()) {
        AwakenedWidgetTheme.formatClockTime(context, alarmTimeRaw)
      } else {
        ""
      }

      // Header text & badge
      views.setTextViewText(R.id.widget_name, name)
      views.setTextColor(R.id.widget_name, theme.onSurface)
      val rankLabel = if (rankId.isBlank()) "" else "Rank $rankId · "
      views.setTextViewText(R.id.widget_rank, "${rankLabel}Lv.$level")
      views.setTextColor(R.id.widget_rank, theme.accent)

      AwakenedWidgetTheme.applyCellBackground(views, R.id.widget_xp_pct_badge, theme)
      views.setTextViewText(R.id.widget_xp_pct_badge, "$xpPct% XP")
      views.setTextColor(R.id.widget_xp_pct_badge, theme.accent)
      views.setViewVisibility(
        R.id.widget_xp_pct_badge,
        if (size.isCompactWidth) View.GONE else View.VISIBLE
      )

      // Custom-accent XP progress bar
      val xpBarBmp = AwakenedWidgetTheme.createProgressBitmap(
        context = context,
        percent = xpPct,
        trackColor = theme.progressTrack,
        fillColor = theme.progressFill,
        borderColor = theme.cellBorder,
        widthDp = if (size.isCompactWidth) 180 else 260,
        heightDp = 8
      )
      views.setImageViewBitmap(R.id.widget_xp_bar, xpBarBmp)

      // Avatar with InkCard theme ring
      var avatarSet = false
      try {
        val src = AwakenedImages.loadAvatar(data.optString("avatarPath", ""), 144)
        if (src != null) {
          val ringed = AwakenedWidgetTheme.createRingedAvatar(
            src,
            ringColor = theme.cardBorder,
            bgColor = theme.cellBg,
            sizePx = 144
          )
          views.setImageViewBitmap(R.id.widget_avatar, ringed)
          avatarSet = true
        }
      } catch (_: Throwable) {
      }
      if (!avatarSet) {
        val mood = AwakenedCharacters.resolveQuestMood(restDay, questsDone, questsTotal)
        val charBmp = AwakenedCharacters.renderBitmap(
          context,
          theme.characterId,
          mood,
          rankId.ifBlank { "E" },
          144,
          theme.primaryContainer,
          theme.cardBorder
        )
        if (charBmp != null) {
          views.setImageViewBitmap(R.id.widget_avatar, charBmp)
        } else {
          views.setImageViewResource(R.id.widget_avatar, R.mipmap.ic_launcher_round)
        }
      }

      // Apply cell surfaces & deep-link click targets per tile
      AwakenedWidgetTheme.applyCellBackground(views, R.id.widget_cell_quests, theme)
      AwakenedWidgetTheme.applyCellBackground(views, R.id.widget_cell_clock, theme)
      AwakenedWidgetTheme.applyCellBackground(views, R.id.widget_cell_kcal, theme)
      AwakenedWidgetTheme.applyCellBackground(views, R.id.widget_cell_trophy, theme)

      views.setOnClickPendingIntent(
        R.id.widget_header_row,
        clickIntent(context, AwakenedWidgetTheme.ROUTE_HOME, 7100)
      )
      views.setOnClickPendingIntent(
        R.id.widget_cell_quests,
        clickIntent(context, AwakenedWidgetTheme.ROUTE_TRAIN, 7101)
      )
      views.setOnClickPendingIntent(
        R.id.widget_cell_clock,
        clickIntent(context, AwakenedWidgetTheme.ROUTE_NOTIFICATIONS, 7102)
      )
      views.setOnClickPendingIntent(
        R.id.widget_cell_kcal,
        clickIntent(context, AwakenedWidgetTheme.ROUTE_TRACK, 7103)
      )
      views.setOnClickPendingIntent(
        R.id.widget_cell_trophy,
        clickIntent(context, AwakenedWidgetTheme.ROUTE_TROPHIES, 7104)
      )

      // Responsive tile visibility: compact width shows top 2 primary tiles (Quests + Clock) cleanly
      val showSecondaryTiles = !size.isCompactWidth
      views.setViewVisibility(R.id.widget_cell_kcal, if (showSecondaryTiles) View.VISIBLE else View.GONE)
      views.setViewVisibility(R.id.widget_cell_trophy, if (showSecondaryTiles) View.VISIBLE else View.GONE)

      // Hide tiny icons only when ultra-compact height to keep Thai labels completely unclipped
      val iconVis = if (size.isCompactHeight) View.GONE else View.VISIBLE
      views.setViewVisibility(R.id.widget_quests_icon, iconVis)
      views.setViewVisibility(R.id.widget_clock_icon, iconVis)
      views.setViewVisibility(R.id.widget_kcal_icon, iconVis)
      views.setViewVisibility(R.id.widget_trophy_icon, iconVis)

      // Labels
      views.setTextViewText(R.id.widget_quests_label, l10n.getString(R.string.widget_label_quests))
      views.setTextViewText(
        R.id.widget_clock_label,
        if (alarmTimeFormatted.isNotBlank()) l10n.getString(R.string.widget_label_alarm_time, alarmTimeFormatted)
        else l10n.getString(R.string.widget_label_clock)
      )
      views.setTextViewText(R.id.widget_kcal_label, l10n.getString(R.string.widget_label_calories))
      views.setTextViewText(R.id.widget_trophy_label, l10n.getString(R.string.widget_label_trophies))

      views.setTextColor(R.id.widget_quests_label, theme.onSurfaceMuted)
      views.setTextColor(R.id.widget_clock_label, theme.onSurfaceMuted)
      views.setTextColor(R.id.widget_kcal_label, theme.onSurfaceMuted)
      views.setTextColor(R.id.widget_trophy_label, theme.onSurfaceMuted)

      // 1. Quests value + tinted icon
      val complete = questsTotal > 0 && questsDone >= questsTotal
      val questColor = when {
        complete -> theme.success
        restDay -> theme.onSurfaceMuted
        else -> theme.onSurface
      }
      if (restDay) {
        val restText = if (questsTotal > 0) {
          l10n.getString(R.string.widget_rest_progress, questsDone, questsTotal)
        } else {
          l10n.getString(R.string.widget_rest_day)
        }
        views.setTextViewText(R.id.widget_quests_value, restText)
      } else {
        views.setTextViewText(R.id.widget_quests_value, "$questsDone/$questsTotal")
      }
      views.setTextColor(R.id.widget_quests_value, questColor)
      AwakenedWidgetTheme.setTintedIcon(
        context,
        views,
        R.id.widget_quests_icon,
        if (complete) R.drawable.ic_widget_check else R.drawable.ic_widget_quest,
        if (complete) theme.success else theme.accent,
        14
      )

      // 2. Clock value + tinted icon
      views.setTextColor(R.id.widget_clock_value, theme.accent)
      AwakenedWidgetTheme.setTintedIcon(
        context,
        views,
        R.id.widget_clock_icon,
        R.drawable.ic_widget_clock,
        theme.accent,
        14
      )

      // 3. Calories value + tinted icon
      views.setTextViewText(R.id.widget_kcal_value, kcal.toString())
      views.setTextColor(R.id.widget_kcal_value, theme.warning)
      AwakenedWidgetTheme.setTintedIcon(
        context,
        views,
        R.id.widget_kcal_icon,
        R.drawable.ic_widget_fire,
        theme.warning,
        14
      )

      // 4. Trophies value + tinted icon
      views.setTextViewText(R.id.widget_trophy_value, "$trophies")
      views.setTextColor(R.id.widget_trophy_value, theme.success)
      AwakenedWidgetTheme.setTintedIcon(
        context,
        views,
        R.id.widget_trophy_icon,
        R.drawable.ic_widget_trophy,
        theme.tierGold,
        14
      )

      // Extra footer shown when widget is resized Large (tall)
      if (size.isLargeHeight) {
        val footer = l10n.getString(R.string.widget_footer_summary, streak, xpEarnedToday)
        views.setTextViewText(R.id.widget_footer_summary, footer)
        views.setTextColor(R.id.widget_footer_summary, theme.onSurfaceVariant)
        views.setViewVisibility(R.id.widget_footer_summary, View.VISIBLE)
      } else {
        views.setViewVisibility(R.id.widget_footer_summary, View.GONE)
      }

      return views
    }
  }
}
