package com.awakened.liferpg

import android.content.Context
import android.content.res.Configuration
import android.os.Build
import android.os.LocaleList
import androidx.annotation.StringRes
import org.json.JSONObject
import java.util.Locale

/**
 * Resolves localized Android string resources matching the user's selected in-app language
 * ("th" or "en") across widgets, alarm UI, notification channels, and biometric prompts.
 */
object AwakenedL10n {

  fun resolveLang(context: Context, explicitLang: String? = null): String {
    val clean = explicitLang?.trim()?.lowercase(Locale.US)
    if (clean == "th" || clean == "en") return clean

    try {
      val raw = context.getSharedPreferences(AwakenedWidgetProvider.PREFS, Context.MODE_PRIVATE)
        .getString(AwakenedWidgetProvider.KEY_DATA, null)
      if (!raw.isNullOrBlank()) {
        val saved = JSONObject(raw).optString("lang", "").trim().lowercase(Locale.US)
        if (saved == "th" || saved == "en") return saved
      }
    } catch (_: Throwable) {
    }

    val sysLang = Locale.getDefault().language.lowercase(Locale.US)
    return if (sysLang == "th") "th" else "en"
  }

  fun localizedContext(context: Context, lang: String? = null): Context {
    val resolved = resolveLang(context, lang)
    return try {
      val locale = Locale(resolved)
      val config = Configuration(context.resources.configuration)
      if (Build.VERSION.SDK_INT >= 24) {
        config.setLocales(LocaleList(locale))
      } else {
        @Suppress("DEPRECATION")
        config.setLocale(locale)
      }
      context.createConfigurationContext(config)
    } catch (_: Throwable) {
      context
    }
  }

  fun getString(context: Context, @StringRes resId: Int, lang: String? = null): String {
    return try {
      localizedContext(context, lang).getString(resId)
    } catch (_: Throwable) {
      context.getString(resId)
    }
  }

  fun getString(
    context: Context,
    @StringRes resId: Int,
    lang: String?,
    vararg formatArgs: Any
  ): String {
    return try {
      localizedContext(context, lang).getString(resId, *formatArgs)
    } catch (_: Throwable) {
      context.getString(resId, *formatArgs)
    }
  }
}
