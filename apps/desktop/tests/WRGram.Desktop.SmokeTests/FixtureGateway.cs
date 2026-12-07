using System.IO;
using System.Text;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using WRGram.Desktop;

/// <summary>Deterministic UI test server. Intercepts this test WebView only, never production.</summary>
internal sealed class FixtureGateway
{
    private readonly string _root = Path.GetFullPath("apps/web/dist");
    private bool _active;
    internal bool FailNextAppNavigation { get; set; }
    internal bool SawSessionCookie { get; private set; }
    private static readonly object Access = new { @checked = true, allowed = true, blocked = false, expiresAt = 0 };
    private static readonly string QrImage = "data:image/svg+xml;base64," + Convert.ToBase64String(Encoding.UTF8.GetBytes(
        """<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="white"/><text x="5" y="50">TEST ONLY</text></svg>"""));
    private object State => new { auth = "qr", consent = true, access = Access, platform = "web", qrImage = QrImage };

    internal void Attach(CoreWebView2 core)
    {
        if (!File.Exists(Path.Combine(_root, "app/index.html"))) throw new InvalidOperationException("Run pnpm build before the WebView2 fixture test.");
        core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All, CoreWebView2WebResourceRequestSourceKinds.All);
        core.WebResourceRequested += (_, e) =>
        {
            var uri = new Uri(e.Request.Uri);
            void Reply(int status, string mime, byte[] bytes, string headers = "") =>
                e.Response = core.Environment.CreateWebResourceResponse(new MemoryStream(bytes), status,
                    status == 200 ? "OK" : "Not Found", "Content-Type: " + mime + "\r\nCache-Control: no-store\r\n" + headers);
            void Json(object body, string headers = "") => Reply(200, "application/json", JsonSerializer.SerializeToUtf8Bytes(body), headers);
            if (!DesktopPolicy.IsOrigin(uri.AbsoluteUri)) { Reply(403, "text/plain", []); return; }
            var path = uri.AbsolutePath;
            if (path == "/app/" && FailNextAppNavigation)
            {
                FailNextAppNavigation = false;
                Reply(503, "text/plain", Encoding.UTF8.GetBytes("Fixture offline"));
                return;
            }
            if (path == "/api/v1/telegram/session")
            {
                var cookies = e.Request.Headers.Contains("Cookie") ? e.Request.Headers.GetHeader("Cookie") : "";
                SawSessionCookie |= cookies.Contains("wrgram_smoke=session", StringComparison.Ordinal);
                if (e.Request.Method == "POST") _active = true;
                Json(new { enabled = true, active = _active, auth = new { step = "phone" }, access = Access },
                    _active ? "Set-Cookie: wrgram_smoke=session; Path=/; Secure; HttpOnly; SameSite=Strict" : "");
                return;
            }
            if (path == "/api/v1/telegram/session/logout") { _active = false; Json(new { ok = true }); return; }
            if (path == "/api/v1/telegram/updates")
            {
                Reply(200, "text/event-stream", Encoding.UTF8.GetBytes("data: " + JsonSerializer.Serialize(new { type = "state", snapshot = true, state = State }) + "\n\n"));
                return;
            }
            if (path == "/api/v1/telegram/rpc")
            {
                using var doc = JsonDocument.Parse(e.Request.Content);
                var id = doc.RootElement.GetProperty("id").GetString();
                var method = doc.RootElement.GetProperty("method").GetString();
                Json(new { id, result = method == "state" ? State : (object)true }); return;
            }
            var relative = Uri.UnescapeDataString(path.TrimStart('/'));
            if (relative.EndsWith('/')) relative += "index.html";
            var file = Path.GetFullPath(Path.Combine(_root, relative));
            if (!file.StartsWith(_root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) || !File.Exists(file))
            { Reply(404, "text/plain", []); return; }
            var mime = Path.GetExtension(file) switch {
                ".js" or ".mjs" => "text/javascript", ".css" => "text/css", ".html" => "text/html",
                ".svg" => "image/svg+xml", ".png" => "image/png", ".json" => "application/json",
                ".webmanifest" => "application/manifest+json", ".wasm" => "application/wasm", _ => "application/octet-stream",
            };
            Reply(200, mime, File.ReadAllBytes(file), HeadersForPath(path));
        };
    }

    private string HeadersForPath(string path)
    {
        var headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        var matches = false;
        foreach (var line in File.ReadLines(Path.Combine(_root, "_headers")))
        {
            if (string.IsNullOrWhiteSpace(line) || line.TrimStart().StartsWith('#')) continue;
            if (!char.IsWhiteSpace(line[0]))
            {
                matches = line.EndsWith('*') ? path.StartsWith(line[..^1], StringComparison.Ordinal) : path == line;
                continue;
            }
            if (!matches) continue;
            var value = line.Trim();
            if (value.StartsWith("! ", StringComparison.Ordinal)) { headers.Remove(value[2..]); continue; }
            var colon = value.IndexOf(':');
            if (colon > 0) headers[value[..colon]] = value[(colon + 1)..].Trim();
        }
        // Reply already supplies Content-Type and Cache-Control.
        return string.Join("\r\n", headers.Where(pair => pair.Key != "Cache-Control").Select(pair => pair.Key + ": " + pair.Value));
    }
}
