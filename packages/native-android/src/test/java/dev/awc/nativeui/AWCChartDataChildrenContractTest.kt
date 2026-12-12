package dev.awc.nativeui

import dev.awc.nativeui.charts.*
import org.junit.Assert.*
import org.junit.Test

class AWCChartDataChildrenContractTest {
    @Test fun pieFieldsAliasesDefaultsAndFalseyValuesDoNotCopyHostMetadata() {
        val raw = mapOf("label" to "", "value" to 0, "color" to null, "selected" to false, "radius" to 0.0,
            "sliceId" to "", "sliceHidden" to false, "childSlices" to emptyList<Any?>(), "id" to "host", "hidden" to true, "future" to 9)
        val resolved = awcPieSliceProperties(AWCPieSliceNode(raw))
        assertEquals(8, resolved.size); assertEquals("", resolved["id"]); assertEquals(false, resolved["hidden"])
        assertEquals(false, resolved["selected"]); assertEquals(0.0, resolved["radius"]); assertEquals(0, resolved["value"])
        assertTrue(resolved.containsKey("color")); assertNull(resolved["color"]); assertEquals(emptyList<Any?>(), resolved["children"])
        assertEquals(mapOf("label" to "", "value" to 0.0), awcPieSliceProperties(AWCPieSliceNode(emptyMap())))
    }
    @Test fun nestedPieOrderOverridesAndRestoresChildSlicesAtEveryLevel() {
        val fallback = listOf(mapOf("label" to "Fallback", "value" to 8))
        val raw = mapOf("label" to "Root", "value" to 20, "childSlices" to fallback)
        val leaf = AWCPieSliceNode(mapOf("label" to "Leaf", "value" to 2, "sliceId" to "leaf"))
        val inner = AWCPieSliceNode(mapOf("label" to "Inner", "value" to 5), listOf(leaf))
        val other = AWCPieSliceNode(mapOf("label" to "Other", "value" to 3))
        val named = AWCPieSliceNode(mapOf("slot" to "header", "label" to "Ignored"))
        val resolved = awcPieSliceProperties(AWCPieSliceNode(raw, listOf(inner, named, other)))
        val expected = listOf(mapOf("label" to "Inner", "value" to 5, "children" to listOf(mapOf("label" to "Leaf", "value" to 2, "id" to "leaf"))), mapOf("label" to "Other", "value" to 3))
        assertEquals(expected, resolved["children"])
        assertEquals(expected.reversed(), awcPieSliceProperties(AWCPieSliceNode(raw, listOf(other, inner)))["children"])
        assertSame(fallback, awcPieSliceProperties(AWCPieSliceNode(raw, listOf(named)))["children"])
    }
    @Test fun noEligibleSlicesRestoresOriginalParentDataByIdentity() {
        val legacy = mapOf("data" to listOf(mapOf("label" to "Legacy", "value" to 12)), "legend" to "bottom")
        assertSame(legacy, awcPiePropertiesWithSliceChildren(legacy, emptyList()))
        assertSame(legacy, awcPiePropertiesWithSliceChildren(legacy, listOf(AWCPieSliceNode(mapOf("slot" to "footer")))))
        assertEquals(listOf(mapOf("label" to "", "value" to 0.0)), awcPiePropertiesWithSliceChildren(legacy, listOf(AWCPieSliceNode(emptyMap())))["data"])
    }
    @Test fun sparkPointsPreserveGapsIndicesAndParentLabelsWhenUnauthored() {
        val labels = listOf("First", "Gap", "Last")
        val legacy = mapOf("data" to listOf(9,8,7), "labels" to labels)
        val result = awcSparklinePropertiesWithPointChildren(legacy, listOf(mapOf("value" to 0), emptyMap(), mapOf("value" to null), mapOf("value" to 4), mapOf("value" to Double.NaN)))
        assertEquals(listOf(0,null,null,4,null), result["data"]); assertSame(labels,result["labels"])
        assertSame(legacy,awcSparklinePropertiesWithPointChildren(legacy,emptyList()))
        assertSame(legacy,awcSparklinePropertiesWithPointChildren(legacy,listOf(mapOf("slot" to "header","value" to 123))))
    }
    @Test fun sparkLabelsUseUndefinedOnlyFallbackWithoutDroppingNullZeroOrEmpty() {
        val legacy = mapOf("labels" to listOf("A","B","C","D"))
        val points = listOf(mapOf("value" to 1,"label" to ""), mapOf("value" to 2,"label" to 0), mapOf("value" to 3,"label" to null), mapOf("value" to 4), mapOf("value" to 5))
        val result=awcSparklinePropertiesWithPointChildren(legacy,points)
        assertEquals(listOf("",0,null,"D",4),result["labels"])
        val input=ChartSparkInput(ChartProps(result), emptyMap())
        val expected=listOf(ChartAxisValue.Str(""),ChartAxisValue.Num(0.0),ChartAxisValue.Str("null"),ChartAxisValue.Str("D"),ChartAxisValue.Num(4.0))
        assertEquals(expected,chartBuildSparkLineSpec(input,"#123456").xValues)
        assertEquals(expected,chartBuildSparkBarSpec(input,"#123456").categories)
    }
    @Test fun generatedDescriptorsKeepDefaultsAndOptionalFalseZeroEmpty() {
        val slice=dev.awc.nativeui.generated.AWCPieSliceProperties(sliceId="",sliceHidden=false,selected=false,radius=0.0).values
        assertEquals("",slice["label"]);assertEquals(0.0,slice["value"]);assertEquals(false,slice["sliceHidden"]);assertEquals(false,slice["selected"])
        assertEquals("",slice["sliceId"]);assertEquals(0.0,slice["radius"])
        val point=dev.awc.nativeui.generated.AWCSparklinePointProperties(label="",value=0.0).values
        assertEquals("",point["label"]);assertEquals(0.0,point["value"])
        assertEquals(listOf(null),awcSparklinePropertiesWithPointChildren(emptyMap(),listOf(dev.awc.nativeui.generated.AWCSparklinePointProperties().values))["data"])
    }
}
