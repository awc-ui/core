import CoreText
import SwiftUI

/// The Rail's public composite font hook. Font sizes are CSS px; line height
/// accepts px, a unitless multiplier or normal. Family lists use installed
/// native fonts, including the bundled Roboto face used by the default label.
struct AWCRailLabelTypography {
    let size: Double, weight: Double, lineHeight: Double
    let italic: Bool, family: AWCCSSFontFamily
    init?(_ css: String) {
        let pattern = #"^\s*(.*?)\s*([0-9]+(?:\.[0-9]+)?)px(?:\s*/\s*(normal|[0-9]+(?:\.[0-9]+)?(?:px|%)?))?\s+(.+?)\s*$"#
        guard let regex = try? NSRegularExpression(pattern: pattern), let match = regex.firstMatch(in: css, range: NSRange(css.startIndex..., in: css)),
              let sizeRange = Range(match.range(at: 2), in: css), let size = Double(css[sizeRange]), size > 0 else { return nil }
        func group(_ index: Int) -> String { Range(match.range(at: index), in: css).map { String(css[$0]) } ?? "" }
        let prefix = group(1).split(whereSeparator: \.isWhitespace).map(String.init)
        guard prefix.allSatisfy({ ["normal", "italic", "oblique", "bold"].contains($0) || Double($0).map { (1...1000).contains($0) } == true }) else { return nil }
        self.size = size
        weight = prefix.compactMap(Double.init).first ?? (prefix.contains("bold") ? 700 : 400)
        italic = prefix.contains("italic") || prefix.contains("oblique")
        _ = AWCNativeFonts.labelFamily(regular: weight < 500)
        family = AWCCSSFontFamily.resolve(group(4))
        let line = group(3)
        if line.hasSuffix("px") { lineHeight = Double(line.dropLast(2)) ?? size * 1.2 }
        else if line.hasSuffix("%") { lineHeight = (Double(line.dropLast()) ?? 120) * size / 100 }
        else if let multiple = Double(line) { lineHeight = multiple * size }
        else { let font = Self.makeFont(family: family, size: size, weight: weight, italic: italic); lineHeight = Double(CTFontGetAscent(font) + CTFontGetDescent(font) + CTFontGetLeading(font)) }
    }
    func font(size: Double, weight: Double) -> CTFont { Self.makeFont(family: family, size: size, weight: weight, italic: italic) }
    private static func makeFont(family: AWCCSSFontFamily, size: Double, weight: Double, italic: Bool) -> CTFont {
        let name = family.name == "Roboto" ? (weight >= 600 ? "Roboto-Bold" : weight >= 500 ? "Roboto-Medium" : "Roboto-Regular") : family.name
        let base = name == "system-ui" ? CTFontCreateUIFontForLanguage(.system, CGFloat(size), nil)! : CTFontCreateWithName(name as CFString, CGFloat(size), nil)
        var traits: CTFontSymbolicTraits = []
        if weight >= 600 { traits.insert(.boldTrait) }; if italic { traits.insert(.italicTrait) }
        return traits.isEmpty ? base : CTFontCreateCopyWithSymbolicTraits(base, CGFloat(size), nil, traits, traits) ?? base
    }
    func textWidth(_ text: String, size: Double, weight: Double, tracking: Double) -> Double {
        let line = CTLineCreateWithAttributedString(NSAttributedString(string: text, attributes: [NSAttributedString.Key(kCTFontAttributeName as String): font(size: size, weight: weight)]))
        return CTLineGetTypographicBounds(line, nil, nil, nil) + tracking * Double(text.count)
    }
}
