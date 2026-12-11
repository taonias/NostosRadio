using Nostos.Api.Services;

namespace Nostos.Api.Background;

/// <summary>Runs <see cref="RunOnceAsync"/> on an interval read from configuration on every cycle.</summary>
public abstract class PeriodicWorker(IServiceScopeFactory scopes, ILogger logger) : BackgroundService
{
    protected virtual TimeSpan InitialDelay => TimeSpan.FromSeconds(5);

    /// <summary>Name used with <see cref="SyncSignal"/> to trigger a run on demand.</summary>
    protected virtual string? SignalName => null;

    protected abstract bool IsEnabled { get; }

    protected abstract TimeSpan Interval { get; }

    protected abstract Task RunOnceAsync(IServiceProvider services, CancellationToken ct);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            await Task.Delay(InitialDelay, stoppingToken);
        }
        catch (OperationCanceledException)
        {
            return;
        }

        while (!stoppingToken.IsCancellationRequested)
        {
            if (IsEnabled)
            {
                try
                {
                    await using var scope = scopes.CreateAsyncScope();
                    await RunOnceAsync(scope.ServiceProvider, stoppingToken);
                }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
                {
                    return;
                }
                catch (Exception ex)
                {
                    logger.LogError(ex, "{Worker} run failed", GetType().Name);
                }
            }

            try
            {
                var interval = IsEnabled ? Interval : TimeSpan.FromMinutes(1);
                if (SignalName is { } name)
                {
                    await using var scope = scopes.CreateAsyncScope();
                    await scope.ServiceProvider.GetRequiredService<SyncSignal>().WaitAsync(name, interval, stoppingToken);
                }
                else
                {
                    await Task.Delay(interval, stoppingToken);
                }
            }
            catch (OperationCanceledException)
            {
                return;
            }
        }
    }
}
