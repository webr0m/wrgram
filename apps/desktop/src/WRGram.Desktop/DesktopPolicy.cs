using System.Text.Json;

namespace WRGram.Desktop;

/// <summary>Trust boundaries shared by the host, native bridge and tests.</summary>
public static class DesktopPolicy
{
    public const string AppAddress = "https://wrgram.webrom.cc/app/";
    public const string Origin = "https://wrgram.webrom.cc";
    public const string Channel = "wrgram.desktop.v1";
    public const int MaxMessageLength = 4096;

    public static bool IsOrigin(string? value) =>
        Uri.TryCreate(value, UriKind.Absolute, out var uri) &&
        uri.Scheme == Uri.UriSchemeHttps && uri.Host == "wrgram.webrom.cc" &&
        uri.Port == 443 && uri.UserInfo.Length == 0;

    public static bool IsApp(string? value) =>
        IsOrigin(value) && Uri.TryCreate(value, UriKind.Absolute, out var uri) &&
        (uri.AbsolutePath == "/app" || uri.AbsolutePath.StartsWith("/app/", StringComparison.Ordinal));

    public static bool IsDownload(string? value) =>
        IsOrigin(value) && Uri.TryCreate(value, UriKind.Absolute, out var uri) &&
        uri.AbsolutePath.StartsWith("/api/v1/telegram/media/", StringComparison.Ordinal) ||
        value?.StartsWith("blob:" + Origin + "/", StringComparison.Ordinal) == true;

    public static bool IsPopup(string? value) =>
        value == "about:blank" || IsDownload(value) ||
        Uri.TryCreate(value, UriKind.Absolute, out var uri) &&
        uri.Scheme is "https" or "http" && uri.UserInfo.Length == 0;

    public static bool TryReadRequest(string raw, out string id, out string method)
    {
        id = method = "";
        if (raw.Length > MaxMessageLength) return false;
        try
        {
            using var doc = JsonDocument.Parse(raw);
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object ||
                !root.TryGetProperty("channel", out var channel) ||
                channel.ValueKind != JsonValueKind.String || channel.GetString() != Channel ||
                !root.TryGetProperty("id", out var key) || key.ValueKind != JsonValueKind.String ||
                !root.TryGetProperty("method", out var operation) || operation.ValueKind != JsonValueKind.String)
                return false;
            var requestId = key.GetString()!;
            if (requestId.Length is < 1 or > 64 ||
                requestId.Any(c => !char.IsAsciiLetterOrDigit(c) && c != '-')) return false;
            id = requestId;
            method = operation.GetString()!;
            return method is "info" or "window.minimize" or "window.restore";
        }
        catch (JsonException) { return false; }
    }
}
