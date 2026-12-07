using System.Text.Json;
using WRGram.Desktop;

var count = 0;
void Check(bool value, string name)
{
    if (!value) throw new Exception(name);
    count++;
}
foreach (var address in new[] {
    DesktopPolicy.AppAddress, "https://wrgram.webrom.cc/app", "https://wrgram.webrom.cc/app/?update=1",
    "https://wrgram.webrom.cc:443/app/offline.html", "https://wrgram.webrom.cc/app/#chat"
}) Check(DesktopPolicy.IsApp(address), "Allow app " + address);
foreach (var address in new[] {
    "", "http://wrgram.webrom.cc/app/", "https://wrgram.webrom.cc:444/app/",
    "https://wrgram.webrom.cc.evil.test/app/", "https://evil.test/app/", "file:///app/index.html",
    "https://user@wrgram.webrom.cc/app/", "https://wrgram.webrom.cc/application/",
    "https://wrgram.webrom.cc/api/health", "https://wrgram.webrom.cc/app/../android/privacy/"
}) Check(!DesktopPolicy.IsApp(address), "Deny app " + address);
Check(DesktopPolicy.IsDownload("https://wrgram.webrom.cc/api/v1/telegram/media/123?b=build"), "Media");
Check(DesktopPolicy.IsDownload("blob:https://wrgram.webrom.cc/example"), "Owned blob");
Check(!DesktopPolicy.IsDownload("blob:https://evil.test/example"), "Foreign blob");
Check(!DesktopPolicy.IsDownload("https://wrgram.webrom.cc.evil.test/api/v1/telegram/media/1"), "Foreign media");
foreach (var address in new[] { "about:blank", "https://telegram.org/tos", DesktopPolicy.AppAddress })
    Check(DesktopPolicy.IsPopup(address), "Embedded popup");
foreach (var address in new[] { "javascript:alert(1)", "file:///C:/Windows/win.ini", "data:text/html,hi", "tg://call", "https://user@evil.test" })
    Check(!DesktopPolicy.IsPopup(address), "No unsafe popup");
string Envelope(string method, object? id = null, string? channel = null) =>
    JsonSerializer.Serialize(new { channel = channel ?? DesktopPolicy.Channel, id = id ?? "test-123", method });
foreach (var method in new[] { "info", "window.minimize", "window.restore" })
{
    Check(DesktopPolicy.TryReadRequest(Envelope(method), out var id, out var got) && id == "test-123" && got == method, "Valid request");
}
foreach (var raw in new[] {
    "", "[]", "null", "{", Envelope("executeScript"), Envelope("desktop.saveFile"), Envelope("call.open"),
    Envelope("info", 17), Envelope("info", ""), Envelope("info", "a_b"), Envelope("info", new string('a', 65)),
    Envelope("info", channel: "other"), new string(' ', 4097)
}) Check(!DesktopPolicy.TryReadRequest(raw, out _, out _), "Invalid native request");
Console.WriteLine($"Desktop policy: {count} checks passed.");
