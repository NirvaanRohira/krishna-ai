package app.kanha.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TurnTakingTest {
    @Test fun `a trailing connector means there is more to come, in three ways of writing`() {
        for (t in listOf("I left because", "main gaya tha lekin", "मैं गया था लेकिन", "I feel, um", "It was my")) assertTrue(t, TurnTaking.isUnfinished(t))
        for (t in listOf("I left.", "main thak gaya hoon", "मैं थक गया हूँ", "yes", "")) assertFalse(t, TurnTaking.isUnfinished(t))
    }

    private fun TalkOverDetector.feed(n: Int, db: (Int) -> Double): Int? = (0 until n).firstOrNull { hear(db(it)) }

    /** His voice leaking in: uneven, as speech is. */
    private val echo = { i: Int -> if (i % 9 < 5) -42.0 else -55.0 }

    @Test fun `his own voice never sets it off`() {
        assertEquals(null, TalkOverDetector().feed(3000, echo))
    }

    @Test fun `someone talking over him does, in about a third of a second`() {
        val d = TalkOverDetector()
        d.feed(100, echo)
        val at = d.feed(100) { -24.0 }!!
        assertTrue("$at frames", at * TalkOverDetector.FRAME_MS in 250..400)
    }

    @Test fun `a cough or a bang is too short`() {
        val d = TalkOverDetector()
        d.feed(100, echo)
        assertEquals(null, d.feed(200) { if (it < 8) -10.0 else echo(it) })
    }

    @Test fun `a quiet murmur in a silent room is not someone talking`() {
        assertEquals(null, TalkOverDetector().feed(500) { if (it < 60) -80.0 else -50.0 })
    }

    @Test fun `with a poor echo canceller it stays silent instead of interrupting him`() {
        assertEquals(null, TalkOverDetector().feed(1500) { if (it % 9 < 5) -20.0 else -30.0 })
    }

    @Test fun `it starts afresh after firing`() {
        val d = TalkOverDetector()
        d.feed(100, echo)
        d.feed(100) { -24.0 }
        assertFalse(d.hear(-24.0))
    }

    @Test fun `loudness in dBFS`() {
        assertEquals(0.0, TalkOverDetector.level(ShortArray(320) { Short.MAX_VALUE }, 320), 0.01)
        assertEquals(-20.0, TalkOverDetector.level(ShortArray(320) { 3277 }, 320), 0.1)
        assertEquals(-90.0, TalkOverDetector.level(ShortArray(320), 320), 0.0)
        assertEquals(-90.0, TalkOverDetector.level(ShortArray(0), 0), 0.0)
    }
}
