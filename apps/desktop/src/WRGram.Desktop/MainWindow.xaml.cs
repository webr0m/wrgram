using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using Microsoft.Web.WebView2.Core;

namespace WRGram.Desktop;

public partial class MainWindow : Window
{
    private const string VirtualHost = "wrgram.local";
    private const string UiOrigin = "https://" + VirtualHost;
    private const string MediaHost = "media.wrgram.test";
    private const string MediaOrigin = "https://" + MediaHost;
    internal const string UiAddress = UiOrigin + "/index.html";

    private DesktopBridge? _bridge;

    public MainWindow()
    {
        InitializeComponent();
        Loaded += OnLoaded;
    }

    private async void OnLoaded(object sender, RoutedEventArgs e)
    {
        Loaded -= OnLoaded;
        try
        {
            await StartAsync();
        }
        catch (Exception ex)
        {
            SplashText.Text = "No se pudo iniciar WRGram Desktop.\n\n" + ex.Message;
        }
    }

    private async Task StartAsync()
    {
        var ui = ResolveUiDirectory();
        if (ui == null)
        {
            SplashText.Text = "No se encontró la interfaz web compilada.\n\nEjecuta la compilación de apps/mobile-ui (genera dist) y vuelve a compilar este proyecto. También puedes indicar una carpeta con WRGRAM_UI_DIR.";
            return;
        }

        var dataFolder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "WRGram", "WebView2");
        Directory.CreateDirectory(dataFolder);
        var environment = await CoreWebView2Environment.CreateAsync(userDataFolder: dataFolder);
        await Web.EnsureCoreWebView2Async(environment);

        var core = Web.CoreWebView2;
        core.Settings.AreDefaultContextMenusEnabled = false;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.IsSwipeNavigationEnabled = false;
        core.Settings.AreDevToolsEnabled = Environment.GetEnvironmentVariable("WRGRAM_DEBUG") == "1";

        // Permitir cámara, micrófono, notificaciones y portapapeles para videollamadas dentro del WebView2.
        core.PermissionRequested += OnPermissionRequested;

        core.SetVirtualHostNameToFolderMapping(VirtualHost, ui, CoreWebView2HostResourceAccessKind.DenyCors);
        core.AddWebResourceRequestedFilter(MediaOrigin + "/media/*", CoreWebView2WebResourceContext.All,
            CoreWebView2WebResourceRequestSourceKinds.All);
        core.WebResourceRequested += OnWebResourceRequested;
        core.NavigationStarting += OnNavigationStarting;
        core.NewWindowRequested += OnNewWindowRequested;

        _bridge = new DesktopBridge(core, Dispatcher);
        _bridge.MessageFromWeb += OnMessageFromWeb;

        await InstallShimAsync(core);

        Web.NavigationCompleted += OnNavigationCompleted;
        core.Navigate(UiAddress);
    }

    private void OnPermissionRequested(object? sender, CoreWebView2PermissionRequestedEventArgs e)
    {
        // Conceder automáticamente cámara, micrófono, notificaciones, portapapeles y geolocalización
        // dentro del origen de la app. Los demás orígenes se deniegan.
        var host = new Uri(e.Uri).Host;
        if (host == VirtualHost || host == MediaHost)
        {
            if (e.PermissionKind == CoreWebView2PermissionKind.Microphone ||
                e.PermissionKind == CoreWebView2PermissionKind.Camera ||
                e.PermissionKind == CoreWebView2PermissionKind.Notifications ||
                e.PermissionKind == CoreWebView2PermissionKind.Geolocation ||
                e.PermissionKind == CoreWebView2PermissionKind.ClipboardRead ||
                e.PermissionKind == CoreWebView2PermissionKind.ClipboardWrite)
            {
                e.State = CoreWebView2PermissionState.Allow;
                return;
            }
        }
        e.State = CoreWebView2PermissionState.Deny;
    }

    private void OnMessageFromWeb(string raw)
    {
        try
        {
            using var document = JsonDocument.Parse(raw);
            if (document.RootElement.ValueKind != JsonValueKind.Object) return;
            if (!document.RootElement.TryGetProperty("method", out var methodEl)) return;
            var method = methodEl.GetString() ?? "";
            var args = document.RootElement.TryGetProperty("params", out var p) ? p : default;
            var id = document.RootElement.TryGetProperty("id", out var idEl) ? idEl.GetString() ?? "" : "";

            switch (method)
            {
                case "desktop.showNotification":
                    _bridge?.ShowNotification(
                        GetString(args, "title", "WRGram"),
                        GetString(args, "body", ""));
                    break;
                case "desktop.pickFile":
                    _bridge?.PickFile(GetString(args, "accept", ""), id);
                    break;
                case "desktop.saveFile":
                    _bridge?.SaveFile(GetString(args, "name", "archivo"), GetString(args, "blob", ""), id);
                    break;
            }
        }
        catch { /* Mensaje no válido, se ignora. */ }
    }

    private static string GetString(JsonElement el, string name, string fallback)
    {
        return el.ValueKind == JsonValueKind.Object && el.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String
            ? v.GetString() ?? fallback
            : fallback;
    }

    private async Task InstallShimAsync(CoreWebView2 core)
    {
        const string shim = $$"""
            if (window.self !== window.top || window.location.href !== '{{UiAddress}}') return;
            window.WRGRAM_MEDIA_BASE = '{{MediaOrigin}}';
            window.WRGramNative = {
              onmessage: null,
              postMessage: function (message) { window.chrome.webview.postMessage(String(message)); }
            };
            window.chrome.webview.addEventListener('message', function (event) {
              var handler = window.WRGramNative.onmessage;
              if (!handler) return;
              handler({ data: typeof event.data === 'string' ? event.data : JSON.stringify(event.data) });
            });
            // Puente de escritorio nativo embebido en la PWA.
            // Lógica de Telegram vive en la web; este puente solo expone lo que el navegador no puede hacer.
            window.wrgramDesktop = {
              showNotification: function(title, body) {
                return new Promise(function(resolve) {
                  var id = 'notify_' + Date.now();
                  window.__wrgramDesktopPending = window.__wrgramDesktopPending || {};
                  window.__wrgramDesktopPending[id] = resolve;
                  window.WRGramNative.postMessage(JSON.stringify({
                    id: id,
                    method: 'desktop.showNotification',
                    params: { title: String(title), body: String(body) }
                  }));
                });
              },
              pickFile: function(accept) {
                return new Promise(function(resolve) {
                  var id = 'file_' + Date.now();
                  window.__wrgramDesktopPending = window.__wrgramDesktopPending || {};
                  window.__wrgramDesktopPending[id] = resolve;
                  window.WRGramNative.postMessage(JSON.stringify({
                    id: id,
                    method: 'desktop.pickFile',
                    params: { accept: String(accept ?? ''), id: id }
                  }));
                });
              },
              saveFile: function(name, blobBase64) {
                return new Promise(function(resolve) {
                  var id = 'save_' + Date.now();
                  window.__wrgramDesktopPending = window.__wrgramDesktopPending || {};
                  window.__wrgramDesktopPending[id] = resolve;
                  window.WRGramNative.postMessage(JSON.stringify({
                    id: id,
                    method: 'desktop.saveFile',
                    params: { name: String(name), blob: String(blobBase64 ?? ''), id: id }
                  }));
                });
              },
            };
            """;
        await core.AddScriptToExecuteOnDocumentCreatedAsync("(function () {\n" + shim + "\n})();");
    }

    private void OnNavigationCompleted(object? sender, CoreWebView2NavigationCompletedEventArgs e)
    {
        if (e.IsSuccess)
        {
            Splash.Visibility = Visibility.Collapsed;
        }
        else
        {
            SplashText.Text = $"No se pudo cargar la interfaz (error {e.WebErrorStatus}).";
        }
    }

    private static void OnNavigationStarting(object? sender, CoreWebView2NavigationStartingEventArgs e)
    {
        if (e.Uri == UiAddress) return;
        e.Cancel = true;
        OpenExternal(e.Uri);
    }

    private static void OnNewWindowRequested(object? sender, CoreWebView2NewWindowRequestedEventArgs e)
    {
        e.Handled = true;
        OpenExternal(e.Uri);
    }

    private static void OpenExternal(string url)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri)) return;
        if ((uri.Scheme != "http" && uri.Scheme != "https") || uri.Host == VirtualHost || uri.Host == MediaHost) return;
        try { Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true }); }
        catch { }
    }

    private void OnWebResourceRequested(object? sender, CoreWebView2WebResourceRequestedEventArgs e)
    {
        var environment = Web.CoreWebView2.Environment;
        const string headers = "Access-Control-Allow-Origin: " + UiOrigin + "\r\n"
            + "Access-Control-Expose-Headers: Accept-Ranges, Content-Range\r\n"
            + "Cache-Control: no-store\r\nX-Content-Type-Options: nosniff";
        try
        {
            var path = new Uri(e.Request.Uri).AbsolutePath;
            if (!path.StartsWith("/media/", StringComparison.Ordinal) || !long.TryParse(path[7..], out var id))
            {
                e.Response = environment.CreateWebResourceResponse(null, 404, "Not Found", headers);
                return;
            }
            // En la arquitectura PWA los medios los sirve la web/gateway; el escritorio no aloja medios propios.
            e.Response = environment.CreateWebResourceResponse(null, 404, "Not Found", headers);
        }
        catch
        {
            e.Response = environment.CreateWebResourceResponse(null, 404, "Not Found", headers);
        }
    }

    private static string? ResolveUiDirectory()
    {
        var overrideDirectory = Environment.GetEnvironmentVariable("WRGRAM_UI_DIR");
        if (!string.IsNullOrWhiteSpace(overrideDirectory) && File.Exists(Path.Combine(overrideDirectory, "index.html")))
            return Path.GetFullPath(overrideDirectory);

        var extracted = ExtractEmbeddedUi();
        if (extracted != null) return extracted;

        var bundled = Path.Combine(AppContext.BaseDirectory, "ui");
        return File.Exists(Path.Combine(bundled, "index.html")) ? Path.GetFullPath(bundled) : null;
    }

    private static string? ExtractEmbeddedUi()
    {
        var root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "WRGram", "ui");
        var assembly = typeof(MainWindow).Assembly;
        var found = false;
        foreach (var resource in assembly.GetManifestResourceNames())
        {
            var name = resource.Replace('\\', '/');
            if (!name.StartsWith("ui/", StringComparison.Ordinal)) continue;
            var target = Path.GetFullPath(Path.Combine(root, name[3..].Replace('/', Path.DirectorySeparatorChar)));
            if (!target.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)) continue;
            Directory.CreateDirectory(Path.GetDirectoryName(target)!);
            using var source = assembly.GetManifestResourceStream(resource);
            if (source == null) continue;
            using var destination = File.Create(target);
            source.CopyTo(destination);
            found = true;
        }
        return found && File.Exists(Path.Combine(root, "index.html")) ? root : null;
    }

    [DllImport("dwmapi.dll", PreserveSig = true)]
    private static extern int DwmSetWindowAttribute(IntPtr window, int attribute, ref int value, int size);

    protected override void OnClosed(EventArgs e)
    {
        base.OnClosed(e);
        _bridge = null;
    }
}
