using System.Security.Claims;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Nostos.Api.Auth;
using Nostos.Api.Chat;
using Nostos.Api.Contracts;
using Nostos.Api.Data;
using Nostos.Api.Domain;
using Nostos.Api.Options;

namespace Nostos.Api.Endpoints;

public sealed record MeDto(
    Guid Id, string? Email, string DisplayName, string? AvatarUrl, UserRole Role, string Language,
    IReadOnlyList<string> FavoriteGenres, NotificationPreferences Notifications, DateTimeOffset CreatedAt,
    bool HasApple, bool HasGoogle, MeStatsDto Stats);

public sealed record MeStatsDto(int Following, int Likes, int Playlists, int MinutesListened);
public sealed record UpdateMeRequest(string? DisplayName, string? Language, List<string>? FavoriteGenres, string? AvatarUrl);
public sealed record NotificationPreferencesRequest(bool LiveNow, bool Reminders, bool NewEpisodes, bool Competitions, bool StationNews, TimeOnly? QuietHoursStart, TimeOnly? QuietHoursEnd);
public sealed record SaveTrackRequest(string Artist, string Title, Guid? EpisodeId);
public sealed record SavedTrackDto(Guid Id, string Artist, string Title, Guid? EpisodeId, DateTimeOffset CreatedAt);
public sealed record PlaylistRequest(string Name);
public sealed record PlaylistOrderRequest(List<Guid> EpisodeIds);
public sealed record PlaylistSummaryDto(Guid Id, string Name, int Count, string? ImageUrl, DateTimeOffset UpdatedAt);
public sealed record PlaylistDto(Guid Id, string Name, IReadOnlyList<EpisodeSummaryDto> Episodes, DateTimeOffset UpdatedAt);
public sealed record ProgressRequest(int PositionSeconds, int? DurationSeconds, bool? Completed);
public sealed record ProgressDto(EpisodeSummaryDto Episode, int PositionSeconds, int? DurationSeconds, bool Completed, DateTimeOffset UpdatedAt);
public sealed record ReminderRequest(int? LeadMinutes);
public sealed record ReminderDto(Guid Id, ShowRef Show, int LeadMinutes);
public sealed record InboxItemDto(Guid Id, NotificationCategory Category, string Title, string Body, string? DeepLink, DateTimeOffset CreatedAt, bool IsRead);
public sealed record MarkReadRequest(List<Guid>? Ids);
public sealed record DeviceRequest(string PushToken, string Platform, string? Locale, string? AppVersion, bool? StationNews);
public sealed record TrackRequestRequest(string Artist, string Title, string? Message);
public sealed record CompetitionEntryRequest(string? Answer);
public sealed record ReportRequest(string? Reason);

public static class MeEndpoints
{
    public static void MapMeEndpoints(this IEndpointRouteBuilder app)
    {
        var me = app.MapGroup("/api/me").WithTags("Me").RequireAuthorization();

        me.MapGet("/", GetMe);
        me.MapPatch("/", UpdateMe);
        me.MapPut("/notifications/preferences", UpdatePreferences);
        me.MapDelete("/", DeleteAccount).WithSummary("Permanently delete the account and all personal data");
        me.MapGet("/export", ExportData).WithSummary("Download all personal data (GDPR)");

        me.MapGet("/follows", async (ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
            await db.Follows.AsNoTracking().Where(f => f.UserId == user.RequiredUserId()).OrderByDescending(f => f.CreatedAt)
                .Select(f => f.Show).Select(Projections.ShowSummary).ToListAsync(ct));
        me.MapPut("/follows/{showId:guid}", async (Guid showId, ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
        {
            var userId = user.RequiredUserId();
            if (!await db.Shows.AnyAsync(s => s.Id == showId, ct)) return TypedResults.NotFound();
            if (!await db.Follows.AnyAsync(f => f.UserId == userId && f.ShowId == showId, ct))
            {
                db.Follows.Add(new ShowFollow { UserId = userId, ShowId = showId });
                await db.SaveChangesAsync(ct);
            }
            return Results.NoContent();
        });
        me.MapDelete("/follows/{showId:guid}", async (Guid showId, ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
        {
            var userId = user.RequiredUserId();
            await db.Follows.Where(f => f.UserId == userId && f.ShowId == showId).ExecuteDeleteAsync(ct);
            return TypedResults.NoContent();
        });

        me.MapGet("/likes", async (ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
            await db.Likes.AsNoTracking().Where(l => l.UserId == user.RequiredUserId()).OrderByDescending(l => l.CreatedAt)
                .Select(l => l.Episode).Select(Projections.EpisodeSummary).ToListAsync(ct));
        me.MapPut("/likes/{episodeId:guid}", async (Guid episodeId, ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
        {
            var userId = user.RequiredUserId();
            if (!await db.Episodes.AnyAsync(e => e.Id == episodeId, ct)) return TypedResults.NotFound();
            if (!await db.Likes.AnyAsync(l => l.UserId == userId && l.EpisodeId == episodeId, ct))
            {
                db.Likes.Add(new EpisodeLike { UserId = userId, EpisodeId = episodeId });
                await db.SaveChangesAsync(ct);
            }
            return Results.NoContent();
        });
        me.MapDelete("/likes/{episodeId:guid}", async (Guid episodeId, ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
        {
            var userId = user.RequiredUserId();
            await db.Likes.Where(l => l.UserId == userId && l.EpisodeId == episodeId).ExecuteDeleteAsync(ct);
            return TypedResults.NoContent();
        });

        me.MapGet("/saved-tracks", async (ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
            await db.SavedTracks.AsNoTracking().Where(t => t.UserId == user.RequiredUserId()).OrderByDescending(t => t.CreatedAt)
                .Select(t => new SavedTrackDto(t.Id, t.Artist, t.Title, t.EpisodeId, t.CreatedAt)).ToListAsync(ct));
        me.MapPost("/saved-tracks", async (SaveTrackRequest request, ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
        {
            if (Validation.Check(
                    (string.IsNullOrWhiteSpace(request.Title) || request.Title.Length > 300, "title", "Required, up to 300 characters."),
                    ((request.Artist ?? "").Length > 300, "artist", "Up to 300 characters.")) is { } invalid) return invalid;
            var track = new SavedTrack { UserId = user.RequiredUserId(), Artist = request.Artist?.Trim() ?? "", Title = request.Title.Trim(), EpisodeId = request.EpisodeId };
            db.SavedTracks.Add(track);
            await db.SaveChangesAsync(ct);
            return TypedResults.Ok(new SavedTrackDto(track.Id, track.Artist, track.Title, track.EpisodeId, track.CreatedAt));
        });
        me.MapDelete("/saved-tracks/{id:guid}", async (Guid id, ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
        {
            var userId = user.RequiredUserId();
            await db.SavedTracks.Where(t => t.Id == id && t.UserId == userId).ExecuteDeleteAsync(ct);
            return TypedResults.NoContent();
        });

        MapPlaylists(me);
        MapProgress(me);
        MapReminders(me);
        MapInbox(me);

        me.MapPost("/blocks/{userId:guid}", async (Guid userId, ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
        {
            var currentUserId = user.RequiredUserId();
            if (userId == currentUserId) return TypedResults.BadRequest();
            if (!await db.UserBlocks.AnyAsync(b => b.UserId == currentUserId && b.BlockedUserId == userId, ct) && await db.Users.AnyAsync(u => u.Id == userId, ct))
            {
                db.UserBlocks.Add(new UserBlock { UserId = currentUserId, BlockedUserId = userId });
                await db.SaveChangesAsync(ct);
            }
            return Results.NoContent();
        }).WithSummary("Hide a user's chat messages");
        me.MapDelete("/blocks/{userId:guid}", async (Guid userId, ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
        {
            var currentUserId = user.RequiredUserId();
            await db.UserBlocks.Where(b => b.UserId == currentUserId && b.BlockedUserId == userId).ExecuteDeleteAsync(ct);
            return TypedResults.NoContent();
        });

        var api = app.MapGroup("/api").WithTags("Me");

        api.MapPost("/devices", RegisterDevice).WithSummary("Register an Expo push token (works for guests too)");
        api.MapDelete("/devices/{token}", async (string token, NostosDbContext db, CancellationToken ct) =>
        {
            await db.Devices.Where(d => d.PushToken == token).ExecuteDeleteAsync(ct);
            return TypedResults.NoContent();
        });

        api.MapPost("/shows/{showId:guid}/requests", CreateTrackRequest).RequireAuthorization();
        api.MapPost("/competitions/{id:guid}/enter", EnterCompetition).RequireAuthorization();
        api.MapPost("/chat/messages/{id:guid}/report", ReportMessage).RequireAuthorization();
    }

    private static async Task<IResult> GetMe(ClaimsPrincipal principal, NostosDbContext db, CancellationToken ct)
    {
        var userId = principal.RequiredUserId();
        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId, ct);
        if (user is null) return TypedResults.NotFound();
        return TypedResults.Ok(await ToDto(user, db, ct));
    }

    private static async Task<MeDto> ToDto(AppUser user, NostosDbContext db, CancellationToken ct)
    {
        var following = await db.Follows.CountAsync(f => f.UserId == user.Id, ct);
        var likes = await db.Likes.CountAsync(l => l.UserId == user.Id, ct);
        var playlists = await db.Playlists.CountAsync(p => p.UserId == user.Id, ct);
        var seconds = await db.Progress.Where(p => p.UserId == user.Id).SumAsync(p => (long)p.PositionSeconds, ct);
        return new MeDto(user.Id, user.Email, user.DisplayName, user.AvatarUrl, user.Role, user.Language, user.FavoriteGenres,
            user.Notifications, user.CreatedAt, user.AppleSubject is not null, user.GoogleSubject is not null,
            new MeStatsDto(following, likes, playlists, (int)(seconds / 60)));
    }

    private static async Task<IResult> UpdateMe(UpdateMeRequest request, ClaimsPrincipal principal, NostosDbContext db, CancellationToken ct)
    {
        if (Validation.Check(
                (request.DisplayName is not null && (request.DisplayName.Trim().Length is < 2 or > 40), "displayName", "Between 2 and 40 characters."),
                (request.Language is not null && request.Language is not ("el" or "en"), "language", "Use 'el' or 'en'."),
                (request.FavoriteGenres is { Count: > 30 }, "favoriteGenres", "Up to 30 genres."),
                (request.AvatarUrl is not null && !Uri.TryCreate(request.AvatarUrl, UriKind.Absolute, out _), "avatarUrl", "Must be an absolute URL.")) is { } invalid)
            return invalid;

        var userId = principal.RequiredUserId();
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct);
        if (user is null) return TypedResults.NotFound();

        if (request.DisplayName is not null) user.DisplayName = request.DisplayName.Trim();
        if (request.Language is not null) user.Language = request.Language;
        if (request.AvatarUrl is not null) user.AvatarUrl = request.AvatarUrl;
        if (request.FavoriteGenres is not null)
        {
            var known = await db.Tags.Where(t => request.FavoriteGenres.Contains(t.Slug)).Select(t => t.Slug).ToListAsync(ct);
            user.FavoriteGenres = known;
        }
        await db.SaveChangesAsync(ct);
        return TypedResults.Ok(await ToDto(user, db, ct));
    }

    private static async Task<IResult> UpdatePreferences(NotificationPreferencesRequest request, ClaimsPrincipal principal, NostosDbContext db, CancellationToken ct)
    {
        var userId = principal.RequiredUserId();
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct);
        if (user is null) return TypedResults.NotFound();
        user.Notifications = new NotificationPreferences
        {
            LiveNow = request.LiveNow, Reminders = request.Reminders, NewEpisodes = request.NewEpisodes,
            Competitions = request.Competitions, StationNews = request.StationNews,
            QuietHoursStart = request.QuietHoursStart, QuietHoursEnd = request.QuietHoursEnd,
        };
        await db.SaveChangesAsync(ct);
        return TypedResults.Ok(user.Notifications);
    }

    private static async Task<IResult> DeleteAccount(ClaimsPrincipal principal, NostosDbContext db, CancellationToken ct)
    {
        var userId = principal.RequiredUserId();
        await db.Users.Where(u => u.Id == userId).ExecuteDeleteAsync(ct);
        return TypedResults.NoContent();
    }

    private static async Task<IResult> ExportData(ClaimsPrincipal principal, NostosDbContext db, CancellationToken ct)
    {
        var userId = principal.RequiredUserId();
        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId, ct);
        if (user is null) return TypedResults.NotFound();
        return TypedResults.Ok(new
        {
            profile = new { user.Id, user.Email, user.DisplayName, user.AvatarUrl, user.Language, user.FavoriteGenres, user.Notifications, user.CreatedAt },
            follows = await db.Follows.AsNoTracking().Where(f => f.UserId == userId).Select(f => new { f.Show.Title, f.CreatedAt }).ToListAsync(ct),
            likes = await db.Likes.AsNoTracking().Where(l => l.UserId == userId).Select(l => new { l.Episode.Title, l.CreatedAt }).ToListAsync(ct),
            savedTracks = await db.SavedTracks.AsNoTracking().Where(t => t.UserId == userId).Select(t => new { t.Artist, t.Title, t.CreatedAt }).ToListAsync(ct),
            playlists = await db.Playlists.AsNoTracking().Where(p => p.UserId == userId)
                .Select(p => new { p.Name, Episodes = p.Items.OrderBy(i => i.Position).Select(i => i.Episode.Title).ToList() }).ToListAsync(ct),
            history = await db.Progress.AsNoTracking().Where(p => p.UserId == userId)
                .Select(p => new { p.Episode.Title, p.PositionSeconds, p.Completed, p.UpdatedAt }).ToListAsync(ct),
            reminders = await db.Reminders.AsNoTracking().Where(r => r.UserId == userId).Select(r => new { r.Show.Title, r.LeadMinutes }).ToListAsync(ct),
            chatMessages = await db.ChatMessages.AsNoTracking().Where(m => m.UserId == userId).Select(m => new { m.Text, m.CreatedAt }).ToListAsync(ct),
            trackRequests = await db.TrackRequests.AsNoTracking().Where(r => r.UserId == userId).Select(r => new { r.Artist, r.Title, r.Message, r.CreatedAt }).ToListAsync(ct),
            competitionEntries = await db.CompetitionEntries.AsNoTracking().Where(e => e.UserId == userId).Select(e => new { e.CompetitionId, e.Answer, e.CreatedAt }).ToListAsync(ct),
            devices = await db.Devices.AsNoTracking().Where(d => d.UserId == userId).Select(d => new { d.Platform, d.AppVersion, d.CreatedAt }).ToListAsync(ct),
        });
    }

    private static void MapPlaylists(RouteGroupBuilder me)
    {
        me.MapGet("/playlists", async (ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
            await db.Playlists.AsNoTracking().Where(p => p.UserId == user.RequiredUserId()).OrderByDescending(p => p.UpdatedAt)
                .Select(p => new PlaylistSummaryDto(p.Id, p.Name, p.Items.Count,
                    p.Items.OrderBy(i => i.Position).Select(i => i.Episode.ImageUrl ?? i.Episode.Show.ImageUrl).FirstOrDefault(), p.UpdatedAt))
                .ToListAsync(ct));

        me.MapPost("/playlists", async (PlaylistRequest request, ClaimsPrincipal user, NostosDbContext db, IOptionsSnapshot<FeatureOptions> features, CancellationToken ct) =>
        {
            if (!features.Value.Playlists) return TypedResults.NotFound();
            if (Validation.Check((string.IsNullOrWhiteSpace(request.Name) || request.Name.Trim().Length > 80, "name", "Required, up to 80 characters.")) is { } invalid) return invalid;
            var playlist = new Playlist { UserId = user.RequiredUserId(), Name = request.Name.Trim() };
            db.Playlists.Add(playlist);
            await db.SaveChangesAsync(ct);
            return TypedResults.Ok(new PlaylistSummaryDto(playlist.Id, playlist.Name, 0, null, playlist.UpdatedAt));
        });

        me.MapGet("/playlists/{id:guid}", async (Guid id, ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
        {
            var userId = user.RequiredUserId();
            var playlist = await db.Playlists.AsNoTracking().Where(p => p.Id == id && p.UserId == userId)
                .Select(p => new { p.Id, p.Name, p.UpdatedAt }).FirstOrDefaultAsync(ct);
            if (playlist is null) return TypedResults.NotFound();
            var episodes = await db.PlaylistItems.AsNoTracking().Where(i => i.PlaylistId == id).OrderBy(i => i.Position)
                .Select(i => i.Episode).Select(Projections.EpisodeSummary).ToListAsync(ct);
            return Results.Ok(new PlaylistDto(playlist.Id, playlist.Name, episodes, playlist.UpdatedAt));
        });

        me.MapPatch("/playlists/{id:guid}", async (Guid id, PlaylistRequest request, ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
        {
            if (Validation.Check((string.IsNullOrWhiteSpace(request.Name) || request.Name.Trim().Length > 80, "name", "Required, up to 80 characters.")) is { } invalid) return invalid;
            var userId = user.RequiredUserId();
            var playlist = await db.Playlists.FirstOrDefaultAsync(p => p.Id == id && p.UserId == userId, ct);
            if (playlist is null) return TypedResults.NotFound();
            playlist.Name = request.Name.Trim();
            playlist.UpdatedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(ct);
            return TypedResults.NoContent();
        });

        me.MapDelete("/playlists/{id:guid}", async (Guid id, ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
        {
            var userId = user.RequiredUserId();
            await db.Playlists.Where(p => p.Id == id && p.UserId == userId).ExecuteDeleteAsync(ct);
            return TypedResults.NoContent();
        });

        me.MapPut("/playlists/{id:guid}/items/{episodeId:guid}", async (Guid id, Guid episodeId, ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
        {
            var userId = user.RequiredUserId();
            var playlist = await db.Playlists.FirstOrDefaultAsync(p => p.Id == id && p.UserId == userId, ct);
            if (playlist is null || !await db.Episodes.AnyAsync(e => e.Id == episodeId, ct)) return TypedResults.NotFound();
            if (!await db.PlaylistItems.AnyAsync(i => i.PlaylistId == id && i.EpisodeId == episodeId, ct))
            {
                var position = await db.PlaylistItems.Where(i => i.PlaylistId == id).Select(i => (int?)i.Position).MaxAsync(ct) ?? -1;
                db.PlaylistItems.Add(new PlaylistItem { PlaylistId = id, EpisodeId = episodeId, Position = position + 1 });
                playlist.UpdatedAt = DateTimeOffset.UtcNow;
                await db.SaveChangesAsync(ct);
            }
            return Results.NoContent();
        });

        me.MapDelete("/playlists/{id:guid}/items/{episodeId:guid}", async (Guid id, Guid episodeId, ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
        {
            var userId = user.RequiredUserId();
            if (!await db.Playlists.AnyAsync(p => p.Id == id && p.UserId == userId, ct)) return TypedResults.NotFound();
            await db.PlaylistItems.Where(i => i.PlaylistId == id && i.EpisodeId == episodeId).ExecuteDeleteAsync(ct);
            return Results.NoContent();
        });

        me.MapPut("/playlists/{id:guid}/order", async (Guid id, PlaylistOrderRequest request, ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
        {
            var userId = user.RequiredUserId();
            var playlist = await db.Playlists.Include(p => p.Items).FirstOrDefaultAsync(p => p.Id == id && p.UserId == userId, ct);
            if (playlist is null) return TypedResults.NotFound();
            foreach (var item in playlist.Items)
            {
                var index = request.EpisodeIds.IndexOf(item.EpisodeId);
                item.Position = index < 0 ? int.MaxValue / 2 + item.Position : index;
            }
            playlist.UpdatedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        });
    }

    private static void MapProgress(RouteGroupBuilder me)
    {
        me.MapGet("/progress", async (ClaimsPrincipal user, NostosDbContext db, bool? inProgress, int? limit, CancellationToken ct) =>
        {
            var userId = user.RequiredUserId();
            var query = db.Progress.AsNoTracking().Where(p => p.UserId == userId && p.Episode.IsPublished);
            if (inProgress == true) query = query.Where(p => !p.Completed && p.PositionSeconds > 0);
            var rows = await query.OrderByDescending(p => p.UpdatedAt).Take(Math.Clamp(limit ?? 50, 1, 200))
                .Select(p => new { p.EpisodeId, p.PositionSeconds, p.DurationSeconds, p.Completed, p.UpdatedAt }).ToListAsync(ct);
            var ids = rows.Select(r => r.EpisodeId).ToList();
            var episodes = await db.Episodes.AsNoTracking().Where(e => ids.Contains(e.Id)).Select(Projections.EpisodeSummary).ToDictionaryAsync(e => e.Id, ct);
            return rows.Where(r => episodes.ContainsKey(r.EpisodeId))
                .Select(r => new ProgressDto(episodes[r.EpisodeId], r.PositionSeconds, r.DurationSeconds, r.Completed, r.UpdatedAt)).ToList();
        }).WithSummary("Listening history; inProgress=true for 'continue listening'");

        me.MapPut("/progress/{episodeId:guid}", async (Guid episodeId, ProgressRequest request, ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
        {
            if (Validation.Check((request.PositionSeconds < 0, "positionSeconds", "Must be zero or positive.")) is { } invalid) return invalid;
            var userId = user.RequiredUserId();
            if (!await db.Episodes.AnyAsync(e => e.Id == episodeId, ct)) return TypedResults.NotFound();
            var progress = await db.Progress.FirstOrDefaultAsync(p => p.UserId == userId && p.EpisodeId == episodeId, ct);
            if (progress is null)
            {
                progress = new ListeningProgress { UserId = userId, EpisodeId = episodeId };
                db.Progress.Add(progress);
            }
            progress.PositionSeconds = request.PositionSeconds;
            progress.DurationSeconds = request.DurationSeconds ?? progress.DurationSeconds;
            progress.Completed = request.Completed ?? (progress.DurationSeconds is { } d && d > 0 && request.PositionSeconds >= d - 30);
            progress.UpdatedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        });

        me.MapDelete("/progress", async (ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
        {
            var userId = user.RequiredUserId();
            await db.Progress.Where(p => p.UserId == userId).ExecuteDeleteAsync(ct);
            return TypedResults.NoContent();
        }).WithSummary("Clear listening history");
    }

    private static void MapReminders(RouteGroupBuilder me)
    {
        me.MapGet("/reminders", async (ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
            await db.Reminders.AsNoTracking().Where(r => r.UserId == user.RequiredUserId())
                .Select(r => new ReminderDto(r.Id, new ShowRef(r.Show.Id, r.Show.Slug, r.Show.Title, r.Show.ImageUrl), r.LeadMinutes))
                .ToListAsync(ct));

        me.MapPut("/reminders/{showId:guid}", async (Guid showId, ReminderRequest request, ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
        {
            var lead = request.LeadMinutes ?? 10;
            if (Validation.Check((lead is < 0 or > 1440, "leadMinutes", "Between 0 and 1440.")) is { } invalid) return invalid;
            var userId = user.RequiredUserId();
            if (!await db.Shows.AnyAsync(s => s.Id == showId, ct)) return TypedResults.NotFound();
            var reminder = await db.Reminders.FirstOrDefaultAsync(r => r.UserId == userId && r.ShowId == showId, ct);
            if (reminder is null)
            {
                reminder = new ShowReminder { UserId = userId, ShowId = showId };
                db.Reminders.Add(reminder);
            }
            reminder.LeadMinutes = lead;
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        });

        me.MapDelete("/reminders/{showId:guid}", async (Guid showId, ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
        {
            var userId = user.RequiredUserId();
            await db.Reminders.Where(r => r.UserId == userId && r.ShowId == showId).ExecuteDeleteAsync(ct);
            return TypedResults.NoContent();
        });
    }

    private static void MapInbox(RouteGroupBuilder me)
    {
        me.MapGet("/notifications", async (ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
        {
            var userId = user.RequiredUserId();
            var since = await db.Users.Where(u => u.Id == userId).Select(u => u.CreatedAt).FirstAsync(ct);
            var read = db.NotificationReads.Where(r => r.UserId == userId).Select(r => r.NotificationId);
            return await db.Notifications.AsNoTracking()
                .Where(n => n.UserId == userId || (n.UserId == null && n.CreatedAt >= since.AddDays(-14)))
                .OrderByDescending(n => n.CreatedAt).Take(100)
                .Select(n => new InboxItemDto(n.Id, n.Category, n.Title, n.Body, n.DeepLink, n.CreatedAt, read.Contains(n.Id)))
                .ToListAsync(ct);
        });

        me.MapPost("/notifications/read", async (MarkReadRequest request, ClaimsPrincipal user, NostosDbContext db, CancellationToken ct) =>
        {
            var userId = user.RequiredUserId();
            var query = db.Notifications.Where(n => n.UserId == userId || n.UserId == null);
            if (request.Ids is { Count: > 0 } ids) query = query.Where(n => ids.Contains(n.Id));
            var alreadyRead = db.NotificationReads.Where(r => r.UserId == userId).Select(r => r.NotificationId);
            var toMark = await query.Where(n => !alreadyRead.Contains(n.Id)).Select(n => n.Id).ToListAsync(ct);
            db.NotificationReads.AddRange(toMark.Select(id => new NotificationRead { UserId = userId, NotificationId = id }));
            await db.SaveChangesAsync(ct);
            return TypedResults.NoContent();
        });
    }

    private static async Task<IResult> RegisterDevice(DeviceRequest request, ClaimsPrincipal principal, NostosDbContext db, CancellationToken ct)
    {
        if (Validation.Check(
                (string.IsNullOrWhiteSpace(request.PushToken) || request.PushToken.Length > 300, "pushToken", "Required."),
                (request.Platform is not ("ios" or "android"), "platform", "Use 'ios' or 'android'.")) is { } invalid) return invalid;

        var device = await db.Devices.FirstOrDefaultAsync(d => d.PushToken == request.PushToken, ct);
        if (device is null)
        {
            device = new Device { PushToken = request.PushToken };
            db.Devices.Add(device);
        }
        device.UserId = principal.UserId();
        device.Platform = request.Platform;
        device.Locale = request.Locale;
        device.AppVersion = request.AppVersion;
        device.StationNews = request.StationNews ?? device.StationNews;
        device.LastSeenAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return TypedResults.NoContent();
    }

    private static async Task<IResult> CreateTrackRequest(Guid showId, TrackRequestRequest request, ClaimsPrincipal principal,
        NostosDbContext db, IOptionsSnapshot<FeatureOptions> features, CancellationToken ct)
    {
        if (!features.Value.TrackRequests) return TypedResults.NotFound();
        if (Validation.Check(
                (string.IsNullOrWhiteSpace(request.Title) || request.Title.Length > 200, "title", "Required, up to 200 characters."),
                (string.IsNullOrWhiteSpace(request.Artist) || request.Artist.Length > 200, "artist", "Required, up to 200 characters."),
                ((request.Message ?? "").Length > 280, "message", "Up to 280 characters.")) is { } invalid) return invalid;

        var userId = principal.RequiredUserId();
        var show = await db.Shows.AsNoTracking().FirstOrDefaultAsync(s => s.Id == showId, ct);
        if (show is null || !show.RequestsEnabled) return TypedResults.NotFound();
        var user = await db.Users.AsNoTracking().FirstAsync(u => u.Id == userId, ct);
        if (user.IsBanned) return TypedResults.Forbid();

        var recent = await db.TrackRequests.CountAsync(r => r.UserId == userId && r.CreatedAt > DateTimeOffset.UtcNow.AddHours(-1), ct);
        if (recent >= 5) return TypedResults.Problem("You have sent several requests recently. Try again later.", statusCode: StatusCodes.Status429TooManyRequests);

        db.TrackRequests.Add(new TrackRequest
        {
            ShowId = showId, UserId = userId, DisplayName = user.DisplayName,
            Artist = request.Artist.Trim(), Title = request.Title.Trim(), Message = request.Message?.Trim(),
        });
        await db.SaveChangesAsync(ct);
        return TypedResults.Accepted((string?)null);
    }

    private static async Task<IResult> EnterCompetition(Guid id, CompetitionEntryRequest request, ClaimsPrincipal principal,
        NostosDbContext db, IOptionsSnapshot<FeatureOptions> features, CancellationToken ct)
    {
        if (!features.Value.Competitions) return TypedResults.NotFound();
        var competition = await db.Competitions.AsNoTracking().FirstOrDefaultAsync(c => c.Id == id, ct);
        if (competition is null) return TypedResults.NotFound();
        if (!competition.IsActive || competition.EndsAt <= DateTimeOffset.UtcNow)
            return TypedResults.Problem("This competition has closed.", statusCode: StatusCodes.Status409Conflict);
        if (Validation.Check(
                (competition.Question is not null && string.IsNullOrWhiteSpace(request.Answer), "answer", "Required."),
                ((request.Answer ?? "").Length > 500, "answer", "Up to 500 characters.")) is { } invalid) return invalid;

        var userId = principal.RequiredUserId();
        if (await db.CompetitionEntries.AnyAsync(e => e.CompetitionId == id && e.UserId == userId, ct))
            return TypedResults.Conflict();
        db.CompetitionEntries.Add(new CompetitionEntry { CompetitionId = id, UserId = userId, Answer = request.Answer?.Trim() });
        await db.SaveChangesAsync(ct);
        return TypedResults.NoContent();
    }

    private static async Task<IResult> ReportMessage(Guid id, ReportRequest request, ClaimsPrincipal principal, NostosDbContext db,
        IOptionsSnapshot<ChatOptions> chat, IHubContext<ChatHub> hub, CancellationToken ct)
    {
        var userId = principal.RequiredUserId();
        var message = await db.ChatMessages.FirstOrDefaultAsync(m => m.Id == id, ct);
        if (message is null) return TypedResults.NotFound();
        if (!await db.ChatReports.AnyAsync(r => r.MessageId == id && r.ReporterId == userId, ct))
        {
            db.ChatReports.Add(new ChatReport { MessageId = id, ReporterId = userId, Reason = request.Reason?.Trim() is { Length: > 0 } r ? r[..Math.Min(500, r.Length)] : null });
            await db.SaveChangesAsync(ct);
        }

        var reports = await db.ChatReports.CountAsync(r => r.MessageId == id, ct);
        if (!message.IsHidden && reports >= chat.Value.AutoHideReportThreshold)
        {
            message.IsHidden = true;
            await db.SaveChangesAsync(ct);
            await hub.Clients.All.SendAsync("messageHidden", id, ct);
        }
        return TypedResults.NoContent();
    }
}
