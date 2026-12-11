using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Nostos.Api.Data;
using Nostos.Api.Domain;
using Nostos.Api.Integrations;
using Nostos.Api.Options;

namespace Nostos.Api.Services;

/// <summary>Writes notifications to users' in-app inbox and delivers them as push messages, honouring preferences.</summary>
public sealed class PushNotificationService(
    NostosDbContext db,
    ExpoPushClient push,
    IOptionsMonitor<StationOptions> station,
    TimeProvider clock)
{
    public async Task NotifyUsersAsync(IReadOnlyCollection<Guid> userIds, NotificationCategory category, string title, string body, string? deepLink, CancellationToken ct)
    {
        if (userIds.Count == 0) return;
        var now = clock.GetUtcNow();

        var users = await db.Users.AsNoTracking()
            .Where(u => userIds.Contains(u.Id) && !u.IsBanned)
            .Select(u => new { u.Id, u.Notifications })
            .ToListAsync(ct);

        var allowed = users.Where(u => Allows(u.Notifications, category) && !InQuietHours(u.Notifications, now)).Select(u => u.Id).ToList();

        db.Notifications.AddRange(users.Select(u => new Notification
        {
            UserId = u.Id, Category = category, Title = title, Body = body, DeepLink = deepLink, CreatedAt = now,
        }));
        await db.SaveChangesAsync(ct);

        var tokens = await db.Devices.AsNoTracking()
            .Where(d => d.UserId != null && allowed.Contains(d.UserId.Value))
            .Select(d => d.PushToken)
            .ToListAsync(ct);
        await SendAsync(tokens, title, body, deepLink, ct);
    }

    /// <summary>Station-wide announcement: inbox for everyone, push for devices that opted in.</summary>
    public async Task BroadcastAsync(NotificationCategory category, string title, string body, string? deepLink, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        db.Notifications.Add(new Notification { Category = category, Title = title, Body = body, DeepLink = deepLink, CreatedAt = now });
        await db.SaveChangesAsync(ct);

        var devices = await db.Devices.AsNoTracking()
            .Select(d => new { d.PushToken, d.StationNews, d.UserId })
            .ToListAsync(ct);
        var prefs = await db.Users.AsNoTracking()
            .Where(u => !u.IsBanned)
            .Select(u => new { u.Id, u.Notifications })
            .ToDictionaryAsync(u => u.Id, u => u.Notifications, ct);

        var tokens = devices
            .Where(d => d.UserId is { } id && prefs.TryGetValue(id, out var p)
                ? Allows(p, category) && !InQuietHours(p, now)
                : d.UserId is null && d.StationNews)
            .Select(d => d.PushToken)
            .ToList();
        await SendAsync(tokens, title, body, deepLink, ct);
    }

    private async Task SendAsync(IReadOnlyCollection<string> tokens, string title, string body, string? deepLink, CancellationToken ct)
    {
        if (tokens.Count == 0) return;
        var invalid = await push.SendAsync(tokens.Distinct().Select(t => new PushMessage(t, title, body, deepLink)).ToList(), ct);
        if (invalid.Count > 0)
            await db.Devices.Where(d => invalid.Contains(d.PushToken)).ExecuteDeleteAsync(ct);
    }

    private static bool Allows(NotificationPreferences prefs, NotificationCategory category) => category switch
    {
        NotificationCategory.LiveNow => prefs.LiveNow,
        NotificationCategory.Reminder => prefs.Reminders,
        NotificationCategory.NewEpisode => prefs.NewEpisodes,
        NotificationCategory.Competition => prefs.Competitions,
        _ => prefs.StationNews,
    };

    private bool InQuietHours(NotificationPreferences prefs, DateTimeOffset now)
    {
        if (prefs.QuietHoursStart is not { } start || prefs.QuietHoursEnd is not { } end) return false;
        var zone = TimeZoneInfo.FindSystemTimeZoneById(station.CurrentValue.TimeZone);
        var local = TimeOnly.FromDateTime(TimeZoneInfo.ConvertTime(now, zone).DateTime);
        return start <= end ? local >= start && local < end : local >= start || local < end;
    }
}
