import AppKit
import Charts
import SwiftUI

@main
struct WallTimeStatsApp: App {
    @State private var store = Store()
    var body: some Scene {
        Window("beta", id: "main") {
            Dashboard(store: store)
                .frame(minWidth: 760, minHeight: 620)
                .preferredColorScheme(.light)
        }
        .defaultSize(width: 1080, height: 820)
        .commands {
            CommandGroup(after: .toolbar) {
                Button("Reload") { Task { await store.load() } }.keyboardShortcut("r")
            }
        }
    }
}

struct Dashboard: View {
    let store: Store
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ScrollView { page }
        .background(Ink.paper)
        .foregroundStyle(Ink.ink)
        .task {
            await store.load()
            if let i = CommandLine.arguments.firstIndex(of: "--snapshot"), i + 1 < CommandLine.arguments.count {
                snapshot(to: CommandLine.arguments[i + 1]); exit(0)
            }
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(300))
                await store.load()
            }
        }
    }

    /// `beta --snapshot out.png` renders the window's content off-screen and quits (for design checks).
    private func snapshot(to path: String) {
        let r = ImageRenderer(content: page.frame(width: 1080).background(Ink.paper).foregroundStyle(Ink.ink))
        r.scale = 1
        if let img = r.nsImage, let tiff = img.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff),
           let png = rep.representation(using: .png, properties: [:]) {
            try? png.write(to: URL(fileURLWithPath: path))
        }
    }

    private var page: some View {
            VStack(alignment: .leading, spacing: 40) {
                header
                if let s = store.stats {
                    Grid(alignment: .topLeading, horizontalSpacing: 48, verticalSpacing: 40) {
                        GridRow {
                            HoursChart(stats: s).gridCellColumns(2)
                        }
                        GridRow {
                            Grades(stats: s)
                            VStack(alignment: .leading, spacing: 40) {
                                Weekdays(stats: s)
                                Sectors(stats: s)
                            }
                        }
                        GridRow {
                            Recent(stats: s).gridCellColumns(2)
                        }
                    }
                } else if store.error == nil {
                    ProgressView().frame(maxWidth: .infinity)
                }
            }
            .padding(.horizontal, 48)
            .padding(.vertical, 40)
            .frame(maxWidth: 1200, alignment: .leading)
            .frame(maxWidth: .infinity)
    }

    private var header: some View {
        HStack(alignment: .lastTextBaseline, spacing: 24) {
            VStack(alignment: .leading, spacing: 8) {
                Text("beta").font(Ink.serif(40)).tracking(-1)
                if let s = store.stats { lead(s) }
                if let e = store.error {
                    Text(e).font(Ink.sans(14, .semibold)).foregroundStyle(Ink.danger)
                }
            }
            Spacer()
            if let s = store.stats {
                // The window's one Kinetic object: this week's total rolls when a reload changes it.
                VStack(alignment: .trailing, spacing: 4) {
                    Text("\(s.thisWeek / 60):\(String(format: "%02d", s.thisWeek % 60))")
                        .font(Ink.mono(64)).tracking(-1)
                        .contentTransition(reduceMotion ? .identity : .numericText(value: Double(s.thisWeek)))
                        .animation(reduceMotion ? nil : .spring(duration: 0.4, bounce: 0.15), value: s.thisWeek)
                        .accessibilityLabel("This week \(formatMinutes(s.thisWeek))")
                    Text(s.thisWeek >= Week.goal ? "this week · goal met" : "this week · \(formatMinutes(Week.goal - s.thisWeek)) to go")
                        .font(Ink.sans(14)).foregroundStyle(s.thisWeek >= Week.goal ? Ink.live : Ink.pencil)
                }
            }
        }
    }

    private func lead(_ s: Stats) -> some View {
        var t = Text("Average ") + Text(formatMinutes(s.average)).font(Ink.mono(17, .semibold)) + Text(" a week over \(s.averageWeeks) weeks")
        if s.streak > 0 { t = t + Text(", ") + Text("\(s.streak)").font(Ink.mono(17, .semibold)) + Text(s.streak == 1 ? " week at 3h." : " weeks in a row at 3h.") }
        else { t = t + Text(".") }
        return t.font(Ink.sans(17)).foregroundStyle(Ink.pencil)
    }
}

struct SectionTitle: View {
    let text: String
    var body: some View { Text(text).font(Ink.sans(17, .semibold)).foregroundStyle(Ink.ink).padding(.bottom, 4) }
}

struct HoursChart: View {
    let stats: Stats
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle(text: "Hours per week")
            Chart {
                ForEach(stats.weeks, id: \.start) { w in
                    BarMark(x: .value("Week", w.start, unit: .weekOfYear), y: .value("Hours", Double(w.minutes) / 60))
                        .foregroundStyle(w.minutes >= Week.goal ? Ink.stamp : Ink.rule)
                        .cornerRadius(3)
                }
                RuleMark(y: .value("Goal", 3))
                    .foregroundStyle(Ink.pencil)
                    .lineStyle(StrokeStyle(lineWidth: 1, dash: [4, 4]))
                    .annotation(position: .top, alignment: .trailing) {
                        Text("3h goal").font(Ink.sans(12)).foregroundStyle(Ink.pencil)
                    }
            }
            .chartYAxis {
                AxisMarks(position: .leading, values: .stride(by: 1)) { v in
                    AxisGridLine().foregroundStyle(Ink.rule)
                    AxisValueLabel { if let h = v.as(Double.self) { Text("\(Int(h))h").font(Ink.sans(12)).foregroundStyle(Ink.pencil) } }
                }
            }
            .chartXAxis {
                AxisMarks(values: .stride(by: .weekOfYear, count: 2)) { _ in
                    AxisValueLabel(format: .dateTime.month(.abbreviated).day()).font(Ink.sans(12)).foregroundStyle(Ink.pencil)
                }
            }
            .frame(height: 220)
            .accessibilityLabel("Hours climbed per week, goal 3 hours")
        }
    }
}

struct Grades: View {
    let stats: Stats
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle(text: "Grades sent")
            if stats.grades.isEmpty {
                Text("Log climbs on your phone to see your grade spread.").font(Ink.sans(15)).foregroundStyle(Ink.pencil)
            } else {
                let top = max(1, stats.grades.map(\.sent).max() ?? 1)
                ForEach(stats.grades, id: \.level) { g in
                    HStack(spacing: 14) {
                        Stamp(level: g.level, size: 32)
                        Text(g.level.name).font(Ink.sans(15, .bold)).frame(width: 84, alignment: .leading)
                        GeometryReader { geo in
                            ZStack(alignment: .leading) {
                                RoundedRectangle(cornerRadius: 3).fill(Ink.rule)
                                RoundedRectangle(cornerRadius: 3).fill(Color(hex: g.level.hex))
                                    .overlay(RoundedRectangle(cornerRadius: 3).stroke(.black.opacity(0.15)))
                                    .frame(width: geo.size.width * CGFloat(g.sent) / CGFloat(top))
                            }
                        }
                        .frame(height: 12)
                        Text("\(g.sent)").font(Ink.mono(15)).frame(width: 32, alignment: .trailing)
                    }
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel("\(g.level.name): \(g.sent) sent, \(g.flashed) flashed")
                }
                Text("\(stats.totalSent) sent · \(stats.projects) projects")
                    .font(Ink.sans(13)).foregroundStyle(Ink.pencil).padding(.top, 4)
            }
        }
    }
}

struct Weekdays: View {
    let stats: Stats
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle(text: "When you climb")
            Chart(stats.weekdays, id: \.day) { d in
                BarMark(x: .value("Day", d.day), y: .value("Hours", Double(d.minutes) / 60))
                    .foregroundStyle(Ink.ayalon)
                    .cornerRadius(3)
            }
            .chartYAxis(.hidden)
            .chartXAxis {
                AxisMarks { _ in AxisValueLabel().font(Ink.sans(12)).foregroundStyle(Ink.pencil) }
            }
            .frame(height: 120)
            .accessibilityLabel("Total hours by weekday")
        }
    }
}

struct Sectors: View {
    let stats: Stats
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            SectionTitle(text: "By sector").padding(.bottom, 8)
            if stats.sectors.isEmpty {
                Text("No sectors logged yet.").font(Ink.sans(15)).foregroundStyle(Ink.pencil)
            }
            ForEach(stats.sectors, id: \.sector) { r in
                HStack(spacing: 12) {
                    Circle().fill(Color(hex: r.sector.hex)).frame(width: 12, height: 12)
                    Text(r.sector.name).font(Ink.sans(15, .bold))
                    Spacer()
                    Text("\(r.sent)").font(Ink.mono(15))
                }
                .padding(.vertical, 10)
                .overlay(alignment: .top) { Rectangle().fill(Ink.rule).frame(height: 1) }
            }
        }
    }
}

struct Recent: View {
    let stats: Stats
    private static let day: DateFormatter = {
        let f = DateFormatter(); f.timeZone = Week.calendar.timeZone; f.setLocalizedDateFormatFromTemplate("EEE MMM d"); return f
    }()
    private static let time: DateFormatter = {
        let f = DateFormatter(); f.timeZone = Week.calendar.timeZone; f.timeStyle = .short; return f
    }()
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            SectionTitle(text: "Recent sessions").padding(.bottom, 8)
            ForEach(stats.recent) { s in
                let sends = stats.sendsBySession[s.id] ?? []
                HStack(spacing: 16) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(Self.day.string(from: s.start)).font(Ink.sans(16, .semibold))
                        Text("\(Self.time.string(from: s.start))–\(Self.time.string(from: s.end))\(source(s))")
                            .font(Ink.sans(13)).foregroundStyle(Ink.pencil)
                    }
                    .frame(width: 220, alignment: .leading)
                    HStack(spacing: 4) {
                        ForEach(sends.sorted { $0.climbedAt < $1.climbedAt }) { x in
                            if let l = Isaac.levels.first(where: { $0.key == x.level }) {
                                if x.result == "project" {
                                    Circle().strokeBorder(Ink.pencil, style: StrokeStyle(lineWidth: 1.5, dash: [3, 2])).frame(width: 22, height: 22)
                                } else {
                                    Stamp(level: l, text: x.result == "flash" ? "F" : "", size: 22)
                                }
                            }
                        }
                    }
                    Spacer()
                    HStack(spacing: 6) {
                        ForEach(sends.filter { $0.hasPhoto == true }.sorted { $0.climbedAt < $1.climbedAt }.prefix(4)) { x in
                            PhotoThumb(send: x)
                        }
                    }
                    Text(formatMinutes(s.minutes)).font(Ink.mono(15))
                }
                .padding(.vertical, 12)
                .overlay(alignment: .top) { Rectangle().fill(Ink.rule).frame(height: 1) }
                .accessibilityElement(children: .contain)
                .accessibilityLabel("\(Self.day.string(from: s.start)), \(formatMinutes(s.minutes)), \(sends.count) climbs")
            }
        }
    }
    private func source(_ s: Session) -> String {
        s.source == "claude" ? " · from Claude" : s.source == "manual" ? " · added by hand" : ""
    }
}
