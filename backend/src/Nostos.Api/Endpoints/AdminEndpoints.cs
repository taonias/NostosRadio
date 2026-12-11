using System.Security.Cryptography;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Nostos.Api.Chat;
using Nostos.Api.Common;
using Nostos.Api.Data;
using Nostos.Api.Domain;
using Nostos.Api.Services;

namespace Nostos.Api.Endpoints;

public sealed record ShowInput(string Title, string? Slug, string? Description, string? ImageUrl, string? WebsiteUrl, bool IsActive = true,
    bool AllowDownloads = true, bool ChatEnabled = true, bool RequestsEnabled = true, List<Guid>? PresenterIds = null, List<string>? TagSlugs = null);
public sealed record PresenterInput(string Name, string? Slug, string? Bio, string? ImageUrl, string? City, string? InstagramUrl, string? WebsiteUrl);
public sealed record TagInput(string Slug, string NameEn, string NameEl, TagKind Kind, int SortOrder);
public sealed record SlotInput(Guid ShowId, DayOfWeek Day, TimeOnly Start, int DurationMinutes, DateOnly? ValidFrom, DateOnly? ValidTo, bool IsReplay);
public sealed record OverrideInput(Guid? ShowId, ScheduleOverrideKind Kind, DateTimeOffset StartsAt, DateTimeOffset EndsAt, string? Title, string? Note);
public sealed record TrackInput(string Artist, string Title, int? OffsetSeconds, string? Label);
public sealed record EpisodeInput(Guid ShowId, string Title, string? Slug, string? Description, string? ImageUrl, DateTimeOffset? PublishedAt,
    int? DurationSeconds, EpisodeKind Kind, string? AudioUrl, string? SoundCloudTrackId, string? SoundCloudSecretToken, string? ExternalUrl,
    bool IsPublished = true, bool? AllowDownload = null, List<string>? TagSlugs = null, List<TrackInput>? Tracks = null);
public sealed record CollectionInput(string Title, string? Slug, string? Subtitle, string? Description, string? ImageUrl, bool IsPublished, int SortOrder, List<Guid>? EpisodeIds);
public sealed record PickInput(string Title, string? Subtitle, string? ImageUrl, PickTarget TargetType, string Target, bool IsHero, int SortOrder, DateTimeOffset? StartsAt, DateTimeOffset? EndsAt);
public sealed record CompetitionInput(string Title, string? Slug, string? Description, string? ImageUrl, string? Url, string? Question, DateTimeOffset? EndsAt, bool IsActive = true);
public sealed record EventInput(string Title, string? Slug, string? Description, string? Venue, string? City, DateTimeOffset? StartsAt, string? ImageUrl, string? TicketUrl, string? Url);
public sealed record BroadcastRequest(string Title, string Body, string? DeepLink, NotificationCategory Category = NotificationCategory.StationNews, Guid? ShowId = null);
public sealed record RequestStatusInput(TrackRequestStatus Status);
public sealed record BanInput(bool Banned);
public sealed record RoleInput(UserRole Role);
public sealed record DrawInput(int Count = 1);

public static class AdminEndpoints
{
    public const string AdminPolicy = "admin";
    public const string ModeratorPolicy = "moderator";

    public static void MapAdminEndpoints(this IEndpointRouteBuilder app)
    {
        var admin = app.MapGroup("/api/admin").WithTags("Admin").RequireAuthorization(AdminPolicy);

        MapCrud<Show, ShowInput>(admin, "/shows", db => db.Shows.OrderBy(s => s.Title),
            q => q.Include(s => s.Presenters).Include(s => s.Tags).Include(s => s.Slots),
            i => Validation.Check((string.IsNullOrWhiteSpace(i.Title), "title", "Required.")),
            async (e, i, db, ct) =>
            {
                e.Title = i.Title.Trim();
                e.Slug = await UniqueSlug(db.Shows, e.Id, i.Slug ?? i.Title, ct);
                e.Description = i.Description; e.ImageUrl = i.ImageUrl; e.WebsiteUrl = i.WebsiteUrl; e.IsActive = i.IsActive;
                e.AllowDownloads = i.AllowDownloads; e.ChatEnabled = i.ChatEnabled; e.RequestsEnabled = i.RequestsEnabled;
                if (i.PresenterIds is not null)
                {
                    await db.Entry(e).Collection(x => x.Presenters).LoadAsync(ct);
                    e.Presenters = await db.Presenters.Where(p => i.PresenterIds.Contains(p.Id)).ToListAsync(ct);
                }
                if (i.TagSlugs is not null)
                {
                    await db.Entry(e).Collection(x => x.Tags).LoadAsync(ct);
                    e.Tags = await db.Tags.Where(t => i.TagSlugs.Contains(t.Slug)).ToListAsync(ct);
                }
                var hosts = await db.Presenters.Where(p => p.Shows.Any(s => s.Id == e.Id)).Select(p => p.Name).ToListAsync(ct);
                e.SearchText = SearchText.Build([e.Title, e.Description, .. hosts, .. e.Presenters.Select(p => p.Name)]);
            });

        MapCrud<Presenter, PresenterInput>(admin, "/hosts", db => db.Presenters.OrderBy(p => p.Name), null,
            i => Validation.Check((string.IsNullOrWhiteSpace(i.Name), "name", "Required.")),
            async (e, i, db, ct) =>
            {
                e.Name = i.Name.Trim();
                e.Slug = await UniqueSlug(db.Presenters, e.Id, i.Slug ?? i.Name, ct);
                e.Bio = i.Bio; e.ImageUrl = i.ImageUrl; e.City = i.City; e.InstagramUrl = i.InstagramUrl; e.WebsiteUrl = i.WebsiteUrl;
                e.SearchText = SearchText.Build(e.Name, e.City);
            });

        MapCrud<Tag, TagInput>(admin, "/tags", db => db.Tags.OrderBy(t => t.Kind).ThenBy(t => t.SortOrder), null,
            i => Validation.Check(
                (string.IsNullOrWhiteSpace(i.Slug), "slug", "Required."),
                (string.IsNullOrWhiteSpace(i.NameEn) || string.IsNullOrWhiteSpace(i.NameEl), "name", "English and Greek names are required.")),
            (e, i, _, _) =>
            {
                e.Slug = Slug.From(i.Slug); e.NameEn = i.NameEn.Trim(); e.NameEl = i.NameEl.Trim(); e.Kind = i.Kind; e.SortOrder = i.SortOrder;
                return Task.CompletedTask;
            });

        MapCrud<ScheduleSlot, SlotInput>(admin, "/schedule/slots", db => db.ScheduleSlots.OrderBy(s => s.Day).ThenBy(s => s.Start), null,
            i => Validation.Check((i.DurationMinutes is < 5 or > 24 * 60, "durationMinutes", "Between 5 and 1440.")),
            async (e, i, db, ct) =>
            {
                if (!await db.Shows.AnyAsync(s => s.Id == i.ShowId, ct)) throw new BadHttpRequestException("Unknown show.");
                e.ShowId = i.ShowId; e.Day = i.Day; e.Start = i.Start; e.DurationMinutes = i.DurationMinutes;
                e.ValidFrom = i.ValidFrom; e.ValidTo = i.ValidTo; e.IsReplay = i.IsReplay;
            });

        MapCrud<ScheduleOverride, OverrideInput>(admin, "/schedule/overrides", db => db.ScheduleOverrides.OrderByDescending(o => o.StartsAt), null,
            i => Validation.Check(
                (i.EndsAt <= i.StartsAt, "endsAt", "Must be after startsAt."),
                (i.Kind == ScheduleOverrideKind.Special && i.ShowId is null && string.IsNullOrWhiteSpace(i.Title), "title", "A special needs a show or a title.")),
            (e, i, _, _) =>
            {
                e.ShowId = i.ShowId; e.Kind = i.Kind; e.StartsAt = i.StartsAt.ToUniversalTime(); e.EndsAt = i.EndsAt.ToUniversalTime();
                e.Title = i.Title; e.Note = i.Note;
                return Task.CompletedTask;
            });

        MapCrud<Episode, EpisodeInput>(admin, "/episodes", db => db.Episodes.OrderByDescending(e => e.PublishedAt),
            q => q.Include(e => e.Tags).Include(e => e.Tracks.OrderBy(t => t.Position)),
            i => Validation.Check(
                (string.IsNullOrWhiteSpace(i.Title), "title", "Required."),
                (i.AudioUrl is not null && !Uri.TryCreate(i.AudioUrl, UriKind.Absolute, out _), "audioUrl", "Must be an absolute URL.")),
            async (e, i, db, ct) =>
            {
                var show = await db.Shows.FirstOrDefaultAsync(s => s.Id == i.ShowId, ct) ?? throw new BadHttpRequestException("Unknown show.");
                e.ShowId = show.Id; e.Title = i.Title.Trim();
                e.Slug = await UniqueSlug(db.Episodes, e.Id, i.Slug ?? $"{show.Title} {i.Title}", ct);
                e.Description = i.Description; e.ImageUrl = i.ImageUrl; e.PublishedAt = (i.PublishedAt ?? e.PublishedAt).ToUniversalTime();
                e.DurationSeconds = i.DurationSeconds; e.Kind = i.Kind; e.AudioUrl = i.AudioUrl;
                e.SoundCloudTrackId = i.SoundCloudTrackId; e.SoundCloudSecretToken = i.SoundCloudSecretToken;
                e.ExternalUrl = i.ExternalUrl; e.IsPublished = i.IsPublished; e.AllowDownload = i.AllowDownload;
                if (i.TagSlugs is not null)
                {
                    await db.Entry(e).Collection(x => x.Tags).LoadAsync(ct);
                    e.Tags = await db.Tags.Where(t => i.TagSlugs.Contains(t.Slug)).ToListAsync(ct);
                }
                if (i.Tracks is not null)
                {
                    await db.Tracks.Where(t => t.EpisodeId == e.Id).ExecuteDeleteAsync(ct);
                    db.Tracks.AddRange(i.Tracks.Select((t, index) => new TrackEntry
                    {
                        EpisodeId = e.Id, Position = index + 1, Artist = t.Artist.Trim(), Title = t.Title.Trim(), OffsetSeconds = t.OffsetSeconds, Label = t.Label,
                        SearchText = SearchText.Build(t.Artist, t.Title),
                    }));
                }
                e.SearchText = SearchText.Build(e.Title, show.Title, e.Description);
            });

        MapCrud<Collection, CollectionInput>(admin, "/collections", db => db.Collections.OrderBy(c => c.SortOrder),
            q => q.Include(c => c.Items.OrderBy(i => i.Position)),
            i => Validation.Check((string.IsNullOrWhiteSpace(i.Title), "title", "Required.")),
            async (e, i, db, ct) =>
            {
                e.Title = i.Title.Trim();
                e.Slug = await UniqueSlug(db.Collections, e.Id, i.Slug ?? i.Title, ct);
                e.Subtitle = i.Subtitle; e.Description = i.Description; e.ImageUrl = i.ImageUrl; e.IsPublished = i.IsPublished; e.SortOrder = i.SortOrder;
                if (i.EpisodeIds is not null)
                {
                    await db.CollectionItems.Where(x => x.CollectionId == e.Id).ExecuteDeleteAsync(ct);
                    var valid = await db.Episodes.Where(x => i.EpisodeIds.Contains(x.Id)).Select(x => x.Id).ToListAsync(ct);
                    db.CollectionItems.AddRange(i.EpisodeIds.Where(valid.Contains).Distinct()
                        .Select((id, index) => new CollectionItem { CollectionId = e.Id, EpisodeId = id, Position = index }));
                }
            });

        MapCrud<EditorialPick, PickInput>(admin, "/picks", db => db.Picks.OrderBy(p => p.SortOrder), null,
            i => Validation.Check(
                (string.IsNullOrWhiteSpace(i.Title), "title", "Required."),
                (string.IsNullOrWhiteSpace(i.Target), "target", "Required.")),
            (e, i, _, _) =>
            {
                e.Title = i.Title.Trim(); e.Subtitle = i.Subtitle; e.ImageUrl = i.ImageUrl; e.TargetType = i.TargetType; e.Target = i.Target.Trim();
                e.IsHero = i.IsHero; e.SortOrder = i.SortOrder; e.StartsAt = i.StartsAt?.ToUniversalTime(); e.EndsAt = i.EndsAt?.ToUniversalTime();
                return Task.CompletedTask;
            });

        MapCrud<Competition, CompetitionInput>(admin, "/competitions", db => db.Competitions.OrderByDescending(c => c.PublishedAt), null,
            i => Validation.Check((string.IsNullOrWhiteSpace(i.Title), "title", "Required.")),
            async (e, i, db, ct) =>
            {
                e.Title = i.Title.Trim();
                e.Slug = await UniqueSlug(db.Competitions, e.Id, i.Slug ?? i.Title, ct);
                e.Description = i.Description; e.ImageUrl = i.ImageUrl; e.Url = i.Url; e.Question = i.Question;
                e.EndsAt = i.EndsAt?.ToUniversalTime(); e.IsActive = i.IsActive;
            });

        MapCrud<StationEvent, EventInput>(admin, "/events", db => db.Events.OrderByDescending(e => e.StartsAt ?? e.PublishedAt), null,
            i => Validation.Check((string.IsNullOrWhiteSpace(i.Title), "title", "Required.")),
            async (e, i, db, ct) =>
            {
                e.Title = i.Title.Trim();
                e.Slug = await UniqueSlug(db.Events, e.Id, i.Slug ?? i.Title, ct);
                e.Description = i.Description; e.Venue = i.Venue; e.City = i.City; e.StartsAt = i.StartsAt?.ToUniversalTime();
                e.ImageUrl = i.ImageUrl; e.TicketUrl = i.TicketUrl; e.Url = i.Url;
            });

        admin.MapGet("/competitions/{id:guid}/entries", async (Guid id, NostosDbContext db, CancellationToken ct) =>
            await db.CompetitionEntries.AsNoTracking().Where(e => e.CompetitionId == id).OrderBy(e => e.CreatedAt)
                .Select(e => new { e.Id, e.UserId, e.User.DisplayName, e.User.Email, e.Answer, e.IsWinner, e.CreatedAt }).ToListAsync(ct));

        admin.MapPost("/competitions/{id:guid}/draw", async (Guid id, DrawInput input, NostosDbContext db, CancellationToken ct) =>
        {
            var entries = await db.CompetitionEntries.Include(e => e.User).Where(e => e.CompetitionId == id && !e.IsWinner).ToListAsync(ct);
            var winners = entries.OrderBy(_ => RandomNumberGenerator.GetInt32(int.MaxValue)).Take(Math.Clamp(input.Count, 1, 50)).ToList();
            winners.ForEach(w => w.IsWinner = true);
            await db.SaveChangesAsync(ct);
            return winners.Select(w => new { w.UserId, w.User.DisplayName, w.User.Email, w.Answer });
        }).WithSummary("Randomly draw winners among entries");

        admin.MapPost("/notifications/broadcast", async (BroadcastRequest request, NostosDbContext db, PushNotificationService push, CancellationToken ct) =>
        {
            if (Validation.Check(
                    (string.IsNullOrWhiteSpace(request.Title) || request.Title.Length > 80, "title", "Required, up to 80 characters."),
                    (string.IsNullOrWhiteSpace(request.Body) || request.Body.Length > 240, "body", "Required, up to 240 characters.")) is { } invalid) return invalid;
            if (request.ShowId is { } showId)
            {
                var followers = await db.Follows.Where(f => f.ShowId == showId).Select(f => f.UserId).ToListAsync(ct);
                await push.NotifyUsersAsync(followers, request.Category, request.Title, request.Body, request.DeepLink, ct);
            }
            else
            {
                await push.BroadcastAsync(request.Category, request.Title, request.Body, request.DeepLink, ct);
            }
            return TypedResults.Accepted((string?)null);
        }).WithSummary("Send a push notification to everyone, or to a show's followers");

        admin.MapPost("/sync/{name}", (string name, SyncSignal signal) =>
        {
            if (!SyncSignal.Names.Contains(name, StringComparer.OrdinalIgnoreCase)) return Results.NotFound();
            signal.Request(name);
            return Results.Accepted();
        }).WithSummary("Run an integration sync now (wordpress, soundcloud)");

        admin.MapGet("/stats", async (NostosDbContext db, CancellationToken ct) => new
        {
            users = await db.Users.CountAsync(ct),
            devices = await db.Devices.CountAsync(ct),
            shows = await db.Shows.CountAsync(ct),
            episodes = await db.Episodes.CountAsync(e => e.IsPublished, ct),
            follows = await db.Follows.CountAsync(ct),
            pendingRequests = await db.TrackRequests.CountAsync(r => r.Status == TrackRequestStatus.Pending, ct),
            topEpisodes = await db.Episodes.AsNoTracking().OrderByDescending(e => e.PlayCount).Take(10).Select(e => new { e.Id, e.Title, e.PlayCount }).ToListAsync(ct),
        });

        admin.MapGet("/users", async (NostosDbContext db, string? q, int? page, CancellationToken ct) =>
        {
            var (p, size) = Validation.Paging(page, 50);
            var query = db.Users.AsNoTracking();
            if (!string.IsNullOrWhiteSpace(q)) query = query.Where(u => EF.Functions.ILike(u.DisplayName, $"%{q}%") || (u.Email != null && EF.Functions.ILike(u.Email, $"%{q}%")));
            return await query.OrderByDescending(u => u.CreatedAt).Skip((p - 1) * size).Take(size)
                .Select(u => new { u.Id, u.Email, u.DisplayName, u.Role, u.IsBanned, u.CreatedAt, u.LastSeenAt }).ToListAsync(ct);
        });

        admin.MapPut("/users/{id:guid}/role", async (Guid id, RoleInput input, NostosDbContext db, CancellationToken ct) =>
            await db.Users.Where(u => u.Id == id).ExecuteUpdateAsync(s => s.SetProperty(u => u.Role, input.Role), ct) == 0
                ? Results.NotFound() : Results.NoContent());

        var moderation = app.MapGroup("/api/admin").WithTags("Moderation").RequireAuthorization(ModeratorPolicy);

        moderation.MapGet("/chat/reports", async (NostosDbContext db, CancellationToken ct) =>
            await db.ChatReports.AsNoTracking()
                .GroupBy(r => new { r.MessageId, r.Message.Text, r.Message.DisplayName, r.Message.UserId, r.Message.IsHidden, r.Message.CreatedAt })
                .Select(g => new { g.Key.MessageId, g.Key.Text, g.Key.DisplayName, g.Key.UserId, g.Key.IsHidden, g.Key.CreatedAt, Reports = g.Count() })
                .OrderByDescending(x => x.Reports).Take(200).ToListAsync(ct));

        moderation.MapPost("/chat/messages/{id:guid}/hide", async (Guid id, NostosDbContext db, IHubContext<ChatHub> hub, CancellationToken ct) =>
        {
            if (await db.ChatMessages.Where(m => m.Id == id).ExecuteUpdateAsync(s => s.SetProperty(m => m.IsHidden, true), ct) == 0) return Results.NotFound();
            await hub.Clients.All.SendAsync("messageHidden", id, ct);
            return Results.NoContent();
        });

        moderation.MapPost("/chat/messages/{id:guid}/unhide", async (Guid id, NostosDbContext db, CancellationToken ct) =>
            await db.ChatMessages.Where(m => m.Id == id).ExecuteUpdateAsync(s => s.SetProperty(m => m.IsHidden, false), ct) == 0
                ? Results.NotFound() : Results.NoContent());

        moderation.MapPost("/users/{id:guid}/ban", async (Guid id, BanInput input, NostosDbContext db, IHubContext<ChatHub> hub, CancellationToken ct) =>
        {
            if (await db.Users.Where(u => u.Id == id).ExecuteUpdateAsync(s => s.SetProperty(u => u.IsBanned, input.Banned), ct) == 0) return Results.NotFound();
            if (input.Banned)
            {
                await db.RefreshTokens.Where(t => t.UserId == id && t.RevokedAt == null).ExecuteUpdateAsync(s => s.SetProperty(t => t.RevokedAt, DateTimeOffset.UtcNow), ct);
                var hidden = await db.ChatMessages.Where(m => m.UserId == id && !m.IsHidden).Select(m => m.Id).ToListAsync(ct);
                await db.ChatMessages.Where(m => m.UserId == id).ExecuteUpdateAsync(s => s.SetProperty(m => m.IsHidden, true), ct);
                foreach (var messageId in hidden) await hub.Clients.All.SendAsync("messageHidden", messageId, ct);
            }
            return Results.NoContent();
        });

        moderation.MapGet("/requests", async (NostosDbContext db, Guid? showId, TrackRequestStatus? status, CancellationToken ct) =>
        {
            var query = db.TrackRequests.AsNoTracking();
            if (showId is not null) query = query.Where(r => r.ShowId == showId);
            query = query.Where(r => r.Status == (status ?? TrackRequestStatus.Pending));
            return await query.OrderByDescending(r => r.CreatedAt).Take(200)
                .Select(r => new { r.Id, r.ShowId, Show = r.Show.Title, r.DisplayName, r.Artist, r.Title, r.Message, r.Status, r.CreatedAt }).ToListAsync(ct);
        });

        moderation.MapPatch("/requests/{id:guid}", async (Guid id, RequestStatusInput input, NostosDbContext db, CancellationToken ct) =>
            await db.TrackRequests.Where(r => r.Id == id).ExecuteUpdateAsync(s => s.SetProperty(r => r.Status, input.Status), ct) == 0
                ? Results.NotFound() : Results.NoContent());
    }

    private static void MapCrud<TEntity, TInput>(
        RouteGroupBuilder admin,
        string path,
        Func<NostosDbContext, IQueryable<TEntity>> list,
        Func<IQueryable<TEntity>, IQueryable<TEntity>>? include,
        Func<TInput, IResult?> validate,
        Func<TEntity, TInput, NostosDbContext, CancellationToken, Task> apply)
        where TEntity : Entity, new()
    {
        var group = admin.MapGroup(path);

        group.MapGet("/", async (NostosDbContext db, int? page, int? pageSize, CancellationToken ct) =>
        {
            var (p, size) = Validation.Paging(page, pageSize, 200);
            var query = list(db).AsNoTracking();
            var total = await query.CountAsync(ct);
            var items = await query.Skip((p - 1) * size).Take(size).ToListAsync(ct);
            return new Contracts.Paged<TEntity>(items, p, size, total);
        });

        group.MapGet("/{id:guid}", async (Guid id, NostosDbContext db, CancellationToken ct) =>
        {
            var query = db.Set<TEntity>().AsNoTracking();
            if (include is not null) query = include(query);
            var entity = await query.FirstOrDefaultAsync(e => e.Id == id, ct);
            return entity is null ? Results.NotFound() : Results.Ok(entity);
        });

        group.MapPost("/", async (TInput input, NostosDbContext db, CancellationToken ct) =>
        {
            if (validate(input) is { } invalid) return invalid;
            var entity = new TEntity();
            db.Set<TEntity>().Add(entity);
            await apply(entity, input, db, ct);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/admin{path}/{entity.Id}", new { entity.Id });
        });

        group.MapPut("/{id:guid}", async (Guid id, TInput input, NostosDbContext db, CancellationToken ct) =>
        {
            if (validate(input) is { } invalid) return invalid;
            var entity = await db.Set<TEntity>().FirstOrDefaultAsync(e => e.Id == id, ct);
            if (entity is null) return Results.NotFound();
            await apply(entity, input, db, ct);
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { entity.Id });
        });

        group.MapDelete("/{id:guid}", async (Guid id, NostosDbContext db, CancellationToken ct) =>
            await db.Set<TEntity>().Where(e => e.Id == id).ExecuteDeleteAsync(ct) == 0 ? Results.NotFound() : Results.NoContent());
    }

    private static async Task<string> UniqueSlug<TEntity>(DbSet<TEntity> set, Guid id, string source, CancellationToken ct) where TEntity : Entity
    {
        var baseSlug = Slug.From(source);
        var slug = baseSlug;
        for (var i = 2; await set.AnyAsync(e => e.Id != id && EF.Property<string>(e, "Slug") == slug, ct); i++) slug = $"{baseSlug}-{i}";
        return slug;
    }
}
