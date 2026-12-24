package app.kanha.android.data

import android.content.Context
import app.kanha.core.AppConfig
import app.kanha.core.Me
import kotlinx.serialization.json.Json

/**
 * Plain (not secret) app settings: language, the public start-up config, and a copy of the
 * account summary so the app opens offline. Tokens never go here (see [SecurePrefs]).
 */
class Settings(context: Context) {
    private val prefs = context.getSharedPreferences("kanha_settings", Context.MODE_PRIVATE)
    private val json = Json { ignoreUnknownKeys = true }

    var language: String
        get() = prefs.getString("language", "system") ?: "system"
        set(value) { prefs.edit().putString("language", value.takeIf { it in setOf("system", "en", "hi") } ?: "system").apply() }

    /**
     * The avatar's look in voice mode. "outfit_v2": when the Kanha portrait arrived everyone saw it
     * once, whatever they had picked before (as on the website, lib/avatar/config.ts).
     */
    var outfit: String
        get() = prefs.getString("outfit_v2", null)?.takeIf { it in OUTFITS } ?: OUTFITS.first()
        set(value) { prefs.edit().putString("outfit_v2", value.takeIf { it in OUTFITS } ?: OUTFITS.first()).apply() }

    var appConfig: AppConfig?
        get() = prefs.getString("app_config", null)?.let { runCatching { json.decodeFromString(AppConfig.serializer(), it) }.getOrNull() }
        set(value) { prefs.edit().putString("app_config", value?.let { json.encodeToString(AppConfig.serializer(), it) }).apply() }

    fun rememberMe(me: Me) = prefs.edit().putString("me", json.encodeToString(Me.serializer(), me)).apply()
    fun cachedMe(): Me? = prefs.getString("me", null)?.let { runCatching { json.decodeFromString(Me.serializer(), it) }.getOrNull() }
    fun forgetMe() = prefs.edit().remove("me").apply()

    private companion object {
        val OUTFITS = listOf("kanha", "royal", "divine", "pastoral")
    }
}
