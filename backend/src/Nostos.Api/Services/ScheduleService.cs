using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Nostos.Api.Data;
using Nostos.Api.Domain;
using Nostos.Api.Options;

namespace Nostos.Api.Services;

public sealed record ScheduleOccurrence(
    Guid? ShowId,
    string? ShowSlug,
    string Title,
    string? ImageUrl,
    IReadOnlyList<string> Hosts,
    IReadOnlyList<string> Genres,
    DateTimeOffset StartsAt,
    DateTimeOffset EndsAt,
    bool IsReplay,
    bool IsSpecial,
    bool IsFallback);

public sealed class ScheduleService(NostosDbContext db, IOptionsMonitor<StationOptions> station, TimeProvider clock)
{
    public TimeZoneInfo Zone => TimeZoneInfo.FindSystemTimeZoneById(station.CurrentValue.TimeZone);

    public DateTimeOffset Now => clock.GetUtcNow();

    public DateOnly Today => DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(Now, Zone).DateTime);

    /// <summary>Start of a station-local calendar day, in UTC.</summary>
    public DateTimeOffset StartOfDay(DateOnly date) => ToUtc(date.ToDateTime(TimeOnly.MinValue));

    public async Task<List<ScheduleOccurrence>> GetAsync(
        DateTimeOffset from, DateTimeOffset to, bool fillGaps = true, Guid? showId = null, CancellationToken ct = default)
    {
        var zone = Zone;
        var slotQuery = db.ScheduleSlots.AsNoTracking().Where(s => s.Show.IsActive);
        if (showId is not null) slotQuery = slotQuery.Where(s => s.ShowId == showId);

        var slots = await slotQuery
            .Select(s => new
            {
                s.Day, s.Start, s.DurationMinutes, s.ValidFrom, s.ValidTo, s.IsReplay,
                s.ShowId, s.Show.Slug, s.Show.Title, s.Show.ImageUrl,
                Hosts = s.Show.Presenters.Select(p => p.Name).ToList(),
                Genres = s.Show.Tags.Where(t => t.Kind == TagKind.Genre).Select(t => t.Slug).ToList(),
            })
            .ToListAsync(ct);

        var overrides = await db.ScheduleOverrides.AsNoTracking()
            .Where(o => o.StartsAt < to && o.EndsAt > from)
            .Select(o => new
            {
                o.Kind, o.StartsAt, o.EndsAt, o.Title, o.ShowId,
                Slug = o.Show != null ? o.Show.Slug : null,
                ShowTitle = o.Show != null ? o.Show.Title : null,
                ImageUrl = o.Show != null ? o.Show.ImageUrl : null,
                Hosts = o.Show != null ? o.Show.Presenters.Select(p => p.Name).ToList() : new List<string>(),
                Genres = o.Show != null ? o.Show.Tags.Where(t => t.Kind == TagKind.Genre).Select(t => t.Slug).ToList() : new List<string>(),
            })
            .ToListAsync(ct);

        var firstDay = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(from, zone).DateTime).AddDays(-1);
        var lastDay = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(to, zone).DateTime);

        var regular = new List<ScheduleOccurrence>();
        for (var day = firstDay; day <= lastDay; day = day.AddDays(1))
        {
            foreach (var s in slots)
            {
                if (s.Day != day.DayOfWeek) continue;
                if (s.ValidFrom is { } vf && day < vf) continue;
                if (s.ValidTo is { } vt && day > vt) continue;

                var startLocal = day.ToDateTime(s.Start);
                var start = ToUtc(startLocal);
                var end = ToUtc(startLocal.AddMinutes(s.DurationMinutes));
                regular.Add(new ScheduleOccurrence(s.ShowId, s.Slug, s.Title, s.ImageUrl, s.Hosts, s.Genres,
                    start, end, s.IsReplay, false, false));
            }
        }

        regular = ResolveOverlaps(regular);

        foreach (var o in overrides)
        {
            var interval = (o.StartsAt, o.EndsAt);
            regular = regular
                .SelectMany(r => o.Kind == ScheduleOverrideKind.Cancellation && o.ShowId is not null && r.ShowId != o.ShowId
                    ? new[] { r }
                    : Subtract(r, interval))
                .ToList();
        }

        var specials = overrides
            .Where(o => o.Kind == ScheduleOverrideKind.Special)
            .Select(o => new ScheduleOccurrence(o.ShowId, o.Slug, o.Title ?? o.ShowTitle ?? station.CurrentValue.FallbackShowTitle,
                o.ImageUrl, o.Hosts, o.Genres, o.StartsAt, o.EndsAt, false, true, false));

        var result = regular.Concat(specials)
            .Where(o => o.EndsAt > from && o.StartsAt < to)
            .OrderBy(o => o.StartsAt)
            .ToList();

        return fillGaps && showId is null ? await FillGapsAsync(result, from, to, ct) : result;
    }

    public async Task<(ScheduleOccurrence? Current, ScheduleOccurrence? Next)> GetNowAsync(CancellationToken ct = default)
    {
        var now = Now;
        var items = await GetAsync(now.AddHours(-12), now.AddHours(36), fillGaps: true, ct: ct);
        var current = items.FirstOrDefault(i => i.StartsAt <= now && i.EndsAt > now);
        var next = items.FirstOrDefault(i => i.StartsAt >= (current?.EndsAt ?? now) && !i.IsFallback)
                   ?? items.FirstOrDefault(i => i.StartsAt > now);
        return (current, next);
    }

    public async Task<List<ScheduleOccurrence>> GetUpcomingForShowAsync(Guid showId, int count, CancellationToken ct = default)
    {
        var now = Now;
        var items = await GetAsync(now, now.AddDays(14), fillGaps: false, showId: showId, ct: ct);
        return items.Where(i => i.EndsAt > now).Take(count).ToList();
    }

    private DateTimeOffset ToUtc(DateTime local)
    {
        var zone = Zone;
        var unspecified = DateTime.SpecifyKind(local, DateTimeKind.Unspecified);
        if (zone.IsInvalidTime(unspecified)) unspecified = unspecified.AddHours(1);
        return new DateTimeOffset(unspecified, zone.GetUtcOffset(unspecified)).ToUniversalTime();
    }

    /// <summary>
    /// Regular slots can overlap (e.g. a Friday-only show inside a weekday block).
    /// A slot starting later takes over from the earlier one; for equal starts the shorter, more specific slot wins.
    /// </summary>
    internal static List<ScheduleOccurrence> ResolveOverlaps(List<ScheduleOccurrence> items)
    {
        var sorted = items.OrderBy(i => i.StartsAt).ThenBy(i => i.EndsAt - i.StartsAt).ToList();
        var result = new List<ScheduleOccurrence>(sorted.Count);
        foreach (var item in sorted)
        {
            var current = item;
            if (result.Count > 0)
            {
                var last = result[^1];
                if (last.EndsAt > current.StartsAt)
                {
                    if (current.StartsAt <= last.StartsAt)
                    {
                        current = current with { StartsAt = last.EndsAt };
                        if (current.EndsAt <= current.StartsAt) continue;
                    }
                    else
                    {
                        result[^1] = last with { EndsAt = current.StartsAt };
                    }
                }
            }
            result.Add(current);
        }
        return result;
    }

    internal static IEnumerable<ScheduleOccurrence> Subtract(ScheduleOccurrence o, (DateTimeOffset Start, DateTimeOffset End) cut)
    {
        if (cut.End <= o.StartsAt || cut.Start >= o.EndsAt)
        {
            yield return o;
            yield break;
        }
        if (cut.Start > o.StartsAt) yield return o with { EndsAt = cut.Start };
        if (cut.End < o.EndsAt) yield return o with { StartsAt = cut.End };
    }

    private async Task<List<ScheduleOccurrence>> FillGapsAsync(
        List<ScheduleOccurrence> items, DateTimeOffset from, DateTimeOffset to, CancellationToken ct)
    {
        var options = station.CurrentValue;
        var fallback = options.FallbackShowSlug is { Length: > 0 } slug
            ? await db.Shows.AsNoTracking().Where(s => s.Slug == slug)
                .Select(s => new { s.Id, s.Slug, s.ImageUrl })
                .FirstOrDefaultAsync(ct)
            : null;

        ScheduleOccurrence Gap(DateTimeOffset start, DateTimeOffset end) =>
            new(fallback?.Id, fallback?.Slug, options.FallbackShowTitle, fallback?.ImageUrl, [], [], start, end, false, false, true);

        var result = new List<ScheduleOccurrence>(items.Count * 2);
        var cursor = from;
        foreach (var item in items)
        {
            if (item.StartsAt > cursor) result.Add(Gap(cursor, item.StartsAt));
            result.Add(item);
            if (item.EndsAt > cursor) cursor = item.EndsAt;
        }
        if (cursor < to) result.Add(Gap(cursor, to));
        return result;
    }
}
