using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Nostos.Api.Auth;
using Nostos.Api.Chat;
using Nostos.Api.Common;
using Nostos.Api.Contracts;
using Nostos.Api.Data;
using Nostos.Api.Domain;
using Nostos.Api.Integrations;
using Nostos.Api.Options;
using Nostos.Api.Services;

namespace Nostos.Api.Endpoints;

public static class PublicEndpoints
{
    public static void MapPublicEndpoints(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api").WithTags("Public");

        api.MapGet("/config", GetConfig).WithSummary("Station, stream, feature flags and sign-in options for the app");
        api.MapGet("/live", GetLive).WithSummary("Show on air, up next, now playing and listener count");
        api.MapGet("/live/tracks", GetLiveTracks).WithSummary("Tracks recently played on the live stream");
        api.MapGet("/schedule", GetSchedule).WithSummary("Daily schedule in the station's time zone");
        api.MapGet("/shows", GetShows);
        api.MapGet("/shows/{slug}", GetShow);
        api.MapGet("/shows/{slug}/episodes", GetShowEpisodes);
        api.MapGet("/episodes", GetEpisodes);
        api.MapGet("/episodes/{id:guid}", GetEpisode);
        api.MapGet("/episodes/{id:guid}/stream", GetEpisodeStream).WithSummary("Playable audio URL (resolves SoundCloud when configured)");
        api.MapGet("/discover", GetDiscover);
        api.MapGet("/genres", GetGenres);
        api.MapGet("/genres/{slug}", GetGenre);
        api.MapGet("/collections/{slug}", GetCollection);
        api.MapGet("/hosts/{slug}", GetPresenter);
        api.MapGet("/search", Search).WithSummary("Accent-insensitive Greek/Latin search across shows, episodes, hosts and tracklists");
        api.MapGet("/competitions", GetCompetitions);
        api.MapGet("/events", GetEvents);
        api.MapGet("/chat/messages", GetChatMessages);
    }

    private static object GetConfig(
        IOptionsSnapshot<StationOptions> station, IOptionsSnapshot<StreamOptions> stream, IOptionsSnapshot<FeatureOptions> features,
        IOptionsSnapshot<AuthOptions> auth, IOptionsSnapshot<AppOptions> appOptions, IOptionsSnapshot<ChatOptions> chat,
        SoundCloudClient soundCloud)
    {
        var s = station.Value;
        var a = auth.Value;
        return new
        {
            station = new
            {
                s.Name, s.Frequency, s.City, s.TimeZone, s.WebsiteUrl, s.ContactEmail, s.PrivacyPolicyUrl, s.TermsUrl, s.SupportUrl,
                s.Socials,
            },
            stream = new
            {
                liveUrl = stream.Value.LiveStreamUrl,
                lowBandwidthUrl = stream.Value.LowBandwidthStreamUrl,
                hlsUrl = stream.Value.HlsStreamUrl,
            },
            features = features.Value,
            auth = new
            {
                apple = a.Apple.Enabled,
                google = a.Google.Enabled && a.Google.ClientIds.Count > 0,
                email = a.EmailCode.Enabled,
            },
            app = new
            {
                minimumVersion = new { ios = appOptions.Value.MinimumVersionIos, android = appOptions.Value.MinimumVersionAndroid },
                appOptions.Value.AppStoreUrl,
                appOptions.Value.PlayStoreUrl,
                appOptions.Value.NoticeMessage,
            },
            chat = new { chat.Value.MaxMessageLength },
            onDemand = new { soundCloud = soundCloud.IsConfigured },
        };
    }

    private static async Task<LiveDto> GetLive(
        ScheduleService schedule, NowPlayingState nowPlaying, NostosDbContext db, IOptionsSnapshot<StreamOptions> stream, CancellationToken ct)
    {
        var now = schedule.Now;
        var (current, next) = await schedule.GetNowAsync(ct);
        var snapshot = nowPlaying.Current;
        var recent = await db.LivePlays.AsNoTracking()
            .OrderByDescending(p => p.PlayedAt).Take(10)
            .Select(p => new LiveTrackDto(p.Artist, p.Title, p.PlayedAt))
            .ToListAsync(ct);

        return new LiveDto(
            current is null ? null : ScheduleItemDto.From(current, now),
            next is null ? null : ScheduleItemDto.From(next, now),
            snapshot.Title is null ? null : new NowPlayingDto(snapshot.Artist, snapshot.Title, snapshot.TrackStartedAt),
            snapshot.Listeners,
            snapshot.StreamOnline ?? true,
            stream.Value.LiveStreamUrl,
            stream.Value.LowBandwidthStreamUrl,
            stream.Value.HlsStreamUrl,
            recent,
            now);
    }

    private static async Task<List<LiveTrackDto>> GetLiveTracks(NostosDbContext db, int? limit, CancellationToken ct) =>
        await db.LivePlays.AsNoTracking()
            .OrderByDescending(p => p.PlayedAt).Take(Math.Clamp(limit ?? 50, 1, 200))
            .Select(p => new LiveTrackDto(p.Artist, p.Title, p.PlayedAt))
            .ToListAsync(ct);

    private static async Task<List<ScheduleDayDto>> GetSchedule(ScheduleService schedule, DateOnly? from, int? days, CancellationToken ct)
    {
        var start = from ?? schedule.Today;
        var count = Math.Clamp(days ?? 7, 1, 14);
        var rangeStart = schedule.StartOfDay(start);
        var rangeEnd = schedule.StartOfDay(start.AddDays(count));
        var now = schedule.Now;
        var zone = schedule.Zone;

        var items = await schedule.GetAsync(rangeStart, rangeEnd, ct: ct);
        var byDay = items
            .Select(i => i.StartsAt < rangeStart ? i with { StartsAt = rangeStart } : i)
            .GroupBy(i => DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(i.StartsAt, zone).DateTime))
            .ToDictionary(g => g.Key, g => g.Select(i => ScheduleItemDto.From(i, now)).ToList());

        return Enumerable.Range(0, count)
            .Select(d => start.AddDays(d))
            .Select(d => new ScheduleDayDto(d, byDay.TryGetValue(d, out var list) ? list : []))
            .ToList();
    }

    private static async Task<Paged<ShowSummaryDto>> GetShows(NostosDbContext db, string? genre, int? page, int? pageSize, CancellationToken ct)
    {
        var (p, size) = Validation.Paging(page, pageSize, 100);
        var query = db.Shows.AsNoTracking().Where(s => s.IsActive);
        if (!string.IsNullOrWhiteSpace(genre)) query = query.Where(s => s.Tags.Any(t => t.Slug == genre));
        var total = await query.CountAsync(ct);
        var items = await query.OrderBy(s => s.Title).Skip((p - 1) * size).Take(size).Select(Projections.ShowSummary).ToListAsync(ct);
        return new Paged<ShowSummaryDto>(items, p, size, total);
    }

    private static async Task<IResult> GetShow(
        string slug, NostosDbContext db, ScheduleService schedule, HttpContext http, IOptionsSnapshot<FeatureOptions> features, CancellationToken ct)
    {
        var show = await db.Shows.AsNoTracking()
            .Where(s => s.Slug == slug && s.IsActive)
            .Select(s => new
            {
                s.Id, s.Slug, s.Title, s.Description, s.ImageUrl, s.WebsiteUrl, s.AllowDownloads, s.ChatEnabled, s.RequestsEnabled,
                Slots = s.Slots.OrderBy(x => x.Day).ThenBy(x => x.Start).Select(x => new SlotDto(x.Day, x.Start, x.DurationMinutes, x.IsReplay)).ToList(),
            })
            .FirstOrDefaultAsync(ct);
        if (show is null) return TypedResults.NotFound();

        var hosts = await db.Presenters.AsNoTracking().Where(p => p.Shows.Any(s => s.Id == show.Id)).Select(Projections.Presenter).ToListAsync(ct);
        var tags = await db.Tags.AsNoTracking().Where(t => t.Shows.Any(s => s.Id == show.Id)).OrderBy(t => t.SortOrder).Select(Projections.Tag).ToListAsync(ct);
        var episodes = db.Episodes.AsNoTracking().Where(e => e.ShowId == show.Id && e.IsPublished);
        var latest = await episodes.OrderByDescending(e => e.PublishedAt).Take(10).Select(Projections.EpisodeSummary).ToListAsync(ct);
        var episodeCount = await episodes.CountAsync(ct);
        var followers = await db.Follows.CountAsync(f => f.ShowId == show.Id, ct);
        var upcoming = (await schedule.GetUpcomingForShowAsync(show.Id, 5, ct)).Select(o => ScheduleItemDto.From(o, schedule.Now)).ToList();

        var userId = http.User.UserId();
        var isFollowing = userId is not null && await db.Follows.AnyAsync(f => f.ShowId == show.Id && f.UserId == userId, ct);
        var reminder = userId is null ? null : await db.Reminders.Where(r => r.ShowId == show.Id && r.UserId == userId)
            .Select(r => (int?)r.LeadMinutes).FirstOrDefaultAsync(ct);

        var f = features.Value;
        return TypedResults.Ok(new ShowDetailDto(
            show.Id, show.Slug, show.Title, show.Description, show.ImageUrl, show.WebsiteUrl, hosts, tags, show.Slots, upcoming, latest,
            episodeCount, followers, isFollowing, reminder,
            f.Downloads && show.AllowDownloads, f.Chat && show.ChatEnabled, f.TrackRequests && show.RequestsEnabled));
    }

    private static async Task<IResult> GetShowEpisodes(string slug, NostosDbContext db, int? page, int? pageSize, CancellationToken ct)
    {
        var (p, size) = Validation.Paging(page, pageSize);
        var showId = await db.Shows.Where(s => s.Slug == slug).Select(s => (Guid?)s.Id).FirstOrDefaultAsync(ct);
        if (showId is null) return TypedResults.NotFound();
        var query = db.Episodes.AsNoTracking().Where(e => e.ShowId == showId && e.IsPublished);
        var total = await query.CountAsync(ct);
        var items = await query.OrderByDescending(e => e.PublishedAt).Skip((p - 1) * size).Take(size).Select(Projections.EpisodeSummary).ToListAsync(ct);
        return TypedResults.Ok(new Paged<EpisodeSummaryDto>(items, p, size, total));
    }

    private static async Task<Paged<EpisodeSummaryDto>> GetEpisodes(
        NostosDbContext db, string? genre, string? kind, string? sort, int? page, int? pageSize, CancellationToken ct)
    {
        var (p, size) = Validation.Paging(page, pageSize);
        var query = db.Episodes.AsNoTracking().Where(e => e.IsPublished && e.Show.IsActive);
        if (!string.IsNullOrWhiteSpace(genre))
            query = query.Where(e => e.Tags.Any(t => t.Slug == genre) || e.Show.Tags.Any(t => t.Slug == genre));
        if (Enum.TryParse<EpisodeKind>(kind, ignoreCase: true, out var k)) query = query.Where(e => e.Kind == k);
        var total = await query.CountAsync(ct);
        query = sort == "popular" ? query.OrderByDescending(e => e.PlayCount).ThenByDescending(e => e.PublishedAt) : query.OrderByDescending(e => e.PublishedAt);
        var items = await query.Skip((p - 1) * size).Take(size).Select(Projections.EpisodeSummary).ToListAsync(ct);
        return new Paged<EpisodeSummaryDto>(items, p, size, total);
    }

    private static async Task<IResult> GetEpisode(Guid id, NostosDbContext db, HttpContext http, IOptionsSnapshot<FeatureOptions> features, CancellationToken ct)
    {
        var e = await db.Episodes.AsNoTracking()
            .Where(x => x.Id == id && x.IsPublished)
            .Select(x => new
            {
                x.Id, x.Slug, x.Title, x.Description, ImageUrl = x.ImageUrl ?? x.Show.ImageUrl, x.PublishedAt, x.DurationSeconds, x.Kind,
                Show = new ShowRef(x.Show.Id, x.Show.Slug, x.Show.Title, x.Show.ImageUrl),
                Hosts = x.Show.Presenters.Select(p => p.Name).ToList(),
                HasAudio = x.AudioUrl != null || x.SoundCloudTrackId != null,
                AllowDownload = x.AllowDownload ?? x.Show.AllowDownloads,
                x.ExternalUrl, x.PlayCount,
            })
            .FirstOrDefaultAsync(ct);
        if (e is null) return TypedResults.NotFound();

        var tags = await db.Tags.AsNoTracking().Where(t => t.Episodes.Any(x => x.Id == id)).OrderBy(t => t.SortOrder).Select(Projections.Tag).ToListAsync(ct);
        var tracks = await db.Tracks.AsNoTracking().Where(t => t.EpisodeId == id).OrderBy(t => t.Position).Select(Projections.Track).ToListAsync(ct);

        var userId = http.User.UserId();
        var liked = userId is not null && await db.Likes.AnyAsync(l => l.EpisodeId == id && l.UserId == userId, ct);
        var progress = userId is null ? null : await db.Progress.Where(p => p.EpisodeId == id && p.UserId == userId)
            .Select(p => (int?)p.PositionSeconds).FirstOrDefaultAsync(ct);

        return TypedResults.Ok(new EpisodeDetailDto(
            e.Id, e.Slug, e.Title, e.Description, e.ImageUrl, e.PublishedAt, e.DurationSeconds, e.Kind, e.Show, e.Hosts, tags, tracks,
            e.HasAudio, features.Value.Downloads && e.AllowDownload && e.HasAudio, e.ExternalUrl, e.PlayCount, liked, progress));
    }

    private static async Task<IResult> GetEpisodeStream(
        Guid id, NostosDbContext db, EpisodeStreamResolver resolver, IOptionsSnapshot<FeatureOptions> features, CancellationToken ct)
    {
        var episode = await db.Episodes.AsNoTracking().Include(e => e.Show).FirstOrDefaultAsync(e => e.Id == id && e.IsPublished, ct);
        if (episode is null) return TypedResults.NotFound();

        var stream = await resolver.ResolveAsync(episode, ct);
        if (stream is null)
            return TypedResults.Problem("Audio for this episode is not available right now.", statusCode: StatusCodes.Status503ServiceUnavailable);

        await db.Episodes.Where(e => e.Id == id).ExecuteUpdateAsync(s => s.SetProperty(e => e.PlayCount, e => e.PlayCount + 1), ct);
        var allowDownload = features.Value.Downloads && (episode.AllowDownload ?? episode.Show.AllowDownloads) && !stream.IsHls;
        return TypedResults.Ok(new StreamDto(stream.Url, stream.IsHls, allowDownload));
    }

    private static async Task<DiscoverDto> GetDiscover(NostosDbContext db, HttpContext http, TimeProvider clock, IOptionsSnapshot<FeatureOptions> features, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        var picks = await db.Picks.AsNoTracking()
            .Where(p => (p.StartsAt == null || p.StartsAt <= now) && (p.EndsAt == null || p.EndsAt > now))
            .OrderBy(p => p.SortOrder).Select(Projections.Pick).ToListAsync(ct);
        var tags = await db.Tags.AsNoTracking().OrderBy(t => t.SortOrder).Select(Projections.Tag).ToListAsync(ct);
        var episodes = db.Episodes.AsNoTracking().Where(e => e.IsPublished && e.Show.IsActive);
        var latest = await episodes.OrderByDescending(e => e.PublishedAt).Take(12).Select(Projections.EpisodeSummary).ToListAsync(ct);
        var popular = await episodes.OrderByDescending(e => e.PlayCount).ThenByDescending(e => e.PublishedAt).Take(12).Select(Projections.EpisodeSummary).ToListAsync(ct);
        var collections = await db.Collections.AsNoTracking().Where(c => c.IsPublished).OrderBy(c => c.SortOrder)
            .Select(c => new CollectionSummaryDto(c.Id, c.Slug, c.Title, c.Subtitle, c.ImageUrl, c.Items.Count)).ToListAsync(ct);
        var shows = await db.Shows.AsNoTracking().Where(s => s.IsActive && s.Slots.Any()).OrderBy(s => s.Title).Select(Projections.ShowSummary).ToListAsync(ct);
        var events = features.Value.Events
            ? await db.Events.AsNoTracking().Where(e => e.StartsAt == null || e.StartsAt > now.AddDays(-1))
                .OrderByDescending(e => e.PublishedAt).Take(10).Select(Projections.Event).ToListAsync(ct)
            : [];
        var competitions = features.Value.Competitions
            ? await CompetitionsQuery(db, http.User.UserId(), activeOnly: true).Take(10).ToListAsync(ct)
            : [];

        return new DiscoverDto(
            picks.Where(p => p.IsHero).ToList(), picks.Where(p => !p.IsHero).ToList(),
            tags.Where(t => t.Kind == TagKind.Genre).ToList(), tags.Where(t => t.Kind == TagKind.Mood).ToList(),
            latest, popular, collections, shows, events, competitions);
    }

    private static async Task<List<TagDto>> GetGenres(NostosDbContext db, CancellationToken ct) =>
        await db.Tags.AsNoTracking().OrderBy(t => t.Kind).ThenBy(t => t.SortOrder).Select(Projections.Tag).ToListAsync(ct);

    private static async Task<IResult> GetGenre(string slug, NostosDbContext db, CancellationToken ct)
    {
        var tag = await db.Tags.AsNoTracking().Where(t => t.Slug == slug).Select(Projections.Tag).FirstOrDefaultAsync(ct);
        if (tag is null) return TypedResults.NotFound();
        var shows = await db.Shows.AsNoTracking().Where(s => s.IsActive && s.Tags.Any(t => t.Slug == slug)).OrderBy(s => s.Title)
            .Select(Projections.ShowSummary).ToListAsync(ct);
        var episodes = await db.Episodes.AsNoTracking()
            .Where(e => e.IsPublished && (e.Tags.Any(t => t.Slug == slug) || e.Show.Tags.Any(t => t.Slug == slug)))
            .OrderByDescending(e => e.PublishedAt).Take(40).Select(Projections.EpisodeSummary).ToListAsync(ct);
        return TypedResults.Ok(new GenreDto(tag, shows, episodes));
    }

    private static async Task<IResult> GetCollection(string slug, NostosDbContext db, CancellationToken ct)
    {
        var c = await db.Collections.AsNoTracking().Where(x => x.Slug == slug && x.IsPublished)
            .Select(x => new { x.Id, x.Slug, x.Title, x.Subtitle, x.Description, x.ImageUrl }).FirstOrDefaultAsync(ct);
        if (c is null) return TypedResults.NotFound();
        var episodes = await db.CollectionItems.AsNoTracking().Where(i => i.CollectionId == c.Id && i.Episode.IsPublished)
            .OrderBy(i => i.Position).Select(i => i.Episode).Select(Projections.EpisodeSummary).ToListAsync(ct);
        return TypedResults.Ok(new CollectionDto(c.Id, c.Slug, c.Title, c.Subtitle, c.Description, c.ImageUrl, episodes));
    }

    private static async Task<IResult> GetPresenter(string slug, NostosDbContext db, CancellationToken ct)
    {
        var presenter = await db.Presenters.AsNoTracking().Where(p => p.Slug == slug).Select(Projections.Presenter).FirstOrDefaultAsync(ct);
        if (presenter is null) return TypedResults.NotFound();
        var shows = await db.Shows.AsNoTracking().Where(s => s.IsActive && s.Presenters.Any(p => p.Slug == slug))
            .Select(Projections.ShowSummary).ToListAsync(ct);
        return TypedResults.Ok(new PresenterDetailDto(presenter, shows));
    }

    private static async Task<IResult> Search(NostosDbContext db, string? q, int? limit, CancellationToken ct)
    {
        var terms = SearchText.Terms(q);
        if (terms.Length == 0 || terms.Sum(t => t.Length) < 2)
            return TypedResults.Ok(new SearchResultDto([], [], [], [], []));
        var take = Math.Clamp(limit ?? 10, 1, 30);

        IQueryable<Show> shows = db.Shows.AsNoTracking().Where(s => s.IsActive);
        IQueryable<Episode> episodes = db.Episodes.AsNoTracking().Where(e => e.IsPublished);
        IQueryable<Presenter> presenters = db.Presenters.AsNoTracking();
        IQueryable<TrackEntry> tracks = db.Tracks.AsNoTracking();
        foreach (var term in terms)
        {
            var pattern = $"%{term}%";
            shows = shows.Where(s => EF.Functions.ILike(s.SearchText, pattern));
            episodes = episodes.Where(e => EF.Functions.ILike(e.SearchText, pattern));
            presenters = presenters.Where(p => EF.Functions.ILike(p.SearchText, pattern));
            tracks = tracks.Where(t => EF.Functions.ILike(t.SearchText, pattern));
        }

        var showHits = await shows.OrderBy(s => s.Title).Take(take).Select(Projections.ShowSummary).ToListAsync(ct);
        var episodeHits = await episodes.OrderByDescending(e => e.PublishedAt).Take(take).Select(Projections.EpisodeSummary).ToListAsync(ct);
        var presenterHits = await presenters.OrderBy(p => p.Name).Take(take).Select(Projections.Presenter).ToListAsync(ct);
        var trackHits = await tracks
            .Join(db.Episodes.Where(e => e.IsPublished), t => t.EpisodeId, e => e.Id, (t, e) => new TrackHitDto(t.Artist, t.Title, e.Id, e.Title, t.OffsetSeconds))
            .Take(take).ToListAsync(ct);

        var normalized = string.Join(' ', SearchText.Terms(q));
        var allTags = await db.Tags.AsNoTracking().Select(Projections.Tag).ToListAsync(ct);
        var tagHits = allTags.Where(t =>
                SearchText.Build(t.NameEn, t.NameEl, t.Slug).Contains(normalized, StringComparison.Ordinal))
            .ToList();

        return TypedResults.Ok(new SearchResultDto(showHits, episodeHits, presenterHits, trackHits, tagHits));
    }

    internal static IQueryable<CompetitionDto> CompetitionsQuery(NostosDbContext db, Guid? userId, bool activeOnly)
    {
        var query = db.Competitions.AsNoTracking();
        if (activeOnly) query = query.Where(c => c.IsActive);
        return query.OrderByDescending(c => c.IsActive).ThenByDescending(c => c.PublishedAt)
            .Select(c => new CompetitionDto(c.Id, c.Slug, c.Title, c.Description, c.ImageUrl, c.Url, c.Question, c.EndsAt, c.IsActive, c.PublishedAt,
                userId != null && c.Entries.Any(e => e.UserId == userId)));
    }

    private static async Task<List<CompetitionDto>> GetCompetitions(NostosDbContext db, HttpContext http, bool? activeOnly, CancellationToken ct) =>
        await CompetitionsQuery(db, http.User.UserId(), activeOnly ?? false).Take(30).ToListAsync(ct);

    private static async Task<List<EventDto>> GetEvents(NostosDbContext db, int? limit, CancellationToken ct) =>
        await db.Events.AsNoTracking().OrderByDescending(e => e.StartsAt ?? e.PublishedAt)
            .Take(Math.Clamp(limit ?? 20, 1, 50)).Select(Projections.Event).ToListAsync(ct);

    private static async Task<List<ChatMessageDto>> GetChatMessages(
        NostosDbContext db, HttpContext http, IOptionsSnapshot<ChatOptions> chat, int? limit, CancellationToken ct)
    {
        var userId = http.User.UserId();
        var query = db.ChatMessages.AsNoTracking().Where(m => !m.IsHidden);
        if (userId is not null)
        {
            var blocked = db.UserBlocks.Where(b => b.UserId == userId).Select(b => b.BlockedUserId);
            query = query.Where(m => !blocked.Contains(m.UserId));
        }
        var items = await query.OrderByDescending(m => m.CreatedAt).Take(Math.Clamp(limit ?? chat.Value.HistorySize, 1, 200))
            .Select(m => new ChatMessageDto(m.Id, m.UserId, m.DisplayName, m.Text, m.ShowId, m.CreatedAt))
            .ToListAsync(ct);
        items.Reverse();
        return items;
    }
}
