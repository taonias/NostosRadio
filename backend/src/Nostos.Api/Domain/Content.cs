namespace Nostos.Api.Domain;

public abstract class Entity
{
    public Guid Id { get; set; } = Guid.CreateVersion7();
}

public enum TagKind { Genre, Mood }

public sealed class Tag : Entity
{
    public string Slug { get; set; } = "";
    public string NameEn { get; set; } = "";
    public string NameEl { get; set; } = "";
    public TagKind Kind { get; set; }
    public int SortOrder { get; set; }

    public List<Show> Shows { get; set; } = [];
    public List<Episode> Episodes { get; set; } = [];
}

/// <summary>A show host / DJ / producer.</summary>
public sealed class Presenter : Entity
{
    public string Slug { get; set; } = "";
    public string Name { get; set; } = "";
    public string? Bio { get; set; }
    public string? ImageUrl { get; set; }
    public string? City { get; set; }
    public string? InstagramUrl { get; set; }
    public string? WebsiteUrl { get; set; }
    public string SearchText { get; set; } = "";

    public List<Show> Shows { get; set; } = [];
}

public enum ContentSource { Manual, WordPress, SoundCloud }

public sealed class Show : Entity
{
    public string Slug { get; set; } = "";
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public string? ImageUrl { get; set; }
    public string? WebsiteUrl { get; set; }
    public bool IsActive { get; set; } = true;
    public bool AllowDownloads { get; set; } = true;
    public bool ChatEnabled { get; set; } = true;
    public bool RequestsEnabled { get; set; } = true;
    public ContentSource Source { get; set; }
    public string? ExternalId { get; set; }
    public string SearchText { get; set; } = "";
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public List<Presenter> Presenters { get; set; } = [];
    public List<Tag> Tags { get; set; } = [];
    public List<ScheduleSlot> Slots { get; set; } = [];
    public List<Episode> Episodes { get; set; } = [];
}

/// <summary>A weekly recurring slot, in the station's local time zone.</summary>
public sealed class ScheduleSlot : Entity
{
    public Guid ShowId { get; set; }
    public Show Show { get; set; } = null!;
    public DayOfWeek Day { get; set; }
    public TimeOnly Start { get; set; }
    public int DurationMinutes { get; set; }
    public DateOnly? ValidFrom { get; set; }
    public DateOnly? ValidTo { get; set; }
    public bool IsReplay { get; set; }
}

public enum ScheduleOverrideKind { Special, Cancellation }

/// <summary>One-off changes: special broadcasts, or cancellation of regular slots.</summary>
public sealed class ScheduleOverride : Entity
{
    public Guid? ShowId { get; set; }
    public Show? Show { get; set; }
    public ScheduleOverrideKind Kind { get; set; }
    public DateTimeOffset StartsAt { get; set; }
    public DateTimeOffset EndsAt { get; set; }
    public string? Title { get; set; }
    public string? Note { get; set; }
}

public enum EpisodeKind { Episode, Podcast, Mixtape, Interview }

public sealed class Episode : Entity
{
    public Guid ShowId { get; set; }
    public Show Show { get; set; } = null!;
    public string Slug { get; set; } = "";
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public string? ImageUrl { get; set; }
    public DateTimeOffset PublishedAt { get; set; } = DateTimeOffset.UtcNow;
    public int? DurationSeconds { get; set; }
    public EpisodeKind Kind { get; set; }

    /// <summary>Direct audio file (CDN, podcast host). Takes precedence over SoundCloud.</summary>
    public string? AudioUrl { get; set; }
    public string? SoundCloudTrackId { get; set; }
    public string? SoundCloudSecretToken { get; set; }

    public string? ExternalUrl { get; set; }
    public ContentSource Source { get; set; }
    public string? ExternalId { get; set; }
    public bool IsPublished { get; set; } = true;

    /// <summary>Null inherits the show setting.</summary>
    public bool? AllowDownload { get; set; }

    public long PlayCount { get; set; }
    public string SearchText { get; set; } = "";

    public List<Tag> Tags { get; set; } = [];
    public List<TrackEntry> Tracks { get; set; } = [];
}

public sealed class TrackEntry : Entity
{
    public Guid EpisodeId { get; set; }
    public int Position { get; set; }
    public int? OffsetSeconds { get; set; }
    public string Artist { get; set; } = "";
    public string Title { get; set; } = "";
    public string? Label { get; set; }
    public string SearchText { get; set; } = "";
}

/// <summary>A track that played on the live stream (from stream metadata).</summary>
public sealed class LivePlay : Entity
{
    public DateTimeOffset PlayedAt { get; set; }
    public string? Artist { get; set; }
    public string Title { get; set; } = "";
    public string Raw { get; set; } = "";
    public Guid? ShowId { get; set; }
}

public sealed class Collection : Entity
{
    public string Slug { get; set; } = "";
    public string Title { get; set; } = "";
    public string? Subtitle { get; set; }
    public string? Description { get; set; }
    public string? ImageUrl { get; set; }
    public bool IsPublished { get; set; } = true;
    public int SortOrder { get; set; }

    public List<CollectionItem> Items { get; set; } = [];
}

public sealed class CollectionItem
{
    public Guid CollectionId { get; set; }
    public Guid EpisodeId { get; set; }
    public Episode Episode { get; set; } = null!;
    public int Position { get; set; }
}

public enum PickTarget { Episode, Show, Collection, Url }

public sealed class EditorialPick : Entity
{
    public string Title { get; set; } = "";
    public string? Subtitle { get; set; }
    public string? ImageUrl { get; set; }
    public PickTarget TargetType { get; set; }

    /// <summary>Episode id, show slug, collection slug, or absolute URL.</summary>
    public string Target { get; set; } = "";

    public bool IsHero { get; set; }
    public int SortOrder { get; set; }
    public DateTimeOffset? StartsAt { get; set; }
    public DateTimeOffset? EndsAt { get; set; }
}

public sealed class Competition : Entity
{
    public string Slug { get; set; } = "";
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public string? ImageUrl { get; set; }
    public string? Url { get; set; }
    public string? Question { get; set; }
    public DateTimeOffset? EndsAt { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTimeOffset PublishedAt { get; set; } = DateTimeOffset.UtcNow;
    public ContentSource Source { get; set; }
    public string? ExternalId { get; set; }

    public List<CompetitionEntry> Entries { get; set; } = [];
}

public sealed class CompetitionEntry : Entity
{
    public Guid CompetitionId { get; set; }
    public Guid UserId { get; set; }
    public AppUser User { get; set; } = null!;
    public string? Answer { get; set; }
    public bool IsWinner { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class StationEvent : Entity
{
    public string Slug { get; set; } = "";
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public string? Venue { get; set; }
    public string? City { get; set; }
    public DateTimeOffset? StartsAt { get; set; }
    public string? ImageUrl { get; set; }
    public string? TicketUrl { get; set; }
    public string? Url { get; set; }
    public DateTimeOffset PublishedAt { get; set; } = DateTimeOffset.UtcNow;
    public ContentSource Source { get; set; }
    public string? ExternalId { get; set; }
}
