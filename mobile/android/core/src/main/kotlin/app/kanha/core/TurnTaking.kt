package app.kanha.core

import kotlin.math.log10
import kotlin.math.max
import kotlin.math.sqrt

/** When a spoken turn is over. The same rules as the website's lib/voice/turns.ts. */
object TurnTaking {
    // Words that nobody ends a thought on, in English, Hinglish and Hindi.
    private val UNFINISHED = (
        "and but because so or if when that the a an to of with my is was i um uh umm uhh hmm er like " +
            "aur lekin magar par kyunki kyonki ki ke ka agar toh jab matlab ya mera meri mere " +
            "और लेकिन मगर पर क्योंकि कि के का की अगर तो जब मतलब या मेरा मेरी मेरे"
        ).split(" ").toSet()
    private val WORD = Regex("[\\p{L}\\p{M}\\p{N}']+")

    /** True when the last word shows there is more to come ("…because"). */
    fun isUnfinished(text: String): Boolean =
        WORD.findAll(text.lowercase()).lastOrNull()?.value in UNFINISHED
}

/**
 * Notices someone talking over Kanha, from how loud the microphone is while he speaks. His own voice
 * still leaks in, even through the phone's echo canceller, so it first learns how loud that gets and
 * then waits for something clearly louder that lasts. A cough or a door is too short to count; a
 * phone with a poor canceller learns a high level and simply never fires (tapping always works).
 */
class TalkOverDetector {
    private var frames = 0
    private var echoPeak = SILENCE_DB
    private val loud = ArrayDeque<Boolean>()

    /** One [FRAME_MS] frame, in dBFS. True once when someone has started talking. */
    fun hear(db: Double): Boolean {
        frames++
        if (frames <= LEARN_FRAMES) {
            echoPeak = max(echoPeak, db)
            return false
        }
        val isLoud = db > max(echoPeak + ABOVE_ECHO_DB, QUIETEST_SPEECH_DB)
        if (!isLoud) echoPeak = max(db, echoPeak - DECAY_DB)
        loud.addLast(isLoud)
        if (loud.size > WINDOW) loud.removeFirst()
        if (loud.count { it } < NEEDED) return false
        reset()
        return true
    }

    fun reset() {
        frames = 0
        echoPeak = SILENCE_DB
        loud.clear()
    }

    companion object {
        const val FRAME_MS = 20
        /** The first 1.2 s (starting the sound takes some of it), to learn his level. */
        const val LEARN_FRAMES = 60
        private const val SILENCE_DB = -90.0
        private const val ABOVE_ECHO_DB = 9.0
        private const val QUIETEST_SPEECH_DB = -40.0
        private const val DECAY_DB = 0.02
        /** 300 ms of loud sound within 400 ms. */
        private const val WINDOW = 20
        private const val NEEDED = 15

        /** Loudness of 16-bit samples, in dBFS (0 is the loudest possible). */
        fun level(samples: ShortArray, count: Int): Double {
            if (count <= 0) return SILENCE_DB
            var sum = 0.0
            for (i in 0 until count) sum += samples[i].toDouble() * samples[i]
            val rms = sqrt(sum / count) / Short.MAX_VALUE
            return if (rms <= 0.0) SILENCE_DB else max(SILENCE_DB, 20 * log10(rms))
        }
    }
}
