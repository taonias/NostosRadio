using System.Text.Json;

namespace Nostos.Api.Integrations;

public sealed record StreamStatus(bool Online, string? Title, int? Listeners);

/// <summary>Reads Icecast 2 status-json.xsl (now playing + listener count).</summary>
public sealed class IcecastClient(HttpClient http)
{
    public async Task<StreamStatus> GetStatusAsync(string url, string? mountPoint, CancellationToken ct)
    {
        await using var stream = await http.GetStreamAsync(url, ct);
        using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ct);
        if (!doc.RootElement.TryGetProperty("icestats", out var stats) || !stats.TryGetProperty("source", out var source))
            return new StreamStatus(false, null, null);

        JsonElement? selected = null;
        if (source.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in source.EnumerateArray())
            {
                selected ??= item;
                if (mountPoint is { Length: > 0 } && Str(item, "listenurl") is { } listen && listen.EndsWith(mountPoint, StringComparison.OrdinalIgnoreCase))
                {
                    selected = item;
                    break;
                }
            }
        }
        else if (source.ValueKind == JsonValueKind.Object)
        {
            selected = source;
        }

        if (selected is not { } s) return new StreamStatus(false, null, null);

        int? listeners = s.TryGetProperty("listeners", out var l) && l.TryGetInt32(out var n) ? n : null;
        var title = Str(s, "title") ?? Combine(Str(s, "artist"), Str(s, "song"));
        return new StreamStatus(true, title, listeners);
    }

    private static string? Str(JsonElement e, string name) =>
        e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(v.GetString())
            ? v.GetString()!.Trim()
            : null;

    private static string? Combine(string? artist, string? song) =>
        song is null ? null : artist is null ? song : $"{artist} - {song}";
}
