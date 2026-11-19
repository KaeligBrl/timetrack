import SwiftUI

// ── Palette ───────────────────────────────────────────────────────────────────

extension Color {
    static let ttAccent     = Color(red: 0.051, green: 0.580, blue: 0.533)  // #0D9488
    static let ttAccentBg   = Color(red: 0.941, green: 0.992, blue: 0.980)  // #F0FDFA
    static let ttText       = Color(red: 0.059, green: 0.090, blue: 0.165)  // #0F172A
    static let ttMuted      = Color(red: 0.392, green: 0.455, blue: 0.545)  // #64748B
    static let ttBorder     = Color(red: 0.886, green: 0.906, blue: 0.941)  // #E2E8F0
    static let ttSurface    = Color.white
    static let ttBg         = Color(red: 0.945, green: 0.961, blue: 0.976)  // #F1F5F9

    // avatar couleurs par index
    static let ttAvatarColors: [(bg: Color, fg: Color)] = [
        (Color(red: 0.925, green: 0.933, blue: 0.996), Color(red: 0.486, green: 0.231, blue: 0.929)), // violet
        (Color(red: 0.800, green: 0.984, blue: 0.945), Color(red: 0.051, green: 0.580, blue: 0.533)), // teal
        (Color(red: 0.996, green: 0.953, blue: 0.761), Color(red: 0.851, green: 0.467, blue: 0.024)), // amber
        (Color(red: 0.996, green: 0.882, blue: 0.882), Color(red: 0.863, green: 0.149, blue: 0.149)), // red
        (Color(red: 0.859, green: 0.945, blue: 1.000), Color(red: 0.027, green: 0.549, blue: 0.820)), // sky
    ]
}

// ── Avatar initiales ──────────────────────────────────────────────────────────

struct AvatarView: View {
    let name: String
    var size: CGFloat = 34
    var colorIndex: Int = 0
    var hexColor: String? = nil  // prioritaire sur colorIndex

    private var bgColor: Color {
        if let hex = hexColor, !hex.isEmpty { return Color(hex: hex) }
        return Color.ttAvatarColors[colorIndex % Color.ttAvatarColors.count].bg
    }
    private var fgColor: Color {
        if hexColor != nil { return .white }
        return Color.ttAvatarColors[colorIndex % Color.ttAvatarColors.count].fg
    }

    var body: some View {
        Circle()
            .fill(bgColor)
            .frame(width: size, height: size)
            .overlay(
                Text(String(name.prefix(1)).uppercased())
                    .font(.system(size: size * 0.35, weight: .bold))
                    .foregroundStyle(fgColor)
            )
    }
}

// ── Budget bar ────────────────────────────────────────────────────────────────

struct BudgetBar: View {
    var pct: Int
    var height: CGFloat = 6

    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .leading) {
                RoundedRectangle(cornerRadius: height / 2)
                    .fill(Color.ttBorder)
                    .frame(height: height)
                RoundedRectangle(cornerRadius: height / 2)
                    .fill(pct > 90 ? Color.red : Color.ttAccent)
                    .frame(width: geo.size.width * CGFloat(min(pct, 100)) / 100, height: height)
            }
        }
        .frame(height: height)
    }
}

// ── Card container ────────────────────────────────────────────────────────────

struct TTCard<Content: View>: View {
    @ViewBuilder let content: () -> Content

    var body: some View {
        content()
            .padding(16)
            .background(Color.ttSurface)
            .clipShape(RoundedRectangle(cornerRadius: 12))
            .overlay(
                RoundedRectangle(cornerRadius: 12)
                    .strokeBorder(Color.ttBorder, lineWidth: 1)
            )
    }
}

// ── Section label ─────────────────────────────────────────────────────────────

struct TTSectionLabel: View {
    let text: String
    init(_ text: String) { self.text = text }
    var body: some View {
        Text(text.uppercased())
            .font(.system(size: 11, weight: .semibold))
            .foregroundStyle(Color.ttMuted)
            .tracking(0.8)
    }
}

// ── Status badge ──────────────────────────────────────────────────────────────

struct StatusBadge: View {
    let label: String
    var color: Color = .ttAccent
    var body: some View {
        Text(label)
            .font(.system(size: 11, weight: .semibold))
            .foregroundStyle(color)
            .padding(.horizontal, 10)
            .padding(.vertical, 3)
            .background(color.opacity(0.1))
            .clipShape(Capsule())
    }
}
