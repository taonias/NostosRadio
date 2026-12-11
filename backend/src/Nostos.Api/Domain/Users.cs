namespace Nostos.Api.Domain;

public enum UserRole { Listener, Moderator, Admin }

public sealed class AppUser : Entity
{
    public string? Email { get; set; }
    public string DisplayName { get; set; } = "";
    public string? AvatarUrl { get; set; }
    public string? AppleSubject { get; set; }
    public string? GoogleSubject { get; set; }
    public UserRole Role { get; set; }
    public string Language { get; set; } = "el";
    public List<string> FavoriteGenres { get; set; } = [];
    public NotificationPreferences Notifications { get; set; } = new();
    public bool IsBanned { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset LastSeenAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class NotificationPreferences
{
    public bool LiveNow { get; set; } = true;
    public bool Reminders { get; set; } = true;
    public bool NewEpisodes { get; set; } = true;
    public bool Competitions { get; set; } = true;
    public bool StationNews { get; set; } = true;
    public TimeOnly? QuietHoursStart { get; set; }
    public TimeOnly? QuietHoursEnd { get; set; }
}

public sealed class RefreshToken : Entity
{
    public Guid UserId { get; set; }
    public AppUser User { get; set; } = null!;
    public string TokenHash { get; set; } = "";
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset ExpiresAt { get; set; }
    public DateTimeOffset? RevokedAt { get; set; }
    public string? ReplacedByHash { get; set; }
}

public sealed class EmailLoginCode : Entity
{
    public string Email { get; set; } = "";
    public string CodeHash { get; set; } = "";
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset ExpiresAt { get; set; }
    public int Attempts { get; set; }
    public DateTimeOffset? ConsumedAt { get; set; }
}

public sealed class ShowFollow
{
    public Guid UserId { get; set; }
    public Guid ShowId { get; set; }
    public Show Show { get; set; } = null!;
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class EpisodeLike
{
    public Guid UserId { get; set; }
    public Guid EpisodeId { get; set; }
    public Episode Episode { get; set; } = null!;
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class SavedTrack : Entity
{
    public Guid UserId { get; set; }
    public string Artist { get; set; } = "";
    public string Title { get; set; } = "";
    public Guid? EpisodeId { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class Playlist : Entity
{
    public Guid UserId { get; set; }
    public string Name { get; set; } = "";
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
    public List<PlaylistItem> Items { get; set; } = [];
}

public sealed class PlaylistItem
{
    public Guid PlaylistId { get; set; }
    public Guid EpisodeId { get; set; }
    public Episode Episode { get; set; } = null!;
    public int Position { get; set; }
    public DateTimeOffset AddedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class ListeningProgress
{
    public Guid UserId { get; set; }
    public Guid EpisodeId { get; set; }
    public Episode Episode { get; set; } = null!;
    public int PositionSeconds { get; set; }
    public int? DurationSeconds { get; set; }
    public bool Completed { get; set; }
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class ShowReminder : Entity
{
    public Guid UserId { get; set; }
    public Guid ShowId { get; set; }
    public Show Show { get; set; } = null!;
    public int LeadMinutes { get; set; } = 10;
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class Device : Entity
{
    public Guid? UserId { get; set; }
    public string PushToken { get; set; } = "";
    public string Platform { get; set; } = "";
    public string? Locale { get; set; }
    public string? AppVersion { get; set; }

    /// <summary>For guests without an account: receive station announcements.</summary>
    public bool StationNews { get; set; } = true;

    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset LastSeenAt { get; set; } = DateTimeOffset.UtcNow;
}

public enum NotificationCategory { LiveNow, Reminder, NewEpisode, Competition, StationNews }

public sealed class Notification : Entity
{
    /// <summary>Null means a broadcast visible to everyone.</summary>
    public Guid? UserId { get; set; }
    public NotificationCategory Category { get; set; }
    public string Title { get; set; } = "";
    public string Body { get; set; } = "";
    public string? DeepLink { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class NotificationRead
{
    public Guid UserId { get; set; }
    public Guid NotificationId { get; set; }
    public DateTimeOffset ReadAt { get; set; } = DateTimeOffset.UtcNow;
}

/// <summary>De-duplicates scheduled pushes (live-now, reminders).</summary>
public sealed class NotificationLog
{
    public string Key { get; set; } = "";
    public DateTimeOffset SentAt { get; set; } = DateTimeOffset.UtcNow;
}
