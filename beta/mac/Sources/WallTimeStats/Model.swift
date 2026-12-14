import Foundation

// Same data the phone web app writes: /api/data returns every live session and climb.

struct Session: Decodable, Identifiable, Hashable {
    let id: String
    let start: Date
    let end: Date
    let minutes: Int
    let source: String
}

struct Send: Decodable, Identifiable, Hashable {
    let id: String
    let sessionId: String?
    let climbedAt: Date
    let level: String
    let sector: String?
    let result: String
    let attempts: Int?
    let notes: String?
    let hasPhoto: Bool?
}

struct Payload: Decodable {
    let sessions: [Session]
    let sends: [Send]
}

/// Isaac's colour levels, easiest first, and its sectors (from the Isaac route tracker).
enum Isaac {
    struct Level: Hashable { let key: String; let name: String; let hex: UInt32; let darkText: Bool }
    static let levels: [Level] = [
        .init(key: "pink", name: "Pink", hex: 0xf37caa, darkText: true),
        .init(key: "green", name: "Green", hex: 0x15844f, darkText: false),
        .init(key: "yellow", name: "Yellow", hex: 0xfcb945, darkText: true),
        .init(key: "red", name: "Red", hex: 0xff3131, darkText: false),
        .init(key: "blue", name: "Blue", hex: 0x014aab, darkText: false),
        .init(key: "white", name: "White", hex: 0xffffff, darkText: true),
        .init(key: "lightblue", name: "Light blue", hex: 0x5bcadf, darkText: true),
        .init(key: "orange", name: "Orange", hex: 0xff7e18, darkText: true),
        .init(key: "brown", name: "Brown", hex: 0x8c450f, darkText: false),
        .init(key: "lime", name: "Lime", hex: 0xb8f07c, darkText: true),
        .init(key: "black", name: "Black", hex: 0x000000, darkText: false),
    ]
    struct Sector: Hashable { let key: String; let name: String; let hex: UInt32 }
    static let sectors: [Sector] = [
        .init(key: "shapirit", name: "Shapirit", hex: 0xf0b23e),
        .init(key: "mirror", name: "The Mirror", hex: 0x3f9a63),
        .init(key: "shiitake", name: "Shiitake", hex: 0x6cc3d5),
        .init(key: "swiss", name: "Little Switzerland", hex: 0xc63d63),
        .init(key: "training", name: "Training room", hex: 0x888888),
    ]
}

/// Weeks run Sunday to Saturday in Israel time; the goal is 3 hours.
enum Week {
    static let goal = 180
    static let calendar: Calendar = {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone(identifier: "Asia/Jerusalem")!
        c.firstWeekday = 1
        return c
    }()
    static func start(of date: Date) -> Date {
        calendar.dateInterval(of: .weekOfYear, for: date)!.start
    }
    static func starts(count: Int, endingAt now: Date = .now) -> [Date] {
        let this = start(of: now)
        return (0..<count).reversed().map { calendar.date(byAdding: .weekOfYear, value: -$0, to: this)! }
    }
}

func formatMinutes(_ m: Int) -> String {
    m < 60 ? "\(m)m" : "\(m / 60)h \(String(format: "%02d", m % 60))m"
}

/// Everything the window shows, computed once per load.
struct Stats {
    let weeks: [(start: Date, minutes: Int)]
    let thisWeek: Int
    let streak: Int
    let average: Int
    let averageWeeks: Int
    let grades: [(level: Isaac.Level, sent: Int, flashed: Int)]
    let sectors: [(sector: Isaac.Sector, sent: Int)]
    let weekdays: [(day: String, minutes: Int)]
    let recent: [Session]
    let sendsBySession: [String: [Send]]
    let totalSent: Int
    let projects: Int

    init(_ p: Payload, now: Date = .now) {
        // Up to 26 weeks, starting at the first week with data (at least 8 so the chart has shape).
        let first = p.sessions.map(\.start).min().map { Week.start(of: $0) } ?? Week.start(of: now)
        let span = (Week.calendar.dateComponents([.weekOfYear], from: first, to: Week.start(of: now)).weekOfYear ?? 0) + 1
        let starts = Week.starts(count: min(26, max(8, span)), endingAt: now)
        let byWeek = Dictionary(grouping: p.sessions) { Week.start(of: $0.start) }
        weeks = starts.map { ($0, byWeek[$0]?.reduce(0) { $0 + $1.minutes } ?? 0) }
        thisWeek = weeks.last?.minutes ?? 0
        var s = 0
        for w in weeks.dropLast().reversed() { if w.minutes >= Week.goal { s += 1 } else { break } }
        if thisWeek >= Week.goal { s += 1 }
        streak = s
        let past = weeks.dropLast().suffix(12)
        averageWeeks = past.count
        average = past.isEmpty ? 0 : past.reduce(0) { $0 + $1.minutes } / past.count
        let sent = p.sends.filter { $0.result != "project" }
        totalSent = sent.count
        projects = p.sends.count - sent.count
        grades = Isaac.levels.compactMap { l in
            let n = sent.filter { $0.level == l.key }
            return n.isEmpty ? nil : (l, n.count, n.filter { $0.result == "flash" }.count)
        }
        sectors = Isaac.sectors.compactMap { sec in
            let n = sent.filter { $0.sector == sec.key }.count
            return n == 0 ? nil : (sec, n)
        }.sorted { $0.sent > $1.sent }
        let names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
        weekdays = (1...7).map { wd in
            (names[wd - 1], p.sessions.filter { Week.calendar.component(.weekday, from: $0.start) == wd }.reduce(0) { $0 + $1.minutes })
        }
        recent = Array(p.sessions.sorted { $0.start > $1.start }.prefix(12))
        sendsBySession = Dictionary(grouping: p.sends.filter { $0.sessionId != nil }) { $0.sessionId! }
    }
}
