import SwiftUI

// Palette de 12 couleurs preset
let kColorPalette: [String] = [
    "#6366F1", // indigo
    "#8B5CF6", // violet
    "#EC4899", // pink
    "#EF4444", // red
    "#F97316", // orange
    "#EAB308", // yellow
    "#22C55E", // green
    "#14B8A6", // teal
    "#06B6D4", // cyan
    "#3B82F6", // blue
    "#64748B", // slate
    "#A3A3A3", // neutral
]

// Couleur par défaut dérivée du nom (compatible avec colorIndex)
func defaultColor(for name: String) -> Color {
    let colors: [Color] = [
        Color(hex: "#6366F1"), Color(hex: "#8B5CF6"), Color(hex: "#EC4899"),
        Color(hex: "#EF4444"), Color(hex: "#F97316"), Color(hex: "#EAB308"),
        Color(hex: "#22C55E"), Color(hex: "#14B8A6"), Color(hex: "#06B6D4"),
        Color(hex: "#3B82F6"), Color(hex: "#64748B"), Color(hex: "#A3A3A3"),
    ]
    let idx = abs(name.hashValue) % colors.count
    return colors[idx]
}

func resolvedColor(hex: String?, name: String) -> Color {
    if let hex, !hex.isEmpty { return Color(hex: hex) }
    return defaultColor(for: name)
}

// ── Extension Color(hex:) ─────────────────────────────────────────────────────

extension Color {
    init(hex: String) {
        let h = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        var val: UInt64 = 0
        Scanner(string: h).scanHexInt64(&val)
        let r = Double((val >> 16) & 0xFF) / 255
        let g = Double((val >> 8)  & 0xFF) / 255
        let b = Double( val        & 0xFF) / 255
        self.init(red: r, green: g, blue: b)
    }
}

// ── Composant palette ─────────────────────────────────────────────────────────

struct ColorPaletteView: View {
    @Binding var selectedColor: String? // nil = défaut
    var label: String = "Couleur"

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label)
                .font(.system(size: 11))
                .foregroundStyle(.secondary)

            HStack(spacing: 6) {
                // Case "auto" (pas de couleur forcée)
                Button(action: { selectedColor = nil }) {
                    ZStack {
                        Circle()
                            .fill(Color(NSColor.controlBackgroundColor))
                            .frame(width: 22, height: 22)
                            .overlay(Circle().strokeBorder(Color.secondary.opacity(0.4), lineWidth: 1))
                        Image(systemName: "wand.and.stars")
                            .font(.system(size: 9))
                            .foregroundStyle(.secondary)
                        if selectedColor == nil {
                            Circle()
                                .strokeBorder(Color.primary, lineWidth: 2)
                                .frame(width: 22, height: 22)
                        }
                    }
                }
                .buttonStyle(.plain)
                .help("Couleur automatique")

                ForEach(kColorPalette, id: \.self) { hex in
                    Button(action: { selectedColor = hex }) {
                        ZStack {
                            Circle()
                                .fill(Color(hex: hex))
                                .frame(width: 22, height: 22)
                            if selectedColor == hex {
                                Circle()
                                    .strokeBorder(Color.primary, lineWidth: 2)
                                    .frame(width: 22, height: 22)
                                Image(systemName: "checkmark")
                                    .font(.system(size: 8, weight: .bold))
                                    .foregroundStyle(.white)
                            }
                        }
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }
}
