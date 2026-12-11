namespace Nostos.Api.Services;

/// <summary>Latest live-stream metadata, updated by <see cref="Background.StreamMetadataWorker"/>.</summary>
public sealed class NowPlayingState
{
    public sealed record Snapshot(string? Artist, string? Title, DateTimeOffset? TrackStartedAt, int? Listeners, bool? StreamOnline, DateTimeOffset? UpdatedAt);

    private Snapshot _current = new(null, null, null, null, null, null);

    public Snapshot Current => Volatile.Read(ref _current);

    public void Set(Snapshot snapshot) => Volatile.Write(ref _current, snapshot);
}
