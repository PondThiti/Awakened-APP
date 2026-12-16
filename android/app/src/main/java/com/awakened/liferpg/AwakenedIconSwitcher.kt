package com.awakened.liferpg

import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import java.util.Locale

/**
 * Safe, idempotent Android launcher icon switcher using <activity-alias> entries
 * pointing to MainActivity.
 *
 * Safety Guarantees:
 * - MainActivity itself is NEVER disabled, so home widgets, deep links, alarms,
 *   and notifications always continue opening the app cleanly.
 * - Target alias is ALWAYS enabled BEFORE disabling any previous alias (using DONT_KILL_APP),
 *   preventing zero-icon states, crashes, or duplicate launcher icons.
 * - Strictly idempotent: skips PackageManager writes when the target alias is already sole active.
 * - Driven strictly by companion characterId (never by customAccentColor).
 */
object AwakenedIconSwitcher {

  private data class AliasDef(
    val charId: String,
    val className: String,
    val enabledByDefault: Boolean
  )

  private val ALIASES = listOf(
    AliasDef("inky", "com.awakened.liferpg.LauncherInky", enabledByDefault = true),
    AliasDef("mochi", "com.awakened.liferpg.LauncherMochi", enabledByDefault = false),
    AliasDef("sprout", "com.awakened.liferpg.LauncherSprout", enabledByDefault = false),
    AliasDef("nyx", "com.awakened.liferpg.LauncherNyx", enabledByDefault = false),
    AliasDef("volt", "com.awakened.liferpg.LauncherVolt", enabledByDefault = false),
    AliasDef("ember", "com.awakened.liferpg.LauncherEmber", enabledByDefault = false)
  )

  private fun isEffectivelyEnabled(
    pm: PackageManager,
    component: ComponentName,
    enabledByDefault: Boolean
  ): Boolean {
    return when (pm.getComponentEnabledSetting(component)) {
      PackageManager.COMPONENT_ENABLED_STATE_ENABLED -> true
      PackageManager.COMPONENT_ENABLED_STATE_DISABLED -> false
      else -> enabledByDefault
    }
  }

  fun applyCharacterIcon(context: Context, rawCharacterId: String?): Boolean {
    return try {
      val targetId = AwakenedCharacters.normalizeId(rawCharacterId).lowercase(Locale.US)
      val appCtx = context.applicationContext
      val pm = appCtx.packageManager
      val pkg = appCtx.packageName

      val targetAlias = ALIASES.firstOrNull { it.charId == targetId } ?: ALIASES.first()
      val targetComp = ComponentName(pkg, targetAlias.className)

      val targetAlreadyEnabled = isEffectivelyEnabled(pm, targetComp, targetAlias.enabledByDefault)
      val othersToDisable = ALIASES.filter { it.charId != targetAlias.charId }.filter { alias ->
        isEffectivelyEnabled(pm, ComponentName(pkg, alias.className), alias.enabledByDefault)
      }

      // Already sole active icon — skip PackageManager write completely
      if (targetAlreadyEnabled && othersToDisable.isEmpty()) {
        return false
      }

      // Step 1: Enable target alias FIRST so there is never a zero-launcher moment
      if (!targetAlreadyEnabled) {
        pm.setComponentEnabledSetting(
          targetComp,
          PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
          PackageManager.DONT_KILL_APP
        )
      }

      // Step 2: Disable all other active aliases so no duplicate launcher icons appear
      for (other in othersToDisable) {
        pm.setComponentEnabledSetting(
          ComponentName(pkg, other.className),
          PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
          PackageManager.DONT_KILL_APP
        )
      }

      true
    } catch (_: Throwable) {
      false
    }
  }

  fun getActiveCharacterIcon(context: Context): String {
    return try {
      val appCtx = context.applicationContext
      val pm = appCtx.packageManager
      val pkg = appCtx.packageName
      for (alias in ALIASES) {
        if (isEffectivelyEnabled(pm, ComponentName(pkg, alias.className), alias.enabledByDefault)) {
          return alias.charId
        }
      }
      "inky"
    } catch (_: Throwable) {
      "inky"
    }
  }
}
