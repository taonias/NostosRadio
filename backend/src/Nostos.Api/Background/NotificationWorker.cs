using Microsoft.EntityFrameworkCore;
using Nostos.Api.Data;
using Nostos.Api.Domain;
using Nostos.Api.Services;

namespace Nostos.Api.Background;

/// <summary>
/// Sends "live now" notifications to followers and pre-show reminders, once per airing.
/// Inbox entries are always written; push delivery depends on Integrations:ExpoPush.
/// </summary>
public sealed class NotificationWorker(
    IServiceScopeFactory scopes,
    TimeProvider clock,
    ILogger<NotificationWorker> logger) : PeriodicWorker(scopes, logger)
{
    protected override TimeSpan InitialDelay => TimeSpan.FromSeconds(15);
    protected override bool IsEnabled => true;
    protected override TimeSpan Interval => TimeSpan.FromMinutes(1);

    protected override async Task RunOnceAsync(IServiceProvider services, CancellationToken ct)
    {
        var db = services.GetRequiredService<NostosDbContext>();
        var schedule = services.GetRequiredService<ScheduleService>();
        var notifier = services.GetRequiredService<PushNotificationService>();
        var now = clock.GetUtcNow();

        var upcoming = await schedule.GetAsync(now.AddMinutes(-3), now.AddHours(2), fillGaps: false, ct: ct);
        foreach (var occurrence in upcoming.Where(o => o.ShowId is not null))
        {
            var showId = occurrence.ShowId!.Value;
            var airing = occurrence.StartsAt.ToUnixTimeSeconds();

            if (occurrence.StartsAt <= now && occurrence.StartsAt > now.AddMinutes(-3) && await ClaimAsync(db, $"live:{showId}:{airing}", ct))
            {
                var followers = await db.Follows.Where(f => f.ShowId == showId).Select(f => f.UserId).ToListAsync(ct);
                await notifier.NotifyUsersAsync(followers, NotificationCategory.LiveNow, occurrence.Title,
                    "Live now on Nostos 100.6 · Ζωντανά τώρα", "nostos://live", ct);
            }

            var reminders = await db.Reminders.AsNoTracking().Where(r => r.ShowId == showId).ToListAsync(ct);
            foreach (var reminder in reminders)
            {
                var due = occurrence.StartsAt.AddMinutes(-reminder.LeadMinutes);
                if (now < due || now >= occurrence.StartsAt) continue;
                if (!await ClaimAsync(db, $"rem:{reminder.Id}:{airing}", ct)) continue;
                await notifier.NotifyUsersAsync([reminder.UserId], NotificationCategory.Reminder, occurrence.Title,
                    $"Starts in {reminder.LeadMinutes} min · Ξεκινά σε {reminder.LeadMinutes}'", $"nostos://show/{occurrence.ShowSlug}", ct);
            }
        }

        await db.NotificationLogs.Where(l => l.SentAt < now.AddDays(-7)).ExecuteDeleteAsync(ct);
    }

    private static async Task<bool> ClaimAsync(NostosDbContext db, string key, CancellationToken ct)
    {
        var inserted = await db.Database.ExecuteSqlInterpolatedAsync(
            $"""INSERT INTO "NotificationLogs" ("Key", "SentAt") VALUES ({key}, {DateTimeOffset.UtcNow}) ON CONFLICT DO NOTHING""", ct);
        return inserted == 1;
    }
}
