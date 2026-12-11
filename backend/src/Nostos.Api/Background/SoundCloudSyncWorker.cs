using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Nostos.Api.Common;
using Nostos.Api.Data;
using Nostos.Api.Domain;
using Nostos.Api.Integrations;
using Nostos.Api.Options;
using Nostos.Api.Services;

namespace Nostos.Api.Background;

/// <summary>Imports tracks from configured SoundCloud accounts / playlists as episodes.</summary>
public sealed class SoundCloudSyncWorker(
    IServiceScopeFactory scopes,
    IOptionsMonitor<SoundCloudOptions> options,
    ILogger<SoundCloudSyncWorker> logger) : PeriodicWorker(scopes, logger)
{
    protected override TimeSpan InitialDelay => TimeSpan.FromSeconds(20);
    protected override string SignalName => SyncSignal.SoundCloud;
    protected override bool IsEnabled => options.CurrentValue is { Enabled: true, ClientId.Length: > 0, Sources.Count: > 0 };
    protected override TimeSpan Interval => TimeSpan.FromMinutes(Math.Max(10, options.CurrentValue.SyncIntervalMinutes));

    protected override async Task RunOnceAsync(IServiceProvider services, CancellationToken ct)
    {
        var db = services.GetRequiredService<NostosDbContext>();
        var client = services.GetRequiredService<SoundCloudClient>();
        var o = options.CurrentValue;

        foreach (var source in o.Sources.Where(s => s.Id.Length > 0 && s.ShowSlug.Length > 0))
        {
            var tracks = string.Equals(source.Kind, "Playlist", StringComparison.OrdinalIgnoreCase)
                ? await client.GetPlaylistTracksAsync(source.Id, ct)
                : await client.GetUserTracksAsync(source.Id, o.MaxTracksPerSource, ct);

            var show = await db.Shows.FirstOrDefaultAsync(s => s.Slug == source.ShowSlug, ct);
            if (show is null)
            {
                var title = source.ShowTitle ?? source.ShowSlug;
                show = new Show { Slug = source.ShowSlug, Title = title, Source = ContentSource.SoundCloud, SearchText = SearchText.Build(title) };
                db.Shows.Add(show);
                await db.SaveChangesAsync(ct);
            }

            var added = 0;
            foreach (var track in tracks.Where(t => t.Streamable != false))
            {
                var trackId = track.Id.ToString(CultureInfo.InvariantCulture);
                var exists = await db.Episodes.AnyAsync(e =>
                    e.SoundCloudTrackId == trackId || (e.Source == ContentSource.SoundCloud && e.ExternalId == trackId), ct);
                if (exists) continue;

                var slug = Slug.From(track.Title);
                if (await db.Episodes.AnyAsync(e => e.Slug == slug, ct)) slug = $"{slug}-{trackId}";
                db.Episodes.Add(new Episode
                {
                    ShowId = show.Id,
                    Slug = slug,
                    Title = track.Title,
                    Description = track.Description,
                    ImageUrl = track.ArtworkUrl?.Replace("-large.", "-t500x500."),
                    DurationSeconds = (int)(track.DurationMs / 1000),
                    PublishedAt = DateTimeOffset.TryParse(track.CreatedAt, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var created)
                        ? created.ToUniversalTime()
                        : DateTimeOffset.UtcNow,
                    SoundCloudTrackId = trackId,
                    SoundCloudSecretToken = track.SecretToken,
                    ExternalUrl = track.PermalinkUrl,
                    Source = ContentSource.SoundCloud,
                    ExternalId = trackId,
                    SearchText = SearchText.Build(track.Title, show.Title, track.Genre),
                });
                added++;
            }
            await db.SaveChangesAsync(ct);
            logger.LogInformation("SoundCloud {Kind} {Id}: {Added} new episodes", source.Kind, source.Id, added);
        }
    }
}
