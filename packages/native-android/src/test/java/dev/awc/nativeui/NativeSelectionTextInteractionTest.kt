package dev.awc.nativeui

import dev.awc.nativeui.rating.*
import dev.awc.nativeui.slider.*
import org.junit.Assert.*
import org.junit.Test

class NativeSelectionTextInteractionTest {
    @Test fun disablingAnySliderGestureEndsWithoutCommitOrStaleResume() {
        for(range in listOf(false,true)) for(vertical in listOf(false,true)) for(controlled in listOf(false,true)) {
            val p=SliderProps(value=25.0,valueStart=20.0,valueEnd=80.0,range=range,orientation=if(vertical) "vertical" else "horizontal",controlled=controlled)
            val s=SliderInteraction();val events=mutableListOf<SliderEvent>();s.onEvent={events+=it};s.sync(p)
            s.pointerDown(20.0,80.0,100.0,100.0);s.pointerMove(60.0,40.0,100.0,100.0)
            assertNotNull(s.pressingThumb);events.clear();s.sync(p.copy(disabled=true))
            assertEquals("range=$range vertical=$vertical controlled=$controlled",1,events.count { it.name=="mdDragEnd" })
            assertFalse(events.any { it.name=="mdChange" });assertNull(s.pressingThumb)
            val display=listOf(s.displayValue,s.displayStart,s.displayEnd);events.clear()
            s.pointerMove(90.0,10.0,100.0,100.0);s.pointerUp(90.0,10.0,100.0,100.0)
            s.sync(p);s.pointerMove(90.0,10.0,100.0,100.0);s.pointerUp(90.0,10.0,100.0,100.0)
            assertTrue(events.isEmpty());assertEquals(display,listOf(s.displayValue,s.displayStart,s.displayEnd))
            if(controlled) assertEquals(listOf(25.0,20.0,80.0),display)
        }
    }
    @Test fun ratingPropTransitionsDiscardHoverWithoutInventingAnEvent() {
        val p=RatingProps(value=1.0)
        for(next in listOf(p.copy(disabled=true),p.copy(softDisabled=true),p.copy(readonly=true),p.copy(hover="off"),p.copy(hover="highlight"))) {
            val r=RatingInteraction();val events=mutableListOf<RatingEvent>();r.onEvent={events+=it};r.sync(p);r.pointerMove(3,.8)
            assertEquals(4.0,r.displayValue,0.0);events.clear();r.sync(next)
            assertNull(r.hoveredValue);assertEquals(1.0,r.displayValue,0.0);assertTrue(events.isEmpty())
            r.sync(p);assertNull(r.hoveredValue);assertEquals(1.0,r.displayValue,0.0)
        }
    }
    @Test fun ratingFontShorthandIncludesSizeWeightFamilyAndOptionalLineHeight() {
        val complete=RailLabelTypography.parse("700 22px/30px monospace")!!
        assertEquals(22.0,complete.size,0.0);assertEquals(30.0,complete.line,0.0);assertEquals(700,complete.weight);assertEquals("monospace",complete.family)
        val simple=RailLabelTypography.parse("22px monospace")!!
        assertEquals(22.0,simple.size,0.0);assertEquals(26.4,simple.line,.001);assertEquals(400,simple.weight)
    }
    @Test fun ratingPartStylesOverrideFullFontShorthand() {
        val hook=RatingHooks(valueLabelFontFamily="monospace",valueLabelFontSize=22.0,valueLabelFontWeight=700.0,valueLabelLineHeight=30.0)
        val result=RatingParts.hooks(hook,mapOf(AWCRatingPart.ValueLabel to AWCAccordionPartAppearance(fontSize=18.0,fontWeight=400.0,lineHeight=24.0)))
        assertEquals(18.0,result.valueLabelFontSize!!,0.0);assertEquals(400.0,result.valueLabelFontWeight!!,0.0);assertEquals(24.0,result.valueLabelLineHeight!!,0.0)
        assertEquals("monospace",result.valueLabelFontFamily)
    }
}
