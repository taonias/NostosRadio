using Nostos.Api.Domain;
using Nostos.Api.Integrations;

namespace Nostos.Api.Services;

public sealed record ResolvedStream(string Url, bool IsHls);

public sealed class EpisodeStreamResolver(SoundCloudClient soundCloud, ILogger<EpisodeStreamResolver> logger)
{
    public async Task<ResolvedStream?> ResolveAsync(Episode episode, CancellationToken ct)
    {
        if (!string.IsNullOrWhiteSpace(episode.AudioUrl))
            return new ResolvedStream(episode.AudioUrl, episode.AudioUrl.Contains(".m3u8", StringComparison.OrdinalIgnoreCase));

        if (episode.SoundCloudTrackId is null || !soundCloud.IsConfigured) return null;

        try
        {
            var streams = await soundCloud.GetStreamsAsync(episode.SoundCloudTrackId, episode.SoundCloudSecretToken, ct);
            if (streams?.HttpMp3 is { } mp3) return new ResolvedStream(mp3, false);
            if (streams?.HlsMp3 is { } hls) return new ResolvedStream(hls, true);
            if (streams?.HlsAac is { } aac) return new ResolvedStream(aac, true);
        }
        catch (HttpRequestException ex)
        {
            logger.LogWarning(ex, "SoundCloud stream lookup failed for track {TrackId}", episode.SoundCloudTrackId);
        }
        return null;
    }
}
