package com.awakened.liferpg

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject

class AwakenedQuestsWidgetProvider : AppWidgetProvider() {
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

  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)
    if (intent.action == ACTION_COMPLETE_QUEST) {
      val index = intent.getIntExtra(EXTRA_QUEST_INDEX, -1)
      if (index >= 0) {
        handleCompleteQuestFromWidget(context, index)
      }
    }
  }

  companion object {
    const val ACTION_COMPLETE_QUEST = "com.awakened.liferpg.action.COMPLETE_QUEST"
    const val EXTRA_QUEST_INDEX = "quest_index"

    private fun completeQuestPendingIntent(context: Context, index: Int): PendingIntent {
      val intent = Intent(context, AwakenedQuestsWidgetProvider::class.java).apply {
        action = ACTION_COMPLETE_QUEST
        putExtra(EXTRA_QUEST_INDEX, index)
      }
      return PendingIntent.getBroadcast(
        context,
        7400 + index,
        intent,
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
      )
    }

    private fun handleCompleteQuestFromWidget(context: Context, index: Int) {
      try {
        val prefs = context.getSharedPreferences(AwakenedWidgetProvider.PREFS, Context.MODE_PRIVATE)
        val raw = prefs.getString(AwakenedWidgetProvider.KEY_DATA, null) ?: return
        val data = JSONObject(raw)
        val questList = data.optJSONArray("questList") ?: return
        if (index < 0 || index >= questList.length()) return

        val q = questList.optJSONObject(index) ?: return
        if (q.optBoolean("done", false)) return
        // Only genuinely manual quests may be completed directly from the widget;
        // log-backed quests (water, food, workout, focus, journal, mood, etc.) must complete from real records.
        if (!q.optBoolean("isManual", false)) return

        val target = q.optInt("target", 1).coerceAtLeast(1)
        val rewardXp = q.optInt("rewardXp", 15)
        q.put("done", true)
        q.put("status", "completed")
        q.put("progress", target)

        var newDone = 0
        for (i in 0 until questList.length()) {
          if (questList.optJSONObject(i)?.optBoolean("done", false) == true) {
            newDone += 1
          }
        }
        val total = data.optInt("questsTotal", questList.length())
        data.put("questsDone", newDone)

        val bonusXp = if (total > 0 && newDone >= total) 30 else 0
        val prevXpToday = data.optInt("xpEarnedToday", 0)
        data.put("xpEarnedToday", prevXpToday + rewardXp + bonusXp)

        val pendingRaw = prefs.getString(AwakenedWidgetProvider.KEY_PENDING_ACTIONS, "[]") ?: "[]"
        val pendingArr = try { JSONArray(pendingRaw) } catch (_: Throwable) { JSONArray() }
        val actionObj = JSONObject().apply {
          put("type", "complete_quest")
          put("questId", q.optInt("id", index + 1))
          put("templateId", q.optString("templateId", ""))
          put("occurredAt", System.currentTimeMillis())
        }
        pendingArr.put(actionObj)

        prefs.edit()
          .putString(AwakenedWidgetProvider.KEY_DATA, data.toString())
          .putString(AwakenedWidgetProvider.KEY_PENDING_ACTIONS, pendingArr.toString())
          .apply()

        AwakenedWidgetProvider.updateAll(context)
        AwakenedNativeModule.notifyWidgetAction()
      } catch (_: Throwable) {
      }
    }

    fun buildViews(context: Context, options: Bundle? = null): RemoteViews {
      val views = RemoteViews(context.packageName, R.layout.awakened_widget_quests)
      val size = WidgetSizeClass.fromOptions(options)
      val dataResult = AwakenedWidgetTheme.readDataResult(context)
      val data = (dataResult as? WidgetDataResult.Ok)?.data
      val theme = AwakenedWidgetTheme.resolve(context, data)
      val trainIntent = AwakenedWidgetTheme.routeClickIntent(context, AwakenedWidgetTheme.ROUTE_TRAIN, 7110)

      AwakenedWidgetTheme.applyDynamicCardBackground(
        context, views, R.id.widget_bg_layer, R.id.widget_quests_root, theme, size, 280, 160
      )
      views.setOnClickPendingIntent(R.id.widget_quests_root, trainIntent)

      if (data == null) {
        val isError = dataResult is WidgetDataResult.Error
        val l10n = AwakenedL10n.localizedContext(context)
        views.setViewVisibility(R.id.widget_quests_content, View.GONE)
        views.setViewVisibility(R.id.widget_quests_empty, View.VISIBLE)
        AwakenedWidgetTheme.setTintedIcon(
          context,
          views,
          R.id.widget_quests_empty_icon,
          R.drawable.ic_widget_quest,
          if (isError) theme.error else theme.accent,
          22
        )
        views.setTextViewText(R.id.widget_quests_empty_title, l10n.getString(R.string.widget_quests_empty_title))
        views.setTextColor(
          R.id.widget_quests_empty_title,
          if (isError) theme.error else theme.onSurface
        )
        views.setTextViewText(
          R.id.widget_quests_empty_hint,
          l10n.getString(if (isError) R.string.widget_quests_error_hint else R.string.widget_quests_empty_sync)
        )
        views.setTextColor(R.id.widget_quests_empty_hint, theme.onSurfaceMuted)
        return views
      }

      views.setViewVisibility(R.id.widget_quests_content, View.VISIBLE)
      views.setViewVisibility(R.id.widget_quests_empty, View.GONE)

      val lang = AwakenedL10n.resolveLang(context, data.optString("lang", ""))
      val l10n = AwakenedL10n.localizedContext(context, lang)
      val fresh = data.optString("dayKey", "") == AwakenedWidgetProvider.todayKey()
      val restDay = data.optBoolean("restDay", false)
      val hideWhenLocked = data.optBoolean("hideQuestsWhenLocked", false)
      val questsDone = if (fresh) data.optInt("questsDone", 0) else 0
      val questsTotal = data.optInt("questsTotal", 0)
      val xpEarnedToday = if (fresh) data.optInt("xpEarnedToday", 0) else 0

      AwakenedWidgetTheme.setTintedIcon(
        context,
        views,
        R.id.widget_quests_header_icon,
        if (hideWhenLocked) R.drawable.ic_widget_lock else R.drawable.ic_widget_quest,
        theme.accent,
        16
      )
      views.setTextViewText(R.id.widget_quests_header, l10n.getString(R.string.widget_quests_header))
      views.setTextColor(R.id.widget_quests_header, theme.onSurface)

      AwakenedWidgetTheme.applyCellBackground(views, R.id.widget_quests_badge, theme)
      val allDone = questsTotal > 0 && questsDone >= questsTotal

      if (restDay) {
        val badgeText = if (questsTotal > 0) {
          if (size.isCompactWidth) "$questsDone/$questsTotal"
          else l10n.getString(R.string.widget_rest_badge_progress, questsDone, questsTotal)
        } else {
          l10n.getString(R.string.widget_rest_day)
        }
        views.setTextViewText(R.id.widget_quests_badge, badgeText)
        views.setTextColor(R.id.widget_quests_badge, if (allDone) theme.success else theme.onSurfaceMuted)
      } else {
        views.setTextViewText(R.id.widget_quests_badge, "$questsDone/$questsTotal")
        views.setTextColor(R.id.widget_quests_badge, if (allDone) theme.success else theme.accent)
      }

      val questList = data.optJSONArray("questList") ?: JSONArray()
      val itemIds = intArrayOf(
        R.id.quest_item_1,
        R.id.quest_item_2,
        R.id.quest_item_3,
        R.id.quest_item_4,
        R.id.quest_item_5
      )
      val textIds = intArrayOf(
        R.id.quest_text_1,
        R.id.quest_text_2,
        R.id.quest_text_3,
        R.id.quest_text_4,
        R.id.quest_text_5
      )
      val iconIds = intArrayOf(
        R.id.quest_icon_1,
        R.id.quest_icon_2,
        R.id.quest_icon_3,
        R.id.quest_icon_4,
        R.id.quest_icon_5
      )

      if (hideWhenLocked) {
        views.setViewVisibility(R.id.quest_list_container, View.GONE)
        views.setViewVisibility(R.id.quest_rest_hint, View.VISIBLE)
        views.setTextColor(R.id.quest_rest_hint, theme.onSurfaceMuted)
        views.setTextViewText(
          R.id.quest_rest_hint,
          l10n.getString(R.string.widget_quests_hidden_locked, questsDone, questsTotal)
        )
        return views
      }

      if (questList.length() == 0) {
        views.setViewVisibility(R.id.quest_list_container, View.GONE)
        views.setViewVisibility(R.id.quest_rest_hint, View.VISIBLE)
        views.setTextColor(R.id.quest_rest_hint, theme.onSurfaceMuted)
        views.setTextViewText(
          R.id.quest_rest_hint,
          l10n.getString(R.string.widget_quests_load_hint)
        )
        return views
      }

      // Show hint banner if all quests are completed OR on rest day
      if (allDone) {
        views.setViewVisibility(R.id.quest_rest_hint, View.VISIBLE)
        views.setTextColor(R.id.quest_rest_hint, theme.success)
        views.setTextViewText(
          R.id.quest_rest_hint,
          if (xpEarnedToday > 0) l10n.getString(R.string.widget_quests_all_done_xp, xpEarnedToday)
          else l10n.getString(R.string.widget_quests_all_done)
        )
      } else if (restDay && !size.isCompactHeight) {
        views.setViewVisibility(R.id.quest_rest_hint, View.VISIBLE)
        views.setTextColor(R.id.quest_rest_hint, theme.onSurfaceMuted)
        views.setTextViewText(
          R.id.quest_rest_hint,
          l10n.getString(R.string.widget_quests_rest_hint)
        )
      } else {
        views.setViewVisibility(R.id.quest_rest_hint, View.GONE)
      }

      // Adapt visible quest rows cleanly to Small / Medium / Large widget heights
      val maxVisibleRows = when {
        size.isCompactHeight -> 2
        size.isLargeHeight -> 5
        else -> 4
      }

      views.setViewVisibility(R.id.quest_list_container, View.VISIBLE)
      for (i in 0 until 5) {
        if (i < maxVisibleRows && i < questList.length()) {
          val q = questList.getJSONObject(i)
          val title = q.optString("title", "")
          val done = q.optBoolean("done", false)
          val rewardXp = q.optInt("rewardXp", 0)
          val displayTitle = if (rewardXp > 0 && !size.isCompactWidth) {
            "$title (+${rewardXp} XP)"
          } else {
            title
          }

          views.setViewVisibility(itemIds[i], View.VISIBLE)
          views.setTextViewText(textIds[i], displayTitle)
          views.setTextColor(textIds[i], if (done) theme.onSurfaceMuted else theme.onSurface)
          AwakenedWidgetTheme.setTintedIcon(
            context,
            views,
            iconIds[i],
            if (done) R.drawable.ic_widget_check else R.drawable.ic_widget_star,
            if (done) theme.success else theme.accent,
            14
          )
          val isManual = q.optBoolean("isManual", false)
          val logRoute = q.optString("logRoute", AwakenedWidgetTheme.ROUTE_HOME)
          if (done) {
            views.setOnClickPendingIntent(itemIds[i], trainIntent)
          } else if (isManual) {
            views.setOnClickPendingIntent(itemIds[i], completeQuestPendingIntent(context, i))
          } else {
            views.setOnClickPendingIntent(
              itemIds[i],
              AwakenedWidgetTheme.routeClickIntent(context, logRoute, 7420 + i)
            )
          }
        } else {
          views.setViewVisibility(itemIds[i], View.GONE)
        }
      }

      return views
    }
  }
}
