using Microsoft.Extensions.Options;
using Nostos.Api.Data;
using Nostos.Api.Domain;
using Nostos.Api.Integrations;
using Nostos.Api.Options;
using Nostos.Api.Services;

namespace Nostos.Api.Background;

/// <summary>Polls the stream server for "now playing" and listener count, and keeps a live track history.</summary>
public sealed class StreamMetadataWorker(
    IServiceScopeFactory scopes,
    IOptionsMonitor<StreamOptions> options,
    NowPlayingState state,
    TimeProvider clock,
    ILogger<StreamMetadataWorker> logger) : PeriodicWorker(scopes, logger)
{
    protected override TimeSpan InitialDelay => TimeSpan.FromSeconds(2);

    protected override bool IsEnabled =>
        string.Equals(options.CurrentValue.MetadataProvider, "Icecast", StringComparison.OrdinalIgnoreCase) &&
        !string.IsNullOrWhiteSpace(options.CurrentValue.MetadataUrl);

    protected override TimeSpan Interval => TimeSpan.FromSeconds(Math.Max(5, options.CurrentValue.PollSeconds));

    protected override async Task RunOnceAsync(IServiceProvider services, CancellationToken ct)
    {
        var o = options.CurrentValue;
        var now = clock.GetUtcNow();
        StreamStatus status;
        try
        {
            status = await services.GetRequiredService<IcecastClient>().GetStatusAsync(o.MetadataUrl!, o.MountPoint, ct);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or System.Text.Json.JsonException)
        {
            logger.LogWarning("Stream status unavailable: {Message}", ex.Message);
            var previous = state.Current;
            state.Set(previous with { StreamOnline = false, UpdatedAt = now });
            return;
        }

        var current = state.Current;
        var title = status.Title;
        var ignored = title is null || o.IgnoreTitles.Any(t => string.Equals(t, title, StringComparison.OrdinalIgnoreCase));
        var (artist, song) = ignored ? (null, null) : Split(title!, o.TitleSeparator);
        var changed = !ignored && (song != current.Title || artist != current.Artist);

        state.Set(new NowPlayingState.Snapshot(
            ignored ? null : artist,
            ignored ? null : song,
            changed ? now : ignored ? null : current.TrackStartedAt,
            status.Listeners,
            status.Online,
            now));

        if (!changed) return;

        var db = services.GetRequiredService<NostosDbContext>();
        var (show, _) = await services.GetRequiredService<ScheduleService>().GetNowAsync(ct);
        db.LivePlays.Add(new LivePlay { PlayedAt = now, Artist = artist, Title = song!, Raw = title!, ShowId = show?.ShowId });
        await db.SaveChangesAsync(ct);
    }

    internal static (string? Artist, string Title) Split(string raw, string separator)
    {
        var index = raw.IndexOf(separator, StringComparison.Ordinal);
        return index > 0
            ? (raw[..index].Trim(), raw[(index + separator.Length)..].Trim())
            : (null, raw.Trim());
    }
}
