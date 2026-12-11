using System.Linq.Expressions;
using Nostos.Api.Domain;
using Nostos.Api.Services;

namespace Nostos.Api.Contracts;

public sealed record Paged<T>(IReadOnlyList<T> Items, int Page, int PageSize, int Total);

public sealed record TagDto(string Slug, string NameEn, string NameEl, TagKind Kind);

public sealed record ShowRef(Guid Id, string Slug, string Title, string? ImageUrl);

public sealed record PresenterDto(Guid Id, string Slug, string Name, string? ImageUrl, string? Bio, string? City, string? InstagramUrl, string? WebsiteUrl);

public sealed record ShowSummaryDto(Guid Id, string Slug, string Title, string? ImageUrl, string? Description, IReadOnlyList<string> Hosts, IReadOnlyList<string> Genres);

public sealed record SlotDto(DayOfWeek Day, TimeOnly Start, int DurationMinutes, bool IsReplay);

public sealed record ShowDetailDto(
    Guid Id, string Slug, string Title, string? Description, string? ImageUrl, string? WebsiteUrl,
    IReadOnlyList<PresenterDto> Hosts, IReadOnlyList<TagDto> Tags, IReadOnlyList<SlotDto> Slots,
    IReadOnlyList<ScheduleItemDto> Upcoming, IReadOnlyList<EpisodeSummaryDto> LatestEpisodes,
    int EpisodeCount, int FollowerCount, bool IsFollowing, int? ReminderLeadMinutes,
    bool AllowDownloads, bool ChatEnabled, bool RequestsEnabled);

public sealed record EpisodeSummaryDto(
    Guid Id, string Slug, string Title, string? ImageUrl, DateTimeOffset PublishedAt, int? DurationSeconds,
    EpisodeKind Kind, ShowRef Show, IReadOnlyList<string> Genres, bool HasAudio);

public sealed record TrackDto(Guid Id, int Position, int? OffsetSeconds, string Artist, string Title, string? Label);

public sealed record EpisodeDetailDto(
    Guid Id, string Slug, string Title, string? Description, string? ImageUrl, DateTimeOffset PublishedAt,
    int? DurationSeconds, EpisodeKind Kind, ShowRef Show, IReadOnlyList<string> Hosts, IReadOnlyList<TagDto> Tags,
    IReadOnlyList<TrackDto> Tracks, bool HasAudio, bool AllowDownload, string? ExternalUrl, long PlayCount,
    bool IsLiked, int? ProgressSeconds);

public sealed record StreamDto(string Url, bool IsHls, bool AllowDownload);

public sealed record ScheduleItemDto(
    Guid? ShowId, string? ShowSlug, string Title, string? ImageUrl, IReadOnlyList<string> Hosts, IReadOnlyList<string> Genres,
    DateTimeOffset StartsAt, DateTimeOffset EndsAt, bool IsLive, bool IsReplay, bool IsSpecial, bool IsFallback)
{
    public static ScheduleItemDto From(ScheduleOccurrence o, DateTimeOffset now) =>
        new(o.ShowId, o.ShowSlug, o.Title, o.ImageUrl, o.Hosts, o.Genres, o.StartsAt, o.EndsAt,
            o.StartsAt <= now && o.EndsAt > now, o.IsReplay, o.IsSpecial, o.IsFallback);
}

public sealed record ScheduleDayDto(DateOnly Date, IReadOnlyList<ScheduleItemDto> Items);

public sealed record NowPlayingDto(string? Artist, string Title, DateTimeOffset? StartedAt);

public sealed record LiveTrackDto(string? Artist, string Title, DateTimeOffset PlayedAt);

public sealed record LiveDto(
    ScheduleItemDto? Show, ScheduleItemDto? Next, NowPlayingDto? NowPlaying, int? Listeners, bool StreamOnline,
    string StreamUrl, string? LowBandwidthStreamUrl, string? HlsStreamUrl, IReadOnlyList<LiveTrackDto> RecentTracks,
    DateTimeOffset ServerTime);

public sealed record PickDto(Guid Id, string Title, string? Subtitle, string? ImageUrl, PickTarget TargetType, string Target, bool IsHero);

public sealed record CollectionSummaryDto(Guid Id, string Slug, string Title, string? Subtitle, string? ImageUrl, int EpisodeCount);

public sealed record CollectionDto(Guid Id, string Slug, string Title, string? Subtitle, string? Description, string? ImageUrl, IReadOnlyList<EpisodeSummaryDto> Episodes);

public sealed record CompetitionDto(
    Guid Id, string Slug, string Title, string? Description, string? ImageUrl, string? Url, string? Question,
    DateTimeOffset? EndsAt, bool IsActive, DateTimeOffset PublishedAt, bool HasEntered);

public sealed record EventDto(
    Guid Id, string Slug, string Title, string? Description, string? Venue, string? City, DateTimeOffset? StartsAt,
    string? ImageUrl, string? TicketUrl, string? Url);

public sealed record DiscoverDto(
    IReadOnlyList<PickDto> Hero, IReadOnlyList<PickDto> Picks, IReadOnlyList<TagDto> Genres, IReadOnlyList<TagDto> Moods,
    IReadOnlyList<EpisodeSummaryDto> Latest, IReadOnlyList<EpisodeSummaryDto> Popular,
    IReadOnlyList<CollectionSummaryDto> Collections, IReadOnlyList<ShowSummaryDto> Shows,
    IReadOnlyList<EventDto> Events, IReadOnlyList<CompetitionDto> Competitions);

public sealed record GenreDto(TagDto Tag, IReadOnlyList<ShowSummaryDto> Shows, IReadOnlyList<EpisodeSummaryDto> Episodes);

public sealed record PresenterDetailDto(PresenterDto Presenter, IReadOnlyList<ShowSummaryDto> Shows);

public sealed record TrackHitDto(string Artist, string Title, Guid EpisodeId, string EpisodeTitle, int? OffsetSeconds);

public sealed record SearchResultDto(
    IReadOnlyList<ShowSummaryDto> Shows, IReadOnlyList<EpisodeSummaryDto> Episodes, IReadOnlyList<PresenterDto> Hosts,
    IReadOnlyList<TrackHitDto> Tracks, IReadOnlyList<TagDto> Genres);

public static class Projections
{
    public static readonly Expression<Func<Tag, TagDto>> Tag = t => new TagDto(t.Slug, t.NameEn, t.NameEl, t.Kind);

    public static readonly Expression<Func<Presenter, PresenterDto>> Presenter = p =>
        new PresenterDto(p.Id, p.Slug, p.Name, p.ImageUrl, p.Bio, p.City, p.InstagramUrl, p.WebsiteUrl);

    public static readonly Expression<Func<Show, ShowSummaryDto>> ShowSummary = s =>
        new ShowSummaryDto(s.Id, s.Slug, s.Title, s.ImageUrl, s.Description,
            s.Presenters.Select(p => p.Name).ToList(),
            s.Tags.Where(t => t.Kind == TagKind.Genre).Select(t => t.Slug).ToList());

    public static readonly Expression<Func<Episode, EpisodeSummaryDto>> EpisodeSummary = e =>
        new EpisodeSummaryDto(e.Id, e.Slug, e.Title, e.ImageUrl ?? e.Show.ImageUrl, e.PublishedAt, e.DurationSeconds, e.Kind,
            new ShowRef(e.Show.Id, e.Show.Slug, e.Show.Title, e.Show.ImageUrl),
            e.Tags.Where(t => t.Kind == TagKind.Genre).Select(t => t.Slug).ToList(),
            e.AudioUrl != null || e.SoundCloudTrackId != null);

    public static readonly Expression<Func<TrackEntry, TrackDto>> Track = t =>
        new TrackDto(t.Id, t.Position, t.OffsetSeconds, t.Artist, t.Title, t.Label);

    public static readonly Expression<Func<EditorialPick, PickDto>> Pick = p =>
        new PickDto(p.Id, p.Title, p.Subtitle, p.ImageUrl, p.TargetType, p.Target, p.IsHero);

    public static readonly Expression<Func<StationEvent, EventDto>> Event = e =>
        new EventDto(e.Id, e.Slug, e.Title, e.Description, e.Venue, e.City, e.StartsAt, e.ImageUrl, e.TicketUrl, e.Url);
}
