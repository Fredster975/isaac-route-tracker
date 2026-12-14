import Foundation
import Observation

/// Loads /api/data with the read-only stats key. The key lives in ~/.config/walltime/stats-token (mode 600),
/// never in this app's source.
@Observable @MainActor
final class Store {
    static let base = URL(string: "https://walltime-eta.vercel.app/api/data")!
    static let tokenFile = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent(".config/walltime/stats-token")

    var stats: Stats?
    var error: String?
    var loading = false
    var lastLoaded: Date?

    func load() async {
        guard !loading else { return }
        loading = true
        defer { loading = false }
        guard let token = try? String(contentsOf: Self.tokenFile, encoding: .utf8)
            .trimmingCharacters(in: .whitespacesAndNewlines), !token.isEmpty else {
            error = "No stats key at ~/.config/walltime/stats-token."
            return
        }
        var req = URLRequest(url: Self.base)
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        req.cachePolicy = .reloadIgnoringLocalCacheData
        req.timeoutInterval = 20
        do {
            let (data, resp) = try await URLSession.shared.data(for: req)
            let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
            guard code == 200 else {
                error = code == 401 ? "The stats key was rejected." : "The server answered \(code)."
                return
            }
            let dec = JSONDecoder()
            dec.dateDecodingStrategy = .custom { d in
                let s = try d.singleValueContainer().decode(String.self)
                let f = ISO8601DateFormatter()
                f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
                if let v = f.date(from: s) { return v }
                f.formatOptions = [.withInternetDateTime]
                if let v = f.date(from: s) { return v }
                throw DecodingError.dataCorrupted(.init(codingPath: d.codingPath, debugDescription: "Bad date \(s)"))
            }
            stats = Stats(try dec.decode(Payload.self, from: data))
            error = nil
            lastLoaded = .now
        } catch {
            self.error = "Can't reach the server. Showing the last numbers loaded."
        }
    }
}
