package dev.awc.nativeui

import org.junit.Assert.*
import org.junit.Test

class AWCChartSeriesContractTest {
    @Test fun allDeclaredFieldsAndAliasesReachTheSeriesWithoutHostMetadata() {
        val input = awcChartSeriesPropertyNames.associateWith { "authored-$it" } + mapOf("id" to "dom-id", "hidden" to true, "slot" to "", "unknown" to 7)
        val result = awcChartSeriesProperties(input)
        assertEquals(24, result.size)
        assertEquals("authored-seriesId", result["id"])
        assertEquals("authored-seriesHidden", result["hidden"])
        assertFalse(result.containsKey("seriesId")); assertFalse(result.containsKey("seriesHidden"))
        assertFalse(result.containsKey("slot")); assertFalse(result.containsKey("unknown"))
        for (key in awcChartSeriesPropertyNames - setOf("seriesId", "seriesHidden")) assertEquals(input[key], result[key])
    }
    @Test fun explicitFalseZeroEmptyAndNullValuesArePreserved() {
        val input = mapOf("label" to "", "data" to emptyList<Any?>(), "stroke" to false, "fill" to false, "overlay" to false,
            "seriesHidden" to false, "widthRatio" to 0.0, "yAxisIndex" to 0, "markSize" to 0, "color" to null, "seriesId" to "")
        val result = awcChartSeriesProperties(input)
        assertEquals(false,result["hidden"]);assertEquals("",result["id"])
        for((key,value) in input.filterKeys { it !in setOf("seriesHidden","seriesId") }) { assertTrue(result.containsKey(key));assertEquals(value,result[key]) }
        assertEquals(emptyList<Any?>(),awcChartSeriesProperties(emptyMap())["data"])
        assertTrue(awcChartSeriesProperties(mapOf("data" to null)).containsKey("data"))
        assertNull(awcChartSeriesProperties(mapOf("data" to null))["data"])
    }
    @Test fun childrenReplaceLegacyInOrderEvenWhenTheirDataIsEmpty() {
        val legacy=mapOf("series" to listOf(mapOf("label" to "Legacy", "data" to listOf(1,2))), "legend" to "bottom")
        val children=listOf(mapOf("label" to "Empty"),mapOf("label" to "Second","data" to listOf(3,4)))
        val resolved=awcChartPropertiesWithSeriesChildren(legacy,children)
        assertEquals(listOf(mapOf("label" to "Empty","data" to emptyList<Any?>()),children[1]),resolved["series"])
        assertEquals("bottom",resolved["legend"])
        assertEquals(listOf(children[1],mapOf("label" to "Empty","data" to emptyList<Any?>())),awcChartPropertiesWithSeriesChildren(legacy,children.reversed())["series"])
    }
    @Test fun generatedPropertiesRetainFalseZeroAndEmptyValues() {
        val values=dev.awc.nativeui.generated.AWCChartSeriesProperties(label="",data=emptyList<Any?>(),stroke=false,fill=false,
            seriesHidden=false,seriesId="",widthRatio=0.0,yAxisIndex=0.0,markSize=0.0).values
        assertEquals(false,values["stroke"]);assertEquals(false,values["fill"]);assertEquals(false,values["seriesHidden"])
        assertEquals("",values["label"]);assertEquals("",values["seriesId"]);assertEquals(0.0,values["widthRatio"])
        assertEquals(0.0,values["yAxisIndex"]);assertEquals(0.0,values["markSize"]);assertEquals(emptyList<Any?>(),values["data"])
        assertFalse(values.containsKey("lineWidth"))
    }
    @Test fun RemovingEveryChildRestoresTheOriginalLegacyValueUnmodified() {
        val legacy=mapOf("series" to listOf(mapOf("label" to "Legacy","data" to listOf(1,null,3))))
        assertSame(legacy,awcChartPropertiesWithSeriesChildren(legacy,emptyList()))
        val absent=mapOf("label" to "No series")
        assertSame(absent,awcChartPropertiesWithSeriesChildren(absent,emptyList()))
        assertFalse(awcChartPropertiesWithSeriesChildren(absent,emptyList()).containsKey("series"))
    }
}
