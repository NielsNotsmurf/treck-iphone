import WidgetKit
import SwiftUI
import ActivityKit

// 3 dec: TRECK-widget: wat je vandaag nog mag eten (dagdoel − gegeten). Gegevens komen van de app via de gedeelde sleutelhanger.
private let accent = Color(red: 0xf2 / 255, green: 0x54 / 255, blue: 0x2d / 255)

struct Pakket: Codable { var d: String; var k: Int; var g: Int; var l: String?; var e: Int?; var t: Int?; var ed: String?; var ui: String? }
struct Entry: TimelineEntry { let date: Date; let k: Int; let g: Int; let taal: String; let leeg: Bool; var stem = "neutraal" }

// i18n:begin (gemaakt door TRECK/scripts/i18n-native.mjs, niet met de hand wijzigen)
private let talen: [String: [String: String]] = [
    "en": ["Trecky mist je": "Trecky misses you", "Trecky is slapjes": "Trecky is running low", "Trecky is opgeladen": "Trecky is charged", "Open de app om je dag te zien": "Open the app to see your day", "Tik om iets toe te voegen": "Tap to add food", "kcal over": "kcal left", "kcal te veel": "kcal over", "Wat je vandaag nog mag eten.": "What you can still eat today.", "Scan product": "Scan product", "Scan direct een streepjescode.": "Scan a barcode right away.", "Nieuwe dag: open TRECK": "New day: open TRECK", "Reeks van %d dagen": "%d-day streak", "Log vandaag iets om hem te houden": "Log something today to keep it", "Log iets om je reeks van %d dagen te houden": "Log something to keep your %d-day streak"],
    "de": ["Trecky mist je": "Trecky vermisst dich", "Trecky is slapjes": "Trecky ist schlapp", "Trecky is opgeladen": "Trecky ist aufgeladen", "Open de app om je dag te zien": "Öffne die App, um deinen Tag zu sehen", "Tik om iets toe te voegen": "Tippen, um etwas hinzuzufügen", "kcal over": "kcal übrig", "kcal te veel": "kcal zu viel", "Wat je vandaag nog mag eten.": "Was du heute noch essen kannst.", "Scan product": "Produkt scannen", "Scan direct een streepjescode.": "Scanne direkt einen Barcode.", "Nieuwe dag: open TRECK": "Neuer Tag: TRECK öffnen", "Reeks van %d dagen": "Serie von %d Tagen", "Log vandaag iets om hem te houden": "Trag heute etwas ein, um sie zu halten", "Log iets om je reeks van %d dagen te houden": "Trag etwas ein, um deine Serie von %d Tagen zu halten"],
    "fr": ["Trecky mist je": "Trecky s'ennuie de toi", "Trecky is slapjes": "Trecky est à plat", "Trecky is opgeladen": "Trecky est en pleine forme", "Open de app om je dag te zien": "Ouvre l'app pour voir ta journée", "Tik om iets toe te voegen": "Touche pour ajouter un aliment", "kcal over": "kcal restantes", "kcal te veel": "kcal en trop", "Wat je vandaag nog mag eten.": "Ce que tu peux encore manger aujourd'hui.", "Scan product": "Scanner un produit", "Scan direct een streepjescode.": "Scanne un code-barres en un instant.", "Nieuwe dag: open TRECK": "Nouveau jour : ouvre TRECK", "Reeks van %d dagen": "Série de %d jours", "Log vandaag iets om hem te houden": "Note quelque chose aujourd'hui pour la garder", "Log iets om je reeks van %d dagen te houden": "Note quelque chose pour garder ta série de %d jours"],
    "es": ["Trecky mist je": "Trecky te echa de menos", "Trecky is slapjes": "Trecky está sin fuerzas", "Trecky is opgeladen": "Trecky está a tope", "Open de app om je dag te zien": "Abre la app para ver tu día", "Tik om iets toe te voegen": "Toca para añadir comida", "kcal over": "kcal restantes", "kcal te veel": "kcal de más", "Wat je vandaag nog mag eten.": "Lo que aún puedes comer hoy.", "Scan product": "Escanear producto", "Scan direct een streepjescode.": "Escanea un código de barras al momento.", "Nieuwe dag: open TRECK": "Nuevo día: abre TRECK", "Reeks van %d dagen": "Racha de %d días", "Log vandaag iets om hem te houden": "Registra algo hoy para mantenerla", "Log iets om je reeks van %d dagen te houden": "Registra algo para mantener tu racha de %d días"],
    "it": ["Trecky mist je": "A Trecky manchi", "Trecky is slapjes": "Trecky è un po' giù", "Trecky is opgeladen": "Trecky è carico", "Open de app om je dag te zien": "Apri l'app per vedere la tua giornata", "Tik om iets toe te voegen": "Tocca per aggiungere un alimento", "kcal over": "kcal rimaste", "kcal te veel": "kcal di troppo", "Wat je vandaag nog mag eten.": "Quello che puoi ancora mangiare oggi.", "Scan product": "Scansiona prodotto", "Scan direct een streepjescode.": "Scansiona subito un codice a barre.", "Nieuwe dag: open TRECK": "Nuovo giorno: apri TRECK", "Reeks van %d dagen": "Serie di %d giorni", "Log vandaag iets om hem te houden": "Registra qualcosa oggi per mantenerla", "Log iets om je reeks van %d dagen te houden": "Registra qualcosa per mantenere la serie di %d giorni"],
    "pt": ["Trecky mist je": "Trecky está com saudade", "Trecky is slapjes": "Trecky está sem energia", "Trecky is opgeladen": "Trecky está com tudo", "Open de app om je dag te zien": "Abra o app para ver seu dia", "Tik om iets toe te voegen": "Toque para adicionar comida", "kcal over": "kcal restantes", "kcal te veel": "kcal a mais", "Wat je vandaag nog mag eten.": "Quanto você ainda pode comer hoje.", "Scan product": "Escanear produto", "Scan direct een streepjescode.": "Escaneie um código de barras na hora.", "Nieuwe dag: open TRECK": "Novo dia: abra o TRECK", "Reeks van %d dagen": "Sequência de %d dias", "Log vandaag iets om hem te houden": "Registre algo hoje para mantê-la", "Log iets om je reeks van %d dagen te houden": "Registre algo para manter sua sequência de %d dias"],
    "pl": ["Trecky mist je": "Trecky tęskni za tobą", "Trecky is slapjes": "Trecky opada z sił", "Trecky is opgeladen": "Trecky jest naładowany", "Open de app om je dag te zien": "Otwórz aplikację, aby zobaczyć swój dzień", "Tik om iets toe te voegen": "Dotknij, aby dodać jedzenie", "kcal over": "kcal zostało", "kcal te veel": "kcal za dużo", "Wat je vandaag nog mag eten.": "Ile możesz dziś jeszcze zjeść.", "Scan product": "Zeskanuj produkt", "Scan direct een streepjescode.": "Od razu zeskanuj kod kreskowy.", "Nieuwe dag: open TRECK": "Nowy dzień: otwórz TRECK", "Reeks van %d dagen": "Seria: %d dni", "Log vandaag iets om hem te houden": "Zapisz coś dziś, aby ją utrzymać", "Log iets om je reeks van %d dagen te houden": "Zapisz coś, aby utrzymać serię (%d dni)"],
    "sv": ["Trecky mist je": "Trecky saknar dig", "Trecky is slapjes": "Trecky är slö", "Trecky is opgeladen": "Trecky är laddad", "Open de app om je dag te zien": "Öppna appen för att se din dag", "Tik om iets toe te voegen": "Tryck för att lägga till mat", "kcal over": "kcal kvar", "kcal te veel": "kcal för mycket", "Wat je vandaag nog mag eten.": "Vad du fortfarande kan äta idag.", "Scan product": "Skanna produkt", "Scan direct een streepjescode.": "Skanna en streckkod direkt.", "Nieuwe dag: open TRECK": "Ny dag: öppna TRECK", "Reeks van %d dagen": "Svit på %d dagar", "Log vandaag iets om hem te houden": "Logga något idag för att behålla den", "Log iets om je reeks van %d dagen te houden": "Logga något för att behålla din svit på %d dagar"],
    "da": ["Trecky mist je": "Trecky savner dig", "Trecky is slapjes": "Trecky er flad", "Trecky is opgeladen": "Trecky er ladet op", "Open de app om je dag te zien": "Åbn appen for at se din dag", "Tik om iets toe te voegen": "Tryk for at tilføje mad", "kcal over": "kcal tilbage", "kcal te veel": "kcal for meget", "Wat je vandaag nog mag eten.": "Hvad du stadig kan spise i dag.", "Scan product": "Scan produkt", "Scan direct een streepjescode.": "Scan en stregkode med det samme.", "Nieuwe dag: open TRECK": "Ny dag: åbn TRECK", "Reeks van %d dagen": "%d dage i træk", "Log vandaag iets om hem te houden": "Log noget i dag for at holde den", "Log iets om je reeks van %d dagen te houden": "Log noget for at holde din stime på %d dage"],
    "nb": ["Trecky mist je": "Trecky savner deg", "Trecky is slapjes": "Trecky er slapp", "Trecky is opgeladen": "Trecky er ladet opp", "Open de app om je dag te zien": "Åpne appen for å se dagen din", "Tik om iets toe te voegen": "Trykk for å legge til mat", "kcal over": "kcal igjen", "kcal te veel": "kcal for mye", "Wat je vandaag nog mag eten.": "Hva du fortsatt kan spise i dag.", "Scan product": "Skann produkt", "Scan direct een streepjescode.": "Skann en strekkode med en gang.", "Nieuwe dag: open TRECK": "Ny dag: åpne TRECK", "Reeks van %d dagen": "%d dager på rad", "Log vandaag iets om hem te houden": "Logg noe i dag for å beholde den", "Log iets om je reeks van %d dagen te houden": "Logg noe for å beholde rekken på %d dager"],
    "fi": ["Trecky mist je": "Trecky kaipaa sinua", "Trecky is slapjes": "Trecky on väsynyt", "Trecky is opgeladen": "Trecky on täynnä virtaa", "Open de app om je dag te zien": "Avaa sovellus nähdäksesi päiväsi", "Tik om iets toe te voegen": "Lisää ruokaa napauttamalla", "kcal over": "kcal jäljellä", "kcal te veel": "kcal liikaa", "Wat je vandaag nog mag eten.": "Paljonko voit vielä syödä tänään.", "Scan product": "Skannaa tuote", "Scan direct een streepjescode.": "Skannaa viivakoodi heti.", "Nieuwe dag: open TRECK": "Uusi päivä: avaa TRECK", "Reeks van %d dagen": "%d päivän putki", "Log vandaag iets om hem te houden": "Kirjaa jotain tänään, niin putki säilyy", "Log iets om je reeks van %d dagen te houden": "Kirjaa jotain, niin %d päivän putkesi säilyy"],
    "tr": ["Trecky mist je": "Trecky seni özledi", "Trecky is slapjes": "Trecky'nin enerjisi azaldı", "Trecky is opgeladen": "Trecky enerji dolu", "Open de app om je dag te zien": "Gününü görmek için uygulamayı aç", "Tik om iets toe te voegen": "Yiyecek eklemek için dokun", "kcal over": "kcal kaldı", "kcal te veel": "kcal fazla", "Wat je vandaag nog mag eten.": "Bugün daha ne kadar yiyebileceğin.", "Scan product": "Ürün tara", "Scan direct een streepjescode.": "Hemen bir barkod tara.", "Nieuwe dag: open TRECK": "Yeni gün: TRECK'i aç", "Reeks van %d dagen": "%d günlük seri", "Log vandaag iets om hem te houden": "Seriyi korumak için bugün bir şey kaydet", "Log iets om je reeks van %d dagen te houden": "%d günlük serini korumak için bir şey kaydet"],
    "ja": ["Trecky mist je": "Treckyがさみしがっています", "Trecky is slapjes": "Treckyは元気がありません", "Trecky is opgeladen": "Treckyは元気いっぱい", "Open de app om je dag te zien": "アプリを開いて今日の記録を確認", "Tik om iets toe te voegen": "タップして食事を追加", "kcal over": "kcal残り", "kcal te veel": "kcal超過", "Wat je vandaag nog mag eten.": "今日あと食べられる量。", "Scan product": "商品をスキャン", "Scan direct een streepjescode.": "バーコードをすぐにスキャン。", "Nieuwe dag: open TRECK": "新しい1日:TRECKを開こう", "Reeks van %d dagen": "%d日連続", "Log vandaag iets om hem te houden": "今日何か記録して継続しよう", "Log iets om je reeks van %d dagen te houden": "何か記録して%d日連続を守ろう"],
    "ko": ["Trecky mist je": "Trecky가 보고 싶어해요", "Trecky is slapjes": "Trecky가 기운이 없어요", "Trecky is opgeladen": "Trecky가 충전 완료", "Open de app om je dag te zien": "앱을 열어 오늘 기록 보기", "Tik om iets toe te voegen": "탭해서 음식 추가", "kcal over": "kcal 남음", "kcal te veel": "kcal 초과", "Wat je vandaag nog mag eten.": "오늘 더 먹을 수 있는 양.", "Scan product": "제품 스캔", "Scan direct een streepjescode.": "바코드를 바로 스캔하세요.", "Nieuwe dag: open TRECK": "새로운 하루: TRECK 열기", "Reeks van %d dagen": "%d일 연속", "Log vandaag iets om hem te houden": "오늘 기록해서 유지하세요", "Log iets om je reeks van %d dagen te houden": "기록해서 %d일 연속을 지키세요"],
    "zh": ["Trecky mist je": "Trecky 想你了", "Trecky is slapjes": "Trecky 没精神了", "Trecky is opgeladen": "Trecky 充满电了", "Open de app om je dag te zien": "打开应用查看今天", "Tik om iets toe te voegen": "点按添加内容", "kcal over": "kcal 剩余", "kcal te veel": "kcal 超出", "Wat je vandaag nog mag eten.": "今天还能吃多少。", "Scan product": "扫描产品", "Scan direct een streepjescode.": "直接扫描条形码。", "Nieuwe dag: open TRECK": "新的一天：打开 TRECK", "Reeks van %d dagen": "连续 %d 天", "Log vandaag iets om hem te houden": "今天记一条保住它", "Log iets om je reeks van %d dagen te houden": "记一条，保住 %d 天连续记录"],
    "ar": ["Trecky mist je": "Trecky يشتاق إليك", "Trecky is slapjes": "Trecky متعب", "Trecky is opgeladen": "Trecky مشحون", "Open de app om je dag te zien": "افتح التطبيق لترى يومك", "Tik om iets toe te voegen": "اضغط لإضافة شيء", "kcal over": "kcal متبقية", "kcal te veel": "kcal زائدة", "Wat je vandaag nog mag eten.": "ما يمكنك أكله اليوم بعد.", "Scan product": "مسح منتج", "Scan direct een streepjescode.": "امسح باركود مباشرة.", "Nieuwe dag: open TRECK": "يوم جديد: افتح TRECK", "Reeks van %d dagen": "سلسلة من %d أيام", "Log vandaag iets om hem te houden": "سجّل شيئاً اليوم لتحتفظ بها", "Log iets om je reeks van %d dagen te houden": "سجّل شيئاً لتحتفظ بسلسلتك من %d أيام"],
    "hi": ["Trecky mist je": "Trecky को आपकी याद आ रही है", "Trecky is slapjes": "Trecky सुस्त है", "Trecky is opgeladen": "Trecky चार्ज है", "Open de app om je dag te zien": "अपना दिन देखने के लिए ऐप खोलें", "Tik om iets toe te voegen": "कुछ जोड़ने के लिए टैप करें", "kcal over": "kcal बाकी", "kcal te veel": "kcal ज़्यादा", "Wat je vandaag nog mag eten.": "आज आप और कितना खा सकते हैं।", "Scan product": "प्रोडक्ट स्कैन", "Scan direct een streepjescode.": "सीधे बारकोड स्कैन करें।", "Nieuwe dag: open TRECK": "नया दिन: TRECK खोलें", "Reeks van %d dagen": "%d दिनों की स्ट्रीक", "Log vandaag iets om hem te houden": "इसे बनाए रखने के लिए आज कुछ लॉग करें", "Log iets om je reeks van %d dagen te houden": "अपनी %d दिनों की स्ट्रीक बचाने के लिए कुछ लॉग करें"],
    "id": ["Trecky mist je": "Trecky kangen kamu", "Trecky is slapjes": "Trecky lemas", "Trecky is opgeladen": "Trecky terisi penuh", "Open de app om je dag te zien": "Buka aplikasi untuk melihat harimu", "Tik om iets toe te voegen": "Ketuk untuk menambahkan sesuatu", "kcal over": "kcal tersisa", "kcal te veel": "kcal kelebihan", "Wat je vandaag nog mag eten.": "Sisa jatah makanmu hari ini.", "Scan product": "Pindai produk", "Scan direct een streepjescode.": "Pindai barcode langsung.", "Nieuwe dag: open TRECK": "Hari baru: buka TRECK", "Reeks van %d dagen": "Streak %d hari", "Log vandaag iets om hem te houden": "Catat sesuatu hari ini untuk mempertahankannya", "Log iets om je reeks van %d dagen te houden": "Catat sesuatu untuk mempertahankan streak %d harimu"],
    "ru": ["Trecky mist je": "Trecky скучает", "Trecky is slapjes": "Trecky вялый", "Trecky is opgeladen": "Trecky заряжен", "Open de app om je dag te zien": "Открой приложение, чтобы увидеть свой день", "Tik om iets toe te voegen": "Нажми, чтобы добавить", "kcal over": "kcal осталось", "kcal te veel": "kcal сверх", "Wat je vandaag nog mag eten.": "Что тебе ещё можно съесть сегодня.", "Scan product": "Сканировать продукт", "Scan direct een streepjescode.": "Сразу отсканировать штрихкод.", "Nieuwe dag: open TRECK": "Новый день: открой TRECK", "Reeks van %d dagen": "Серия: %d дней", "Log vandaag iets om hem te houden": "Запиши что-нибудь сегодня, чтобы сохранить", "Log iets om je reeks van %d dagen te houden": "Запиши что-нибудь, чтобы сохранить серию из %d дней"],
]
// i18n:eind
// Systeem- of app-taal van iOS; onbekend = Engels.
private func systaal() -> String {
    for p in Locale.preferredLanguages {
        var c = String(p.prefix(2)); if c == "no" || c == "nn" { c = "nb" }
        if c == "nl" || talen[c] != nil { return c }
    }
    return "en"
}
private func T(_ nl: String, _ l: String) -> String { l == "nl" ? nl : talen[l]?[nl] ?? talen["en"]?[nl] ?? nl }
private func la(_ nl: Bool) -> String { if nl { return "nl" }; let s = systaal(); return s == "nl" ? "en" : s }
private func dag(_ t: Date) -> String {
    let f = DateFormatter(); f.calendar = Calendar(identifier: .gregorian); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"
    return f.string(from: t)
}
// 23 dec: Treckys stemming. De app geeft energie (e), of die dag gelogd is (t) en de datum (ed); elke gemiste dag daarna -20.
// Grenzen gelijk aan public/mascot/trecky.js (stemming) en de Android-widget.
private func stemming(_ p: Pakket, _ now: Date) -> String {
    guard let e = p.e, let ed = p.ed else { return "neutraal" }
    let f = DateFormatter(); f.calendar = Calendar(identifier: .gregorian); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"
    guard let van = f.date(from: ed) else { return "neutraal" }
    var gemist = Calendar.current.dateComponents([.day], from: van, to: Calendar.current.startOfDay(for: now)).day ?? 0
    if gemist > 0 && p.t == 1 { gemist -= 1 }
    let nu = max(0, e - 20 * max(0, gemist))
    return nu < 20 ? "verdrietig" : nu < 40 ? "sip" : nu < 70 ? "neutraal" : nu < 90 ? "blij" : "opgeladen"
}
private func zin(_ stem: String, _ l: String) -> String? {
    switch stem {
    case "verdrietig": return T("Trecky mist je", l)
    case "sip": return T("Trecky is slapjes", l)
    case "opgeladen": return T("Trecky is opgeladen", l)
    default: return nil
    }
}
struct Trecky: View {
    var stem = "neutraal"
    var body: some View {
        if let d = Data(base64Encoded: treckyPng[stem] ?? treckyPng["neutraal"]!), let i = UIImage(data: d) {
            Image(uiImage: i).resizable().scaledToFit().accessibilityLabel("Trecky")
        }
    }
}

private func lees(_ now: Date) -> Entry {
    let s = Gedeeld.lees()
    guard let p = try? JSONDecoder().decode(Pakket.self, from: Data(s.utf8)), p.g > 0 else {
        return Entry(date: now, k: 0, g: 0, taal: systaal(), leeg: true)
    }
    return Entry(date: now, k: p.d == dag(now) ? p.k : 0, g: p.g, taal: p.ui ?? (p.l == "en" ? "en" : "nl"), leeg: false, stem: stemming(p, now))
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry { Entry(date: Date(), k: 1250, g: 2100, taal: systaal(), leeg: false, stem: "blij") }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) { completion(context.isPreview ? placeholder(in: context) : lees(Date())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        let now = Date(), morgen = Calendar.current.startOfDay(for: now.addingTimeInterval(86400))
        // om middernacht terug naar 0 gegeten; 23 dec: ook zonder de app te openen zakt Trecky elke dag een trap
        let dagen = (0..<6).compactMap { Calendar.current.date(byAdding: .day, value: $0, to: morgen) }
        completion(Timeline(entries: [lees(now)] + dagen.map { lees($0) }, policy: .after(morgen.addingTimeInterval(60))))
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
                Text(over >= 0 ? T("kcal over", e.taal) : T("kcal te veel", e.taal)).font(.system(size: 11)).foregroundColor(.secondary)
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
                    Trecky().frame(width: 56, height: 56)
                    Text(T("Open de app om je dag te zien", e.taal)).font(.system(size: 13))
                }
            } else if family == .systemMedium {
                HStack(spacing: 12) {
                    Ring(e: e).frame(width: 104, height: 104)
                    VStack(alignment: .leading, spacing: 4) {
                        Text("TRECK").font(.system(size: 15, weight: .heavy)).foregroundColor(accent)
                        Text("\(e.k) / \(e.g) kcal").font(.system(size: 16, weight: .semibold)).minimumScaleFactor(0.7).lineLimit(1)
                        Text(zin(e.stem, e.taal) ?? T("Tik om iets toe te voegen", e.taal)).font(.system(size: 11)).foregroundColor(.secondary).lineLimit(2)
                    }
                    Spacer(minLength: 0)
                    Trecky(stem: e.stem).frame(width: 76, height: 76)
                }
            } else {
                VStack(spacing: 2) {
                    Trecky(stem: e.stem).frame(maxHeight: 74)
                    let over = e.g - e.k
                    Text("\(abs(over))").font(.system(size: 24, weight: .bold, design: .rounded)).minimumScaleFactor(0.6).lineLimit(1)
                    Text(over >= 0 ? T("kcal over", e.taal) : T("kcal te veel", e.taal)).font(.system(size: 11)).foregroundColor(.secondary)
                    ProgressView(value: min(1, Double(e.k) / Double(max(1, e.g)))).tint(over < 0 ? Color.red : accent)
                }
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
            .description(T("Wat je vandaag nog mag eten.", systaal()))
            .supportedFamilies([.systemSmall, .systemMedium])
    }
}

// 13 dec: tweede widget: één tik opent direct de bestaande barcodescanner in de app (treck://scan, geen tweede scanner).
struct ScanEntry: TimelineEntry { let date: Date }
struct ScanProvider: TimelineProvider {
    func placeholder(in context: Context) -> ScanEntry { ScanEntry(date: Date()) }
    func getSnapshot(in context: Context, completion: @escaping (ScanEntry) -> Void) { completion(ScanEntry(date: Date())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<ScanEntry>) -> Void) { completion(Timeline(entries: [ScanEntry(date: Date())], policy: .after(Calendar.current.startOfDay(for: Date().addingTimeInterval(86400))))) }
}
struct ScanView: View {
    var body: some View {
        let taal = systaal()
        VStack(spacing: 6) {
            HStack(spacing: 4) {
                Trecky(stem: lees(Date()).stem).frame(width: 64, height: 64)
                Image(systemName: "barcode.viewfinder").font(.system(size: 36, weight: .semibold)).foregroundColor(accent)
            }
            Text(T("Scan product", taal)).font(.system(size: 14, weight: .semibold))
        }
        .widgetURL(URL(string: "treck://scan"))
        .widgetBackground()
    }
}
struct TRECKScanWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "TRECKScanWidget", provider: ScanProvider()) { _ in ScanView() }
            .configurationDisplayName("TRECK scanner")
            .description(T("Scan direct een streepjescode.", systaal()))
            .supportedFamilies([.systemSmall])
    }
}

// 24 dec: Live Activity zoals Duolingo: alleen als de reeks afloopt (vandaag nog niets gelogd). Aftellen tot middernacht.
// Gestart door de server (APNs push-to-start) of door de app (TreckWidgetPlugin.live). Deze struct staat ook in MainViewController.swift en moet gelijk blijven;
// namen en velden moeten ook gelijk zijn aan src/push.js (liveStart) in de privé-repo.
@available(iOS 16.2, *)
struct TreckLiveAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable { var s: Int; var nl: Bool }
    var d: String
}

// Middernacht aan het eind van dag d.
private func einde(_ d: String) -> Date {
    let f = DateFormatter(); f.calendar = Calendar(identifier: .gregorian); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"
    let start = f.date(from: d) ?? Calendar.current.startOfDay(for: Date())
    return Calendar.current.date(byAdding: .day, value: 1, to: start) ?? Date()
}

@available(iOS 16.2, *)
struct LiveTijd: View {
    let d: String
    var body: some View {
        let nu = Date()
        Text(timerInterval: nu...max(nu, einde(d)), countsDown: true).monospacedDigit().multilineTextAlignment(.trailing)
    }
}

@available(iOS 16.2, *)
struct LiveLock: View {
    let d: String
    let s: TreckLiveAttributes.ContentState
    let oud: Bool
    var body: some View {
        HStack(spacing: 14) {
            Trecky(stem: oud ? "neutraal" : "sip").frame(width: 48, height: 48)
            if oud {
                Text(T("Nieuwe dag: open TRECK", la(s.nl))).font(.system(size: 15, weight: .semibold))
                Spacer(minLength: 0)
            } else {
                VStack(alignment: .leading, spacing: 2) {
                    Label(String(format: T("Reeks van %d dagen", la(s.nl)), s.s), systemImage: "flame.fill").font(.system(size: 17, weight: .bold, design: .rounded)).foregroundColor(accent)
                    Text(T("Log vandaag iets om hem te houden", la(s.nl))).font(.system(size: 13)).foregroundColor(.secondary)
                }
                Spacer(minLength: 0)
                LiveTijd(d: d).font(.system(size: 20, weight: .bold, design: .rounded)).frame(width: 90)
            }
        }.padding(14)
    }
}

@available(iOS 16.2, *)
struct TRECKLive: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: TreckLiveAttributes.self) { c in
            LiveLock(d: c.attributes.d, s: c.state, oud: c.isStale)
        } dynamicIsland: { c in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) { Trecky(stem: "sip").frame(width: 44, height: 44).padding(.leading, 4) }
                DynamicIslandExpandedRegion(.trailing) { LiveTijd(d: c.attributes.d).font(.system(size: 20, weight: .bold, design: .rounded)).frame(width: 90) }
                DynamicIslandExpandedRegion(.bottom) { Text(String(format: T("Log iets om je reeks van %d dagen te houden", la(c.state.nl)), c.state.s)).font(.system(size: 13)) }
            } compactLeading: {
                Image(systemName: "flame.fill").foregroundColor(accent)
            } compactTrailing: {
                LiveTijd(d: c.attributes.d).font(.system(size: 13, weight: .semibold, design: .rounded)).frame(width: 56)
            } minimal: {
                Image(systemName: "flame.fill").foregroundColor(accent)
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

// Trecky per stemming, gerenderd uit public/mascot/trecky.svg (240 px). In de broncode: geen aanpassing van het Xcode-project nodig.
private let treckyPng: [String: String] = [
    "neutraal": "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",
    "blij": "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",
    "opgeladen": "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",
    "sip": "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",
    "verdrietig": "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",
]
