namespace Nostos.Api.Domain;

public sealed class ChatMessage : Entity
{
    public Guid UserId { get; set; }
    public string DisplayName { get; set; } = "";

    /// <summary>The show on air when the message was sent.</summary>
    public Guid? ShowId { get; set; }

    public string Text { get; set; } = "";
    public bool IsHidden { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class ChatReport : Entity
{
    public Guid MessageId { get; set; }
    public ChatMessage Message { get; set; } = null!;
    public Guid ReporterId { get; set; }
    public string? Reason { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class UserBlock
{
    public Guid UserId { get; set; }
    public Guid BlockedUserId { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public enum TrackRequestStatus { Pending, Played, Dismissed }

public sealed class TrackRequest : Entity
{
    public Guid ShowId { get; set; }
    public Show Show { get; set; } = null!;
    public Guid UserId { get; set; }
    public string DisplayName { get; set; } = "";
    public string Artist { get; set; } = "";
    public string Title { get; set; } = "";
    public string? Message { get; set; }
    public TrackRequestStatus Status { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}
