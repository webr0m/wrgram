using System.Text.Json;
using System.Windows;
using Microsoft.Web.WebView2.Core;

namespace WRGram.Desktop;

/// <summary>Small, origin-checked Windows bridge. Never handles Telegram RPC or file bytes.</summary>
public sealed class DesktopBridge : IDisposable
{
    private readonly CoreWebView2 _web;
    private readonly Window _window;
    private bool _disposed;

    public DesktopBridge(CoreWebView2 web, Window window)
    {
        _web = web;
        _window = window;
        _web.WebMessageReceived += OnMessage;
    }

    public static string LoadScript()
    {
        using var stream = typeof(DesktopBridge).Assembly.GetManifestResourceStream("desktop-shell.js")
            ?? throw new InvalidOperationException("Falta el puente de Windows.");
        using var reader = new System.IO.StreamReader(stream);
        return reader.ReadToEnd();
    }

    private void OnMessage(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (_disposed || !DesktopPolicy.IsApp(e.Source) || !DesktopPolicy.IsApp(_web.Source)) return;
        try
        {
            var raw = e.TryGetWebMessageAsString();
            if (!DesktopPolicy.TryReadRequest(raw, out var id, out var method)) return;
            object result;
            switch (method)
            {
                case "info":
                    result = new
                    {
                        platform = "windows", transport = "web",
                        version = typeof(DesktopBridge).Assembly.GetName().Version?.ToString(),
                    };
                    break;
                case "window.minimize":
                    _window.WindowState = WindowState.Minimized;
                    result = true;
                    break;
                case "window.restore":
                    _window.WindowState = WindowState.Normal;
                    _window.Activate();
                    result = true;
                    break;
                default: return;
            }
            _web.PostWebMessageAsString(JsonSerializer.Serialize(new { channel = DesktopPolicy.Channel, id, result }));
        }
        catch (Exception ex) when (ex is ArgumentException or InvalidOperationException or System.Runtime.InteropServices.COMException)
        {
            // The document or the window may have closed. The JS timeout settles the pending request.
        }
    }

    public void Dispose()
    {
        if (_disposed) return;
        _disposed = true;
        _web.WebMessageReceived -= OnMessage;
    }
}
