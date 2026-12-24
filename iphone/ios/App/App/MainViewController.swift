import UIKit
import Capacitor
import WidgetKit
import ActivityKit

// 3 dec: widget op het beginscherm. De web-app stuurt na elke update van Vandaag een klein pakket
// (datum, gegeten kcal, dagdoel, taal); dat gaat via de gedeelde sleutelhanger naar de widget. Geen eten, gewicht of naam.
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(TreckWidgetPlugin())
    }
}

@objc(TreckWidgetPlugin)
public class TreckWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TreckWidgetPlugin"
    public let jsName = "TreckWidget"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise), CAPPluginMethod(name: "liveOk", returnType: CAPPluginReturnPromise), CAPPluginMethod(name: "live", returnType: CAPPluginReturnPromise), CAPPluginMethod(name: "liveToken", returnType: CAPPluginReturnPromise)]

    @objc func set(_ call: CAPPluginCall) {
        let st = Gedeeld.schrijf(call.getString("data") ?? "")
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve(["status": Int(st), "groep": Gedeeld.groep() ?? "", "terug": Gedeeld.lees().count])
    }

    // 13 dec: Live Activity. liveOk = bestaat op dit toestel (iOS 16.2+) en staat niet uit in iOS Instellingen.
    @objc func liveOk(_ call: CAPPluginCall) {
        if #available(iOS 16.2, *) { call.resolve(["ok": ActivityAuthorizationInfo().areActivitiesEnabled]) } else { call.resolve(["ok": false]) }
    }
    // live({on, d, s, l}): aan = starten of bijwerken, uit = beëindigen. Alleen datum, aantal reeksdagen en taal.
    @objc func live(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else { call.resolve(["ok": false]); return }
        let aan = call.getBool("on") ?? false, d = call.getString("d") ?? "", s = call.getInt("s") ?? 0, nl = call.getString("l") != "en"
        Task { await LiveBeheer.zet(aan: aan, d: d, s: s, nl: nl); call.resolve(["ok": true]) }
    }

    // 24 dec: code waarmee de server de Live Activity op afstand start (iOS 17.2+). Zo vroeg mogelijk luisteren en bewaren.
    override public func load() {
        guard #available(iOS 17.2, *) else { return }
        Task { for await t in Activity<TreckLiveAttributes>.pushToStartTokenUpdates { UserDefaults.standard.set(t.map { String(format: "%02x", $0) }.joined(), forKey: "treckLiveToken") } }
    }
    @objc func liveToken(_ call: CAPPluginCall) {
        guard #available(iOS 17.2, *) else { call.resolve(["token": ""]); return }
        let nu = Activity<TreckLiveAttributes>.pushToStartToken?.map { String(format: "%02x", $0) }.joined()
        call.resolve(["token": nu ?? UserDefaults.standard.string(forKey: "treckLiveToken") ?? ""])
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

// 13 dec: zelfde struct als in TRECKWidget.swift (de widget-extensie tekent hem).
@available(iOS 16.2, *)
struct TreckLiveAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable { var s: Int; var nl: Bool }
    var d: String
}

// 24 dec: alleen bij een aflopende reeks; de web-app zet hem uit zodra er gelogd is. Zelfde dag = bijwerken, anders beëindigen. staleDate = middernacht.
@available(iOS 16.2, *)
enum LiveBeheer {
    static func zet(aan: Bool, d: String, s: Int, nl: Bool) async {
        let oud = Activity<TreckLiveAttributes>.activities
        guard aan, s > 0, ActivityAuthorizationInfo().areActivitiesEnabled else {
            for a in oud { await a.end(nil, dismissalPolicy: .immediate) }
            return
        }
        let inhoud = ActivityContent(state: TreckLiveAttributes.ContentState(s: s, nl: nl), staleDate: Calendar.current.startOfDay(for: Date().addingTimeInterval(86400)))
        let goed = oud.first { $0.attributes.d == d }
        for a in oud where a.id != goed?.id { await a.end(nil, dismissalPolicy: .immediate) }
        if let a = goed { await a.update(inhoud); return }
        _ = try? Activity.request(attributes: TreckLiveAttributes(d: d), content: inhoud)
    }
}
