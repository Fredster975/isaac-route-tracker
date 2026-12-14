import AppKit
import SwiftUI

/// The Isaac route tracker's tokens, light and dark, following the system appearance.
enum Ink {
    private static func dyn(_ light: UInt32, _ dark: UInt32) -> Color {
        Color(nsColor: NSColor(name: nil) { ap in
            let dark_ = ap.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
            return NSColor(hex: dark_ ? dark : light)
        })
    }
    // Ridgeline, Snow theme (light only): snow-white page, near-white panels, rock-slate text, ember for progress,
    // sky tones for graphics only. Ember is too light for text, so text in the accent uses accentText.
    static let paper = dyn(0xfdf0ef, 0xfdf0ef)
    static let sheet = dyn(0xfffcfb, 0xfffcfb)
    static let ink = dyn(0x242431, 0x242431)
    static let pencil = dyn(0x6e6e7d, 0x6e6e7d)
    static let rule = dyn(0xe5d3d2, 0xe5d3d2)
    static let stamp = dyn(0xfc8243, 0xfc8243)
    static let accentText = dyn(0xb74507, 0xb74507)
    static let danger = dyn(0xbb4752, 0xbb4752)
    static let ayalon = dyn(0xb38280, 0xb38280) // sky belt pink, for the second chart series
    static let live = Color(nsColor: NSColor(hex: 0x057f5b))

    /// Ridgeline type is Anybody (display) and Schibsted Grotesk (text), which aren't bundled. The fallback keeps
    /// the idea: display and numerals use the system face at expanded width, text uses the system face, and numbers
    /// use tabular figures instead of a monospace (Ridgeline has none).
    static func serif(_ size: CGFloat) -> Font { .system(size: size, weight: .heavy).width(.expanded) }
    static func sans(_ size: CGFloat, _ w: Font.Weight = .regular) -> Font { .system(size: size, weight: w) }
    static func mono(_ size: CGFloat, _ w: Font.Weight = .semibold) -> Font {
        size >= 32 ? .system(size: size, weight: .bold).width(.expanded).monospacedDigit() : .system(size: size, weight: w).monospacedDigit()
    }
}

extension NSColor {
    convenience init(hex: UInt32) {
        self.init(srgbRed: CGFloat((hex >> 16) & 0xff) / 255, green: CGFloat((hex >> 8) & 0xff) / 255,
                  blue: CGFloat(hex & 0xff) / 255, alpha: 1)
    }
}
extension Color {
    init(hex: UInt32) { self.init(nsColor: NSColor(hex: hex)) }
}

/// Isaac's rubber stamp: a level-coloured disc with an inner ring.
struct Stamp: View {
    let level: Isaac.Level
    var text: String = ""
    var size: CGFloat = 36
    var body: some View {
        ZStack {
            Circle().fill(Color(hex: level.hex))
            Circle().inset(by: size * 0.09).stroke(.white.opacity(0.55), lineWidth: 1)
            Circle().stroke(.black.opacity(0.14), lineWidth: 2)
            if !text.isEmpty {
                Text(text).font(Ink.sans(size * 0.4, .bold)).foregroundStyle(level.darkText ? Color(hex: 0x1a1b20) : .white)
            }
        }
        .frame(width: size, height: size)
        .rotationEffect(.degrees(Double(level.key.unicodeScalars.reduce(0) { $0 + Int($1.value) } % 9 - 4)))
        .accessibilityHidden(true)
    }
}
