// 把标题用到的字从思源黑体（SIL OFL）描粗、转圆角，输出成 SVG 路径。
// swift glyphs.swift <NotoSansCJKsc-Regular.otf> <描边宽度> <文字> > glyphs.json
import CoreGraphics
import CoreText
import Foundation

let args = CommandLine.arguments
let url = URL(fileURLWithPath: args[1]) as CFURL
let descriptor = (CTFontManagerCreateFontDescriptorsFromURL(url) as! [CTFontDescriptor])[0]
let font = CTFontCreateWithFontDescriptor(descriptor, 1000, nil)
let width = CGFloat(Double(args[2])!)

func svg(_ path: CGPath) -> String {
  var s = ""
  func n(_ v: CGFloat) -> String { String(Int(v.rounded())) }
  func p(_ q: CGPoint) -> String { n(q.x) + " " + n(880 - q.y) }
  path.applyWithBlock { e in
    let t = e.pointee.points
    switch e.pointee.type {
    case .moveToPoint: s += "M" + p(t[0])
    case .addLineToPoint: s += "L" + p(t[0])
    case .addQuadCurveToPoint: s += "Q" + p(t[0]) + " " + p(t[1])
    case .addCurveToPoint: s += "C" + p(t[0]) + " " + p(t[1]) + " " + p(t[2])
    case .closeSubpath: s += "Z"
    @unknown default: break
    }
  }
  return s
}

var out: [String: [String: Any]] = [:]
for ch in Set(args[3]) {
  let units = Array(String(ch).utf16)
  var glyphs = [CGGlyph](repeating: 0, count: units.count)
  guard CTFontGetGlyphsForCharacters(font, units, &glyphs, units.count),
    let path = CTFontCreatePathForGlyph(font, glyphs[0], nil) else { continue }
  var advance = CGSize.zero
  CTFontGetAdvancesForGlyphs(font, .horizontal, &glyphs, &advance, 1)
  let round = path.copy(strokingWithWidth: width, lineCap: .round, lineJoin: .round, miterLimit: 1)
  let bold = path.union(round, using: .winding)
  // 「哩」单独给出右边的「里」，左边的口字旁由发卡代替。
  var entry: [String: Any] = ["d": svg(bold), "w": Int(advance.width.rounded())]
  if ch == "哩" {
    let right = CGMutablePath()
    for part in bold.componentsSeparated(using: .winding) where part.boundingBox.midX > 400 { right.addPath(part) }
    entry["right"] = svg(right)
    let b = right.boundingBox
    entry["box"] = [b.minX, b.minY, b.maxX, b.maxY].map { Int($0) }
  }
  out[String(ch)] = entry
}
FileHandle.standardOutput.write(try! JSONSerialization.data(withJSONObject: out, options: [.sortedKeys]))
