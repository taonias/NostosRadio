using System.Collections.Concurrent;

namespace Nostos.Api.Services;

/// <summary>Lets the admin API wake a sync worker immediately instead of waiting for its interval.</summary>
public sealed class SyncSignal
{
    public const string WordPress = "wordpress";
    public const string SoundCloud = "soundcloud";

    private readonly ConcurrentDictionary<string, SemaphoreSlim> _signals = new(StringComparer.OrdinalIgnoreCase);

    public static readonly string[] Names = [WordPress, SoundCloud];

    public void Request(string name)
    {
        try
        {
            Get(name).Release();
        }
        catch (SemaphoreFullException)
        {
        }
    }

    public async Task WaitAsync(string name, TimeSpan timeout, CancellationToken ct)
    {
        try
        {
            await Get(name).WaitAsync(timeout, ct);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
        }
    }

    private SemaphoreSlim Get(string name) => _signals.GetOrAdd(name, _ => new SemaphoreSlim(0, 1));
}
