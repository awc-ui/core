package dev.awc.nativeui

import androidx.compose.runtime.*

/** Observes already-committed containment emissions. List owner coordination stays direct;
 * cancellation/propagation flags affect observer delivery, not existing component state transitions. */
@Composable
internal fun rememberContainmentEventSink(tag: String, p: Props, legacy: EventSink): EventSink {
    val action = LocalAWCAction.current
    val target = LocalAWCActionTarget.current
    val generatedID = remember { java.util.UUID.randomUUID().toString() }
    val targetID = target?.id ?: p.str("id").ifEmpty { generatedID }
    val latest = rememberUpdatedState(legacy)
    return remember(tag, action, target, targetID) {
        { name, detail ->
            @Suppress("UNCHECKED_CAST")
            val payload = (detail as? Map<String, AWCValue>) ?: emptyMap()
            dispatchNativeAction(AWCActionEvent(name, tag, payload, targetID = targetID, rawDetail = detail),
                action, target?.listeners?.invoke().orEmpty())
            latest.value(name, detail)
        }
    }
}
