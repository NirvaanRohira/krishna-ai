package app.kanha.android.ui.voice

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import app.kanha.core.TalkOverDetector
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Listens for someone talking while Kanha speaks. Only how loud each moment is gets used; the sound
 * itself is overwritten 50 times a second and never stored, recognised or sent. Needs the phone's
 * echo canceller, or it would mostly hear him. The recogniser needs the microphone to itself, so
 * [stop] waits until it has been let go.
 */
class TalkOver(private val scope: CoroutineScope, private val onTalking: () -> Unit) {
    val available: Boolean = runCatching { AcousticEchoCanceler.isAvailable() }.getOrDefault(false)
    private var job: Job? = null

    fun start() {
        if (!available || job?.isActive == true) return
        job = scope.launch {
            if (withContext(Dispatchers.IO) { waitForVoice() }) onTalking()
        }
    }

    suspend fun stop() {
        job?.cancelAndJoin()
        job = null
    }

    /** For leaving the screen, where nothing can wait. */
    fun cancel() {
        job?.cancel()
        job = null
    }

    /** True when someone starts talking; false if the microphone can't be used. */
    @SuppressLint("MissingPermission") // voice mode only runs once the microphone is allowed
    private fun CoroutineScope.waitForVoice(): Boolean {
        val frame = RATE * TalkOverDetector.FRAME_MS / 1000
        val least = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
        if (least <= 0) return false
        var record: AudioRecord? = null
        var canceller: AcousticEchoCanceler? = null
        try {
            record = AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(least, frame * 8))
            if (record.state != AudioRecord.STATE_INITIALIZED) return false
            canceller = AcousticEchoCanceler.create(record.audioSessionId)?.apply { enabled = true }
            record.startRecording()
            val samples = ShortArray(frame)
            val detector = TalkOverDetector()
            while (isActive) {
                val n = record.read(samples, 0, frame)
                if (n < 0) return false
                if (n > 0 && detector.hear(TalkOverDetector.level(samples, n))) return true
            }
            return false
        } catch (e: Exception) {
            return false // tapping still interrupts him
        } finally {
            runCatching { canceller?.release() }
            runCatching { record?.stop() }
            runCatching { record?.release() }
        }
    }

    private companion object {
        const val RATE = 16_000
    }
}
