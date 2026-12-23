package app.kanha.android.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.BorderStroke
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import app.kanha.android.R
import app.kanha.android.ui.theme.goldText
import app.kanha.core.ReplyParser
import app.kanha.core.ReplySegment

/** A verse: where it's from, what it says, and one small thing for today. */
data class VerseContent(
    val reference: String,
    val title: String,
    val moment: String = "",
    val teaching: String = "",
    val life: String = "",
    val practice: String = "",
)

fun verseContent(p: ReplySegment.Page) =
    VerseContent(ReplyParser.refLabel(p.ref), p.title, p.moment, p.teaching, p.life, p.practice)

/**
 * The verse behind a reply, as on the website (components/VerseLeaf.tsx): one quiet line under
 * Kanha's words that opens in place. It never opens by itself. [alwaysOpen] is for the daily
 * verse, which is the content itself.
 */
@Composable
fun VerseLeaf(verse: VerseContent, hi: Boolean, modifier: Modifier = Modifier, alwaysOpen: Boolean = false) {
    if (verse.title.isEmpty() && verse.teaching.isEmpty()) return // still streaming in
    var opened by rememberSaveable { mutableStateOf(false) }
    val open = alwaysOpen || opened
    val turn by animateFloatAsState(if (open) 180f else 0f, label = "chevron")
    val state = if (open) (if (hi) "खुला" else "Open") else (if (hi) "बंद" else "Closed")

    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.3f)),
    ) {
        Column {
            val head = Modifier.fillMaxWidth().heightIn(min = 56.dp)
            Row(
                (if (alwaysOpen) head else head.clickable(role = Role.Button) { opened = !opened }.semantics { stateDescription = state })
                    .padding(horizontal = 16.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(Modifier.weight(1f)) {
                    Text(verse.reference, style = MaterialTheme.typography.bodySmall, color = goldText())
                    Text(verse.title, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
                }
                if (!alwaysOpen) Icon(
                    painterResource(R.drawable.ic_chevron), contentDescription = null,
                    tint = MaterialTheme.colorScheme.outline, modifier = Modifier.size(20.dp).rotate(turn),
                )
            }
            AnimatedVisibility(open, enter = expandVertically() + fadeIn(), exit = shrinkVertically() + fadeOut()) {
                Column(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    for (part in listOf(verse.moment, verse.teaching, verse.life)) {
                        if (part.isNotEmpty()) Text(part, style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    if (verse.practice.isNotEmpty()) {
                        HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.2f))
                        Text(if (hi) "आज के लिए" else "For today", style = MaterialTheme.typography.labelLarge, color = goldText())
                        Text(verse.practice, style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface)
                    }
                }
            }
        }
    }
}
