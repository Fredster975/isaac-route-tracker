import AppKit
import SwiftUI

/// Climb photos from /api/photo, fetched with the same read-only key and kept in memory for this run.
@MainActor
enum PhotoCache {
    private static var images: [String: NSImage] = [:]
    static func image(for id: String) async -> NSImage? {
        if let i = images[id] { return i }
        guard let token = try? String(contentsOf: Store.tokenFile, encoding: .utf8).trimmingCharacters(in: .whitespacesAndNewlines),
              var c = URLComponents(string: "https://walltime-eta.vercel.app/api/photo") else { return nil }
        c.queryItems = [URLQueryItem(name: "send", value: id)]
        guard let url = c.url else { return nil }
        var req = URLRequest(url: url)
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        req.timeoutInterval = 20
        guard let (data, resp) = try? await URLSession.shared.data(for: req),
              (resp as? HTTPURLResponse)?.statusCode == 200, let img = NSImage(data: data) else { return nil }
        images[id] = img
        return img
    }
}

/// A small square of a climb's photo; click for a larger view.
struct PhotoThumb: View {
    let send: Send
    @State private var image: NSImage?
    @State private var open = false

    var body: some View {
        Button { open = true } label: {
            ZStack {
                RoundedRectangle(cornerRadius: 6).fill(Ink.rule)
                if let image { Image(nsImage: image).resizable().scaledToFill() }
            }
            .frame(width: 40, height: 40)
            .clipShape(RoundedRectangle(cornerRadius: 6))
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Photo of a \(Isaac.levels.first { $0.key == send.level }?.name ?? send.level) climb")
        .popover(isPresented: $open) {
            if let image {
                Image(nsImage: image).resizable().scaledToFit().frame(maxWidth: 520, maxHeight: 640).padding(8)
            }
        }
        .task(id: send.id) { image = await PhotoCache.image(for: send.id) }
    }
}
