package dev.awc.nativeui
import org.junit.Assert.*
import org.junit.Test

/** Story 9-64 (S7-2-01, S7-2-02): filterMode, searchingLabel, countFormatter (rules: wasm-option-store FilterMode, wasm/engine.ts setQuery, awc-multi-select countText). */
class NativeSelectFamilyFilterTest {
    private val options=listOf(AWCSelectOptionData(value="ap",label="Apple",supportingText="red fruit"),AWCSelectOptionData(value="apr",label="Apricot"),
        AWCSelectOptionData(value="ban",label="Banana",supportingText="yellow"),AWCSelectOptionData(value="pine",label="Pineapple"),AWCSelectOptionData(value="grape",label="Grape"))
    private fun labels(q:String,mode:String?,value:Boolean=false)=AWCSelectFilter.filter(options,q,mode,value).map { it.label }
    @Test fun substringIsTheDefaultAndMatchesLabelOrSupportingText() {
        assertEquals(listOf("Apple","Apricot","Pineapple","Grape"),labels("ap",null));assertEquals(listOf("Apple","Apricot","Pineapple","Grape"),labels("AP","substring"))
        assertEquals(listOf("Banana"),labels("yell",null));assertEquals(5,labels("","prefix").size);assertEquals(emptyList<String>(),labels("zz",null))
    }
    @Test fun unknownModeFallsBackToSubstring() { assertEquals(labels("ap","substring"),labels("ap","bogus")) }
    @Test fun prefixMatchesTheLabelStartOnly() {
        assertEquals(listOf("Apple","Apricot"),labels("ap","prefix"));assertEquals(listOf("Apple","Apricot"),labels("AP","prefix"))
        assertEquals(emptyList<String>(),labels("yell","prefix"));assertEquals(listOf("Pineapple"),labels("pine","prefix"))
    }
    @Test fun fuzzyIsAnOrderedSubsequenceOfTheLabelAndKeepsOptionOrder() {
        assertEquals(listOf("Apple","Pineapple"),labels("apl","fuzzy"));assertEquals(listOf("Apple","Pineapple","Grape"),labels("ae","fuzzy"))
        assertEquals(listOf("Banana"),labels("bnn","fuzzy"));assertEquals(emptyList<String>(),labels("nab","fuzzy"));assertEquals(emptyList<String>(),labels("yell","fuzzy"))
        assertTrue(AWCSelectFilter.subsequence("","x"));assertFalse(AWCSelectFilter.subsequence("xx","x"))
    }
    @Test fun autocompleteDefaultFilterAlsoMatchesTheValueInSubstringMode() {
        assertEquals(listOf("Pineapple"),awcAutocompleteFilter(options,"pine").map { it.label });assertEquals(listOf("Grape"),awcAutocompleteFilter(options,"grape").map { it.label })
        assertEquals(listOf("Grape"),awcAutocompleteFilter(options,"grape","prefix").map { it.label });assertEquals(listOf("Banana"),awcAutocompleteFilter(options,"ban","prefix").map { it.label })
        assertEquals(emptyList<String>(),awcAutocompleteFilter(options,"rpl","fuzzy").map { it.label })
    }
    @Test fun customFiltererTakesPrecedenceOverFilterMode() {
        val c=AWCAutocompleteController();c.filterer={ opts,_,_-> opts.filter { it.label=="Grape" } }
        val via=c.filterer!!(options.map { it.toAutocomplete() },"ap",emptyList()).map { it.label }
        assertEquals(listOf("Grape"),via);assertNotEquals(via,awcAutocompleteFilter(options,"ap","prefix").map { it.label })
    }
    @Test fun countFormatter() {
        assertEquals("",AWCSelectFilter.countText(0) { "$it items" });assertEquals("3 selected",AWCSelectFilter.countText(3,null));assertEquals("3 of 9 chosen",AWCSelectFilter.countText(3) { "$it of 9 chosen" })
        val c=AWCMultiSelectController();c.countFormatter={ "n=$it" };assertEquals("n=2",AWCSelectFilter.countText(2,c.countFormatter))
    }
    @Test fun searchingLabelDefaultAndOverride() { assertEquals("Searching",AWCSelectFilter.searchingLabel(null));assertEquals("Looking…",AWCSelectFilter.searchingLabel("Looking…")) }
}
