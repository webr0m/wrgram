using System;
using System.IO;
using System.Text.Json;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;

namespace WRGram.Desktop;

/// <summary>
/// Puente mínimo entre el escritorio (.NET/WPF) y la PWA embebida en WebView2.
/// La lógica de Telegram (chats, llamadas, sesiones, medios) vive al 100 % en la
/// capa web. Este puente solo expone lo que el navegador no puede hacer por sí
/// mismo: notificaciones de Windows, selección y guardado de archivos, y
/// ejecución de JavaScript dentro del WebView2.
/// </summary>
public sealed class DesktopBridge
{
    private readonly CoreWebView2 _web;
    private readonly Dispatcher _dispatcher;
    private readonly JsonSerializerOptions _json = new(JsonSerializerDefaults.Web)
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
    };

    /// Evento disparado cuando la página web envía un mensaje al puente.
    public event Action<string>? MessageFromWeb;

    public DesktopBridge(CoreWebView2 web, Dispatcher dispatcher)
    {
        _web = web;
        _dispatcher = dispatcher;
        web.WebMessageReceived += OnWebMessageReceived;
    }

    private void OnWebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        try
        {
            var raw = e.TryGetWebMessageAsString();
            MessageFromWeb?.Invoke(raw);
        }
        catch { /* Mensaje no válido, se ignora. */ }
    }

    /// <summary>
    /// Ejecuta JavaScript dentro del WebView2 (ej. iniciar una llamada desde el escritorio).
    /// </summary>
    public Task ExecuteScriptAsync(string script)
    {
        return _web.ExecuteScriptAsync(script).AsTask();
    }

    /// <summary>
    /// Envía un mensaje desde .NET hacia la página web embebida.
    /// </summary>
    public void Post(string payload)
    {
        _dispatcher.BeginInvoke(() =>
        {
            try
            {
                _web.PostWebMessageAsString(payload);
            }
            catch
            {
                // La página puede estar navegando; el siguiente estado reenvía.
            }
        });
    }

    /// <summary>
    /// Muestra una notificación nativa de Windows.
    /// </summary>
    public void ShowNotification(string title, string body)
    {
        _dispatcher.BeginInvoke(() =>
        {
            try
            {
                using var notification = new System.Windows.Forms.NotifyIcon
                {
                    BalloonTipTitle = title,
                    BalloonTipText = body,
                    BalloonTipIcon = System.Windows.Forms.ToolTipIcon.Info,
                    Visible = true,
                };
                notification.ShowBalloonTip(3000);
            }
            catch
            {
                /* Notificaciones no críticas. */
            }
        });
    }

    /// <summary>
    /// Abre un diálogo de selección de archivos y devuelve la ruta elegida al web.
    /// </summary>
    public void PickFile(string accept, string id)
    {
        _dispatcher.BeginInvoke(() =>
        {
            try
            {
                using var dialog = new System.Windows.Forms.OpenFileDialog
                {
                    Multiselect = false,
                    Filter = string.IsNullOrWhiteSpace(accept) ? "Todos los archivos (*.*)|*.*" : accept,
                };
                if (dialog.ShowDialog() == System.Windows.Forms.DialogResult.OK)
                {
                    Post(JsonSerializer.Serialize(new
                    {
                        type = "file-picked",
                        id,
                        path = dialog.FileName,
                        name = Path.GetFileName(dialog.FileName),
                    }, _json));
                }
            }
            catch
            {
                Post(JsonSerializer.Serialize(new { type = "file-picked", id, error = "No se pudo abrir el selector." }, _json));
            }
        });
    }

    /// <summary>
    /// Abre un diálogo para guardar un archivo y devuelve la ruta elegida al web.
    /// </summary>
    public void SaveFile(string name, string blobBase64, string id)
    {
        _dispatcher.BeginInvoke(() =>
        {
            try
            {
                using var dialog = new System.Windows.Forms.SaveFileDialog
                {
                    FileName = name,
                    Filter = "Todos los archivos (*.*)|*.*",
                };
                if (dialog.ShowDialog() == System.Windows.Forms.DialogResult.OK)
                {
                    try
                    {
                        var bytes = Convert.FromBase64String(blobBase64);
                        File.WriteAllBytes(dialog.FileName, bytes);
                        Post(JsonSerializer.Serialize(new
                        {
                            type = "file-saved",
                            id,
                            path = dialog.FileName,
                            name = Path.GetFileName(dialog.FileName),
                        }, _json));
                    }
                    catch
                    {
                        Post(JsonSerializer.Serialize(new { type = "file-saved", id, error = "No se pudo guardar el archivo." }, _json));
                    }
                }
            }
            catch
            {
                Post(JsonSerializer.Serialize(new { type = "file-saved", id, error = "No se pudo abrir el selector." }, _json));
            }
        });
    }
}
