import WidgetKit
import SwiftUI
import ActivityKit

// 3 dec: TRECK-widget: wat je vandaag nog mag eten (dagdoel − gegeten). Gegevens komen van de app via de gedeelde sleutelhanger.
private let accent = Color(red: 0xf2 / 255, green: 0x54 / 255, blue: 0x2d / 255)

struct Pakket: Codable { var d: String; var k: Int; var g: Int; var l: String? }
struct Entry: TimelineEntry { let date: Date; let k: Int; let g: Int; let nl: Bool; let leeg: Bool }

private func dag(_ t: Date) -> String {
    let f = DateFormatter(); f.calendar = Calendar(identifier: .gregorian); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"
    return f.string(from: t)
}
private func lees(_ now: Date) -> Entry {
    let s = Gedeeld.lees()
    guard let p = try? JSONDecoder().decode(Pakket.self, from: Data(s.utf8)), p.g > 0 else {
        return Entry(date: now, k: 0, g: 0, nl: Locale.preferredLanguages.first?.hasPrefix("nl") ?? true, leeg: true)
    }
    return Entry(date: now, k: p.d == dag(now) ? p.k : 0, g: p.g, nl: p.l != "en", leeg: false)
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry { Entry(date: Date(), k: 1250, g: 2100, nl: true, leeg: false) }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) { completion(context.isPreview ? placeholder(in: context) : lees(Date())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        let now = Date(), morgen = Calendar.current.startOfDay(for: now.addingTimeInterval(86400))
        completion(Timeline(entries: [lees(now), lees(morgen)], policy: .after(morgen.addingTimeInterval(60)))) // om middernacht terug naar 0 gegeten
    }
}

struct Ring: View {
    let e: Entry
    var body: some View {
        let over = e.g - e.k
        ZStack {
            Circle().stroke(accent.opacity(0.18), lineWidth: 9)
            Circle().trim(from: 0, to: min(1, Double(e.k) / Double(max(1, e.g))))
                .stroke(over < 0 ? Color.red : accent, style: StrokeStyle(lineWidth: 9, lineCap: .round)).rotationEffect(.degrees(-90))
            VStack(spacing: 0) {
                Text("\(abs(over))").font(.system(size: 24, weight: .bold, design: .rounded)).minimumScaleFactor(0.5).lineLimit(1)
                Text(over >= 0 ? (e.nl ? "kcal over" : "kcal left") : (e.nl ? "te veel" : "kcal over")).font(.system(size: 11)).foregroundColor(.secondary)
            }.padding(.horizontal, 10)
        }
    }
}

struct WidgetView: View {
    @Environment(\.widgetFamily) var family
    let e: Entry
    var body: some View {
        Group {
            if e.leeg {
                VStack(alignment: .leading, spacing: 6) {
                    Text("TRECK").font(.system(size: 15, weight: .heavy)).foregroundColor(accent)
                    Text(e.nl ? "Open de app om je dag te zien" : "Open the app to see your day").font(.system(size: 13))
                }
            } else if family == .systemMedium {
                HStack(spacing: 16) {
                    Ring(e: e).frame(width: 110, height: 110)
                    VStack(alignment: .leading, spacing: 4) {
                        Text("TRECK").font(.system(size: 15, weight: .heavy)).foregroundColor(accent)
                        Text(e.nl ? "Gegeten" : "Eaten").font(.system(size: 13)).foregroundColor(.secondary)
                        Text("\(e.k) / \(e.g) kcal").font(.system(size: 17, weight: .semibold))
                        Text(e.nl ? "Tik om iets toe te voegen" : "Tap to add food").font(.system(size: 11)).foregroundColor(.secondary)
                    }
                    Spacer(minLength: 0)
                }
            } else {
                Ring(e: e).padding(4)
            }
        }
        .widgetBackground()
    }
}

extension View {
    @ViewBuilder func widgetBackground() -> some View {
        if #available(iOS 17.0, *) { containerBackground(for: .widget) { Color(.systemBackground) } }
        else { padding().background(Color(.systemBackground)) }
    }
}

struct TRECKWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "TRECKWidget", provider: Provider()) { WidgetView(e: $0) }
            .configurationDisplayName("TRECK")
            .description(Locale.preferredLanguages.first?.hasPrefix("nl") ?? true ? "Wat je vandaag nog mag eten." : "What you can still eat today.")
            .supportedFamilies([.systemSmall, .systemMedium])
    }
}

// 13 dec: tweede widget: één tik opent direct de bestaande barcodescanner in de app (treck://scan, geen tweede scanner).
struct ScanEntry: TimelineEntry { let date: Date }
struct ScanProvider: TimelineProvider {
    func placeholder(in context: Context) -> ScanEntry { ScanEntry(date: Date()) }
    func getSnapshot(in context: Context, completion: @escaping (ScanEntry) -> Void) { completion(ScanEntry(date: Date())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<ScanEntry>) -> Void) { completion(Timeline(entries: [ScanEntry(date: Date())], policy: .never)) }
}
struct ScanView: View {
    var body: some View {
        let nl = Locale.preferredLanguages.first?.hasPrefix("nl") ?? true
        VStack(spacing: 8) {
            Image(systemName: "barcode.viewfinder").font(.system(size: 40, weight: .semibold)).foregroundColor(accent)
            Text(nl ? "Scan product" : "Scan product").font(.system(size: 14, weight: .semibold))
        }
        .widgetURL(URL(string: "treck://scan"))
        .widgetBackground()
    }
}
struct TRECKScanWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "TRECKScanWidget", provider: ScanProvider()) { _ in ScanView() }
            .configurationDisplayName(Locale.preferredLanguages.first?.hasPrefix("nl") ?? true ? "TRECK scanner" : "TRECK scanner")
            .description(Locale.preferredLanguages.first?.hasPrefix("nl") ?? true ? "Scan direct een streepjescode." : "Scan a barcode right away.")
            .supportedFamilies([.systemSmall])
    }
}

// 13 dec: Live Activity (vergrendelscherm + Dynamic Island): kcal over vandaag. Zelfde pakket als de widget (datum, gegeten, dagdoel, taal).
// De app (TreckWidgetPlugin.live) maakt en werkt hem bij; deze struct staat ook in MainViewController.swift en moet gelijk blijven.
@available(iOS 16.2, *)
struct TreckLiveAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable { var k: Int; var g: Int; var nl: Bool }
    var d: String
    var start: Date
}

@available(iOS 16.2, *)
struct LiveRing: View {
    let s: TreckLiveAttributes.ContentState
    let w: CGFloat
    var body: some View {
        ZStack {
            Circle().stroke(accent.opacity(0.2), lineWidth: w)
            Circle().trim(from: 0, to: min(1, Double(s.k) / Double(max(1, s.g))))
                .stroke(s.g - s.k < 0 ? Color.red : accent, style: StrokeStyle(lineWidth: w, lineCap: .round)).rotationEffect(.degrees(-90))
        }
    }
}

@available(iOS 16.2, *)
struct LiveLock: View {
    let s: TreckLiveAttributes.ContentState
    let oud: Bool
    var body: some View {
        let over = s.g - s.k
        HStack(spacing: 14) {
            if oud {
                Text(s.nl ? "Nieuwe dag: open TRECK" : "New day: open TRECK").font(.system(size: 15, weight: .semibold))
            } else {
                LiveRing(s: s, w: 6).frame(width: 44, height: 44)
                VStack(alignment: .leading, spacing: 2) {
                    Text("TRECK").font(.system(size: 12, weight: .heavy)).foregroundColor(accent)
                    Text(over >= 0 ? "\(over) kcal \(s.nl ? "over" : "left")" : "\(-over) kcal \(s.nl ? "te veel" : "over")").font(.system(size: 20, weight: .bold, design: .rounded))
                    Text("\(s.k) / \(s.g) kcal").font(.system(size: 12)).foregroundColor(.secondary)
                }
            }
            Spacer(minLength: 0)
        }.padding(14)
    }
}

@available(iOS 16.2, *)
struct TRECKLive: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: TreckLiveAttributes.self) { c in
            LiveLock(s: c.state, oud: c.isStale)
        } dynamicIsland: { c in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) { LiveRing(s: c.state, w: 5).frame(width: 40, height: 40).padding(.leading, 4) }
                DynamicIslandExpandedRegion(.trailing) {
                    Text("\(abs(c.state.g - c.state.k))").font(.system(size: 24, weight: .bold, design: .rounded))
                    + Text(c.state.g >= c.state.k ? " kcal \(c.state.nl ? "over" : "left")" : " kcal \(c.state.nl ? "te veel" : "over")").font(.system(size: 12))
                }
                DynamicIslandExpandedRegion(.bottom) { Text("\(c.state.k) / \(c.state.g) kcal").font(.system(size: 12)).foregroundColor(.secondary) }
            } compactLeading: {
                LiveRing(s: c.state, w: 3).frame(width: 18, height: 18)
            } compactTrailing: {
                Text("\(abs(c.state.g - c.state.k))").font(.system(size: 14, weight: .semibold, design: .rounded))
            } minimal: {
                LiveRing(s: c.state, w: 3).frame(width: 18, height: 18)
            }
        }
    }
}

@main
struct TRECKBundle: WidgetBundle {
    @WidgetBundleBuilder var body: some Widget {
        TRECKWidget()
        TRECKScanWidget()
        if #available(iOS 16.2, *) { TRECKLive() }
    }
}

// 3 dec: gedeeld via de sleutelhanger (team-groep, geen app-groep nodig in het Apple-portaal).
enum Gedeeld {
    // Teamvoorvoegsel ("ABCDE12345."): uit Info.plist, anders uit de standaardgroep van een eigen hulpitem (die begint altijd met het team).
    static func voorvoegsel() -> String? {
        if let p = Bundle.main.object(forInfoDictionaryKey: "AppIdentifierPrefix") as? String, p.hasSuffix("."), !p.contains("$") { return p }
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "treck-team", kSecAttrAccount as String: "team", kSecReturnAttributes as String: true]
        var r: AnyObject?
        var s = SecItemCopyMatching(q as CFDictionary, &r)
        if s == errSecItemNotFound { s = SecItemAdd(q as CFDictionary, &r) }
        guard s == errSecSuccess, let a = r as? [String: Any], let g = a[kSecAttrAccessGroup as String] as? String, let i = g.firstIndex(of: ".") else { return nil }
        return String(g[...i])
    }
    static func groep() -> String? { voorvoegsel().map { $0 + "nl.nielsscholtes.treck.shared" } }
    static func basis(_ metGroep: Bool) -> [String: Any] {
        var q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "treck-widget", kSecAttrAccount as String: "w"]
        if metGroep, let g = groep() { q[kSecAttrAccessGroup as String] = g }
        return q
    }
    @discardableResult static func schrijf(_ s: String) -> Int32 {
        SecItemDelete(basis(true) as CFDictionary)
        var q = basis(true); q[kSecValueData as String] = Data(s.utf8); q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        return SecItemAdd(q as CFDictionary, nil)
    }
    // Lezen zonder groep: zoekt in alle groepen waar dit doel bij mag (widget: alleen de gedeelde).
    static func lees() -> String {
        var q = basis(false); q[kSecReturnData as String] = true; q[kSecMatchLimit as String] = kSecMatchLimitOne
        var r: AnyObject?
        guard SecItemCopyMatching(q as CFDictionary, &r) == errSecSuccess, let d = r as? Data else { return "" }
        return String(decoding: d, as: UTF8.self)
    }
}
