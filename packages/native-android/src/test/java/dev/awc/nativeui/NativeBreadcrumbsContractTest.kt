package dev.awc.nativeui

import org.junit.Assert.*
import org.junit.Test

class NativeBreadcrumbsContractTest {
    @Test fun overflowRequiresHiddenMiddleItems() {
        assertFalse(breadcrumbHasCollapsedMiddle(3,2,1,2))
        assertFalse(breadcrumbHasCollapsedMiddle(3,2,4,0))
        assertFalse(breadcrumbHasCollapsedMiddle(4,4,1,1))
        assertFalse(breadcrumbHasCollapsedMiddle(5,0,1,1))
        assertTrue(breadcrumbHasCollapsedMiddle(4,2,1,2))
        assertTrue(breadcrumbHasCollapsedMiddle(3,2,1,1))
        assertTrue(breadcrumbHasCollapsedMiddle(3,2,-1,0))
    }
}
